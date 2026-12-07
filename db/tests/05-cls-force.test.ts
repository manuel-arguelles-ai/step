import { describe, expect, it, beforeAll } from "vitest";

import { admin, enTx, sembrar } from "./helpers.js";
import { conectar } from "../conexion.js";

describe("7 · CLS en apoderados", () => {
  beforeAll(sembrar);
  it("step_audit no puede seleccionar email, ni con *", async () => {
    await enTx("step_audit", {}, async (c) => {
      await c.query("savepoint s");
      await expect(c.query("select email from apoderados")).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("select * from apoderados")).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("select nombre from apoderados where email like '%'")).rejects.toThrow(/permission denied/);
    });
  });
  it("step_audit sí lee las columnas no sensibles", async () => {
    await enTx("step_audit", {}, async (c) => {
      const r = await c.query("select id, nombre, lms_apoderado_ref from apoderados");
      expect(r.rowCount).toBe(2);
    });
  });
  it("step_ingesta no ve apoderados", async () => {
    await enTx("step_ingesta", {}, async (c) => {
      await expect(c.query("select nombre from apoderados")).rejects.toThrow(/permission denied/);
    });
  });
});

describe("8 · por qué importa FORCE ROW LEVEL SECURITY", () => {
  it("sin FORCE el dueño se salta la política; con FORCE no", async () => {
    const o = await conectar("step_owner", "step_test");
    try {
      await o.query("drop table if exists prueba_force_no, prueba_force_si");
      for (const t of ["prueba_force_no", "prueba_force_si"]) {
        await o.query(`create table ${t}(id int, dueno text)`);
        await o.query(`insert into ${t} values (1,'a'),(2,'b')`);
        await o.query(`alter table ${t} enable row level security`);
        // política que solo deja pasar a quien declare app.rol = 'x': el dueño no lo declara
        await o.query(`create policy p on ${t} using (current_setting('app.rol', true) = 'x')`);
      }
      await o.query("alter table prueba_force_si force row level security");
      const sin = await o.query("select * from prueba_force_no");
      const con = await o.query("select * from prueba_force_si");
      expect(sin.rowCount).toBe(2); // el dueño se salta la política
      expect(con.rowCount).toBe(0); // FORCE: ni el dueño se la salta
    } finally {
      await o.query("drop table if exists prueba_force_no, prueba_force_si");
      await o.end();
    }
  });
  it("todas las tablas con RLS de step tienen FORCE y la aplicación nunca usa al dueño", async () => {
    const a = await admin();
    try {
      const r = await a.query(`select relname, relrowsecurity, relforcerowsecurity from pg_class
        where relnamespace='public'::regnamespace and relkind='r' and relrowsecurity`);
      expect(r.rowCount).toBe(6);
      expect(r.rows.every((x) => x.relforcerowsecurity)).toBe(true);
    } finally { await a.end(); }
    // el dueño real, sin contexto, tampoco ve filas de solicitudes (FORCE)
    const o = await conectar("step_owner", "step_test");
    try { expect((await o.query("select 1 from apoderados")).rowCount).toBe(0); } finally { await o.end(); }
  });
});
