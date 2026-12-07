# App `step` (Next.js + agente)

Portal de padres con agente. Datos 100 % simulados. Spec: `specs/007-conector-y-agente/`. Evidencia: `docs/evidencia/agente.md`.

## Módulos (cada uno expone solo su `index.ts`)
| Módulo | Qué hace |
|---|---|
| `modules/lms` | Único que conoce el LMS. Cliente HTTP tipado (spec 015 añade `evaluaciones`, `conducta`, `comentariosDocentes`), valida entrada y salida con `contracts/lms.ts`, errores `ErrorLms` (`red`, `tiempo`, `http`, `contrato`, `entrada`, `configuracion`), tiempo máximo por llamada. Manda siempre `x-service-key`, `x-role: apoderado` y `x-guardian-id` del apoderado de la sesión; solo `alumnoParaSecretaria` y `decidirJustificacion` (panel de secretaría, etapa D) van con `x-role: secretaria`. |
| `modules/db` | Pool `pg` con el rol `step_app` y `conContexto(pool, ctx, fn)`: transacción con `set_config(..., true)` parametrizado, `RESET ALL` al soltar la conexión y rechazo de roles superusuario o BYPASSRLS. |
| `modules/agent` | Herramientas con Zod estricto, resolución del hijo en el servidor, cálculos deterministas, bucle con el AI SDK (`generateText` + `tools` + `stopWhen`), DeepSeek con respaldo en Groq por llamada, `RegistroDecisiones` inyectable, solicitudes en Postgres + LMS, recuperador sobre `buscar_hibrido` con bge-m3 por Ollama, y `enviarMensajeConfirmado` (acción aparte, no es herramienta). |
| `modules/intent-router` | Jev (TypeSafe) clasifica la intención del padre con las definiciones de cada categoría; umbral 0,8 (D27), tope de 3 s y caída al LLM registrada. `INTENCIONES`, `crearClienteJev`, `crearEnrutador`. |
| `modules/cola` | Ritmo de las peticiones a DeepSeek, Groq y Jev (spec 019): limitador por proveedor (concurrencia, ventana deslizante de 60 s de peticiones y de tokens estimados, cola FIFO con espera máxima), `fetch` envuelto que reciben `createDeepSeek`, `createGroq` y el cliente de Jev, un solo reintento ante 429/503 con la espera que indica el proveedor, y `ErrorCola` con el mensaje amable para el padre. Vive en memoria del proceso. |
| `modules/trace` | `registroDecisionesPg` (decision_log, solo inserción con `step_app`), `crearTrazador` (OTLP hacia MLflow, `trace_id` compartido, anonimizado) y `redactar`. |
| `modules/auth` | Identidad (etapa D): Auth.js v5 con Google (D07) y la puerta de pruebas (D41, solo con `STEP_TEST_AUTH=1`, fuera de producción y desde 127.0.0.1/::1). La sesión guarda `rol`, `apoderadoId`, `lmsApoderadoId`, `nombre` y `sesionTipo`; nunca un alumno. Id de step = uuid v5 del id del LMS. `provisionarApoderados` (rol administrativo). |
| `modules/portal` | Lo que usa Next: contexto del agente desde la sesión (hijos del LMS cruzados con `apoderado_alumno`, `traceId` por turno), libreta por hijo (spec 015: `armarLibreta`, `libretaDeHijos`, `fraseAtender`) con cifras deterministas, chat como UI message stream sobre `ejecutarAgente` (justificación en modo «proponer»), confirmaciones idempotentes, cola y decisión de secretaría, modelo simulado para el e2e, y las rutas de API como fábricas probables sin Next. |

Herramientas: `listar_hijos`, `consultar_asistencia`, `consultar_notas`, `consultar_silabo`, `fortalezas_y_debilidades`, `buscar_politicas`,
`solicitar_justificacion` (crea pendiente), `preparar_mensaje_al_hijo` (solo borrador), `escalar_a_persona` (abstención).
System prompt versionado (016): el texto vive en `prompts/agente-padres/<versión>.md` (activa en `activa.json`, `STEP_PROMPT_VERSION` para fijar otra); `modules/agent/prompt/` lo carga, valida y renderiza.

## Uso desde el servidor (etapa D)
```ts
import { clienteLmsDesdeEntorno } from '@/modules/lms';
import { crearPool } from '@/modules/db';
import { ejecutarAgente, modelosDesdeEntorno, repositorioSolicitudesPg, recuperadorPostgres, embebedorOllama } from '@/modules/agent';
import { clienteJevDesdeEntorno, crearEnrutador } from '@/modules/intent-router';
import { registroDecisionesPg, trazadorDesdeEntorno } from '@/modules/trace';

const lms = clienteLmsDesdeEntorno();
const pool = crearPool();
const r = await ejecutarAgente({
  ctx, // { apoderadoId, lmsApoderadoId, emailApoderado, hijos, sesionTipo, traceId } armado desde la sesión, nunca desde el navegador
  pregunta, modelos: modelosDesdeEntorno(), lms,
  recuperador: recuperadorPostgres(pool, { embeber: embebedorOllama() }),
  solicitudes: repositorioSolicitudesPg(pool, lms),
  registro: registroDecisionesPg(pool),             // etapa E: decision_log real (RegistroEnMemoria sigue para pruebas)
  enrutador: crearEnrutador({ jev: clienteJevDesdeEntorno() }), // opcional: sin él decide siempre el modelo
  trazador: trazadorDesdeEntorno(),                  // opcional: sin MLFLOW_TRACKING_URI no hay trazas
  conversacionId,                                    // session.id de la traza
});
// r.ruta (decisión del enrutador), r.texto, r.borradores (para el botón «Enviar» del padre), r.solicitudesCreadas, r.cifras.noRespaldadas, r.proveedores
```

## Portal (etapa D)
Spec `specs/008-autenticacion-y-portal/`, evidencia `docs/evidencia/portal.md`, diseño `docs/diseno.md`.
```bash
scripts/dev.sh                     # demo en http://localhost:3000: lms-mock sembrado (.dev/), migración y provisión de `step`, solo Google
STEP_TEST_AUTH=1 scripts/dev.sh    # además la puerta de pruebas en /entrar/prueba (apoderado-01, -02, -05 y secretaría)
scripts/dev.sh --resembrar         # resiembra el lms-mock y vacía las solicitudes de step
npx playwright test                # e2e con Chrome instalado: puerta + modelo simulado en un next dev propio (puerto 3210, base step_d_test)
STEP_E2E_REAL=1 STEP_E2E_BASE_URL=http://127.0.0.1:3000 npx playwright test real-deepseek   # una pregunta real con DeepSeek contra dev.sh
LMS_BASE_URL=... LMS_SERVICE_KEY=... npx tsx scripts/provisionar.ts   # provisión suelta (idempotente, no imprime correos)
```
Rutas: `/entrar`, `/entrar/prueba`, `/acceso-denegado`, `/` (inicio), `/chat`, `/solicitudes`, `/secretaria`. API: `/api/auth/*`, `/api/prueba`,
`/api/chat`, `/api/solicitudes`, `/api/solicitudes/justificacion`, `/api/mensajes`, `/api/secretaria/justificaciones[/id]`.
`next dev` y `next start` van con `-H 127.0.0.1` (la barrera real de la puerta D41; ninguna cabecera prueba el origen). `next dev` va con `--webpack`: Turbopack recargaba la página cada vez que MLflow escribe su base en `infra/mlflow/` (dentro de la raíz).

## Comandos (desde la raíz del repositorio)
```bash
npm install
npm test                      # unitarias + integración (step_c_test, step_e_test) + portal (step_d_test)
npm run test:unit             # solo unitarias (sin servicios)
npm run test:integration      # requiere Postgres arriba en 127.0.0.1:5433 (db/README.md)
npx tsc --noEmit
npm run build && npm start    # página mínima y GET /api/salud
# Humo opcional con modelos reales (se saltan sin clave; nunca imprimir la clave):
DEEPSEEK_API_KEY="$(cat ~/.ssh/DEEPSEEK_STEP_KEY)" npx vitest run tests/integration/humo-deepseek.test.ts --silent=false
GROQ_API_KEY="$(cat ~/.ssh/GROQ_STEP_KEY)" npx vitest run tests/integration/humo-deepseek.test.ts --silent=false
```
## MLflow local (etapa E)
```bash
scripts/mlflow.sh up      # 127.0.0.1:5055, SQLite en infra/mlflow/ (ignorado), experimento step-agente; imprime MLFLOW_TRACKING_URI y MLFLOW_EXPERIMENT_ID
scripts/mlflow.sh estado
scripts/mlflow.sh down    # apaga solo el PID que arrancó
```
Reutiliza el entorno de `~/lab/mlflow-smoke` (`MLFLOW_VENV` para otro). El puerto 5000 del encargo lo ocupa el receptor de AirPlay de macOS, por eso el 5055 (`MLFLOW_PORT`).
Calibración de Jev y corrida real: `docs/evidencia/trazas.md`. La integración de la etapa E (`tests/integration/jev-y-trazas.test.ts`) levanta su propio MLflow en un puerto libre y migra `step_e_test`.

La integración compila su propia copia del lms-mock en un directorio temporal, la siembra en una base SQLite temporal, la arranca en un
puerto libre con una `LMS_SERVICE_KEY` aleatoria y migra `step_c_test` con `db/migrate.ts`. Al terminar borra la base y el temporal.
No ejecuta `db/dev/up.sh` ni `down.sh`.

## Variables de entorno (solo nombres)
| Variable | Para qué |
|---|---|
| `LMS_BASE_URL`, `LMS_SERVICE_KEY` | Conector del LMS (obligatorias). `LMS_TIMEOUT_MS` opcional (8000 por defecto). |
| `DATABASE_URL` | Conexión con el rol `step_app`. Si falta: `STEP_DB_HOST`, `STEP_DB_PORT`, `STEP_DB_NAME`, `STEP_DB_APP_USER`, `STEP_DB_PASSWORD`. |
| `DEEPSEEK_API_KEY` | Modelo principal (obligatoria). `DEEPSEEK_MODEL` opcional (`deepseek-flash`). |
| `GROQ_API_KEY` | Respaldo (opcional). `GROQ_MODEL` opcional (`openai/gpt-oss-120b`). |
| `JEV_API_KEY` | Enrutador Jev. `JEV_BASE_URL` opcional. Sin la clave, el portal arma el agente sin enrutador. |
| `COLA_<PROVEEDOR>_CONCURRENCIA`, `_RPM`, `_TPM`, `_ESPERA_MAX_MS`, `_REINTENTO_MAX_MS` | Límites de la cola (spec 019) con `<PROVEEDOR>` = `DEEPSEEK`, `GROQ` o `JEV`. Por defecto: DeepSeek 4 / 60 / 200 000 / 15 s / 10 s; Groq 2 / 25 / 7000 / 15 s / 10 s; Jev 4 / 60 / 100 000 / 1,5 s / 1 s. `COLA_UMBRAL_AVISO_MS` (1500, aviso «En cola» en el chat) y `COLA_UMBRAL_REGISTRO_MS` (1000, evento en decision_log). |
| `MLFLOW_TRACKING_URI`, `MLFLOW_EXPERIMENT_ID` | Activan las trazas (`scripts/mlflow.sh up` imprime ambos valores). |
| `STEP_HASH_SAL` | Sal del HMAC de la entrada y del usuario seudónimo; fíjala fuera del repositorio. |
| `EMBEDDINGS_URL` | Ollama con bge-m3 (por defecto `http://localhost:11434`). Si no responde, la búsqueda sigue solo por texto. |

## Versiones fijadas
`ai` 7.0.183, `@ai-sdk/deepseek` 3.0.91, `@ai-sdk/groq` 4.0.88 y `@ai-sdk/provider` 4.0.39 van exactas (D17: la API del SDK se mueve).
OpenTelemetry usa la línea 2.x con `@opentelemetry/api` 1.9.1: `sdk-trace-node` 2.12 no acepta la api 1.10 y la línea 3.x de `resources`
la exige; así no hace falta `--legacy-peer-deps`. TypeScript 5.9.3 (la 7 es el compilador nativo y no la probé con Next 16).
