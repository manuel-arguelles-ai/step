'use client';
// Formulario de justificación de una falta (R11 y R13). Lo usan el diálogo de una ficha y la lista «Justificar faltas (N)»:
// D31: nada se envía sin el clic del padre; la solicitud nace en revisión y la decide secretaría.
import Link from 'next/link';
import { useId, useState } from 'react';
import { fechaCorta } from './formato';

type Envio = { fase: 'motivo' } | { fase: 'enviando' } | { fase: 'hecha' } | { fase: 'error'; mensaje: string };

function claveNueva() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function FormJustificar({ hijo, fecha, alCancelar, alEnviar }: { hijo: string; fecha: string; alCancelar: () => void; alEnviar?: () => void }) {
  const [envio, setEnvio] = useState<Envio>({ fase: 'motivo' });
  const [motivo, setMotivo] = useState('');
  // Una clave por formulario: un doble clic o un reintento no crean dos solicitudes.
  const [clave] = useState(claveNueva);
  const campo = useId();

  async function enviar() {
    if (envio.fase === 'enviando' || envio.fase === 'hecha') return;
    if (motivo.trim().length < 3) { setEnvio({ fase: 'error', mensaje: 'Escribe el motivo (por ejemplo, «cita médica»).' }); return; }
    setEnvio({ fase: 'enviando' });
    try {
      const r = await fetch('/api/solicitudes/justificacion', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hijo, fecha, motivo: motivo.trim(), confirmado: true, claveIdempotencia: clave }),
      });
      if (r.ok) { setEnvio({ fase: 'hecha' }); alEnviar?.(); return; }
      const j = (await r.json().catch(() => ({}))) as { mensaje?: string };
      setEnvio({ fase: 'error', mensaje: j.mensaje ?? 'No se pudo enviar. Intenta de nuevo.' });
    } catch {
      setEnvio({ fase: 'error', mensaje: 'Sin conexión. Revisa tu internet e intenta de nuevo.' });
    }
  }

  if (envio.fase === 'hecha') {
    return (
      <p role="status" className="rounded-lg bg-ok-suave px-3 py-2 text-sm font-medium text-ok-texto">
        Enviada. Queda <strong>en revisión</strong> hasta que secretaría la revise. <Link href="/solicitudes" className="underline">Ver mis solicitudes</Link>
      </p>
    );
  }
  return (
    <div className="grid gap-2 rounded-xl border-2 border-oro-500/60 p-3">
      <label htmlFor={campo} className="font-semibold">¿Por qué faltó el {fechaCorta(fecha)}?</label>
      <input id={campo} value={motivo} onChange={(e) => { setMotivo(e.target.value); if (envio.fase === 'error') setEnvio({ fase: 'motivo' }); }} maxLength={500} autoComplete="off"
        placeholder="Por ejemplo: cita médica" disabled={envio.fase === 'enviando'}
        className="min-h-11 rounded-lg border border-linea-fuerte bg-superficie px-3 text-base" />
      <p className="text-sm text-tinta-suave">Se envía como solicitud. Secretaría la revisa y decide; hasta entonces queda en revisión.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={enviar} disabled={envio.fase === 'enviando'} aria-busy={envio.fase === 'enviando'}
          className="min-h-11 rounded-xl bg-oro-500 px-4 font-bold text-oro-tinta hover:bg-oro-300 disabled:cursor-wait disabled:opacity-70">
          {envio.fase === 'enviando' ? 'Enviando…' : 'Enviar solicitud a secretaría'}
        </button>
        <button type="button" onClick={alCancelar} disabled={envio.fase === 'enviando'}
          className="min-h-11 rounded-xl px-4 font-semibold text-tinta-suave hover:bg-step-50">No enviar</button>
      </div>
      {envio.fase === 'error' && <p role="alert" className="text-sm text-error-texto">{envio.mensaje}</p>}
    </div>
  );
}
