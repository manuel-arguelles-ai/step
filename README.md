# STEP — Startup Tecnológica Educativa Peruana

[![CI](https://github.com/manuel-arguelles-ai/step/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/manuel-arguelles-ai/step/actions/workflows/ci.yml)

Portal de padres con un agente de IA para una institución educativa: consulta de asistencia, notas y
sílabo, políticas de la institución (RAG) y solicitudes como la justificación de inasistencias.

> **Estado (27-nov-2026): demostración local completa, con datos 100 % simulados.** Las etapas A a K y las mejoras posteriores
> (specs 015 a 019) están construidas con su especificación, sus pruebas en rojo y en verde y su evidencia ejecutada en
> `docs/evidencia/`. No hay despliegue público.

| Etapa | Qué es | Spec | Evidencia |
|---|---|---|---|
| A | LMS simulado (NestJS + Prisma + SQLite) con semilla determinista | 001 a 005 | [lms-mock](docs/evidencia/lms-mock.md) |
| B | Capa de datos: Postgres 17 + pgvector, RLS y CLS, `decision_log` solo de inserción, búsqueda híbrida | 006 | [db](docs/evidencia/db.md) |
| C | Conector del LMS y agente (AI SDK, DeepSeek con Groq de respaldo, herramientas con Zod) | 007 | [agente](docs/evidencia/agente.md) |
| D | Autenticación (Google y puerta de pruebas) y portal de padres con chat y panel de secretaría | 008 | [portal](docs/evidencia/portal.md) |
| E | Enrutador Jev, registro de decisiones y trazas OTLP en MLflow | 009 | [trazas](docs/evidencia/trazas.md) |
| F | Ingesta documental en Python (SHA-256, PyMuPDF, OCR, vigencia, bge-m3) | 010 | [ingesta](docs/evidencia/ingesta.md) |
| G | Servidor MCP con lectura y solicitudes | 011 | [mcp](docs/evidencia/mcp.md) |
| H | Aviso a secretaría y resumen semanal por correo, simulados por defecto | 012 | [automatizacion](docs/evidencia/automatizacion.md) |
| I | Evaluación del agente: 40 casos, scorers deterministas, corridas en MLflow | 013 | [evaluacion](docs/evidencia/evaluacion.md) |
| J | Docker Compose con humo | 014 | [compose](docs/evidencia/compose.md) |
| K | Validación de punta a punta con DeepSeek real (12 de 12) | — | [punta a punta](docs/evidencia/punta-a-punta.md) |

Después de K:

| Mejora | Qué es | Spec | Evidencia |
|---|---|---|---|
| Libreta | Inicio como libreta de un vistazo: fichas por evaluación, conducta, comentario del docente y «Atender ahora» | 015 | [portal](docs/evidencia/portal.md), [libreta R13](docs/evidencia/libreta-r13.md) |
| Prompt | System prompt versionado como archivo con 9 componentes, id y hash por turno, rollback por variable | 016 | [prompt](docs/evidencia/prompt.md) |
| CI | GitHub Actions con un job de Node y otro de Python | 017 | [ci](docs/evidencia/ci.md) |
| Reranking | Reranker LLM listwise tras la búsqueda híbrida, medido antes de activarlo (D42) | 018 | [reranking](docs/evidencia/reranking.md), [estudio](docs/estudios/2026-11-27-cross-encoder-vs-llm-reranker.md) |
| Cola | Ritmo de peticiones a DeepSeek, Groq y Jev con reintento único y aviso al padre | 019 | [cola](docs/evidencia/cola-modelo.md) |
| Skills de calidad | Sondeo de seguridad, cobertura, recorrido, revisión visual y jueces (D18) | — | [qa-skills](docs/evidencia/qa-skills.md) |

Revisiones de QA y de diseño: [`docs/reviews/`](docs/reviews/). Mapeo a capas y etapas: [`docs/framework/`](docs/framework/).

## Arquitectura en una línea
Tres servicios separados: **`step`** (portal Next.js + agente, enrutador de intenciones, RAG, trazas), **`lms-mock`**
(LMS simulado con API propia) e **`ingesta`** (Python: documentos de políticas, OCR y embeddings). El portal habla con el LMS
solo por HTTP a través de un conector.
Detalle y alternativas descartadas: [ADR 0001](docs/adr/0001-monolito-modular-y-lms-como-servicio-separado.md) y
[ADR 0003](docs/adr/0003-servicio-de-ingesta-documental-en-python.md). Estado de cada decisión: `docs/decisiones/decisiones.json`.
Diagramas de los tres servicios y secuencias del chat (Archify, con PNG y Mermaid): [`docs/diagramas/`](docs/diagramas/).

## Mapa del repositorio

| Carpeta | Contenido |
|---|---|
| `specs/` | Una carpeta por funcionalidad con `spec.md`, `plan.md` y `tasks.md` (desarrollo guiado por especificaciones) |
| `.specify/` | Constitución y plantillas del flujo de especificaciones |
| `docs/adr/` | Decisiones de arquitectura, una por archivo, con alternativas y consecuencias |
| `docs/reviews/` | Revisiones de diseño por jueces: brief, rúbrica, veredicto y decisión resultante |
| `docs/framework/` | Mapeo del proyecto a las 9 capas de arquitectura y las 9 etapas de preparación |
| `docs/diagramas/` | Diagramas por servicio y secuencias del chat: especificación Archify (`.json`), página interactiva (`.html`), PNG y Mermaid |
| `src/app`, `src/components` | Portal web (Next.js, App Router, TypeScript) |
| `src/modules/` | `lms` (conector), `db`, `agent`, `intent-router`, `trace`, `auth`, `portal`, `automatizacion`, `formato`, `rag` (reranking) y `cola` (ritmo de peticiones a los modelos) |
| `prompts/` | System prompt del agente de padres, una versión por archivo, con la activa en `activa.json` y su CHANGELOG |
| `services/lms-mock/` | LMS simulado, servicio independiente con su propia base |
| `services/ingesta/` | Servicio de ingesta documental en Python: SHA-256, PDF nativos y escaneados, vigencia, embeddings |
| `services/mcp/` | Servidor MCP (stdio) con lectura del LMS y solicitudes con estado |
| `contracts/` | Esquemas Zod, fuente única de los contratos entre servicios y de las herramientas del agente |
| `db/` | Esquema, migraciones y datos de semilla |
| `evals/` | Conjuntos de prueba (`datasets/`), scorers (`lib/`), corridas anotadas (`runs/`) y calibración de Jev |
| `tests/` | Unitarias, de integración y de extremo a extremo |
| `infra/`, `compose.yaml` | Docker Compose y observabilidad (MLflow local con OpenTelemetry) |
| `scripts/` | Arranque local (`dev.sh`), MLflow, automatización, humo de Compose y validación de punta a punta |
| `.github/` | Integración continua en GitHub Actions: un job de Node y otro de Python (ver su README) |
| `.tours/` | Recorridos guiados del código (CodeTour) por los procesos principales |
| `.claude/skills/` | Skills del flujo de especificaciones (`speckit-*`) y las de calidad propias de STEP (ver AGENTS.md) |

## Cómo arrancarlo
Requisitos: Node 22 o más, Python 3.12 con `uv` (ingesta), Postgres 17 con pgvector y, para la búsqueda de políticas, Ollama con `bge-m3`.
Las claves (DeepSeek, Groq, Jev, Google, Resend) van solo por variables de entorno; `.env.example` lista los nombres.

```bash
npm ci && (cd services/lms-mock && npm ci) && (cd db && npm ci) && (cd contracts && npm ci)
db/dev/up.sh && (cd db && npm run migrate)    # Postgres aislado en 127.0.0.1:5433
scripts/mlflow.sh up                          # opcional: MLflow en 127.0.0.1:5055
STEP_TEST_AUTH=1 scripts/dev.sh --resembrar   # lms-mock en 3100 y portal en http://localhost:3000 con la puerta de pruebas
```
Sin `STEP_TEST_AUTH=1` solo se entra con Google. En contenedores: `docker compose up -d --build` (ver `infra/compose/README.md`).

## Pruebas
```bash
npx tsc --noEmit && npx vitest run            # app: unit, integración (lms-mock real + Postgres) y portal
(cd services/lms-mock && npx vitest run)      # LMS simulado
(cd db && npm test)                           # capa de datos
(cd services/mcp && npx vitest run)           # servidor MCP
(cd evals && npx vitest run)                  # scorers y dataset de evaluación
(cd services/ingesta && uv run pytest)        # ingesta
npx playwright test                           # e2e con el modelo simulado
scripts/compose-smoke.sh                      # humo de Docker Compose
```
Los humos con modelos reales se saltan sin su clave. En cada push y PR a `main` el CI (`.github/workflows/ci.yml`, D39) corre todo lo
anterior salvo el e2e y el humo de Compose. La validación de punta a punta con DeepSeek real: `scripts/k-punta-a-punta.sh`.

## Método
- **SDD y TDD:** especificación primero, luego prueba, luego código.
- **ADR** para decisiones difíciles de revertir.
- **Jueces documentados:** cada revisión deja sus entradas, su veredicto y qué cambió por ella.
- **Trazabilidad:** cada decisión del agente se registra y se puede reconstruir.
- Reglas completas para quien contribuya, persona o agente: [AGENTS.md](AGENTS.md).
