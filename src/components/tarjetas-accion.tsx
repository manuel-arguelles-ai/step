'use client';
// Tarjetas de confirmación. D31 y D33: nada se escribe sin el clic del padre; el botón se bloquea mientras envía y la clave de
// idempotencia es fija por tarjeta, así un doble clic o un reintento no crean dos solicitudes.
import Link from 'next/link';
import { useId, useState } from 'react';
import { fechaLarga } from './formato';

type Estado = { fase: 'lista' } | { fase: 'enviando' } | { fase: 'hecha' } | { fase: 'descartada' } | { fase: 'error'; mensaje: string };

function claveNueva() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function enviarJson(url: string, cuerpo: unknown): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });
    if (r.ok) return { ok: true };
    const j = (await r.json().catch(() => ({}))) as { mensaje?: string };
    return { ok: false, mensaje: j.mensaje ?? 'No se pudo enviar. Intenta de nuevo.' };
  } catch {
    return { ok: false, mensaje: 'Sin conexión. Revisa tu internet e intenta de nuevo.' };
  }
}

export function TarjetaPropuesta({ p, traceId }: { p: { hijo: string; fecha: string; motivo: string }; traceId?: string }) {
  const [estado, setEstado] = useState<Estado>({ fase: 'lista' });
  const [clave] = useState(claveNueva);
  const titulo = useId();

  async function confirmar() {
    if (estado.fase === 'enviando' || estado.fase === 'hecha') return;
    setEstado({ fase: 'enviando' });
    const r = await enviarJson('/api/solicitudes/justificacion', { hijo: p.hijo, fecha: p.fecha, motivo: p.motivo, confirmado: true, claveIdempotencia: clave, traceId });
    setEstado(r.ok ? { fase: 'hecha' } : { fase: 'error', mensaje: r.mensaje });
  }

  if (estado.fase === 'descartada') return <p className="mt-2 px-1 text-xs text-tinta-suave">Descartaste esta solicitud. No se envió nada.</p>;
  return (
    <section aria-labelledby={titulo} className="mt-2 rounded-2xl border-2 border-oro-500/60 bg-superficie p-4 shadow-tarjeta">
      <p id={titulo} className="text-xs font-bold uppercase tracking-wider text-oro-texto">Solicitud de justificación · por confirmar</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-tinta-suave">Alumno</dt><dd className="font-semibold">{p.hijo}</dd>
        <dt className="text-tinta-suave">Falta del</dt><dd className="font-semibold first-letter:uppercase">{fechaLarga(p.fecha)}</dd>
        <dt className="text-tinta-suave">Motivo</dt><dd>{p.motivo}</dd>
      </dl>
      {estado.fase === 'hecha' ? (
        <p role="status" className="mt-3 rounded-lg bg-ok-suave px-3 py-2 text-sm font-medium text-ok-texto">
          Enviada. Queda <strong>pendiente</strong> hasta que secretaría la revise. <Link href="/solicitudes" className="underline">Ver mis solicitudes</Link>
        </p>
      ) : (
        <>
          <p className="mt-3 text-xs text-tinta-suave">Secretaría revisa la solicitud y decide; el asistente no la aprueba.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={confirmar} disabled={estado.fase === 'enviando'} aria-busy={estado.fase === 'enviando'}
              className="min-h-11 rounded-xl bg-oro-500 px-4 font-bold text-oro-tinta hover:bg-oro-300 disabled:cursor-wait disabled:opacity-70">
              {estado.fase === 'enviando' ? 'Enviando…' : 'Enviar solicitud a secretaría'}
            </button>
            <button type="button" onClick={() => setEstado({ fase: 'descartada' })} disabled={estado.fase === 'enviando'}
              className="min-h-11 rounded-xl px-4 font-semibold text-tinta-suave hover:bg-step-50">Descartar</button>
          </div>
          {estado.fase === 'error' && <p role="alert" className="mt-2 text-sm text-error-texto">{estado.mensaje}</p>}
        </>
      )}
    </section>
  );
}

export function TarjetaBorrador({ b, traceId }: { b: { hijo: string; texto: string; visibilidad: 'solo_hijo' | 'hijo_y_docentes' }; traceId?: string }) {
  const [texto, setTexto] = useState(b.texto);
  const [visibilidad, setVisibilidad] = useState<'solo_hijo' | 'hijo_y_docentes'>(b.visibilidad ?? 'solo_hijo');
  const [estado, setEstado] = useState<Estado>({ fase: 'lista' });
  const [clave] = useState(claveNueva);
  const id = useId();
  const bloqueada = estado.fase === 'enviando' || estado.fase === 'hecha';

  async function confirmar() {
    if (bloqueada || !texto.trim()) return;
    setEstado({ fase: 'enviando' });
    const r = await enviarJson('/api/mensajes', { hijo: b.hijo, texto: texto.trim(), visibilidad, confirmado: true, claveIdempotencia: clave, traceId });
    setEstado(r.ok ? { fase: 'hecha' } : { fase: 'error', mensaje: r.mensaje });
  }

  if (estado.fase === 'descartada') return <p className="mt-2 px-1 text-xs text-tinta-suave">Descartaste el borrador. No se envió nada.</p>;
  return (
    <section aria-labelledby={`${id}-t`} className="mt-2 rounded-2xl border-2 border-step-700/30 bg-superficie p-4 shadow-tarjeta">
      <p id={`${id}-t`} className="text-xs font-bold uppercase tracking-wider text-step-700">Mensaje para {b.hijo} · borrador</p>
      <label htmlFor={`${id}-x`} className="mt-3 block text-sm font-semibold">Tu mensaje (puedes editarlo)</label>
      <textarea id={`${id}-x`} value={texto} onChange={(e) => setTexto(e.target.value)} disabled={bloqueada} rows={4} maxLength={1000}
        className="mt-1 w-full rounded-xl border border-linea-fuerte bg-papel/50 p-3 text-sm leading-relaxed outline-none focus:border-step-700 disabled:opacity-70" />
      <fieldset className="mt-3" disabled={bloqueada}>
        <legend className="text-sm font-semibold">¿Quién puede leerlo?</legend>
        <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
          {([['solo_hijo', 'Solo mi hijo', 'Nadie más lo ve.'], ['hijo_y_docentes', 'Mi hijo y sus docentes', 'Sus profesores también pueden leerlo.']] as const).map(([v, t, d]) => (
            <label key={v} className={`flex cursor-pointer gap-2 rounded-xl border p-3 text-sm ${visibilidad === v ? 'border-step-700 bg-step-50' : 'border-linea'}`}>
              <input type="radio" name={`${id}-v`} value={v} checked={visibilidad === v} onChange={() => setVisibilidad(v)} className="mt-0.5 accent-[#1b3a6b]" />
              <span><span className="font-semibold">{t}</span><span className="block text-xs text-tinta-suave">{d}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {estado.fase === 'hecha' ? (
        <p role="status" className="mt-3 rounded-lg bg-ok-suave px-3 py-2 text-sm font-medium text-ok-texto">
          Mensaje enviado {visibilidad === 'solo_hijo' ? 'solo a tu hijo' : 'a tu hijo y sus docentes'}.
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={confirmar} disabled={estado.fase === 'enviando' || !texto.trim()} aria-busy={estado.fase === 'enviando'}
            className="min-h-11 rounded-xl bg-step-700 px-4 font-bold text-white hover:bg-step-800 disabled:cursor-wait disabled:opacity-60">
            {estado.fase === 'enviando' ? 'Enviando…' : `Enviar mensaje a ${b.hijo.split(/\s+/)[0]}`}
          </button>
          <button type="button" onClick={() => setEstado({ fase: 'descartada' })} disabled={estado.fase === 'enviando'}
            className="min-h-11 rounded-xl px-4 font-semibold text-tinta-suave hover:bg-step-50">Descartar</button>
        </div>
      )}
      {estado.fase === 'error' && <p role="alert" className="mt-2 text-sm text-error-texto">{estado.mensaje}</p>}
    </section>
  );
}
