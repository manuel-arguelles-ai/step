import { describe, expect, it } from "vitest";
import { admin, enTx } from "./helpers.js";
import { randomUUID } from "node:crypto";

const fila = (trace = randomUUID()) => [trace, "agente-n1", "google", "ruteo", "ruteo", "abc123", '{"ruta":"notas"}', "modelo-x", "prompts-v1", "jev"];
const INS = `insert into decision_log(trace_id,actor,sesion_tipo,capa,tipo,entrada_hash,decision,modelo_version,prompts_version,modo)
  values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10)`;

describe("3 · decision_log solo de añadir", () => {
  it("step_app puede insertar", async () => {
    // H6: la sesión sale del contexto (app.sesion_tipo), no de lo que la aplicación escriba en la fila
    await enTx("step_app", { sesion_tipo: "google" }, async (c) => { await c.query(INS, fila()); }, { commit: true });
  });
  it("step_app no puede UPDATE, DELETE ni TRUNCATE (permisos)", async () => {
    await enTx("step_app", {}, async (c) => {
      await c.query("savepoint s");
      await expect(c.query("update decision_log set actor='x'")).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("delete from decision_log")).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("truncate decision_log")).rejects.toThrow(/permission denied/);
    });
  });
  it("step_app no puede leer el registro (solo escribe)", async () => {
    await enTx("step_app", {}, async (c) => {
      await expect(c.query("select * from decision_log")).rejects.toThrow(/permission denied/);
    });
  });
  it("step_audit solo puede SELECT", async () => {
    await enTx("step_audit", {}, async (c) => {
      expect(((await c.query("select * from decision_log")).rowCount ?? 0)).toBeGreaterThan(0);
      await c.query("savepoint s");
      await expect(c.query(INS, fila())).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("update decision_log set actor='x'")).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("delete from decision_log")).rejects.toThrow(/permission denied/);
      await c.query("rollback to s");
      await expect(c.query("truncate decision_log")).rejects.toThrow(/permission denied/);
    });
  });
  it("el trigger lo impide incluso a quien sí tiene el permiso (dueño y superusuario)", async () => {
    for (const rol of ["step_owner", "postgres"] as const) {
      const { conectar } = await import("../conexion.js");
      const c = await conectar(rol, "step_test");
      try {
        await expect(c.query("update decision_log set actor='x'")).rejects.toThrow(/solo admite inserciones/);
        await expect(c.query("delete from decision_log")).rejects.toThrow(/solo admite inserciones/);
        await expect(c.query("truncate decision_log")).rejects.toThrow(/solo admite inserciones/);
      } finally { await c.end(); }
    }
  });
  it("rol con GRANT explícito de UPDATE/DELETE/TRUNCATE sigue bloqueado por el trigger", async () => {
    const a = await admin();
    try {
      await a.query("drop role if exists probe_permisivo");
      await a.query("create role probe_permisivo login");
      await a.query("grant connect on database step_test to probe_permisivo");
      await a.query("grant select, update, delete, truncate on decision_log to probe_permisivo");
      const { conectar } = await import("../conexion.js");
      const c = await conectar("probe_permisivo", "step_test");
      try {
        await expect(c.query("update decision_log set actor='x'")).rejects.toThrow(/solo admite inserciones/);
        await expect(c.query("delete from decision_log")).rejects.toThrow(/solo admite inserciones/);
        await expect(c.query("truncate decision_log")).rejects.toThrow(/solo admite inserciones/);
      } finally { await c.end(); }
    } finally {
      await a.query("drop owned by probe_permisivo");
      await a.query("drop role probe_permisivo");
      await a.end();
    }
  });
  it("restricciones de dominio: sesion_tipo, tipo y modo", async () => {
    // el contexto coincide con la fila para llegar al CHECK de dominio (la coincidencia en sí la prueba 08)
    const caso = (ctx: string, f: string[]) => enTx("step_app", { sesion_tipo: ctx }, async (c) => {
      await expect(c.query(INS, [randomUUID(), ...f])).rejects.toThrow(/check constraint/);
    });
    await caso("otro", ["x", "otro", "ruteo", "ruteo", "h", "{}", "m", "p", "jev"]);
    await caso("google", ["x", "google", "ruteo", "cualquiera", "h", "{}", "m", "p", "jev"]);
    await caso("prueba", ["x", "prueba", "ruteo", "modelo", "h", "{}", "m", "p", "otro"]);
  });
});

