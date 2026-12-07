import { redirect } from 'next/navigation';
import { sesionStep } from '@/auth';
import { Encabezado, PieDemo } from '@/components/encabezado';
import { PanelSecretaria } from '@/components/panel-secretaria';
import { colaSecretaria, serviciosDesdeEntorno } from '@/modules/portal';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Justificaciones' };

export default async function Secretaria() {
  const sesion = await sesionStep();
  if (!sesion) redirect('/entrar');
  if (sesion.rol !== 'secretaria') redirect('/');
  const { pendientes, recientes } = await colaSecretaria(serviciosDesdeEntorno());
  return (
    <>
      <Encabezado sesion={sesion} activo="secretaria" />
      <main id="contenido" className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <h1 className="text-2xl font-extrabold text-step-800">Justificaciones por revisar</h1>
          <p className="mt-1 text-tinta-suave">
            Las pidieron los apoderados desde el portal. Tú decides: el asistente nunca aprueba. Los mensajes de los padres a sus hijos no aparecen aquí.
          </p>
        </div>
        <PanelSecretaria pendientes={pendientes} recientes={recientes} />
      </main>
      <PieDemo />
    </>
  );
}
