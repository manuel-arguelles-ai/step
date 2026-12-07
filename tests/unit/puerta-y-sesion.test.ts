// D41 y D32: la puerta de pruebas está cerrada por defecto y la sesión nunca guarda un id de alumno.
import { describe, expect, it } from 'vitest';
import {
  crearConfigAuth, crearRutaPuerta, evaluarPuerta, PERSONAS_PRUEBA, type SesionStep,
} from '@/modules/auth';

const APO: SesionStep = {
  rol: 'apoderado', apoderadoId: 'aaaaaaaa-0000-5000-8000-00000000000a', lmsApoderadoId: 'gua-01', nombre: 'Padre de prueba', sesionTipo: 'prueba',
};
const deps = {
  resolverPorEmail: async (email: string) => (email === 'padre01@step.test' ? { ...APO, sesionTipo: 'google' as const } : null),
  resolverPersona: async (clave: string) => (clave === 'apoderado-01' ? APO : null),
};
// Una petición tal como la ve Next: el host de la URL manda en `host`; `x-forwarded-for` solo existe si alguien lo declara.
const peticion = (cab: Record<string, string> = {}) =>
  new Request('http://localhost:3000/api/prueba', { headers: { host: 'localhost:3000', ...cab } });
const cab = (cabeceras: Record<string, string> = {}) => new Headers({ host: 'localhost:3000', ...cabeceras });

// Auth.js guarda la configuración propia del proveedor en `options` (el id «prueba» vive ahí) y la funde al arrancar.
const idDe = (p: { id: string; options?: { id?: string } }) => p.options?.id ?? p.id;
const idsProveedores = (env: Record<string, string | undefined>) =>
  crearConfigAuth(env, deps).providers.map((p) => idDe(typeof p === 'function' ? p() : p));

describe('puerta de pruebas (D41)', () => {
  const ENV = { STEP_TEST_AUTH: '1', NODE_ENV: 'development' };
  const probar = (env: Record<string, string | undefined>) => (crearConfigAuth(env, deps).providers.map((p) => (typeof p === 'function' ? p() : p))
    .find((p) => idDe(p) === 'prueba') as unknown as { options: { authorize: (c: unknown, r: Request) => Promise<unknown> } });

  it('sin STEP_TEST_AUTH el proveedor no se registra y la ruta responde 404', async () => {
    const env = { NODE_ENV: 'development' };
    expect(evaluarPuerta(env, cab())).toBe('cerrada');
    expect(idsProveedores(env)).not.toContain('prueba');
    expect(idsProveedores(env)).toContain('google');
    expect((await crearRutaPuerta(env).GET(peticion())).status).toBe(404);
  });

  it('STEP_TEST_AUTH distinto de 1 también la deja cerrada', async () => {
    for (const v of ['0', 'true', 'si', '']) {
      expect(evaluarPuerta({ STEP_TEST_AUTH: v, NODE_ENV: 'development' }, cab())).toBe('cerrada');
    }
  });

  it('con NODE_ENV=production queda cerrada aunque esté la variable', async () => {
    const env = { STEP_TEST_AUTH: '1', NODE_ENV: 'production' };
    expect(evaluarPuerta(env, cab())).toBe('cerrada');
    expect(idsProveedores(env)).not.toContain('prueba');
    expect((await crearRutaPuerta(env).GET(peticion())).status).toBe(404);
  });

  it('abierta con host loopback (127.0.0.1, localhost, [::1]) y sin x-forwarded-for, o con uno loopback; lista personas sin correos', async () => {
    for (const host of ['127.0.0.1:3000', 'localhost:3000', '[::1]:3000', 'localhost']) expect(evaluarPuerta(ENV, cab({ host }))).toBe('abierta');
    for (const xff of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '127.0.0.1, ::1']) expect(evaluarPuerta(ENV, cab({ 'x-forwarded-for': xff }))).toBe('abierta');
    const r = await crearRutaPuerta(ENV).GET(peticion({ 'x-forwarded-for': '::1' }));
    expect(r.status).toBe(200);
    const cuerpo = await r.text();
    expect(cuerpo).not.toMatch(/@/);
    const personas = JSON.parse(cuerpo).personas as { clave: string; rol: string }[];
    expect(personas.map((p) => p.rol)).toEqual(expect.arrayContaining(['apoderado', 'secretaria']));
    expect(PERSONAS_PRUEBA.length).toBe(personas.length);
  });

  // Hallazgo 1 (QA D, alto): `npm run dev` escuchaba en 0.0.0.0 y `X-Forwarded-For: 127.0.0.1` abría la puerta desde la red.
  it('X-Forwarded-For NO es prueba de loopback: con un host de red la puerta sigue prohibida aunque declare 127.0.0.1', async () => {
    const falsa = { host: '192.168.1.20:3000', 'x-forwarded-for': '127.0.0.1' };
    expect(evaluarPuerta(ENV, cab(falsa))).toBe('prohibida');
    expect((await crearRutaPuerta(ENV).GET(peticion(falsa))).status).toBe(403);
    expect(evaluarPuerta(ENV, cab({ host: 'step.example.com', 'x-forwarded-for': '::1' }))).toBe('prohibida');
    expect(evaluarPuerta(ENV, cab({ host: '192.168.1.20:3000' }))).toBe('prohibida');
    expect(evaluarPuerta(ENV, new Headers())).toBe('prohibida'); // sin host no hay prueba de nada
  });

  it('con host loopback, cualquier IP no loopback en x-forwarded-for o x-real-ip la prohíbe (primera, última o intermedia)', async () => {
    for (const xff of ['203.0.113.9', '203.0.113.9, 127.0.0.1', '127.0.0.1, 203.0.113.9', '127.0.0.1, 10.0.0.5, ::1']) {
      expect(evaluarPuerta(ENV, cab({ 'x-forwarded-for': xff })), xff).toBe('prohibida');
      expect((await crearRutaPuerta(ENV).GET(peticion({ 'x-forwarded-for': xff }))).status).toBe(403);
    }
    expect(evaluarPuerta(ENV, cab({ 'x-real-ip': '203.0.113.9' }))).toBe('prohibida');
    expect(evaluarPuerta(ENV, cab({ 'x-forwarded-host': 'step.example.com' }))).toBe('prohibida');
  });

  it('authorize aplica la misma regla: red con XFF falso no entra; la máquina propia sí', async () => {
    const prueba = probar(ENV);
    expect(prueba).toBeTruthy();
    expect(await prueba.options.authorize({ persona: 'apoderado-01' }, peticion({ host: '10.0.0.5:3000', 'x-forwarded-for': '127.0.0.1' }))).toBeNull();
    expect(await prueba.options.authorize({ persona: 'apoderado-01' }, peticion({ 'x-forwarded-for': '10.0.0.5' }))).toBeNull();
    expect(await prueba.options.authorize({ persona: 'apoderado-01' }, peticion({ host: '127.0.0.1:3000', 'x-forwarded-for': '127.0.0.1' }))).toMatchObject({ step: { sesionTipo: 'prueba' } });
  });
});

describe('sesión (D07, D32)', () => {
  type Cb = Required<ReturnType<typeof crearConfigAuth>>['callbacks'];
  const cbs = crearConfigAuth({ STEP_TEST_AUTH: '1', NODE_ENV: 'development' }, deps).callbacks as Cb;

  it('Google con correo verificado y conocido entra; desconocido o sin verificar va a acceso denegado', async () => {
    const signIn = cbs.signIn as (a: unknown) => Promise<boolean | string>;
    const user: Record<string, unknown> = {};
    expect(await signIn({ user, account: { provider: 'google' }, profile: { email: 'padre01@step.test', email_verified: true } })).toBe(true);
    expect(user.step).toMatchObject({ rol: 'apoderado', sesionTipo: 'google' });
    expect(await signIn({ user: {}, account: { provider: 'google' }, profile: { email: 'otro@step.test', email_verified: true } })).toBe('/acceso-denegado');
    expect(await signIn({ user: {}, account: { provider: 'google' }, profile: { email: 'padre01@step.test', email_verified: false } })).toBe('/acceso-denegado');
  });

  it('el token y la sesión llevan apoderado, rol y tipo de sesión, y ningún id de alumno', async () => {
    const jwt = cbs.jwt as (a: unknown) => Promise<Record<string, unknown>>;
    const session = cbs.session as unknown as (a: unknown) => Promise<Record<string, unknown>>;
    const token = await jwt({ token: { sub: 'x' }, user: { id: APO.apoderadoId, name: APO.nombre, step: APO }, account: { provider: 'prueba' } });
    expect(token.step).toEqual(APO);
    const s = await session({ session: { user: { name: 'x' }, expires: '2099-01-01' }, token });
    expect(s.step).toEqual(APO);
    expect(JSON.stringify(s)).not.toMatch(/alu-\d+|alumnoId/);
    // Un token sin datos de step no produce sesión de portal.
    const vacia = await session({ session: { user: {}, expires: '2099-01-01' }, token: { sub: 'x' } });
    expect(vacia.step).toBeUndefined();
  });

  // Hallazgo 2 (QA D): una cookie de la puerta seguía valiendo con la puerta cerrada (modo Google o producción).
  describe('sesión de prueba con la puerta cerrada', () => {
    const cerradas = [
      { nombre: 'modo Google (sin STEP_TEST_AUTH)', env: { NODE_ENV: 'development' } },
      { nombre: 'producción aunque esté la variable', env: { STEP_TEST_AUTH: '1', NODE_ENV: 'production' } },
    ];
    for (const { nombre, env } of cerradas) {
      it(`el JWT de la puerta no vale en ${nombre}: ni el token ni la sesión entregan step`, async () => {
        const c = crearConfigAuth(env, deps).callbacks as Cb;
        const jwt = c.jwt as (a: unknown) => Promise<Record<string, unknown>>;
        const session = c.session as unknown as (a: unknown) => Promise<Record<string, unknown>>;
        const token = await jwt({ token: { sub: 'x', step: APO } });
        expect(token.step).toBeUndefined();
        // Defensa en la capa de sesión: aunque llegara un token con step de prueba, la sesión sale sin datos de step.
        const s = await session({ session: { user: {}, expires: '2099-01-01' }, token: { sub: 'x', step: APO } });
        expect(s.step).toBeUndefined();
      });

      it(`la sesión de Google sigue valiendo en ${nombre}`, async () => {
        const c = crearConfigAuth(env, deps).callbacks as Cb;
        const google = { ...APO, sesionTipo: 'google' as const };
        const jwt = c.jwt as (a: unknown) => Promise<Record<string, unknown>>;
        const session = c.session as unknown as (a: unknown) => Promise<Record<string, unknown>>;
        expect((await jwt({ token: { sub: 'x', step: google } })).step).toEqual(google);
        expect((await session({ session: { user: {}, expires: '2099-01-01' }, token: { sub: 'x', step: google } })).step).toEqual(google);
      });
    }

    it('con la puerta abierta la sesión de prueba sigue valiendo', async () => {
      const c = crearConfigAuth({ STEP_TEST_AUTH: '1', NODE_ENV: 'development' }, deps).callbacks as Cb;
      const session = c.session as unknown as (a: unknown) => Promise<Record<string, unknown>>;
      expect((await session({ session: { user: {}, expires: '2099-01-01' }, token: { sub: 'x', step: APO } })).step).toEqual(APO);
    });
  });
});
