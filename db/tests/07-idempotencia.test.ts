import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migrar } from "../migrate.js";
import { admin, sembrar } from "./helpers.js";

const MIGS = join(dirname(fileURLToPath(import.meta.url)), "../migrations");

async function huella() {
  const a = await admin();
  try {
    const q = async (s: string) => (await a.query(s)).rows;
    return {
      tablas: await q("select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace='public'::regnamespace and relkind in ('r','i') order by 1"),
      politicas: await q("select tablename, policyname from pg_policies order by 1,2"),
      triggers: await q("select tgname, tgrelid::regclass::text t from pg_trigger where not tgisinternal order by 1,2"),
      funciones: await q("select proname from pg_proc where pronamespace='public'::regnamespace and prokind='f' and proname not like 'vector%' order by 1"),
      roles: await q("select rolname from pg_roles where rolname like 'step\\_%' order by 1"),
      filas: await q("select (select count(*) from apoderados) a, (select count(*) from solicitudes) s, (select count(*) from schema_migrations) m"),
    };
  } finally { await a.end(); }
}

describe("10 · idempotencia de las migraciones", () => {
  const n = readdirSync(MIGS).filter((f) => f.endsWith(".sql")).length;

  it("hay migraciones numeradas", () => { expect(n).toBeGreaterThanOrEqual(4); });

  it("correr el ejecutor dos veces no falla, no reaplica y no duplica", async () => {
    await sembrar();
    const antes = await huella();
    const r1 = await migrar("step_test");
    const r2 = await migrar("step_test");
    expect(r1.aplicadas).toEqual([]);
    expect(r2.aplicadas).toEqual([]);
    expect(r2.omitidas.length).toBe(n);
    expect(await huella()).toEqual(antes);
  });

  it("re-ejecutar el SQL de todas las migraciones (--repetir) tampoco falla ni duplica ni borra datos", async () => {
    const antes = await huella();
    const r = await migrar("step_test", { repetir: true });
    expect(r.aplicadas.length).toBe(n);
    expect(await huella()).toEqual(antes);
  });
});
