// Automatización propia (D20, D37, D40). Uso:
//   npx tsx scripts/automatizacion.ts [avisos|semanal|todo] [--max-envios N] [--confirmar-envio-real]
// Por defecto SIMULA: el correo queda en .automatizacion/salida/ y no se llama a Resend. Solo STEP_CORREO_MODO=real Y --confirmar-envio-real envían.
// Variables (solo nombres): DATABASE_URL o STEP_DB_*, LMS_BASE_URL, LMS_SERVICE_KEY, STEP_CORREO_MODO, RESEND_API_KEY, STEP_REPLY_TO,
// STEP_REMITENTE, STEP_SECRETARIA_EMAIL, STEP_CORREO_DESTINO (solo pruebas), STEP_AUTOMATIZACION_DIR, STEP_HOY (AAAA-MM-DD), STEP_URL_PORTAL (botón del resumen; por defecto http://localhost:3000).
// Nunca imprime correos ni claves: solo conteos e ids.
import { join, resolve } from 'node:path';
import { hoyEnLima } from '@/modules/agent';
import {
  adquirirBloqueo, ambitoDeEnvio, apoderadosPg, avisarSecretaria, interpretarArgumentos, crearEnviadorCorreo, crearFreshdeskSimulado, crearWhatsappSimulado, enviarResumenesSemanales,
  registroEnArchivo, solicitudesPendientesPg,
} from '@/modules/automatizacion';
import { crearPool } from '@/modules/db';
import { clienteLmsDesdeEntorno } from '@/modules/lms';

const RAIZ = resolve(import.meta.dirname, '..');

async function main() {
  const { modo, maxEnvios, real } = interpretarArgumentos(process.argv.slice(2), process.env);
  const env = process.env;
  const dir = env.STEP_AUTOMATIZACION_DIR ?? join(RAIZ, '.automatizacion');
  // H5: antes de leer registros o tocar canales; el bloqueo se libera en el finally.
  const bloqueo = adquirirBloqueo(join(dir, 'automatizacion.lock'));
  try {
    await ejecutar(modo, maxEnvios, real, env, dir);
  } finally {
    bloqueo.liberar();
  }
}

async function ejecutar(modo: 'avisos' | 'semanal' | 'todo', maxEnvios: number | undefined, real: boolean, env: NodeJS.ProcessEnv, dir: string) {
  const correo = crearEnviadorCorreo({
    modo: env.STEP_CORREO_MODO, apiKey: env.RESEND_API_KEY, replyTo: env.STEP_REPLY_TO, remitente: env.STEP_REMITENTE,
    destinoForzado: env.STEP_CORREO_DESTINO, dirSalida: join(dir, 'salida'),
  });
  const registro = registroEnArchivo(join(dir, 'registro.jsonl'));
  const lms = clienteLmsDesdeEntorno();
  const pool = crearPool();
  let usados = 0;
  const ambito = ambitoDeEnvio({ modo: env.STEP_CORREO_MODO, destinoForzado: env.STEP_CORREO_DESTINO });
  const salida: Record<string, unknown> = { modoCorreo: real ? 'real' : 'simulado', ambito };
  let fallos = 0;
  try {
    if (modo !== 'semanal') {
      // H4: si los avisos revientan por completo (p. ej. la base), igual corre el resumen semanal.
      try {
      const r = await avisarSecretaria({
        fuente: solicitudesPendientesPg(pool, {
          nombreAlumno: async (ref) => { const a = await lms.alumnoParaSecretaria(ref); return `${a.givenName} ${a.familyName1} ${a.familyName2}`.trim(); },
        }),
        freshdesk: crearFreshdeskSimulado({ archivo: join(dir, 'freshdesk.jsonl') }),
        whatsapp: crearWhatsappSimulado({ archivo: join(dir, 'whatsapp.jsonl') }),
        correo: maxEnvios === 0 ? { enviar: async () => { throw new Error('--max-envios 0'); } } : correo,
        registro, ambito, secretariaEmail: env.STEP_SECRETARIA_EMAIL ?? 'secretaria@step.test',
      });
      if (r.correo) usados++;
      salida.avisos = r;
      fallos += r.errores.length;
      } catch (e) { salida.avisos = { error: (e as Error).message }; fallos++; }
    }
    if (modo !== 'avisos') {
      salida.semanal = await enviarResumenesSemanales({
        apoderados: apoderadosPg(pool), lms, correo, registro, ambito, urlPortal: env.STEP_URL_PORTAL, hoy: env.STEP_HOY ?? hoyEnLima(),
        maxEnvios: maxEnvios === undefined ? undefined : Math.max(0, maxEnvios - usados),
      });
      fallos += (salida.semanal as { errores: number }).errores;
    }
  } finally {
    await pool.end();
  }
  console.log(JSON.stringify(salida));
  // H4: los fallos de canal ya quedaron en la salida; el código distinto de 0 avisa al cron sin haber cortado el resto.
  if (fallos > 0) process.exitCode = 2;
}

main().catch((e) => { console.error(`automatizacion: ${(e as Error).message}`); process.exit(1); });
