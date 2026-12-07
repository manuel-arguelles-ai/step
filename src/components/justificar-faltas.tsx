'use client';
// R13 (jueces padres, ronda 2): «Justificar faltas (N)» abre la lista de cada falta sin justificar con lo que perdió ese día y un botón por falta.
// Antes había un solo enlace que llevaba al chat con la última falta: con 6 faltas, el padre no sabía cómo seguir con las otras 5.
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import type { FaltaPorJustificar } from '@/modules/portal';
import { FormJustificar } from './form-justificar';
import { fechaLarga } from './formato';

const queSePerdio = (f: FaltaPorJustificar) =>
  f.evaluaciones.length
    ? `Ese día no rindió: ${f.evaluaciones.map((e) => `${e.tipo === 'examen' ? 'examen' : 'práctica'} de ${e.curso}`).join(', ')}`
    : 'Ese día no tuvo evaluaciones';

export function JustificarFaltas({ hijo, nombreCorto, faltas }: { hijo: string; nombreCorto: string; faltas: FaltaPorJustificar[] }) {
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [enviadas, setEnviadas] = useState<string[]>([]);
  const titulo = useId();
  if (!faltas.length) return null;

  return (
    <>
      <button type="button" onClick={() => dialogo.current?.showModal()}
        className="inline-flex min-h-11 items-center font-semibold text-oro-texto underline underline-offset-2 hover:text-oro-tinta">
        Justificar faltas ({faltas.length})
      </button>
      {/* Al cerrar, la página vuelve a pedir la libreta: las enviadas pasan a «en revisión» con la misma cuenta de faltas. */}
      <dialog ref={dialogo} aria-labelledby={titulo} onClose={() => { setAbierta(null); if (enviadas.length) { setEnviadas([]); router.refresh(); } }}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-tarjeta border border-linea bg-superficie p-0 text-tinta shadow-tarjeta backdrop:bg-tinta/40">
        <div className="grid max-h-[85vh] gap-4 overflow-y-auto p-5">
          <div>
            <h3 id={titulo} className="text-lg font-bold text-step-800">Faltas de {nombreCorto} sin justificar</h3>
            <p className="text-sm text-tinta-suave">Justifica cada una por separado. Secretaría las revisa y decide.</p>
          </div>
          <ul className="grid gap-3">
            {faltas.map((f) => (
              <li key={f.fecha} className="grid gap-2 rounded-xl border border-linea p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold first-letter:uppercase">{fechaLarga(f.fecha)}</p>
                    <p className="text-sm text-tinta-suave">{queSePerdio(f)}</p>
                  </div>
                  {abierta !== f.fecha && !enviadas.includes(f.fecha) && (
                    <button type="button" onClick={() => setAbierta(f.fecha)}
                      className="min-h-11 rounded-xl bg-oro-500 px-4 font-bold text-oro-tinta hover:bg-oro-300">Justificar</button>
                  )}
                </div>
                {(abierta === f.fecha || enviadas.includes(f.fecha)) && (
                  <FormJustificar hijo={hijo} fecha={f.fecha} alCancelar={() => setAbierta(null)}
                    alEnviar={() => { setEnviadas((xs) => [...xs, f.fecha]); setAbierta(null); }} />
                )}
              </li>
            ))}
          </ul>
          <form method="dialog" className="flex justify-end">
            <button className="min-h-11 rounded-xl border border-linea-fuerte px-4 font-semibold text-step-700 hover:bg-step-50">Cerrar</button>
          </form>
        </div>
      </dialog>
    </>
  );
}
