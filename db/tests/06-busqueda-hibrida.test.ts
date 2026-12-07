import { beforeAll, describe, expect, it } from "vitest";
import { admin, enTx } from "./helpers.js";

// Vectores sintéticos: base canónica e_i (cosine 1 con sí mismo, 0 con los demás).
const vec = (...hot: number[]) => `[${Array.from({ length: 1024 }, (_, i) => (hot.includes(i) ? 1 : 0)).join(",")}]`;
const dia = (d: number) => `current_date + (${d})`;

beforeAll(async () => {
  const a = await admin();
  try {
    await a.query("delete from documentos where origen = 'prueba-hibrida'");
    const mk = async (sha: string, titulo: string, version: string, desde: number, hasta: number | null) =>
      (await a.query(
        `insert into documentos(sha256,titulo,version,vigente_desde,vigente_hasta,origen) values ($1,$2,$3,${dia(desde)},${hasta === null ? "null" : dia(hasta)},'prueba-hibrida') returning id`,
        [sha, titulo, version])).rows[0].id as string;
    const frag = (doc: string, orden: number, texto: string, e: string) =>
      a.query(`insert into fragmentos(documento_id,orden,texto,embedding,embedding_modelo,embedding_dim) values ($1,$2,$3,$4::vector,'bge-m3',1024)`, [doc, orden, texto, e]);
    const vigente = await mk("1".repeat(64), "Reglamento 2026", "v2", -30, null);
    const vencido = await mk("2".repeat(64), "Reglamento 2025", "v1", -400, -3);
    const futuro = await mk("3".repeat(64), "Reglamento 2027", "v3", 5, null);
    await frag(vigente, 1, "El plazo para justificar inasistencias es de 48 horas", vec(0));
    await frag(vigente, 2, "El horario de atención de secretaría es de lunes a viernes", vec(1));
    await frag(vigente, 3, "Las pensiones se pagan los primeros cinco días del mes", vec(2));
    await frag(vencido, 1, "El plazo para justificar inasistencias es de 24 horas", vec(0));
    await frag(futuro, 1, "El plazo para justificar inasistencias será de 72 horas", vec(0));
  } finally { await a.end(); }
});

const buscar = (consulta: string, emb: string | null, k: number) =>
  enTx("step_app", {}, async (c) => (await c.query("select * from buscar_hibrido($1,$2::vector,$3)", [consulta, emb, k])).rows);

describe("9 · búsqueda híbrida (RRF) con vectores sintéticos", () => {
  it("devuelve primero el fragmento que coincide en vector y en texto, con puntaje descendente", async () => {
    const r = await buscar("plazo inasistencias", vec(0), 3);
    expect(r[0].texto).toContain("48 horas");
    const scores = r.map((x) => Number(x.score));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(r.length).toBeLessThanOrEqual(3);
  });
  it("respeta la vigencia: ni el vencido ni el futuro aparecen, aunque coincidan perfecto", async () => {
    const r = await buscar("plazo inasistencias", vec(0), 10);
    const textos = r.map((x) => x.texto).join("|");
    expect(textos).not.toContain("24 horas");
    expect(textos).not.toContain("72 horas");
    expect(r.every((x) => x.version === "v2")).toBe(true);
  });
  it("la cita incluye documento, versión y vigencia (D23)", async () => {
    const [p] = await buscar("plazo inasistencias", vec(0), 1);
    expect(p.titulo).toBe("Reglamento 2026");
    expect(p.version).toBe("v2");
    expect(p.vigente_desde).toBeTruthy();
    expect("vigente_hasta" in p).toBe(true);
    expect(p.documento_id).toBeTruthy();
    expect(p.origen).toBe("prueba-hibrida");
  });
  it("fusiona: un acierto solo por texto y otro solo por vector aparecen juntos", async () => {
    const r = await buscar("pensiones", vec(1), 2); // texto -> pensiones (e2); vector -> horario (e1)
    const textos = r.map((x) => x.texto);
    expect(textos.some((t) => t.includes("pensiones"))).toBe(true);
    expect(textos.some((t) => t.includes("horario"))).toBe(true);
  });
  it("sin embedding busca solo por texto; sin texto busca solo por vector", async () => {
    const t = await buscar("pensiones", null, 3);
    expect(t.map((x) => x.texto)).toEqual([expect.stringContaining("pensiones")]);
    const v = await buscar("", vec(1), 1);
    expect(v[0].texto).toContain("horario");
  });
  it("los índices HNSW (coseno) y GIN existen y la columna tsvector es de español", async () => {
    const a = await admin();
    try {
      const i = await a.query("select indexdef from pg_indexes where tablename='fragmentos'");
      const defs = i.rows.map((x) => x.indexdef as string).join("\n");
      expect(defs).toMatch(/USING hnsw \(embedding vector_cosine_ops\)/);
      expect(defs).toMatch(/USING gin \(texto_tsv\)/);
      const g = await a.query("select pg_get_expr(d.adbin, d.adrelid) e from pg_attrdef d join pg_attribute a on a.attrelid=d.adrelid and a.attnum=d.adnum where a.attrelid='fragmentos'::regclass and a.attname='texto_tsv'");
      expect(g.rows[0].e).toMatch(/spanish/);
    } finally { await a.end(); }
  });
});
