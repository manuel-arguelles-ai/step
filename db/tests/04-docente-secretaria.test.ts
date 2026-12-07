import { beforeAll, describe, expect, it } from "vitest";
import { admin, ALU, enTx, ID, sembrar } from "./helpers.js";

const S = {
  soloHijoA1: "51000000-0000-4000-8000-0000000000a1",
  docentesA1: "51000000-0000-4000-8000-0000000000a2",
  docentesA2: "51000000-0000-4000-8000-0000000000a3", // alumno A2 no asignado a doc1
  docentesB1: "51000000-0000-4000-8000-0000000000b1", // alumno de B, asignado a doc2
  borradorA1: "51000000-0000-4000-8000-0000000000a4", // hijo_y_docentes pero aún pendiente
  justA1: "51000000-0000-4000-8000-0000000000a5",
  justB1: "51000000-0000-4000-8000-0000000000b2",
};

beforeAll(async () => {
  await sembrar();
  const a = await admin();
  await a.query(`insert into solicitudes(id,tipo,estado,apoderado_id,alumno_lms_ref,visibilidad,carga) values
    ('${S.soloHijoA1}','mensaje','enviada','${ID.apoA}','${ALU.a1}','solo_hijo','{}'),
    ('${S.docentesA1}','mensaje','enviada','${ID.apoA}','${ALU.a1}','hijo_y_docentes','{}'),
    ('${S.docentesA2}','mensaje','enviada','${ID.apoA}','${ALU.a2}','hijo_y_docentes','{}'),
    ('${S.docentesB1}','feedback','enviada','${ID.apoB}','${ALU.b1}','hijo_y_docentes','{}'),
    ('${S.borradorA1}','mensaje','pendiente','${ID.apoA}','${ALU.a1}','hijo_y_docentes','{}')`);
  await a.query(`insert into solicitudes(id,tipo,estado,apoderado_id,alumno_lms_ref,carga) values
    ('${S.justA1}','justificacion','pendiente','${ID.apoA}','${ALU.a1}','{}'),
    ('${S.justB1}','justificacion','pendiente','${ID.apoB}','${ALU.b1}','{}')`);
  await a.end();
});

describe("5 · docente", () => {
  it("ve solo hijo_y_docentes enviados de sus alumnos asignados", async () => {
    await enTx("step_app", { rol: "docente", docente_id: ID.doc1 }, async (c) => {
      const r = await c.query("select id from solicitudes order by id");
      expect(r.rows.map((x) => x.id)).toEqual([S.docentesA1]);
    });
    await enTx("step_app", { rol: "docente", docente_id: ID.doc2 }, async (c) => {
      const r = await c.query("select id from solicitudes order by id");
      expect(r.rows.map((x) => x.id)).toEqual([S.docentesB1]);
    });
  });
  it("no ve solo_hijo, no asignados, borradores ni justificaciones", async () => {
    await enTx("step_app", { rol: "docente", docente_id: ID.doc1 }, async (c) => {
      const ids = (await c.query("select id from solicitudes")).rows.map((x) => x.id);
      for (const prohibido of [S.soloHijoA1, S.docentesA2, S.docentesB1, S.borradorA1, S.justA1, S.justB1]) expect(ids).not.toContain(prohibido);
      expect((await c.query("select 1 from solicitudes where tipo='justificacion'")).rowCount).toBe(0);
    });
  });
  it("no puede modificar ni borrar solicitudes", async () => {
    await enTx("step_app", { rol: "docente", docente_id: ID.doc1 }, async (c) => {
      expect((await c.query("update solicitudes set estado='enviada' where id=$1", [S.docentesA1])).rowCount).toBe(0);
      await expect(c.query("delete from solicitudes where id=$1", [S.docentesA1])).rejects.toThrow(/permission denied/); // sin DELETE para step_app
    });
  });
  it("el padre al cambiar la visibilidad a solo_hijo le quita el acceso al docente", async () => {
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      expect((await c.query("update solicitudes set visibilidad='solo_hijo' where id=$1", [S.docentesA1])).rowCount).toBe(1);
      await c.query("savepoint s");
    }, { commit: true });
    await enTx("step_app", { rol: "docente", docente_id: ID.doc1 }, async (c) => {
      expect((await c.query("select 1 from solicitudes")).rowCount).toBe(0);
    });
    const a = await admin();
    await a.query("update solicitudes set visibilidad='hijo_y_docentes' where id=$1", [S.docentesA1]);
    await a.end();
  });
});

describe("6 · secretaría", () => {
  it("ve las justificaciones y no los mensajes solo_hijo", async () => {
    await enTx("step_app", { rol: "secretaria" }, async (c) => {
      const r = await c.query("select id, tipo from solicitudes order by id");
      expect(r.rows.map((x) => x.id).sort()).toEqual([S.justA1, S.justB1].sort());
      expect(r.rows.every((x) => x.tipo === "justificacion")).toBe(true);
      expect((await c.query("select 1 from solicitudes where visibilidad='solo_hijo'")).rowCount).toBe(0);
    });
  });
  it("aprueba y rechaza justificaciones", async () => {
    await enTx("step_app", { rol: "secretaria" }, async (c) => {
      // H3: decidida_por y decidida_en los fija el trigger desde el contexto; la secretaría ya no los escribe
      const ap = await c.query("update solicitudes set estado='aprobada' where id=$1 returning estado, decidida_por", [S.justA1]);
      expect(ap.rows[0].estado).toBe("aprobada");
      expect(ap.rows[0].decidida_por).toBe("secretaria");
      const re = await c.query("update solicitudes set estado='rechazada' where id=$1 returning estado", [S.justB1]);
      expect(re.rows[0].estado).toBe("rechazada");
    });
  });
  it("no puede mover una justificación a un estado que no decide, ni tocar mensajes, ni cambiar el dueño", async () => {
    await enTx("step_app", { rol: "secretaria" }, async (c) => {
      await c.query("savepoint s");
      await expect(c.query("update solicitudes set estado='enviada' where id=$1", [S.justA1])).rejects.toThrow(/check constraint|row-level security|secretaría solo decide/);
      await c.query("rollback to s");
      expect((await c.query("update solicitudes set estado='aprobada' where id=$1", [S.soloHijoA1])).rowCount).toBe(0);
      await expect(c.query("update solicitudes set apoderado_id=$1 where id=$2", [ID.apoB, S.justA1])).rejects.toThrow(/permission denied/);
    });
  });
  it("el apoderado no puede aprobar su propia justificación", async () => {
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      const r = await c.query("update solicitudes set estado='aprobada' where id=$1", [S.justA1]);
      expect(r.rowCount).toBe(0);
    });
  });
});
