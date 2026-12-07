// D28 y D42: turnos de traza abiertos por trace_id. El trazador (modules/trace) publica el turno al abrirlo y lo retira al cerrarlo;
// el recuperador cuelga ahí el span del reranking. Lo hice así porque el bucle no pasa el turno a las herramientas y no quiero que
// el recuperador conozca al exportador: solo ve el puerto TurnoTraza.
import type { TurnoTraza } from './tipos';

const abiertos = new Map<string, TurnoTraza>();
const clave = (traceId: string) => traceId.replaceAll('-', '').toLowerCase();

export function publicarTurno(traceId: string, turno: TurnoTraza): void { abiertos.set(clave(traceId), turno); }
export function retirarTurno(traceId: string): void { abiertos.delete(clave(traceId)); }
export function turnoAbierto(traceId: string | undefined): TurnoTraza | undefined { return traceId ? abiertos.get(clave(traceId)) : undefined; }
