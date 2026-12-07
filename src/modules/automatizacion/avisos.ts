// Aviso a secretaría (D20, D37): ticket Freshdesk SIMULADO por solicitud, un aviso WhatsApp SIMULADO y un correo real por lote.
import { createHash } from 'node:crypto';
import { idTicketSimulado, type AdaptadorFreshdesk, type AdaptadorWhatsapp } from './adaptadores';
import type { AmbitoEnvio, EnviadorCorreo } from './correo';
import { plantillaAvisoSecretaria } from './plantillas';
import type { Registro } from './registro';
import type { SolicitudPendiente } from './tipos';

export interface FuenteSolicitudes { pendientes(): Promise<SolicitudPendiente[]> }

export interface DepsAvisos {
  fuente: FuenteSolicitudes;
  freshdesk: AdaptadorFreshdesk;
  whatsapp: AdaptadorWhatsapp;
  correo: EnviadorCorreo;
  registro: Registro;
  secretariaEmail: string;
  /** H1: el correo se registra por ámbito; ticket y WhatsApp son siempre simulados y no dependen de él. */
  ambito?: AmbitoEnvio;
}

export interface ResultadoAvisos { nuevas: number; tickets: number; whatsapp: boolean; correo: boolean; correoId?: string; /** H4: canales que fallaron; el resto siguió. */ errores: { canal: 'ticket' | 'whatsapp' | 'correo'; mensaje: string }[] }

const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * R5: cada canal lleva su propia marca por solicitud. Si el correo falla, el reintento repite solo el correo; si una solicitud nueva
 * llega después, se avisa sola. Marco apenas el canal responde bien, no al final de la corrida.
 */
export async function avisarSecretaria(d: DepsAvisos): Promise<ResultadoAvisos> {
  const ambito = d.ambito ?? 'simulado';
  const clave = (canal: 'ticket' | 'whatsapp' | 'correo', id: string) => (canal === 'correo' ? `aviso:${ambito}:correo:${id}` : `aviso:${canal}:${id}`);
  const todas = await d.fuente.pendientes();
  const faltantes = (canal: 'ticket' | 'whatsapp' | 'correo') => todas.filter((p) => !d.registro.ya(clave(canal, p.id)));
  const nuevas = new Set([...faltantes('ticket'), ...faltantes('whatsapp'), ...faltantes('correo')].map((p) => p.id)).size;
  const res: ResultadoAvisos = { nuevas, tickets: 0, whatsapp: false, correo: false, errores: [] };

  // H4: cada canal en su try/catch. Un fallo se registra y NO se marca, así el reintento repite solo lo que falló.
  for (const p of faltantes('ticket')) {
    try {
      await d.freshdesk.crearTicket({
        solicitudId: p.id,
        asunto: `Justificación pendiente: falta del ${p.fecha}`,
        descripcion: `${p.apoderadoNombre} pide justificar la falta del ${p.fecha} de ${p.alumnoNombre ?? `alumno ${p.alumnoRef}`}. Motivo: ${p.motivo}`,
      });
      d.registro.marcar(clave('ticket', p.id));
      res.tickets++;
    } catch (e) { res.errores.push({ canal: 'ticket', mensaje: mensajeDe(e) }); }
  }

  const paraWa = faltantes('whatsapp');
  if (paraWa.length) {
    try {
      await d.whatsapp.avisar({ mensaje: paraWa.length === 1 ? '1 justificación nueva pendiente en STEP.' : `${paraWa.length} justificaciones nuevas pendientes en STEP.` });
      for (const p of paraWa) d.registro.marcar(clave('whatsapp', p.id));
      res.whatsapp = true;
    } catch (e) { res.errores.push({ canal: 'whatsapp', mensaje: mensajeDe(e) }); }
  }

  const paraCorreo = faltantes('correo');
  if (paraCorreo.length) {
    try {
      const c = plantillaAvisoSecretaria({ pendientes: paraCorreo, tickets: paraCorreo.map((p) => ({ solicitudId: p.id, id: idTicketSimulado(p.id) })) });
      const lote = createHash('sha256').update(`${ambito}|${paraCorreo.map((p) => p.id).sort().join('|')}`).digest('hex').slice(0, 32);
      const r = await d.correo.enviar({ para: d.secretariaEmail, ...c, claveIdempotencia: `aviso-${lote}` });
      for (const p of paraCorreo) d.registro.marcar(clave('correo', p.id));
      res.correo = true;
      res.correoId = r.id;
    } catch (e) { res.errores.push({ canal: 'correo', mensaje: mensajeDe(e) }); }
  }
  return res;
}
