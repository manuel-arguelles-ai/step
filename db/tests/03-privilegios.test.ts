import { beforeAll, describe, expect, it } from "vitest";
import { admin, enTx, ID, sembrar } from "./helpers.js";

const vec = (n: number) => `[${Array.from({ length: 1024 }, (_, i) => (i === n ? 1 : 0)).join(",")}]`;

describe("4 · separación entre ingesta y aplicación", () => {
  beforeAll(sembrar);

  it("step_ingesta no puede leer solicitudes ni apoderados ni chat", async () => {
    for (const t of ["solicitudes", "apoderados", "conversaciones", "mensajes_chat", "decision_log"]) {
      await enTx("step_ingesta", {}, async (c) => {
        await expect(c.query(`select * from ${t}`)).rejects.toThrow(/permission denied/);
      });
    }
  });
  it("step_ingesta inserta documentos y fragmentos y cierra la vigencia", async () => {
    await enTx("step_ingesta", {}, async (c) => {
      const d = await c.query(
        `insert into documentos(sha256,titulo,version,vigente_desde,origen) values (repeat('a',64),'Reglamento','v1','2026-01-01','prueba') returning id`);
      await c.query(
        `insert into fragmentos(documento_id,orden,texto,embedding,embedding_modelo,embedding_dim) values ($1,1,'texto',$2::vector,'bge-m3',1024)`,
        [d.rows[0].id, vec(0)]);
      // H7: de UPDATE solo le queda documentos.vigente_hasta (las demás columnas y fragmentos, en la prueba 08)
      await c.query("update documentos set vigente_hasta='2026-12-31' where sha256=repeat('a',64)");
      // D38: ingesta no borra; reprocesar es insertar una versión nueva con otro sha256
      await c.query("savepoint s");
      await expect(c.query("delete from fragmentos")).rejects.toThrow(/permission denied/);
    });
  });
  it("el sha256 único evita reprocesar el mismo documento", async () => {
    const a = await admin();
    try {
      await a.query(`delete from documentos where sha256 = repeat('b',64)`);
      await a.query(`insert into documentos(sha256,titulo,version,vigente_desde,origen) values (repeat('b',64),'X','v1','2026-01-01','p')`);
      await expect(a.query(`insert into documentos(sha256,titulo,version,vigente_desde,origen) values (repeat('b',64),'Y','v2','2026-01-01','p')`))
        .rejects.toThrow(/duplicate key/);
      await a.query(`delete from documentos where sha256 = repeat('b',64)`);
    } finally { await a.end(); }
  });
  it("step_app no puede insertar, actualizar ni borrar en fragmentos/documentos, pero sí leer", async () => {
    const a = await admin();
    const d = await a.query(`select id from documentos limit 1`);
    await a.end();
    await enTx("step_app", {}, async (c) => {
      await c.query("savepoint s");
      await expect(c.query(
        `insert into fragmentos(documento_id,orden,texto,embedding,embedding_modelo,embedding_dim) values ($1,99,'x',$2::vector,'bge-m3',1024)`,
        [d.rows[0].id, vec(1)])).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("update fragmentos set texto='x'")).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query(`insert into documentos(sha256,titulo,version,vigente_desde,origen) values (repeat('c',64),'t','v','2026-01-01','o')`))
        .rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      expect(((await c.query("select * from fragmentos")).rowCount ?? 0)).toBeGreaterThan(0);
    });
  });
  it("el rol de la aplicación no es dueño, superusuario ni BYPASSRLS; no es dueño de ninguna tabla", async () => {
    const a = await admin();
    try {
      const r = await a.query(`select rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole from pg_roles where rolname in ('step_app','step_ingesta','step_audit','step_owner')`);
      expect(r.rowCount).toBe(4);
      for (const x of r.rows) {
        expect(x.rolsuper).toBe(false);
        expect(x.rolbypassrls).toBe(false);
        expect(x.rolcreatedb || x.rolcreaterole).toBe(false);
      }
      const dueños = await a.query(`select distinct tableowner from pg_tables where schemaname='public'`);
      expect(dueños.rows.map((x) => x.tableowner)).toEqual(["step_owner"]);
    } finally { await a.end(); }
  });
});
