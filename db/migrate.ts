// D05: ejecutor propio y pequeño de migraciones SQL versionadas; sin ORM ni Prisma Migrate.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { conectar } from "./conexion.js";

const AQUI = dirname(fileURLToPath(import.meta.url));

export interface Resultado { aplicadas: string[]; omitidas: string[] }

export async function migrar(base = process.env.STEP_DB_NAME ?? "step", opciones: { repetir?: boolean } = {}): Promise<Resultado> {
  const admin = process.env.STEP_DB_ADMIN_USER ?? "postgres";

  // 1) Como superusuario: roles (cluster), base de datos y extensión. Todo idempotente.
  const sa = await conectar(admin, "postgres");
  try {
    await sa.query(readFileSync(join(AQUI, "roles.sql"), "utf8"));
    const existe = await sa.query("select 1 from pg_database where datname = $1", [base]);
    if (existe.rowCount === 0) {
      // D38: la base pertenece a step_owner, que solo se usa para migrar.
      await sa.query(`create database ${ident(base)} owner step_owner`);
    }
  } finally { await sa.end(); }
  const sb = await conectar(admin, base);
  try {
    await sb.query("create extension if not exists vector");
    await sb.query("create extension if not exists pgcrypto");
  } finally { await sb.end(); }

  // 2) Como step_owner: migraciones numeradas, solo de añadir.
  const c = await conectar("step_owner", base);
  const res: Resultado = { aplicadas: [], omitidas: [] };
  try {
    await c.query(`create table if not exists schema_migrations (
      nombre text primary key, checksum text not null, aplicada_en timestamptz not null default now())`);
    const archivos = readdirSync(join(AQUI, "migrations")).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
    for (const f of archivos) {
      const sql = readFileSync(join(AQUI, "migrations", f), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const previa = await c.query("select checksum from schema_migrations where nombre = $1", [f]);
      if (previa.rowCount && !opciones.repetir) {
        if (previa.rows[0].checksum !== checksum) throw new Error(`la migración ${f} cambió después de aplicarse; las migraciones son solo de añadir`);
        res.omitidas.push(f);
        continue;
      }
      await c.query("begin");
      try {
        await c.query(sql);
        await c.query("insert into schema_migrations(nombre, checksum) values ($1,$2) on conflict (nombre) do update set checksum = excluded.checksum", [f, checksum]);
        await c.query("commit");
      } catch (e) { await c.query("rollback"); throw new Error(`falló ${f}: ${(e as Error).message}`); }
      res.aplicadas.push(f);
    }
  } finally { await c.end(); }
  return res;
}

function ident(s: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error("nombre de base inválido");
  return `"${s}"`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  migrar(undefined, { repetir: process.argv.includes("--repetir") })
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
