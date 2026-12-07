// Correo con la API HTTP de Resend (fetch, sin SDK: una dependencia menos) y un modo de simulación que es el valor por defecto.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Correo {
  para: string;
  asunto: string;
  html: string;
  texto: string;
  /** Resend la usa como Idempotency-Key: un reintento de la misma clave no duplica el envío. */
  claveIdempotencia?: string;
}

export interface ResultadoCorreo { modo: 'simulado' | 'real'; id: string; archivo?: string }
export interface EnviadorCorreo { enviar(c: Correo): Promise<ResultadoCorreo> }

export interface OpcionesCorreo {
  /** 'real' envía; cualquier otro valor (o ausente) simula. D40: lo seguro es no enviar por accidente. */
  modo?: string;
  apiKey?: string;
  replyTo?: string;
  remitente?: string;
  dirSalida?: string;
  /** Solo pruebas: todo correo va a esta dirección y el asunto se marca. */
  destinoForzado?: string;
  fetch?: typeof fetch;
  ahora?: () => Date;
}

// D40: dominio ya verificado en Resend, sin subdominio ni cambios de DNS. La dirección de coordinación académica es un alias.
export const REMITENTE_POR_DEFECTO = 'Coordinación académica STEP <coordinacion@analizodatos.com>';
const URL_RESEND = 'https://api.resend.com/emails';

/**
 * Ámbito del envío: parte de la clave de idempotencia. Una corrida simulada, una real y una real redirigida a una cuenta de prueba
 * son hechos distintos: si compartieran registro, probar en simulado dejaría sin enviar el correo real (o al revés).
 */
export type AmbitoEnvio = 'simulado' | 'real' | 'real-redirigido';
export function ambitoDeEnvio(op: Pick<OpcionesCorreo, 'modo' | 'destinoForzado'>): AmbitoEnvio {
  if (op.modo !== 'real') return 'simulado';
  return op.destinoForzado ? 'real-redirigido' : 'real';
}

export function crearEnviadorCorreo(op: OpcionesCorreo = {}): EnviadorCorreo {
  const real = op.modo === 'real';
  const ahora = op.ahora ?? (() => new Date());
  const remitente = op.remitente ?? REMITENTE_POR_DEFECTO;
  const f = op.fetch ?? fetch;

  return {
    async enviar(c) {
      const para = op.destinoForzado ?? c.para;
      const asunto = op.destinoForzado ? `[Prueba] ${c.asunto}` : c.asunto;

      if (!real) {
        const dir = op.dirSalida ?? '.automatizacion/salida';
        mkdirSync(dir, { recursive: true });
        // El nombre no lleva el destinatario: solo la hora y un resumen de destino+asunto.
        const base = `${ahora().toISOString().replace(/[:.]/g, '-')}-${createHash('sha256').update(para + asunto).digest('hex').slice(0, 8)}`;
        writeFileSync(join(dir, `${base}.html`), c.html);
        writeFileSync(join(dir, `${base}.txt`), c.texto);
        writeFileSync(join(dir, `${base}.json`), JSON.stringify({ modo: 'simulado', asunto, from: remitente, replyTo: op.replyTo ?? null, claveIdempotencia: c.claveIdempotencia ?? null }, null, 2));
        return { modo: 'simulado', id: `sim-${base}`, archivo: join(dir, `${base}.html`) };
      }

      // Antes de tocar la red: sin clave o sin Reply-To no se envía nada (D40: las respuestas deben llegar a una persona).
      if (!op.apiKey) throw new Error('envío real sin RESEND_API_KEY');
      if (!op.replyTo) throw new Error('envío real sin STEP_REPLY_TO (D40: las respuestas deben llegar a una persona)');
      const headers: Record<string, string> = {
        authorization: `Bearer ${op.apiKey}`, 'content-type': 'application/json', 'user-agent': 'step-automatizacion/1.0',
      };
      if (c.claveIdempotencia) headers['idempotency-key'] = c.claveIdempotencia;
      const res = await f(URL_RESEND, {
        method: 'POST', headers,
        body: JSON.stringify({ from: remitente, to: [para], reply_to: op.replyTo, subject: asunto, html: c.html, text: c.texto }),
      });
      let cuerpo: { id?: string; message?: string } = {};
      try { cuerpo = (await res.json()) as typeof cuerpo; } catch { /* sin cuerpo JSON */ }
      // El mensaje de error nunca incluye la clave ni el destinatario.
      if (!res.ok || !cuerpo.id) throw new Error(`Resend respondió ${res.status}${cuerpo.message ? `: ${cuerpo.message}` : ''}`);
      return { modo: 'real', id: cuerpo.id };
    },
  };
}
