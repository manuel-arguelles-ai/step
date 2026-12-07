'use client';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { PendienteSecretaria } from '@/modules/portal';
import { fechaHora, fechaLarga } from './formato';
import { InsigniaEstado } from './insignia-estado';

function Pendiente({ p, alDecidir }: { p: PendienteSecretaria; alDecidir: () => void }) {
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState<'aprobada' | 'rechazada' | null>(null);
  const [error, setError] = useState('');
  const id = useId();

  async function decidir(decision: 'aprobada' | 'rechazada') {
    if (enviando) return;
    if (comentario.trim().length < 3) { setError('Escribe un comentario para el apoderado (mínimo 3 caracteres).'); return; }
    setEnviando(decision); setError('');
    try {
      const r = await fetch(`/api/secretaria/justificaciones/${p.id}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ decision, comentario: comentario.trim() }),
      });
      if (!r.ok) { setError(((await r.json().catch(() => ({}))) as { mensaje?: string }).mensaje ?? 'No se pudo guardar la decisión.'); setEnviando(null); return; }
      alDecidir();
    } catch { setError('Sin conexión. Intenta de nuevo.'); setEnviando(null); }
  }

  return (
    <li className="rounded-tarjeta border border-linea bg-superficie p-4 shadow-tarjeta sm:p-5" aria-labelledby={`${id}-a`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p id={`${id}-a`} className="font-bold text-step-800">{p.alumno}{p.seccion ? <span className="font-medium text-tinta-suave"> · Sección {p.seccion}</span> : null}</p>
          <p className="text-sm text-tinta-suave">Pide: {p.apoderado} · {fechaHora(p.creadaEn)}</p>
        </div>
        <InsigniaEstado estado="pendiente" />
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-tinta-suave">Falta del</dt><dd className="font-semibold first-letter:uppercase">{fechaLarga(p.fecha)}</dd>
        <dt className="text-tinta-suave">Motivo</dt><dd>{p.motivo}</dd>
      </dl>
      <label htmlFor={`${id}-c`} className="mt-3 block text-sm font-semibold">Comentario para el apoderado</label>
      <textarea id={`${id}-c`} value={comentario} onChange={(e) => setComentario(e.target.value)} rows={2} maxLength={500} disabled={!!enviando}
        placeholder="Por ejemplo: constancia recibida, falta justificada." className="mt-1 w-full rounded-xl border border-linea-fuerte p-2.5 text-sm outline-none focus:border-step-700" />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => decidir('aprobada')} disabled={!!enviando}
          className="min-h-11 rounded-xl bg-ok px-4 font-bold text-white hover:bg-ok-texto disabled:opacity-60">{enviando === 'aprobada' ? 'Guardando…' : 'Aprobar'}</button>
        <button type="button" onClick={() => decidir('rechazada')} disabled={!!enviando}
          className="min-h-11 rounded-xl border-2 border-error px-4 font-bold text-error-texto hover:bg-error-suave disabled:opacity-60">{enviando === 'rechazada' ? 'Guardando…' : 'Rechazar'}</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-error-texto">{error}</p>}
    </li>
  );
}

export function PanelSecretaria({ pendientes, recientes }: { pendientes: PendienteSecretaria[]; recientes: PendienteSecretaria[] }) {
  const router = useRouter();
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <section aria-label="Pendientes">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-tinta-suave">Pendientes ({pendientes.length})</h2>
        {pendientes.length === 0 ? (
          <p className="rounded-tarjeta border border-dashed border-linea-fuerte/50 bg-superficie p-8 text-center text-tinta-suave">No hay justificaciones por revisar. Buen trabajo.</p>
        ) : (
          <ul className="grid gap-4">{pendientes.map((p) => <Pendiente key={p.id} p={p} alDecidir={() => router.refresh()} />)}</ul>
        )}
      </section>
      <section aria-label="Decididas recientemente">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-tinta-suave">Decididas recientemente</h2>
        {recientes.length === 0 ? <p className="text-sm text-tinta-suave">Aún no hay decisiones.</p> : (
          <ul className="grid gap-2">
            {recientes.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-linea bg-superficie px-3 py-2 text-sm">
                <span className="min-w-0 truncate">{r.alumno}<span className="block text-xs text-tinta-suave">{fechaLarga(r.fecha)}</span></span>
                <InsigniaEstado estado={r.estado} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
