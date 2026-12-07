'use client';
import { MarcaStep } from '@/components/marca';
// Error amable: el padre no ve trazas; puede reintentar o volver al inicio.
export default function ErrorPagina({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg place-content-center gap-4 px-4 text-center">
      <MarcaStep className="justify-center" />
      <h1 className="text-2xl font-extrabold text-step-800">No pudimos cargar esta página</h1>
      <p className="text-tinta-suave">Puede ser un problema momentáneo con el sistema académico. Tus datos están a salvo.</p>
      <div className="flex justify-center gap-3">
        <button onClick={reset} className="min-h-11 rounded-xl bg-step-700 px-5 font-semibold text-white hover:bg-step-800">Reintentar</button>
        <a href="/" className="inline-flex min-h-11 items-center rounded-xl border border-linea-fuerte px-5 font-semibold text-step-700 hover:bg-step-50">Ir al inicio</a>
      </div>
    </main>
  );
}
