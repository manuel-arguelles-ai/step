// Estudio cross-encoder vs LLM listwise (D42): exporta, para el conjunto dorado y los desafíos, los 20 candidatos de buscar_hibrido
// (embedding de la consulta por Ollama bge-m3, igual que evals/recuperacion.ts) y el orden que da llm-listwise en N repeticiones.
// El cross-encoder se puntúa aparte, en Python, sobre exactamente estos mismos candidatos (ver docs/estudios/2026-11-27-cross-encoder-vs-llm-reranker.md).
// Base `step` en SOLO LECTURA. La clave de DeepSeek se lee en memoria y nunca se imprime.
// Uso: npx tsx evals/exportar-candidatos-reranking.ts --salida <archivo.json> [--repeticiones 3] [--candidatos 20]
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { z } from 'zod';
import { embebedorOllama, recuperadorPostgres } from '../src/modules/agent';
import { rerankerLlmListwise, rerankerNinguno } from '../src/modules/rag';
import { estimarCostoUsd } from '../src/modules/trace';
import { CasoRecuperacion, claveFragmento } from './lib/recuperacion';

const RAIZ = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const valor = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const log = (m: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
const CANDIDATOS = Number(valor('candidatos') ?? 20);
const REPETICIONES = Number(valor('repeticiones') ?? 3);
const SALIDA = valor('salida');

/** Los desafíos admiten casos sin respuesta (esperados vacío) y llevan el tipo de desafío. */
const CasoDesafio = z.strictObject({
  id: z.string().regex(/^d\d{2}$/),
  tipo: z.string(),
  desafio: z.string().min(10),
  pregunta: z.string().min(5),
  esperados: CasoRecuperacion.shape.esperados.element.array(),
});

function clave(env: string, archivo: string): string | undefined {
  if (process.env[env]) return process.env[env];
  try { return readFileSync(join(homedir(), '.ssh', archivo), 'utf8').trim() || undefined; } catch { return undefined; }
}

async function main() {
  if (!SALIDA) throw new Error('falta --salida <archivo.json>');
  const leer = (f: string) => readFileSync(join(RAIZ, 'evals/datasets', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const casos = [
    ...leer('recuperacion-politicas.jsonl').map((x) => ({ ...CasoRecuperacion.parse(x), conjunto: 'dorado', tipo: 'dorado', desafio: '' })),
    ...leer('recuperacion-desafios.jsonl').map((x) => ({ ...CasoDesafio.parse(x), conjunto: 'desafios' })),
  ];

  const pool = new pg.Pool({
    host: '127.0.0.1', port: Number(process.env.STEP_DB_PORT ?? 5433), user: 'postgres', database: process.env.STEP_DB_NAME ?? 'step', max: 4,
    options: '-c default_transaction_read_only=on',
  });
  try {
    const idDe = new Map<string, number>();
    for (const c of casos) for (const e of c.esperados) {
      const r = await pool.query<{ id: string; texto: string }>(
        `select f.id, f.texto from fragmentos f join documentos d on d.id = f.documento_id
         where d.titulo = $1 and d.version = $2 and f.orden = $3 and (d.vigente_hasta is null or d.vigente_hasta >= current_date)`, [e.titulo, e.version, e.orden]);
      const f = r.rows[0];
      if (!f) throw new Error(`${c.id}: no existe el fragmento vigente ${claveFragmento(e)}`);
      if (!f.texto.replace(/\s+/g, ' ').includes(e.cita)) throw new Error(`${c.id}: la cita no está en ${claveFragmento(e)}`);
      idDe.set(claveFragmento(e), Number(f.id));
    }
    log(`${casos.length} consultas; ${idDe.size} fragmentos esperados verificados contra la base`);

    const embeberBase = embebedorOllama();
    const vectores = new Map<string, number[]>();
    for (const c of casos) {
      const v = await embeberBase(c.pregunta);
      if (!v) throw new Error(`${c.id}: Ollama no devolvió embedding`);
      vectores.set(c.pregunta, v);
    }
    const embeber = async (t: string) => vectores.get(t) ?? null;
    // Con reranker `ninguno` recuperadorPostgres llama buscar_hibrido(consulta, vector, k) tal cual: con k = 20 son los 20 candidatos que ve el reranker.
    const rec = recuperadorPostgres(pool, { embeber, reranking: { reranker: rerankerNinguno(), candidatos: CANDIDATOS } });

    const deepseek = clave('DEEPSEEK_API_KEY', 'DEEPSEEK_STEP_KEY');
    if (!deepseek) throw new Error('falta la clave de DeepSeek (se lee en memoria; no se imprime)');
    const listwise = rerankerLlmListwise({ env: { DEEPSEEK_API_KEY: deepseek, DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL }, timeoutMs: 8000 });

    const salida = [];
    for (const c of casos) {
      const fr = await rec.buscar(c.pregunta, CANDIDATOS);
      const candidatos = fr.map((f) => ({ id: f.fragmentoId!, titulo: f.titulo, version: f.version, texto: f.texto, scoreRrf: f.score }));
      salida.push({
        id: c.id, conjunto: c.conjunto, tipo: c.tipo, desafio: c.desafio, pregunta: c.pregunta,
        esperados: c.esperados.map((e) => idDe.get(claveFragmento(e))!), etiquetas: c.esperados.map(claveFragmento),
        candidatos, llm: [] as unknown[],
      });
    }
    for (let rep = 1; rep <= REPETICIONES; rep++) {
      for (const s of salida) {
        // k = número de candidatos: guardo el orden completo y todos los puntajes (el prompt no depende de k); las métricas cortan en 5.
        const r = await listwise.rerank(s.pregunta, s.candidatos, s.candidatos.length);
        s.llm.push({
          repeticion: rep, orden: r.ordenados.map((x) => x.id), puntajes: r.puntajes, latenciaMs: r.latenciaMs, degradado: r.degradado, motivo: r.motivo ?? null,
          tokensEntrada: r.tokensEntrada ?? 0, tokensSalida: r.tokensSalida ?? 0,
          costoUsd: r.tokensEntrada !== undefined ? estimarCostoUsd(r.modelo, r.tokensEntrada, r.tokensSalida ?? 0) : 0, modelo: r.modelo,
        });
      }
      log(`llm-listwise repetición ${rep} lista`);
    }
    const total = Number((await pool.query('select count(*) from fragmentos')).rows[0].count);
    writeFileSync(SALIDA, `${JSON.stringify({ fecha: new Date().toISOString(), candidatos: CANDIDATOS, repeticiones: REPETICIONES, embeddings: 'bge-m3 (Ollama)', corpusFragmentos: total, casos: salida }, null, 2)}\n`);
    log(`guardado ${SALIDA}`);
  } finally {
    await pool.end();
  }
}

main().then(() => process.exit(0), (e) => { console.error(String(e?.message ?? e)); process.exit(1); });
