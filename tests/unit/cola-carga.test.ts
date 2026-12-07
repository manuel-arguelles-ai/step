// 019 · prueba de carga local: un servidor HTTP que imita a un proveedor con límite (429 por encima de X peticiones por ventana).
// Uso una ventana de 1 s en vez de 60 s para que la prueba dure segundos; el limitador acepta la misma ventana (`ventanaMs`).
import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorCola, crearLimitador, envolverFetch } from '@/modules/cola';

const VENTANA_MS = 1000;
const LIMITE = 8; // peticiones por ventana que acepta el «proveedor»
const N = 30; // padres preguntando a la vez

let server: Server;
let url = '';
let llegadas: number[] = [];
let rechazos429 = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const ahora = Date.now();
      llegadas = llegadas.filter((t) => t > ahora - VENTANA_MS);
      if (llegadas.length >= LIMITE) {
        rechazos429++;
        const falta = Math.max(1, llegadas[0]! + VENTANA_MS - ahora);
        res.writeHead(429, { 'content-type': 'application/json', 'retry-after-ms': String(falta), 'retry-after': String(Math.ceil(falta / 1000)) });
        res.end('{"error":{"message":"rate limit"}}');
        return;
      }
      llegadas.push(ahora);
      // Un poco de latencia, como un modelo real.
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 50, completion_tokens: 5, total_tokens: 55 } }));
      }, 40);
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1/chat/completions`;
});
afterAll(async () => { await new Promise((ok) => server.close(ok)); });

async function rafaga(f: typeof fetch) {
  llegadas = []; rechazos429 = 0;
  const t0 = Date.now();
  const r = await Promise.all(Array.from({ length: N }, (_, i) => f(url, { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: `pregunta ${i}` }], max_tokens: 50 }) })
    .then((x) => ({ ok: x.ok, status: x.status, amable: false }))
    .catch((e) => ({ ok: false, status: 0, amable: e instanceof ErrorCola }))));
  return { erroresUsuario: r.filter((x) => !x.ok).length, amables: r.filter((x) => x.amable).length, rechazos429, ms: Date.now() - t0 };
}

describe(`carga: ${N} peticiones simultáneas contra un proveedor de ${LIMITE} por ${VENTANA_MS} ms`, () => {
  it('sin cola: el padre ve errores 429', async () => {
    const r = await rafaga(fetch);
    console.log(`[carga] sin cola: errores para el usuario=${r.erroresUsuario}/${N}, 429 del proveedor=${r.rechazos429}, ${r.ms} ms`);
    expect(r.erroresUsuario).toBeGreaterThan(0);
  });

  it('con cola calibrada: 0 errores para el usuario', async () => {
    const limitador = crearLimitador({ concurrencia: 4, rpm: LIMITE, tpm: 1e9, esperaMaxMs: 15000, ventanaMs: VENTANA_MS });
    const r = await rafaga(envolverFetch(fetch, { proveedor: 'deepseek', limitador }));
    console.log(`[carga] con cola (rpm=${LIMITE}/ventana): errores para el usuario=${r.erroresUsuario}/${N}, 429 absorbidos=${r.rechazos429}, ${r.ms} ms`);
    expect(r.erroresUsuario).toBe(0);
  }, 30000);

  it('con cola descalibrada (permite 25 % más que el proveedor): el retry-after absorbe los 429', async () => {
    const limitador = crearLimitador({ concurrencia: 4, rpm: 10, tpm: 1e9, esperaMaxMs: 15000, ventanaMs: VENTANA_MS });
    const r = await rafaga(envolverFetch(fetch, { proveedor: 'deepseek', limitador }));
    console.log(`[carga] con cola descalibrada (rpm=10 vs ${LIMITE}): errores para el usuario=${r.erroresUsuario}/${N}, 429 absorbidos=${r.rechazos429}, ${r.ms} ms`);
    expect(r.erroresUsuario).toBe(0);
  }, 30000);
});
