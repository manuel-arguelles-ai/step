// Argumentos del script, aparte para poder probarlos. H3: el modo real no se activa solo con una variable de entorno olvidada
// en el shell: exige además --confirmar-envio-real en la línea de comandos.
export interface Argumentos { modo: 'avisos' | 'semanal' | 'todo'; maxEnvios?: number; real: boolean }

export function interpretarArgumentos(args: string[], env: Record<string, string | undefined>): Argumentos {
  const modo = args.find((a) => !a.startsWith('--')) ?? 'todo';
  if (!['avisos', 'semanal', 'todo'].includes(modo)) throw new Error('uso: automatizacion.ts [avisos|semanal|todo] [--max-envios N] [--confirmar-envio-real]');
  const i = args.indexOf('--max-envios');
  const maxEnvios = i >= 0 ? Number(args[i + 1]) : undefined;
  if (maxEnvios !== undefined && !(Number.isInteger(maxEnvios) && maxEnvios >= 0)) throw new Error('--max-envios debe ser un entero >= 0');
  const real = env.STEP_CORREO_MODO === 'real';
  if (real && !args.includes('--confirmar-envio-real')) throw new Error('modo real: agrega --confirmar-envio-real a la línea de comandos (STEP_CORREO_MODO=real no basta)');
  // D40: en real, la secretaría necesita una dirección explícita; en simulación basta una de prueba que nunca se usa.
  if (real && !env.STEP_SECRETARIA_EMAIL && modo !== 'semanal') throw new Error('modo real: falta STEP_SECRETARIA_EMAIL');
  return { modo: modo as Argumentos['modo'], maxEnvios, real };
}
