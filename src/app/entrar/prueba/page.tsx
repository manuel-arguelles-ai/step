import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { EntrarPrueba } from '@/components/entrar-prueba';
import { MarcaStep } from '@/components/marca';
import { evaluarPuerta, PERSONAS_PRUEBA } from '@/modules/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Puerta de pruebas', robots: { index: false } };

export default async function PuertaDePruebas() {
  // D41: cerrada = la página no existe (404). Desde otra máquina, se explica y no se ofrece nada.
  const estado = evaluarPuerta(process.env, await headers());
  if (estado === 'cerrada') notFound();
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-6 px-4 py-10">
      <MarcaStep />
      <div>
        <p className="inline-flex rounded-full border border-dashed border-oro-texto/50 bg-oro-100 px-2.5 py-0.5 text-xs font-bold text-oro-texto">Puerta de pruebas</p>
        <h1 className="mt-3 text-2xl font-extrabold text-step-800">Entrar con una persona simulada</h1>
        <p className="mt-2 text-tinta-suave">Sin Google y solo desde esta máquina. La sesión queda marcada como «de prueba» en el portal y en el registro de decisiones.</p>
      </div>
      {estado === 'prohibida' ? (
        <p role="alert" className="rounded-xl bg-error-suave p-4 text-error-texto">Esta puerta solo atiende peticiones desde la propia máquina.</p>
      ) : (
        <EntrarPrueba personas={PERSONAS_PRUEBA.map(({ clave, rol, etiqueta, descripcion }) => ({ clave, rol, etiqueta, descripcion }))} />
      )}
    </main>
  );
}
