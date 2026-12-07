import Link from 'next/link';
import { redirect } from 'next/navigation';
import { sesionStep } from '@/auth';
import { Encabezado, PieDemo } from '@/components/encabezado';
import { fechaHora, fechaLarga, mayuscula } from '@/components/formato';
import { InsigniaEstado } from '@/components/insignia-estado';
import { contextoDesdeSesion, serviciosDesdeEntorno, solicitudesDeApoderado } from '@/modules/portal';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mis solicitudes' };

export default async function MisSolicitudes() {
  const sesion = await sesionStep();
  if (!sesion) redirect('/entrar');
  if (sesion.rol !== 'apoderado') redirect('/secretaria');
  const deps = serviciosDesdeEntorno();
  const solicitudes = await solicitudesDeApoderado(await contextoDesdeSesion(sesion, deps), deps);

  return (
    <>
      <Encabezado sesion={sesion} activo="solicitudes" />
      <main id="contenido" className="mx-auto grid max-w-3xl gap-5 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <h1 className="text-2xl font-extrabold text-step-800">Mis solicitudes</h1>
          <p className="mt-1 text-tinta-suave">Justificaciones que enviaste a secretaría y mensajes a tus hijos, con su estado.</p>
        </div>
        {solicitudes.length === 0 ? (
          <section className="rounded-tarjeta border border-dashed border-linea-fuerte/50 bg-superficie p-8 text-center">
            <h2 className="font-bold text-step-800">Todavía no tienes solicitudes</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-tinta-suave">Cuando justifiques una falta o le escribas a tu hijo desde el asistente, aparecerá aquí.</p>
            <Link href="/chat" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-step-700 px-4 font-semibold text-white hover:bg-step-800">Ir al asistente</Link>
          </section>
        ) : (
          <ul className="grid gap-3" aria-label="Solicitudes">
            {solicitudes.map((s) => (
              <li key={s.id} className="rounded-tarjeta border border-linea bg-superficie p-4 shadow-tarjeta">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-tinta-suave">{s.tipo === 'justificacion' ? 'Justificación de falta' : 'Mensaje al hijo'}</p>
                    <p className="mt-0.5 font-semibold text-step-800">{s.hijo}</p>
                  </div>
                  <InsigniaEstado estado={s.estado} />
                </div>
                {s.tipo === 'justificacion' ? (
                  <p className="mt-2 text-sm">{s.fecha ? mayuscula(fechaLarga(s.fecha)) : ''} · {s.motivo}</p>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap text-sm">«{s.texto}» <span className="text-tinta-suave">· {s.visibilidad === 'hijo_y_docentes' ? 'lo ven tu hijo y sus docentes' : 'solo lo ve tu hijo'}</span></p>
                )}
                {s.comentario && <p className="mt-2 rounded-lg bg-step-50 px-3 py-2 text-sm"><span className="font-semibold">Secretaría:</span> {s.comentario}</p>}
                {s.origen === 'lms' && <p className="mt-2 text-sm text-tinta-suave">Registrada en secretaría: la está revisando. No hace falta enviarla otra vez.</p>}
                <p className="mt-2 text-xs text-tinta-suave">
                  {s.origen === 'lms' ? 'Registrada' : 'Enviada'} el {fechaHora(s.creadaEn)}{s.decididaEn && s.tipo === 'justificacion' ? ` · resuelta el ${fechaHora(s.decididaEn)}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </main>
      <PieDemo />
    </>
  );
}
