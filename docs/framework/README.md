# docs/framework

Mapeo de STEP a las 9 capas de arquitectura (cómo funciona el sistema en ejecución) y a las 9 etapas de preparación (qué se resolvió
antes y durante la construcción). Son ejes distintos: una capa no es una etapa. Estado honesto al 27-nov-2026.

Estados: **sin evaluar** · **diseñada** (decidida y especificada) · **implementada** (hay código) · **verificada** (pruebas ejecutadas con
evidencia en `docs/evidencia/`) · **operada** (corre en producción con dueño y guardias) · **no aplica** (con motivo).
Nada está operado: STEP es una demostración local con datos 100 % simulados (D36).

## 9 capas de arquitectura

| Capa | Responsabilidad | Qué hay en STEP | Estado | Evidencia |
|---|---|---|---|---|
| 1. Canal y experiencia | Interacción con el usuario | Portal Next.js (inicio con tarjetas por hijo, asistente, «Mis solicitudes», panel de secretaría) y servidor MCP | verificada | [portal](../evidencia/portal.md), [punta a punta](../evidencia/punta-a-punta.md), [mcp](../evidencia/mcp.md), [reviews](../reviews/) |
| 2. Entrada y normalización | Validar y convertir el evento | Zod estricto en rutas, herramientas y contratos (`contracts/lms.ts`); ingesta de PDF con SHA-256, OCR y metadatos de vigencia | verificada | [agente](../evidencia/agente.md), [ingesta](../evidencia/ingesta.md) |
| 3. Borde, seguridad y gateway | Autenticar y controlar acceso y consumo | Auth.js con Google, puerta de pruebas cerrada por defecto (D41), clave de servicio del LMS, RLS y CLS en Postgres, rol sin BYPASSRLS, CSP, límite de tasa | verificada (con una decisión abierta: secretaría solo entra por la puerta) | [portal §11](../evidencia/portal.md), [db](../evidencia/db.md), [qa-D](../reviews/2026-11-27-qa-D.md) |
| 4. Clasificación y ruteo | Elegir la capacidad adecuada | Jev con umbral 0,8 (D27), abstención directa fuera de alcance, caída al modelo registrada | verificada | [trazas](../evidencia/trazas.md), calibración en `evals/runs/` |
| 5. Recuperación / grounding | Encontrar evidencia | `buscar_hibrido` (vector bge-m3 + texto completo, D23) con vigencia; datos del alumno por consultas deterministas al LMS | verificada | [ingesta](../evidencia/ingesta.md), [db](../evidencia/db.md), [agente](../evidencia/agente.md) |
| 6. Razonamiento y decisión | Interpretar y proponer | Bucle del AI SDK con DeepSeek y Groq de respaldo (D15 a D17); el servidor resuelve el hijo y calcula las cifras, el modelo explica | verificada | [agente](../evidencia/agente.md), [evaluacion](../evidencia/evaluacion.md) |
| 7. Validación y guardrails | Verificar política, formato y sustento | Verificación de cifras, fechas y concordancia escritas por el servidor, redacción de datos personales, abstención honesta | verificada | [agente](../evidencia/agente.md) «Ajustes de cierre» y «Correcciones tras K» |
| 8. Acción y herramientas | Ejecutar capacidades autorizadas | Herramientas tipadas; justificación como solicitud con estado que decide secretaría (D31); mensaje al hijo que confirma el padre (D33); aviso y resumen por correo simulados por defecto | verificada | [portal](../evidencia/portal.md), [automatizacion](../evidencia/automatizacion.md) |
| 9. Observabilidad, evaluación y mejora | Medir y reconstruir el recorrido | `decision_log` solo de inserción con `trace_id`, trazas OTLP en MLflow con el mismo id, costo por turno, 40 casos con scorers deterministas | verificada (una corrida; sin monitoreo continuo) | [trazas](../evidencia/trazas.md), [evaluacion](../evidencia/evaluacion.md), [observabilidad](../../infra/observability/README.md) |

Seguridad y observabilidad atraviesan todas las capas.

## 9 etapas de preparación

| Etapa | Qué se resolvió | Estado | Evidencia |
|---|---|---|---|
| 1. Fundación de datos | LMS simulado con semilla determinista de 40 alumnos y corpus de políticas ficticio con versiones | verificada | [lms-mock](../evidencia/lms-mock.md), [ingesta](../evidencia/ingesta.md) |
| 2. Contratos y gobierno | Contratos Zod entre servicios, migraciones SQL, roles, RLS y CLS, matriz de 41 decisiones con su estado | verificada | `contracts/`, `db/`, [decisiones](../decisiones/decisiones.json) |
| 3. Conocimiento y recuperación | Ingesta con vigencia y búsqueda híbrida con cita de versión | verificada (corpus pequeño, sin medición de recuperación por separado) | [ingesta](../evidencia/ingesta.md) |
| 4. Orquestación | Qué decide el código (hijo, cifras, fechas), qué el modelo (redacción) y qué una persona (aprobar, enviar) | verificada | specs 007 y 009, [agente](../evidencia/agente.md) |
| 5. Modelo | Estudio del bucle del agente; DeepSeek principal y Groq de respaldo | diseñada y verificada en humo (sin benchmark comparativo de modelos) | [estudio](../estudios/2026-11-27-bucle-del-agente.md), D17 |
| 6. Seguridad y cumplimiento | Puerta cerrada, RLS, redacción hacia trazas, sin datos reales, inspecciones QA por etapa | verificada en local (sin revisión legal ni modelo de amenazas formal) | [reviews](../reviews/) |
| 7. Evaluación y calidad | 40 casos, 9 scorers, revisión humana de los fallos (33/40 por scorers, 38/40 tras revisión) | verificada (n pequeño, una corrida, casos escritos por quien construyó) | [evaluacion](../evidencia/evaluacion.md) |
| 8. Observabilidad | trace_id compartido entre decision_log y MLflow, versión de prompt, costo y latencia | verificada | [trazas](../evidencia/trazas.md) |
| 9. IA responsable y despliegue | Prompt versionado, el agente propone y una persona decide, Docker Compose con humo en verde | implementada (sin despliegue público, sin rollback probado ni runbook de soporte) | [compose](../evidencia/compose.md) |
