// D37: Freshdesk y WhatsApp son canales reales de la institución a los que no tengo acceso. Estos adaptadores son SIMULADOS y lo dicen
// en cada registro y en cada texto, para no aparentar una integración que no existe. Escriben a un JSONL local ignorado por git.
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const MARCA_SIMULADO = 'SIMULADO';

const corto = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8).toUpperCase();
export const idTicketSimulado = (solicitudId: string) => `SIM-FD-${corto(solicitudId)}`;

function anexar(archivo: string, registro: Record<string, unknown>) {
  mkdirSync(dirname(archivo), { recursive: true });
  appendFileSync(archivo, `${JSON.stringify(registro)}\n`);
}

export interface TicketPedido { solicitudId: string; asunto: string; descripcion: string }
export interface TicketCreado { id: string; marca: typeof MARCA_SIMULADO }
export interface AdaptadorFreshdesk { crearTicket(t: TicketPedido): Promise<TicketCreado> }

export function crearFreshdeskSimulado(op: { archivo: string; ahora?: () => Date }): AdaptadorFreshdesk {
  const ahora = op.ahora ?? (() => new Date());
  return {
    async crearTicket(t) {
      // Mismo id para la misma solicitud: el ticket real de Freshdesk tampoco cambiaría de número en un reintento.
      const id = idTicketSimulado(t.solicitudId);
      anexar(op.archivo, {
        canal: 'freshdesk', marca: MARCA_SIMULADO, id, solicitudId: t.solicitudId,
        asunto: `[${MARCA_SIMULADO}] ${t.asunto}`, descripcion: `[${MARCA_SIMULADO}] ${t.descripcion}`, creadoEn: ahora().toISOString(),
      });
      return { id, marca: MARCA_SIMULADO };
    },
  };
}

export interface AdaptadorWhatsapp { avisar(a: { mensaje: string }): Promise<{ id: string; marca: typeof MARCA_SIMULADO }> }

export function crearWhatsappSimulado(op: { archivo: string; ahora?: () => Date }): AdaptadorWhatsapp {
  const ahora = op.ahora ?? (() => new Date());
  return {
    async avisar({ mensaje }) {
      const en = ahora().toISOString();
      const id = `SIM-WA-${corto(`${en}${mensaje}`)}`;
      anexar(op.archivo, { canal: 'whatsapp', marca: MARCA_SIMULADO, id, mensaje: `[${MARCA_SIMULADO}] ${mensaje}`, creadoEn: en });
      return { id, marca: MARCA_SIMULADO };
    },
  };
}
