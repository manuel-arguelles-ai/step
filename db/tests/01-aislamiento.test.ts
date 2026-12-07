import { beforeAll, describe, expect, it } from "vitest";
import { admin, ALU, enTx, ID, sembrar } from "./helpers.js";

const TABLAS_RLS = ["apoderados", "apoderado_alumno", "docente_alumno", "solicitudes", "conversaciones", "mensajes_chat"];

describe("1 · aislamiento entre apoderados", () => {
  beforeAll(sembrar);

  it("A crea una solicitud y B no la ve", async () => {
    const id = "51000000-0000-4000-8000-000000000001";
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      await c.query(
        `insert into solicitudes(id,tipo,apoderado_id,alumno_lms_ref,carga) values ($1,'justificacion',$2,$3,'{"motivo":"cita médica"}')`,
        [id, ID.apoA, ALU.a1]);
      const propia = await c.query("select id from solicitudes");
      expect(propia.rows.map((r) => r.id)).toEqual([id]);
    }, { commit: true });
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoB }, async (c) => {
      const r = await c.query("select id from solicitudes");
      expect(r.rowCount).toBe(0);
    });
  });

  it("A no puede insertar con el id de B (WITH CHECK)", async () => {
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      await expect(c.query(
        `insert into solicitudes(tipo,apoderado_id,alumno_lms_ref,carga) values ('justificacion',$1,$2,'{}')`,
        [ID.apoB, ALU.b1])).rejects.toThrow(/row-level security/);
    });
  });

  it("A no puede crear una solicitud para un alumno que no es suyo", async () => {
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      await expect(c.query(
        `insert into solicitudes(tipo,apoderado_id,alumno_lms_ref,carga) values ('justificacion',$1,$2,'{}')`,
        [ID.apoA, ALU.b1])).rejects.toThrow(/row-level security/);
    });
  });

  it("A no puede crear una justificación ya aprobada", async () => {
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      await expect(c.query(
        `insert into solicitudes(tipo,estado,apoderado_id,alumno_lms_ref,carga) values ('justificacion','aprobada',$1,$2,'{}')`,
        [ID.apoA, ALU.a1])).rejects.toThrow(/row-level security/);
    });
  });

  it("chat: A ve solo su conversación y B no puede escribir en ella", async () => {
    const conv = "c0000000-0000-4000-8000-000000000001";
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      await c.query("insert into conversaciones(id,apoderado_id,titulo) values ($1,$2,'notas')", [conv, ID.apoA]);
      await c.query("insert into mensajes_chat(conversacion_id,rol_chat,contenido) values ($1,'usuario','hola')", [conv]);
      expect((await c.query("select 1 from mensajes_chat")).rowCount).toBe(1);
    }, { commit: true });
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoB }, async (c) => {
      expect((await c.query("select 1 from mensajes_chat")).rowCount).toBe(0);
      expect((await c.query("select 1 from conversaciones")).rowCount).toBe(0);
      await expect(c.query("insert into mensajes_chat(conversacion_id,rol_chat,contenido) values ($1,'usuario','intruso')", [conv]))
        .rejects.toThrow(/row-level security/);
    });
  });
});

describe("2 · sin contexto, step_app ve cero filas (falla cerrado)", () => {
  beforeAll(async () => {
    await sembrar();
    const a = await admin();
    await a.query(`insert into solicitudes(tipo,apoderado_id,alumno_lms_ref,visibilidad,estado,carga) values
      ('mensaje','${ID.apoA}','${ALU.a1}','hijo_y_docentes','enviada','{}'),('justificacion','${ID.apoA}','${ALU.a1}',null,'pendiente','{}')`);
    const cv = await a.query(`insert into conversaciones(apoderado_id) values ('${ID.apoA}') returning id`);
    await a.query("insert into mensajes_chat(conversacion_id,rol_chat,contenido) values ($1,'usuario','hola')", [cv.rows[0].id]);
    await a.end();
  });

  it.each(TABLAS_RLS)("tabla %s: 0 filas sin contexto, y hay filas reales", async (t) => {
    const a = await admin();
    const real = await a.query(`select count(*)::int n from ${t}`);
    await a.end();
    expect(real.rows[0].n).toBeGreaterThan(0);
    await enTx("step_app", {}, async (c) => {
      expect((await c.query(`select 1 from ${t}`)).rowCount).toBe(0);
    });
  });

  it("contexto con rol desconocido o vacío tampoco ve nada", async () => {
    await enTx("step_app", { rol: "otro" }, async (c) => {
      expect((await c.query("select 1 from solicitudes")).rowCount).toBe(0);
    });
    await enTx("step_app", { rol: "apoderado", apoderado_id: "00000000-0000-4000-8000-000000000000" }, async (c) => {
      expect((await c.query("select 1 from solicitudes")).rowCount).toBe(0);
    });
  });

  it("el contexto no persiste fuera de la transacción (SET LOCAL)", async () => {
    await enTx("step_app", { rol: "apoderado", apoderado_id: ID.apoA }, async (c) => {
      expect((await c.query("select 1 from solicitudes")).rowCount).toBeGreaterThan(0);
      await c.query("commit"); await c.query("begin");
      expect((await c.query("select 1 from solicitudes")).rowCount).toBe(0);
    });
  });
});
