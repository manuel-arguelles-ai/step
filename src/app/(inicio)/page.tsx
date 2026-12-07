import Link from 'next/link';
import { redirect } from 'next/navigation';
import { sesionStep } from '@/auth';
import { Encabezado, PieDemo } from '@/components/encabezado';
import { fechaLarga } from '@/components/formato';
import { LeyendaLibreta } from '@/components/leyenda-libreta';
import { JustificarFaltas } from '@/components/justificar-faltas';
import { LibretaHijo } from '@/components/libreta';
import { hoyEnLima } from '@/modules/agent';
import { fraseSimple, libretaDeHijos, serviciosDesdeEntorno } from '@/modules/portal';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Inicio' };

const clave = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Spec 015: la libreta es la protagonista del inicio. Arriba, solo lo urgente («Atender ahora»); en el celular, un hijo a la vez.
export default async function Inicio({ searchParams }: { searchParams: Promise<{ hijo?: string }> }) {
  const sesion = await sesionStep();
  if (!sesion) redirect('/entrar');
  if (sesion.rol === 'secretaria') redirect('/secretaria');
  const hoy = hoyEnLima();
  const hijos = await libretaDeHijos(sesion, serviciosDesdeEntorno(), hoy);
  const nombre = sesion.nombre.split(/\s+/)[0];
  const pedido = (await searchParams).hijo;
  // D32: el hijo elegido solo cambia qué tarjeta se ve en el celular; los datos de cada uno ya los resolvió el servidor desde la sesión.
  const elegido = Math.max(0, hijos.findIndex((h) => clave(h.nombreCorto) === clave(pedido ?? '')));

  return (
    <>
      <Encabezado sesion={sesion} activo="inicio" />
      <main id="contenido" className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-5 px-4 py-6 sm:px-6 sm:py-8">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-tinta-suave first-letter:uppercase">{fechaLarga(hoy)}</p>
            <h1 className="mt-1 text-2xl font-extrabold text-step-800 sm:text-3xl">Hola, {nombre}</h1>
          </div>
          <Link href="/chat" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-oro-500 px-5 font-bold text-oro-tinta shadow-tarjeta hover:bg-oro-300 sm:w-auto">
            Hablar con el asistente
          </Link>
        </section>

        {hijos.length === 0 ? (
          <section className="rounded-tarjeta border border-dashed border-linea-fuerte/50 bg-superficie p-8 text-center">
            <h2 className="text-lg font-bold text-step-800">Aún no vemos hijos vinculados a tu cuenta</h2>
            <p className="mx-auto mt-2 max-w-md text-tinta-suave">Secretaría registra el vínculo entre apoderado y alumno. Si crees que falta alguno, escríbeles y lo revisan.</p>
          </section>
        ) : (
          <>
            <section aria-labelledby="atender" className="rounded-tarjeta border border-oro-500/50 bg-oro-100/70 px-4 py-3 sm:px-5">
              <h2 id="atender" className="text-base font-bold text-oro-texto">Atender ahora</h2>
              <ul className="mt-1 grid gap-1">
                {hijos.map((h) => (
                  // R13: una frase simple por hijo y la lista de faltas con un botón por falta (antes, un enlace solo para la última).
                  <li key={h.nombre} className="flex flex-wrap items-center gap-x-3 text-base text-tinta">
                    <span>{h.libreta ? fraseSimple(h.nombreCorto, h.libreta) : `${h.nombreCorto}: sin datos por ahora`}</span>
                    {h.libreta && <JustificarFaltas hijo={h.nombre} nombreCorto={h.nombreCorto} faltas={h.libreta.faltasDetalle} />}
                  </li>
                ))}
              </ul>
            </section>

            {hijos.length > 1 && (
              <nav aria-label="Elegir hijo" className="grid grid-cols-2 gap-1 rounded-xl border border-linea bg-superficie p-1 lg:hidden">
                {hijos.map((h, i) => (
                  <Link key={h.nombre} href={`/?hijo=${encodeURIComponent(clave(h.nombreCorto))}`} aria-current={i === elegido ? 'page' : undefined} scroll={false}
                    className={`inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-base font-bold ${i === elegido ? 'bg-step-700 text-white' : 'text-step-700 hover:bg-step-50'}`}>
                    {h.nombreCorto}
                  </Link>
                ))}
              </nav>
            )}

            <LeyendaLibreta />

            <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-5 ${hijos.length > 1 ? 'lg:grid-cols-2' : 'max-w-2xl'}`}>
              {hijos.map((h, i) => (
                <div key={h.nombre} className={i === elegido ? '' : 'hidden lg:block'}>
                  <LibretaHijo h={h} />
                </div>
              ))}
            </div>
          </>
        )}
      </main>
      <PieDemo />
    </>
  );
}
