import Link from 'next/link';
import { signOut } from '@/auth';
import type { SesionStep } from '@/modules/auth';
import { MarcaStep } from './marca';
import { iniciales } from './formato';

type Seccion = 'inicio' | 'chat' | 'solicitudes' | 'secretaria';

const NAV_APODERADO: { id: Seccion; href: string; etiqueta: string }[] = [
  { id: 'inicio', href: '/', etiqueta: 'Inicio' },
  { id: 'chat', href: '/chat', etiqueta: 'Asistente' },
  { id: 'solicitudes', href: '/solicitudes', etiqueta: 'Mis solicitudes' },
];

export function EtiquetaPrueba() {
  // D41: toda sesión de la puerta se ve como tal; discreta pero imposible de confundir con una sesión real.
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-oro-texto/50 bg-oro-100 px-2 py-0.5 text-xs font-semibold text-oro-texto"
      title="Entraste por la puerta de pruebas: datos simulados y sin Google">
      Sesión de prueba
    </span>
  );
}

export function Encabezado({ sesion, activo }: { sesion: SesionStep; activo: Seccion }) {
  async function salir() {
    'use server';
    await signOut({ redirectTo: '/entrar' });
  }
  const nav = sesion.rol === 'secretaria' ? [{ id: 'secretaria' as const, href: '/secretaria', etiqueta: 'Justificaciones' }] : NAV_APODERADO;
  return (
    <header className="sticky top-0 z-20 border-b border-linea bg-superficie/95 backdrop-blur supports-[backdrop-filter]:bg-superficie/85">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-2 focus:z-30 focus:rounded-lg focus:bg-step-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
        Saltar al contenido
      </a>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href={sesion.rol === 'secretaria' ? '/secretaria' : '/'} className="rounded-md" aria-label="STEP, ir al inicio">
          <MarcaStep />
        </Link>
        <div className="flex items-center gap-3">
          {sesion.sesionTipo === 'prueba' && <EtiquetaPrueba />}
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold leading-tight">{sesion.nombre}</p>
            <p className="text-xs text-tinta-suave">{sesion.rol === 'secretaria' ? 'Secretaría' : 'Apoderado'}</p>
          </div>
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-step-700 text-sm font-bold text-oro-300">
            {iniciales(sesion.nombre)}
          </span>
          <form action={salir}>
            <button type="submit" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-tinta-suave hover:bg-step-50 hover:text-step-700">
              Salir
            </button>
          </form>
        </div>
      </div>
      <nav aria-label="Secciones" className="mx-auto max-w-6xl px-2 sm:px-4">
        <ul className="flex gap-1 overflow-x-auto">
          {nav.map((n) => (
            <li key={n.id}>
              <Link href={n.href} aria-current={activo === n.id ? 'page' : undefined}
                className={`relative inline-flex min-h-11 items-center px-3 text-sm font-semibold transition-colors ${activo === n.id
                  ? 'text-step-700 after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t after:bg-oro-500'
                  : 'text-tinta-suave hover:text-step-700'}`}>
                {n.etiqueta}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

export function PieDemo() {
  return (
    <footer className="mx-auto max-w-6xl px-4 pb-8 pt-10 text-xs text-tinta-suave sm:px-6">
      STEP · Portal de familias. Demostración con datos 100 % simulados: ningún alumno ni apoderado es real.
    </footer>
  );
}
