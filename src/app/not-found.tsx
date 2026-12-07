import Link from 'next/link';
import { MarcaStep } from '@/components/marca';

export default function NoEncontrado() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-6 text-center">
      <MarcaStep className="justify-center" />
      <p className="text-sm font-bold uppercase tracking-widest text-oro-texto">404</p>
      <h1 className="text-2xl font-extrabold text-step-800">Esta página no existe</h1>
      <p className="text-tinta-suave">Revisa la dirección o vuelve al inicio del portal.</p>
      <Link href="/" className="mx-auto inline-flex min-h-11 items-center rounded-xl bg-step-700 px-5 font-semibold text-white hover:bg-step-800">Ir al inicio</Link>
    </main>
  );
}
