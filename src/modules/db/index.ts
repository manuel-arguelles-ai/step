// Acceso a la base de step con SQL directo (D05) y el rol step_app (D38).
import pg from 'pg';
import { z } from 'zod';

export type { Pool, PoolClient } from 'pg';

const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export const ContextoDb = z.discriminatedUnion('rol', [
  z.object({ rol: z.literal('apoderado'), apoderadoId: Uuid, sesionTipo: z.enum(['google', 'prueba']) }).strict(),
  z.object({ rol: z.literal('docente'), docenteId: Uuid, sesionTipo: z.enum(['google', 'prueba']) }).strict(),
  z.object({ rol: z.literal('secretaria'), sesionTipo: z.enum(['google', 'prueba']) }).strict(),
]);
export type ContextoDb = z.infer<typeof ContextoDb>;

/**
 * Pool de la aplicación. Toma DATABASE_URL; si no existe, arma la conexión con STEP_DB_HOST, STEP_DB_PORT, STEP_DB_NAME,
 * STEP_DB_APP_USER (por defecto step_app) y STEP_DB_PASSWORD.
 */
export function crearPool(op: { connectionString?: string; config?: pg.PoolConfig } = {}, env: Record<string, string | undefined> = process.env): pg.Pool {
  if (op.config) return new pg.Pool(op.config);
  const connectionString = op.connectionString ?? env.DATABASE_URL;
  if (connectionString) return new pg.Pool({ connectionString, max: 10 });
  return new pg.Pool({
    host: env.STEP_DB_HOST ?? '127.0.0.1',
    port: Number(env.STEP_DB_PORT ?? 5433),
    database: env.STEP_DB_NAME ?? 'step',
    user: env.STEP_DB_APP_USER ?? 'step_app',
    password: env.STEP_DB_PASSWORD,
    max: 10,
  });
}

const rolesVerificados = new WeakSet<pg.Pool>();

export class ErrorRolInseguro extends Error {
  constructor(rol: string) {
    super(`el pool se conecta como «${rol}», que es superusuario o se salta la RLS; la aplicación debe usar step_app`);
    this.name = 'ErrorRolInseguro';
  }
}

/**
 * Ejecuta fn dentro de una transacción con el contexto de la sesión fijado solo para esa transacción.
 * D38: la RLS lee app.rol, app.apoderado_id, app.docente_id y app.sesion_tipo. Los fijo con set_config(..., true), que equivale a
 * SET LOCAL pero parametrizado: nunca concateno valores en SQL. Al soltar la conexión hago RESET ALL para que una conexión
 * reutilizada del pool no herede contexto aunque alguien haya hecho un SET de sesión dentro de fn.
 */
export async function conContexto<T>(pool: pg.Pool, ctx: ContextoDb, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = ContextoDb.parse(ctx);
  const cliente = await pool.connect();
  let romper: Error | undefined;
  try {
    if (!rolesVerificados.has(pool)) {
      // D38: si por error la app se conecta con un rol que se salta la RLS, prefiero fallar a servir filas ajenas.
      const r = await cliente.query<{ rol: string; inseguro: boolean }>(
        'select current_user as rol, (rolsuper or rolbypassrls) as inseguro from pg_roles where rolname = current_user');
      if (r.rows[0]?.inseguro !== false) throw new ErrorRolInseguro(r.rows[0]?.rol ?? 'desconocido');
      rolesVerificados.add(pool);
    }
    await cliente.query('begin');
    try {
      await cliente.query(
        `select set_config('app.rol', $1, true), set_config('app.apoderado_id', $2, true),
                set_config('app.docente_id', $3, true), set_config('app.sesion_tipo', $4, true)`,
        [c.rol, c.rol === 'apoderado' ? c.apoderadoId : '', c.rol === 'docente' ? c.docenteId : '', c.sesionTipo],
      );
      const resultado = await fn(cliente);
      await cliente.query('commit');
      return resultado;
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    }
  } finally {
    try { await cliente.query('reset all'); } catch (e) { romper = e as Error; }
    // Si no pude limpiar la conexión, la destruyo en vez de devolverla al pool.
    cliente.release(romper);
  }
}
