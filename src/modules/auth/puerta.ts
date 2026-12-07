// Puerta de pruebas (D41).
import { PERSONAS_PRUEBA } from './personas';

type Env = Record<string, string | undefined>;
export type EstadoPuerta = 'cerrada' | 'prohibida' | 'abierta';

/**
 * D41: la puerta existe solo con STEP_TEST_AUTH=1 exacto y fuera de producción. Descarté un modo demo permanente (D08 lo rechazó):
 * prefiero que el valor por defecto sea «no existe» y que encenderla sea un acto explícito en mi máquina.
 */
export function puertaHabilitada(env: Env): boolean {
  return env.STEP_TEST_AUTH === '1' && env.NODE_ENV !== 'production';
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const HOST_LOOPBACK = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;

/**
 * D41: Next no entrega la IP del socket a las rutas (y rellena `x-forwarded-for` con ella solo si el cliente no la trae), así que NINGUNA
 * cabecera prueba que la petición venga de esta máquina: `X-Forwarded-For: 127.0.0.1` la fabrica cualquiera que llegue al puerto.
 * Descarté tomar la primera IP del XFF como prueba de loopback (así se abrió la puerta desde la red en la inspección de QA).
 * La barrera REAL es que Next escuche solo en 127.0.0.1 (`next dev -H 127.0.0.1` en package.json y scripts/dev.sh): de fuera no llega
 * nadie al puerto. Esto es una segunda barrera que cierra los casos evidentes: el host de la petición debe ser loopback y ninguna
 * IP declarada (x-forwarded-for, x-real-ip) ni host reenviado puede ser de otra parte. Que no venga XFF tampoco prueba nada: sigue valiendo que la barrera es el bind.
 */
export function evaluarPuerta(env: Env, h: Headers): EstadoPuerta {
  if (!puertaHabilitada(env)) return 'cerrada';
  if (!HOST_LOOPBACK.test(h.get('host')?.trim() ?? '')) return 'prohibida';
  const reenviado = h.get('x-forwarded-host');
  if (reenviado !== null && !reenviado.split(',').every((x) => HOST_LOOPBACK.test(x.trim()))) return 'prohibida';
  const ips = [...(h.get('x-forwarded-for')?.split(',') ?? []), ...(h.get('x-real-ip') ? [h.get('x-real-ip')!] : [])].map((x) => x.trim());
  return ips.every((ip) => LOOPBACK.has(ip)) ? 'abierta' : 'prohibida';
}

const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** Ruta /api/prueba: lista las personas simuladas. Es la forma verificable de saber si la puerta está abierta. */
export function crearRutaPuerta(env: Env) {
  return {
    GET: async (req: Request) => {
      const estado = evaluarPuerta(env, req.headers);
      if (estado === 'cerrada') return json(404, { error: 'no_encontrado' });
      if (estado === 'prohibida') return json(403, { error: 'solo_desde_esta_maquina' });
      return json(200, { personas: PERSONAS_PRUEBA.map(({ clave, rol, etiqueta, descripcion }) => ({ clave, rol, etiqueta, descripcion })) });
    },
  };
}
