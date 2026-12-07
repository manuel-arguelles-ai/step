import Link from 'next/link';
import { redirect } from 'next/navigation';
import { sesionStep, signIn } from '@/auth';
import { MarcaStep } from '@/components/marca';
import { puertaHabilitada } from '@/modules/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Entrar' };

const ERRORES: Record<string, string> = {
  AccessDenied: 'Tu cuenta no está registrada como apoderado. Si crees que es un error, comunícate con secretaría.',
  CredentialsSignin: 'No pudimos iniciar la sesión de prueba con esa persona.',
  Configuration: 'El inicio de sesión no está disponible en este momento. Intenta en unos minutos.',
};

export default async function Entrar({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sesion = await sesionStep();
  if (sesion) redirect(sesion.rol === 'secretaria' ? '/secretaria' : '/');
  const { error } = await searchParams;

  async function conGoogle() {
    'use server';
    await signIn('google', { redirectTo: '/' });
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-step-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <MarcaStep claro />
        <div className="max-w-md">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-oro-300">Portal de familias</p>
          <p className="mt-4 text-4xl font-extrabold leading-tight">Acompaña cada paso de tus hijos hacia la universidad.</p>
          <p className="mt-4 text-white/80">Asistencia, notas y reglamentos en un solo lugar, con un asistente que responde con datos del colegio y te deja a ti las decisiones.</p>
        </div>
        <p className="text-xs text-white/70">Demostración con datos 100 % simulados.</p>
        {/* Peldaños de fondo: la marca en grande, sin texto. */}
        <svg aria-hidden="true" className="pointer-events-none absolute -bottom-6 -right-6 opacity-[0.12]" width="360" height="300" viewBox="0 0 30 26">
          <rect x="0" y="16" width="8" height="10" rx="1.5" fill="#fff" /><rect x="11" y="9" width="8" height="17" rx="1.5" fill="#fff" /><rect x="22" y="0" width="8" height="26" rx="1.5" fill="#e0a526" />
        </svg>
      </section>

      <section className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <MarcaStep className="lg:hidden" />
          <h1 className="mt-8 text-2xl font-extrabold text-step-800 lg:mt-0">Ingresa al portal</h1>
          <p className="mt-2 text-tinta-suave">Usa la cuenta de Google que registraste en secretaría.</p>
          {error && (
            <p role="alert" className="mt-5 rounded-xl bg-error-suave p-3 text-sm text-error-texto">{ERRORES[error] ?? 'No pudimos iniciar tu sesión. Intenta de nuevo.'}</p>
          )}
          <form action={conGoogle} className="mt-6">
            <button type="submit" className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-linea-fuerte/50 bg-superficie px-4 font-semibold text-tinta shadow-tarjeta hover:bg-step-50">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.6 17.6 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" /><path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.8-6z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.4 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z" /></svg>
              Continuar con Google
            </button>
          </form>
          {/* D41: el enlace solo existe si la puerta está habilitada; la página de la puerta vuelve a comprobarlo. */}
          {puertaHabilitada(process.env) && (
            <p className="mt-6 text-center text-sm">
              <Link href="/entrar/prueba" className="font-semibold text-step-700 underline underline-offset-4">Entrar con una persona simulada</Link>
              <span className="block text-xs text-tinta-suave">Solo en esta máquina, para pruebas.</span>
            </p>
          )}
          <p className="mt-10 text-xs text-tinta-suave">Al ingresar aceptas que el portal muestre datos de tus hijos. Los datos de esta demostración son simulados.</p>
        </div>
      </section>
    </main>
  );
}
