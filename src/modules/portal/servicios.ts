// Dependencias del servidor, armadas una vez por proceso desde el entorno. Nada de esto llega al navegador (D02).
import { recuperadorPostgres, embebedorOllama, type Recuperador, type RegistroDecisiones, type Trazador } from '@/modules/agent';
import { crearPool, type Pool } from '@/modules/db';
import { clienteLmsDesdeEntorno, type ClienteLms } from '@/modules/lms';
import { clienteJevDesdeEntorno, crearEnrutador, type Enrutador } from '@/modules/intent-router';
import { registroDecisionesPg, trazadorDesdeEntorno } from '@/modules/trace';

export interface ServiciosPortal {
  lms: ClienteLms;
  pool: Pool;
  recuperador?: Recuperador;
  registro?: RegistroDecisiones;
  enrutador?: Enrutador;
  trazador?: Trazador;
}

let cache: ServiciosPortal | undefined;

export function serviciosDesdeEntorno(env: Record<string, string | undefined> = process.env): ServiciosPortal {
  if (cache) return cache;
  const pool = crearPool({}, env);
  cache = {
    lms: clienteLmsDesdeEntorno(env),
    pool,
    recuperador: recuperadorPostgres(pool, { embeber: embebedorOllama({ url: env.EMBEDDINGS_URL }) }),
    // D28: el registro real va a decision_log con el rol step_app.
    registro: registroDecisionesPg(pool),
    // D26: Jev solo si hay clave; sin ella decide el modelo con todas las herramientas.
    enrutador: env.JEV_API_KEY ? crearEnrutador({ jev: clienteJevDesdeEntorno(env) }) : undefined,
    trazador: trazadorDesdeEntorno(env),
  };
  return cache;
}
