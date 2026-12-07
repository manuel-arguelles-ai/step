import pg from "pg";

// Solo nombres de variables; los valores salen del entorno. Los valores por defecto son los del clúster de desarrollo.
export const ROLES = ["step_owner", "step_app", "step_ingesta", "step_audit"] as const;
export type Rol = (typeof ROLES)[number];

export function config(usuario: string, base?: string): pg.ClientConfig {
  return {
    host: process.env.STEP_DB_HOST ?? "127.0.0.1",
    port: Number(process.env.STEP_DB_PORT ?? 5433),
    database: base ?? process.env.STEP_DB_NAME ?? "step",
    user: usuario,
    password: process.env.STEP_DB_PASSWORD, // vacío en desarrollo (trust)
  };
}

export async function conectar(usuario: string, base?: string): Promise<pg.Client> {
  const c = new pg.Client(config(usuario, base));
  await c.connect();
  return c;
}
