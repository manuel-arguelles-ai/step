// Auth.js v5 del portal (D07, D41). La configuración depende del entorno; la identidad la resuelve el servidor contra el LMS y step.
import NextAuth from 'next-auth';
import { crearConfigAuth, resolverApoderadoPorEmail, resolverPersonaPrueba, type SesionStep } from '@/modules/auth';
import { serviciosDesdeEntorno } from '@/modules/portal';

export const { handlers, auth, signIn, signOut } = NextAuth(() =>
  crearConfigAuth(process.env, {
    resolverPorEmail: (email) => resolverApoderadoPorEmail(email, serviciosDesdeEntorno()),
    resolverPersona: (clave) => resolverPersonaPrueba(clave, serviciosDesdeEntorno()),
  }),
);

/** La sesión del portal (o null). Toda página y ruta parte de aquí; nunca de un parámetro del navegador. */
export async function sesionStep(): Promise<SesionStep | null> {
  const s = await auth();
  return (s as { step?: SesionStep } | null)?.step ?? null;
}
