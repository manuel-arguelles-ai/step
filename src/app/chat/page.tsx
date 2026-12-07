import { redirect } from 'next/navigation';
import { sesionStep } from '@/auth';
import { Chat } from '@/components/chat';
import { Encabezado } from '@/components/encabezado';
import { hijosDeSesion, serviciosDesdeEntorno } from '@/modules/portal';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Asistente' };

export default async function PaginaChat({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sesion = await sesionStep();
  if (!sesion) redirect('/entrar');
  if (sesion.rol !== 'apoderado') redirect('/secretaria');
  const { q } = await searchParams;
  // Al navegador solo van los nombres de pila para las sugerencias; los ids se quedan en el servidor (D32).
  const { hijos } = await hijosDeSesion(sesion, serviciosDesdeEntorno());
  return (
    <div className="flex h-dvh flex-col">
      <Encabezado sesion={sesion} activo="chat" />
      <Chat hijos={hijos.map((h) => h.givenName.split(/\s+/)[0]!)} preguntaInicial={typeof q === 'string' ? q.slice(0, 500) : ''} />
    </div>
  );
}
