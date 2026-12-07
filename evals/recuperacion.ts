// 018 · R6: evaluación de recuperación con y sin reranking (D42), contra la base `step` ya ingerida y en SOLO LECTURA.
// Corre el mismo recuperadorPostgres del agente con cada reranker, mide hit@1, hit@3, hit@5 y MRR@5, latencia y costo, y deja:
//   - evals/runs/recuperacion-<fecha>.json y
//   - una corrida en MLflow (si hay MLFLOW_TRACKING_URI) con registrar_recuperacion.py.
// Uso:  MLFLOW_TRACKING_URI=http://127.0.0.1:5055 MLFLOW_EXPERIMENT_ID=$(cat infra/mlflow/experiment-id) npx tsx evals/recuperacion.ts [--repeticiones 2] [--sin-mlflow]
// La clave de DeepSeek se lee en memoria (DEEPSEEK_API_KEY o ~/.ssh/DEEPSEEK_STEP_KEY) y nunca se imprime.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { embebedorOllama, recuperadorPostgres, type Embebedor, type InfoReranking } from '../src/modules/agent';
import { rerankerLlmListwise, rerankerNinguno, type Reranker } from '../src/modules/rag';
import { estimarCostoUsd } from '../src/modules/trace';
import { CasoRecuperacion, claveFragmento, metricasRecuperacion, rangoDelEsperado } from './lib/recuperacion';

const RAIZ = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const valor = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const log = (m: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
const K = 5;
const CANDIDATOS = Number(valor('candidatos') ?? 20);
const REPETICIONES = Number(valor('repeticiones') ?? 1);
const pct = (xs: number[], p: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };

function clave(env: string, archivo: string): string | undefined {
  if (process.env[env]) return process.env[env];
  try { return readFileSync(join(homedir(), '.ssh', archivo), 'utf8').trim() || undefined; } catch { return undefined; }
}

/** Cada consulta se embebe una sola vez: así la latencia del reranking no se mezcla con la de Ollama y todas las variantes ven el mismo vector. */
function embebedorConCache(base: Embebedor): Embebedor & { faltantes: number } {
  const cache = new Map<string, number[] | null>();
  const f = (async (t: string) => {
    if (!cache.has(t)) { const v = await base(t); if (!v) f.faltantes++; cache.set(t, v); }
    return cache.get(t)!;
  }) as Embebedor & { faltantes: number };
  f.faltantes = 0;
  return f;
}

interface Corrida { nombre: string; reranker: Reranker; candidatos: number; k: number; repeticion: number }

async function main() {
  const ruta = join(RAIZ, 'evals/datasets/recuperacion-politicas.jsonl');
  const casos = readFileSync(ruta, 'utf8').trim().split('\n').map((l) => CasoRecuperacion.parse(JSON.parse(l)));
  const datasetHash = createHash('sha256').update(readFileSync(ruta)).digest('hex').slice(0, 12);

  // Solo lectura de verdad: toda transacción de esta conexión es READ ONLY (no basta con no escribir).
  const pool = new pg.Pool({
    host: '127.0.0.1', port: Number(process.env.STEP_DB_PORT ?? 5433), user: 'postgres', database: process.env.STEP_DB_NAME ?? 'step', max: 4,
    options: '-c default_transaction_read_only=on',
  });
  try {
    // 1) Las etiquetas se comprueban contra la base: el fragmento esperado existe, está vigente y contiene la cita copiada.
    const idDe = new Map<string, number>();
    for (const c of casos) for (const e of c.esperados) {
      const r = await pool.query<{ id: string; texto: string }>(
        `select f.id, f.texto from fragmentos f join documentos d on d.id = f.documento_id
         where d.titulo = $1 and d.version = $2 and f.orden = $3 and (d.vigente_hasta is null or d.vigente_hasta >= current_date)`, [e.titulo, e.version, e.orden]);
      const f = r.rows[0];
      if (!f) throw new Error(`${c.id}: no existe el fragmento ${claveFragmento(e)}`);
      if (!f.texto.replace(/\s+/g, ' ').includes(e.cita)) throw new Error(`${c.id}: la cita no está en ${claveFragmento(e)}`);
      idDe.set(claveFragmento(e), Number(f.id));
    }
    const total = Number((await pool.query('select count(*) from fragmentos')).rows[0].count);
    log(`${casos.length} consultas; ${idDe.size} fragmentos esperados verificados contra la base (${total} fragmentos en total)`);

    const embeber = embebedorConCache(embebedorOllama());
    for (const c of casos) await embeber(c.pregunta);
    if (embeber.faltantes) throw new Error(`Ollama no devolvió embedding para ${embeber.faltantes} consultas: la búsqueda sería solo por texto y la medición no valdría`);

    const deepseek = clave('DEEPSEEK_API_KEY', 'DEEPSEEK_STEP_KEY');
    if (!deepseek) throw new Error('falta la clave de DeepSeek (se lee en memoria; no se imprime)');
    const listwise = rerankerLlmListwise({ env: { DEEPSEEK_API_KEY: deepseek, DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL }, timeoutMs: Number(valor('timeout') ?? 8000) });

    const corridas: Corrida[] = [
      { nombre: 'ninguno', reranker: rerankerNinguno(), candidatos: K, k: K, repeticion: 1 },
      ...Array.from({ length: REPETICIONES }, (_, i) => ({ nombre: 'llm-listwise', reranker: listwise, candidatos: CANDIDATOS, k: K, repeticion: i + 1 })),
    ];

    const resultados = [];
    // Techo: ¿el esperado está entre los N candidatos que ve el reranker? Si no está, ningún reranker puede subirlo.
    const techo = recuperadorPostgres(pool, { embeber, reranking: { reranker: rerankerNinguno(), candidatos: CANDIDATOS } });
    const rangosCandidatos: (number | null)[] = [];
    for (const c of casos) {
      const fr = await techo.buscar(c.pregunta, CANDIDATOS);
      rangosCandidatos.push(rangoDelEsperado(fr.map((f) => String(f.fragmentoId)), c.esperados.map((e) => String(idDe.get(claveFragmento(e))))));
    }

    for (const corrida of corridas) {
      const rec = recuperadorPostgres(pool, { embeber, reranking: { reranker: corrida.reranker, candidatos: corrida.candidatos, k: corrida.k } });
      const porCaso = [];
      for (const c of casos) {
        let info: InfoReranking | undefined;
        const t0 = Date.now();
        const fr = await rec.buscar(c.pregunta, K, { alReordenar: (x) => { info = x; } });
        const ms = Date.now() - t0;
        const esperados = c.esperados.map((e) => String(idDe.get(claveFragmento(e))));
        const obtenidos = fr.map((f) => String(f.fragmentoId));
        const costo = info?.tokensEntrada !== undefined ? estimarCostoUsd(info.modelo, info.tokensEntrada, info.tokensSalida ?? 0) : 0;
        porCaso.push({
          id: c.id, esperados, obtenidos, rango: rangoDelEsperado(obtenidos, esperados), latenciaMs: ms, latenciaRerankMs: info?.latenciaMs ?? 0,
          degradado: info?.degradado ?? false, motivo: info?.motivo, tokensEntrada: info?.tokensEntrada ?? 0, tokensSalida: info?.tokensSalida ?? 0, costoUsd: costo,
          documentos: fr.map((f) => `${f.titulo} ${f.version}`),
        });
      }
      const m = metricasRecuperacion(porCaso, K);
      // Acierto por documento (no por fragmento): una lectura más laxa, útil para ver si el error es de documento o de sección.
      const docHit1 = Math.round((porCaso.filter((r, i) => r.documentos[0] && casos[i]!.esperados.some((e) => `${e.titulo} ${e.version}` === r.documentos[0])).length / casos.length) * 1000) / 1000;
      const lat = porCaso.map((r) => r.latenciaMs);
      const latR = porCaso.map((r) => r.latenciaRerankMs);
      const costos = porCaso.map((r) => r.costoUsd);
      const agregado = {
        ...m, docHit1,
        latenciaP50Ms: pct(lat, 0.5), latenciaP95Ms: pct(lat, 0.95), rerankP50Ms: pct(latR, 0.5), rerankP95Ms: pct(latR, 0.95),
        degradados: porCaso.filter((r) => r.degradado).length,
        tokensEntrada: porCaso.reduce((a, r) => a + r.tokensEntrada, 0), tokensSalida: porCaso.reduce((a, r) => a + r.tokensSalida, 0),
        costoUsd: costos.every((x) => x !== null) ? Math.round(costos.reduce<number>((a, x) => a + (x ?? 0), 0) * 1e6) / 1e6 : null,
      };
      log(`${corrida.nombre}#${corrida.repeticion}: hit@1 ${m.hit1} · hit@3 ${m.hit3} · hit@5 ${m.hit5} · MRR@5 ${m.mrr} · p50 ${agregado.latenciaP50Ms} ms · degradados ${agregado.degradados}`);
      resultados.push({ corrida: corrida.nombre, repeticion: corrida.repeticion, candidatos: corrida.candidatos, k: corrida.k, modelo: porCaso.length ? (corrida.nombre === 'ninguno' ? 'ninguno' : `deepseek/${process.env.DEEPSEEK_MODEL ?? 'deepseek-flash'}`) : '', agregado, porCaso });
    }

    const fecha = new Date();
    const salida = {
      fecha: fecha.toISOString(),
      parametros: { dataset: 'recuperacion-politicas.jsonl', dataset_hash: datasetHash, consultas: casos.length, k: K, candidatos: CANDIDATOS, repeticiones: REPETICIONES, embeddings: 'bge-m3', corpus_fragmentos: total, base: 'step (solo lectura)' },
      techo: { hitEnCandidatos: Math.round((rangosCandidatos.filter((r) => r !== null).length / casos.length) * 1000) / 1000, rangos: rangosCandidatos },
      resultados,
    };
    mkdirSync(join(RAIZ, 'evals/runs'), { recursive: true });
    const archivo = join(RAIZ, `evals/runs/recuperacion-${fecha.toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`);
    writeFileSync(archivo, `${JSON.stringify(salida, null, 2)}\n`);
    log(`resultado guardado en ${archivo.replace(RAIZ + '/', '')}`);
    console.table(resultados.map((r) => ({
      variante: `${r.corrida}#${r.repeticion}`, 'hit@1': r.agregado.hit1, 'hit@3': r.agregado.hit3, 'hit@5': r.agregado.hit5, 'MRR@5': r.agregado.mrr, 'doc@1': r.agregado.docHit1,
      'p50 ms': r.agregado.latenciaP50Ms, 'p95 ms': r.agregado.latenciaP95Ms, degradados: r.agregado.degradados, 'USD total': r.agregado.costoUsd,
    })));
    log(`techo: el esperado está entre los ${CANDIDATOS} candidatos en ${salida.techo.hitEnCandidatos * 100} % de las consultas`);

    if (process.env.MLFLOW_TRACKING_URI && !flag('sin-mlflow')) {
      const py = join(process.env.MLFLOW_VENV ?? join(homedir(), 'lab/mlflow-smoke/.venv'), 'bin/python');
      const r = execFileSync(py, [join(RAIZ, 'evals/registrar_recuperacion.py'), archivo], { encoding: 'utf8', env: { ...process.env, MLFLOW_DISABLE_AGENT_HINT: '1' } });
      console.log(r.trim());
    } else log('sin MLFLOW_TRACKING_URI: no se registró en MLflow (el JSON queda en evals/runs/)');
  } finally {
    await pool.end();
  }
}

main().then(() => process.exit(0), (e) => { console.error(String(e?.message ?? e)); process.exit(1); });
