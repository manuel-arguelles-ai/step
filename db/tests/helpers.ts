import type pg from "pg";
import { conectar, type Rol } from "../conexion.js";

export const BASE = "step_test";
export const admin = () => conectar("postgres", BASE); // superusuario: solo para sembrar y comprobar, nunca para probar políticas

export const ID = {
  apoA: "aaaaaaaa-0000-4000-8000-00000000000a",
  apoB: "bbbbbbbb-0000-4000-8000-00000000000b",
  doc1: "d0000001-0000-4000-8000-000000000001", // asignado a alumnoA1
  doc2: "d0000002-0000-4000-8000-000000000002", // asignado a alumnoB1
};
export const ALU = { a1: "LMS-AL-001", a2: "LMS-AL-002", b1: "LMS-AL-101" };

export interface Contexto { rol?: string; apoderado_id?: string; docente_id?: string; sesion_tipo?: string }

/** Conecta como el rol real, abre transacción y fija el contexto con SET LOCAL (D38). */
export async function enTx<T>(rol: Rol, ctx: Contexto, fn: (c: pg.Client) => Promise<T>, { commit = false } = {}): Promise<T> {
  const c = await conectar(rol, BASE);
  try {
    await c.query("begin");
    for (const [k, v] of Object.entries(ctx)) {
      if (!/^[A-Za-z0-9_-]+$/.test(v as string)) throw new Error("valor de contexto inválido");
      await c.query(`set local app.${k} = '${v}'`);
    }
    const r = await fn(c);
    await c.query(commit ? "commit" : "rollback");
    return r;
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; }
  finally { await c.end(); }
}

/** Siembra determinista y repetible (como superusuario, que no está sujeto a RLS). decision_log nunca se limpia. */
export async function sembrar() {
  const a = await admin();
  try {
    await a.query("truncate mensajes_chat, conversaciones, solicitudes, docente_alumno, apoderado_alumno, apoderados restart identity cascade");
    await a.query(`insert into apoderados(id,email,nombre,lms_apoderado_ref) values
      ('${ID.apoA}','a@ejemplo.test','Apoderado A','LMS-AP-A'),('${ID.apoB}','b@ejemplo.test','Apoderado B','LMS-AP-B')`);
    await a.query(`insert into apoderado_alumno(apoderado_id,alumno_lms_ref,parentesco) values
      ('${ID.apoA}','${ALU.a1}','madre'),('${ID.apoA}','${ALU.a2}','madre'),('${ID.apoB}','${ALU.b1}','padre')`);
    await a.query(`insert into docente_alumno(docente_id,alumno_lms_ref) values ('${ID.doc1}','${ALU.a1}'),('${ID.doc2}','${ALU.b1}')`);
  } finally { await a.end(); }
}
