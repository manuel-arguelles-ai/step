// Configuración de Auth.js v5 (D07 con D41). Es una función del entorno para poder probar qué proveedores existen.
import type { NextAuthConfig, User } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { evaluarPuerta, puertaHabilitada } from './puerta';
import type { SesionStep } from './tipos';

type Env = Record<string, string | undefined>;
export interface DepsAuth {
  resolverPorEmail(email: string): Promise<SesionStep | null>;
  resolverPersona(clave: string): Promise<SesionStep | null>;
}

type UsuarioStep = User & { step?: SesionStep };

export function crearConfigAuth(env: Env, deps: DepsAuth): NextAuthConfig {
  const providers: NextAuthConfig['providers'] = [
    Google({ clientId: env.AUTH_GOOGLE_ID, clientSecret: env.AUTH_GOOGLE_SECRET }),
  ];
  // D41: sin la variable (o en producción) el proveedor ni siquiera se registra; no basta con esconder el botón.
  if (puertaHabilitada(env)) {
    providers.push(Credentials({
      id: 'prueba',
      name: 'Puerta de pruebas',
      credentials: { persona: { label: 'Persona simulada', type: 'text' } },
      authorize: async (cred, req) => {
        // D41: vuelvo a mirar la petición aquí: quien llame directo a /api/auth/callback/prueba también pasa por esta comprobación.
        if (evaluarPuerta(env, req.headers) !== 'abierta') return null;
        const s = await deps.resolverPersona(typeof cred?.persona === 'string' ? cred.persona : '');
        if (!s) return null;
        return { id: s.rol === 'apoderado' ? s.apoderadoId : 'secretaria', name: s.nombre, step: s } as UsuarioStep;
      },
    }));
  }

  const puertaAbierta = puertaHabilitada(env);
  return {
    providers,
    secret: env.AUTH_SECRET,
    // Solo corre en localhost en el demo; detrás de un proxy habría que fijar AUTH_URL y quitar esto.
    trustHost: true,
    session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
    pages: { signIn: '/entrar', error: '/entrar' },
    callbacks: {
      async signIn({ user, account, profile }) {
        if (account?.provider !== 'google') return true; // la puerta ya decidió en authorize
        // D07: solo un correo que Google verificó; quién es lo decide el servidor contra el LMS y step.
        const verificado = (profile as { email_verified?: boolean } | undefined)?.email_verified === true;
        const email = profile?.email;
        if (!verificado || !email) return '/acceso-denegado';
        const s = await deps.resolverPorEmail(email);
        if (!s) return '/acceso-denegado';
        (user as UsuarioStep).step = s;
        return true;
      },
      async jwt({ token, user, account }) {
        // D41: una cookie de la puerta no sobrevive a que la puerta se cierre (se pasó a modo Google o a producción con la misma AUTH_SECRET).
        if (!puertaAbierta && (token.step as SesionStep | undefined)?.sesionTipo === 'prueba') delete token.step;
        if (user && account) {
          const s = (user as UsuarioStep).step;
          if (s) token.step = s;
          else if (account.provider === 'google' && token.email) token.step = (await deps.resolverPorEmail(token.email)) ?? undefined;
        }
        return token;
      },
      async session({ session, token }) {
        // D32: a la sesión pasa solo el bloque step (apoderado, rol, tipo de sesión); jamás ids de alumnos.
        const s = token.step as SesionStep | undefined;
        if (s?.sesionTipo === 'prueba' && !puertaAbierta) return session; // misma regla que en jwt, por si llega un token sin pasar por él
        if (s) (session as typeof session & { step?: SesionStep }).step = s;
        return session;
      },
    },
  };
}
