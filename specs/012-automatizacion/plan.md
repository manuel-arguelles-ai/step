# Plan 012

`src/modules/automatizacion/` (solo `index.ts` público):
- `correo.ts`: `crearEnviadorCorreo` (simulado por defecto; real con `fetch` a `https://api.resend.com/emails`).
- `plantillas.ts`: HTML + texto plano del aviso a secretaría y del resumen semanal; todo valor escapado.
- `adaptadores.ts`: Freshdesk y WhatsApp simulados que anexan JSONL con la marca `SIMULADO`.
- `registro.ts`: registro de idempotencia (archivo JSONL y memoria).
- `avisos.ts`: `avisarSecretaria`; `semanal.ts`: `armarResumenSemanal`, `enviarResumenesSemanales`, `semanaIso`.
- `fuentes.ts`: lecturas Postgres con `conContexto` (secretaría) y salida estándar.
`scripts/automatizacion.ts`: `npx tsx scripts/automatizacion.ts [avisos|semanal|todo] [--max-envios N]`.

Decisiones técnicas:
- Dependencias inyectadas (fuentes, LMS, `fetch`, reloj, directorio) para probar sin red ni base.
- Sin SDK de Resend: un `fetch` basta y evita una dependencia.
- Remitente por defecto `Coordinación académica STEP <coordinacion@analizodatos.com>` (D40, sin subdominio ni cambios de DNS); `STEP_REMITENTE` lo cambia.
- El registro es un archivo local en vez de una columna nueva: `db/` no se toca en esta etapa.
