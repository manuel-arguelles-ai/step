import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { conectar } from "../conexion.js";
import { migrar } from "../migrate.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
export const BASE_PRUEBA = "step_test";

// D39: en CI el Postgres llega como contenedor de servicio; con STEP_DB_EXTERNA=1 no intento up.sh, que usa los binarios de Homebrew.
export function levantaClusterLocal(env: NodeJS.ProcessEnv): boolean {
  return env.STEP_DB_EXTERNA !== "1";
}

export default async function () {
  process.env.STEP_DB_NAME = BASE_PRUEBA;
  if (levantaClusterLocal(process.env)) execFileSync(join(AQUI, "../dev/up.sh"), { stdio: "inherit" });
  // Base limpia en cada corrida; la idempotencia se prueba aparte (10).
  const a = await conectar("postgres", "postgres");
  await a.query(`drop database if exists ${BASE_PRUEBA} with (force)`);
  await a.end();
  try { await migrar(BASE_PRUEBA); } catch (e) { console.error("migrar falló en globalSetup:", (e as Error).message); }
}
