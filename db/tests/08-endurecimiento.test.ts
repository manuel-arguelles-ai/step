import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { conectar } from "../conexion.js";
import { admin, ALU, enTx, ID, sembrar } from "./helpers.js";

// Pruebas del endurecimiento (migración 005): cierran los hallazgos H3-H8 de la inspección QA.

/** Ejecuta una sentencia que debe fallar y deja la transacción usable (savepoint). */
async function rechaza(c: pg.Client, sql: string, params: unknown[], re: RegExp) {
  await c.query("savepoint r");
  await expect(c.query(sql, params)).rejects.toThrow(re);
  await c.query("rollback to r");
}

type Tipo = "justificacion" | "mensaje" | "feedback";
/** Siembra una solicitud como superusuario (no está sujeto a RLS ni a la máquina de estados, que solo vigila UPDATE). */
async function solicitud(tipo: Tipo, estado: string, opciones: { apoderado?: string; alumno?: string } = {}) {
  const id = randomUUID();
  const a = await admin();
  try {
    await a.query(
      `insert into solicitudes(id,tipo,estado,visibilidad,apoderado_id,alumno_lms_ref,carga)
       values ($1,$2,$3,$4,$5,$6,'{"motivo":"original"}')`,
      [id, tipo, estado, tipo === "justificacion" ? null : "solo_hijo", opciones.apoderado ?? ID.apoA, opciones.alumno ?? ALU.a1]);
  } finally { await a.end(); }
  return id;
}

beforeAll(sembrar);

const SEC = { rol: "secretaria" };
const APO = { rol: "apoderado", apoderado_id: ID.apoA };

describe("11 · H3 secretaría: máquina de estados de solicitudes", () => {
  it("decide una justificación pendiente y la huella sale del contexto, no del cliente", async () => {
    const id = await solicitud("justificacion", "pendiente");
    await enTx("step_app", SEC, async (c) => {
      const r = await c.query("update solicitudes set estado='aprobada' where id=$1 returning estado, decidida_por, decidida_en", [id]);
      expect(r.rows[0].estado).toBe("aprobada");
      expect(r.rows[0].decidida_por).toBe("secretaria");
      expect(r.rows[0].decidida_en).not.toBeNull();
    });
  });
  it("no puede cambiar una justificación ya decidida (aprobada→rechazada ni rechazada→aprobada)", async () => {
    const ap = await solicitud("justificacion", "aprobada");
    const re = await solicitud("justificacion", "rechazada");
    await enTx("step_app", SEC, async (c) => {
      await rechaza(c, "update solicitudes set estado='rechazada' where id=$1", [ap], /secretaría solo decide/);
      await rechaza(c, "update solicitudes set estado='aprobada' where id=$1", [re], /secretaría solo decide/);
    });
  });
  it("no puede devolver una justificación a pendiente (H5: antes solo lo frenaba el WITH CHECK)", async () => {
    const ap = await solicitud("justificacion", "aprobada");
    const pe = await solicitud("justificacion", "pendiente");
    await enTx("step_app", SEC, async (c) => {
      await rechaza(c, "update solicitudes set estado='pendiente' where id=$1", [ap], /secretaría solo decide|row-level security/);
      await rechaza(c, "update solicitudes set estado='pendiente' where id=$1", [pe], /secretaría solo decide|row-level security/);
    });
  });
  it("no reescribe la carga, ni al decidir ni después de decidida", async () => {
    const pe = await solicitud("justificacion", "pendiente");
    const ap = await solicitud("justificacion", "aprobada");
    await enTx("step_app", SEC, async (c) => {
      await rechaza(c, `update solicitudes set estado='aprobada', carga='{"motivo":"reescrita"}' where id=$1`, [pe], /no edita la carga/);
      await rechaza(c, `update solicitudes set carga='{"motivo":"reescrita"}' where id=$1`, [ap], /secretaría solo decide|no edita la carga/);
    });
  });
  it("no puede falsear decidida_por ni decidida_en (sin permiso sobre esas columnas)", async () => {
    const pe = await solicitud("justificacion", "pendiente");
    await enTx("step_app", SEC, async (c) => {
      await rechaza(c, "update solicitudes set estado='aprobada', decidida_por='director' where id=$1", [pe], /permission denied/);
      await rechaza(c, "update solicitudes set estado='aprobada', decidida_en='2020-01-01' where id=$1", [pe], /permission denied/);
    });
  });
});

describe("12 · H4 apoderado: un mensaje o feedback enviado ya no se reabre ni se edita", () => {
  it.each(["mensaje", "feedback"] as const)("%s: pasa de pendiente a enviada y la huella sale del contexto", async (tipo) => {
    const id = await solicitud(tipo, "pendiente");
    await enTx("step_app", APO, async (c) => {
      const e = await c.query(`update solicitudes set carga='{"motivo":"editada"}' where id=$1 returning carga`, [id]);
      expect(e.rows[0].carga.motivo).toBe("editada"); // un borrador sí se edita
      const r = await c.query("update solicitudes set estado='enviada' where id=$1 returning estado, decidida_por, decidida_en", [id]);
      expect(r.rows[0].estado).toBe("enviada");
      expect(r.rows[0].decidida_por).toBe("apoderado");
      expect(r.rows[0].decidida_en).not.toBeNull();
    });
  });
  it.each(["mensaje", "feedback"] as const)("%s: no vuelve de enviada a pendiente", async (tipo) => {
    const id = await solicitud(tipo, "enviada");
    await enTx("step_app", APO, async (c) => {
      await rechaza(c, "update solicitudes set estado='pendiente' where id=$1", [id], /ya enviado/);
    });
  });
  it.each(["mensaje", "feedback"] as const)("%s: no edita la carga de uno ya enviado", async (tipo) => {
    const id = await solicitud(tipo, "enviada");
    await enTx("step_app", APO, async (c) => {
      await rechaza(c, `update solicitudes set carga='{"motivo":"cambiada"}' where id=$1`, [id], /ya enviado/);
    });
  });
  it("sí puede cambiar la visibilidad de uno ya enviado (D33), y eso no toca la huella", async () => {
    const id = await solicitud("mensaje", "enviada");
    const a = await admin();
    await a.query("update solicitudes set visibilidad='hijo_y_docentes' where id=$1", [id]);
    await a.end();
    await enTx("step_app", APO, async (c) => {
      const r = await c.query("update solicitudes set visibilidad='solo_hijo' where id=$1 returning visibilidad, decidida_por", [id]);
      expect(r.rows[0].visibilidad).toBe("solo_hijo");
      expect(r.rows[0].decidida_por).toBeNull();
    });
  });
  it("no puede escribir decidida_por ni decidida_en", async () => {
    const id = await solicitud("mensaje", "pendiente");
    await enTx("step_app", APO, async (c) => {
      await rechaza(c, "update solicitudes set decidida_por='secretaria' where id=$1", [id], /permission denied/);
      await rechaza(c, "update solicitudes set decidida_en=now() where id=$1", [id], /permission denied/);
    });
  });
});

describe("13 · H5 apoderados: políticas de INSERT y UPDATE", () => {
  it("A no actualiza el nombre de B; sí el suyo", async () => {
    await enTx("step_app", APO, async (c) => {
      expect((await c.query("update apoderados set nombre='Hackeado' where id=$1", [ID.apoB])).rowCount).toBe(0);
      expect((await c.query("update apoderados set nombre='Nombre propio' where id=$1", [ID.apoA])).rowCount).toBe(1);
    });
    const a = await admin();
    try {
      const r = await a.query("select nombre from apoderados where id=$1", [ID.apoB]);
      expect(r.rows[0].nombre).toBe("Apoderado B");
    } finally { await a.end(); }
  });
  it("secretaría y docente no actualizan apoderados", async () => {
    await enTx("step_app", SEC, async (c) => {
      expect((await c.query("update apoderados set nombre='x'")).rowCount).toBe(0);
    });
    await enTx("step_app", { rol: "docente", docente_id: ID.doc1 }, async (c) => {
      expect((await c.query("update apoderados set nombre='x'")).rowCount).toBe(0);
    });
  });
  it("A no inserta un apoderado con id ajeno; sí uno con su propio id", async () => {
    const nuevo = randomUUID();
    await enTx("step_app", APO, async (c) => {
      await rechaza(c,
        "insert into apoderados(id,email,nombre,lms_apoderado_ref) values ($1,'intruso@ejemplo.test','Intruso','LMS-X1')",
        [randomUUID()], /row-level security/);
      await rechaza(c,
        "insert into apoderados(id,email,nombre,lms_apoderado_ref) values ($1,'intruso2@ejemplo.test','Intruso','LMS-X2')",
        [ID.apoB], /row-level security|duplicate key/);
    });
    await enTx("step_app", { rol: "apoderado", apoderado_id: nuevo }, async (c) => {
      const r = await c.query(
        "insert into apoderados(id,email,nombre,lms_apoderado_ref) values ($1,'nuevo@ejemplo.test','Nuevo','LMS-N1') returning id", [nuevo]);
      expect(r.rows[0].id).toBe(nuevo);
    });
  });
  it("secretaría no inserta apoderados", async () => {
    await enTx("step_app", SEC, async (c) => {
      await rechaza(c,
        "insert into apoderados(id,email,nombre,lms_apoderado_ref) values ($1,'s@ejemplo.test','S','LMS-S1')", [randomUUID()], /row-level security/);
    });
  });
});

describe("14 · H6 decision_log: sesion_tipo sale del contexto", () => {
  const INS = `insert into decision_log(trace_id,actor,sesion_tipo,capa,tipo,entrada_hash,decision,modo)
    values ($1,'agente-n1',$2,'ruteo','ruteo','h','{}'::jsonb,'jev')`;
  it("acepta la fila cuando sesion_tipo coincide con app.sesion_tipo", async () => {
    await enTx("step_app", { sesion_tipo: "google" }, async (c) => { await c.query(INS, [randomUUID(), "google"]); });
    await enTx("step_app", { sesion_tipo: "prueba" }, async (c) => { await c.query(INS, [randomUUID(), "prueba"]); });
  });
  it("rechaza una sesion_tipo distinta de la del contexto (forjada)", async () => {
    await enTx("step_app", { sesion_tipo: "prueba" }, async (c) => {
      await rechaza(c, INS, [randomUUID(), "google"], /sesion_tipo/);
    });
  });
  it("rechaza insertar sin contexto de sesión (falla cerrado)", async () => {
    await enTx("step_app", {}, async (c) => {
      await rechaza(c, INS, [randomUUID(), "google"], /sesion_tipo/);
    });
  });
});

describe("15 · H7 step_ingesta: UPDATE mínimo", () => {
  const vec = `[${Array.from({ length: 1024 }, (_, i) => (i === 0 ? 1 : 0)).join(",")}]`;
  it("solo puede actualizar documentos.vigente_hasta (cierra versiones viejas)", async () => {
    await enTx("step_ingesta", {}, async (c) => {
      const d = await c.query(
        `insert into documentos(sha256,titulo,version,vigente_desde,origen) values (repeat('e',64),'Reglamento','v1','2026-01-01','prueba') returning id`);
      const id = d.rows[0].id;
      expect((await c.query("update documentos set vigente_hasta='2026-06-30' where id=$1", [id])).rowCount).toBe(1);
      await rechaza(c, "update documentos set titulo='Otro' where id=$1", [id], /permission denied/);
      await rechaza(c, "update documentos set sha256=repeat('f',64) where id=$1", [id], /permission denied/);
      await rechaza(c, "update documentos set vigente_desde='2025-01-01' where id=$1", [id], /permission denied/);
      await rechaza(c, "update documentos set version='v9' where id=$1", [id], /permission denied/);
    });
  });
  it("no puede actualizar nada de fragmentos (un fragmento se inserta, no se reescribe)", async () => {
    await enTx("step_ingesta", {}, async (c) => {
      const d = await c.query(
        `insert into documentos(sha256,titulo,version,vigente_desde,origen) values (repeat('d',64),'Reglamento','v1','2026-01-01','prueba') returning id`);
      await c.query(
        `insert into fragmentos(documento_id,orden,texto,embedding,embedding_modelo,embedding_dim) values ($1,1,'texto',$2::vector,'bge-m3',1024)`,
        [d.rows[0].id, vec]);
      await rechaza(c, "update fragmentos set texto='manipulado'", [], /permission denied/);
      await rechaza(c, "update fragmentos set embedding=$1::vector", [vec], /permission denied/);
      await rechaza(c, "update fragmentos set documento_id=documento_id", [], /permission denied/);
    });
  });
});

describe("16 · H8 CONNECT de PUBLIC sobre la base de la aplicación", () => {
  it("un rol sin GRANT explícito no puede conectarse a step_test", async () => {
    const a = await admin();
    try {
      await a.query("drop role if exists probe_sin_connect");
      await a.query("create role probe_sin_connect login");
      const c = await conectar("probe_sin_connect", "step_test");
      await c.end().catch(() => {});
      throw new Error("se conectó: PUBLIC todavía tiene CONNECT");
    } catch (e) {
      expect((e as Error).message).toMatch(/permission denied for database/);
    } finally {
      await a.query("drop role if exists probe_sin_connect");
      await a.end();
    }
  });
});
