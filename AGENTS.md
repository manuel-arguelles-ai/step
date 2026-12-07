# AGENTS.md — reglas para quien escriba código en este repo (persona o agente)

Este archivo es la fuente única de reglas. Otros archivos de contexto (por ejemplo `CLAUDE.md`)
solo deben referenciarlo.

## Qué es el proyecto
STEP («Startup Tecnológica Educativa Peruana»): portal de padres con un agente. **Todos los datos son
simulados**; no hay datos reales de menores. Tres servicios: `step` (app), `lms-mock` (LMS simulado) e `ingesta` (documentos, en Python).
Decisión de fondo: `docs/adr/0001-monolito-modular-y-lms-como-servicio-separado.md`.

## Método de trabajo
1. **SDD:** toda funcionalidad empieza con una especificación en `specs/NNN-nombre/` (`spec.md`,
   `plan.md`, `tasks.md`). No se escribe código de una funcionalidad sin su spec aprobada.
2. **TDD:** en `tasks.md` cada tarea de código va precedida de su prueba. Orden: prueba que falla,
   implementación mínima, refactor. Un commit de código sin su prueba no se acepta.
3. **ADR:** toda decisión de arquitectura que sea difícil de revertir va en `docs/adr/` (formato MADR) con
   alternativas y consecuencias.
4. **Jueces:** las revisiones de diseño hechas por jueces (modelos de lenguaje con un rol y una rúbrica)
   se documentan en `docs/reviews/`: brief entregado, rúbrica, veredicto y la decisión que produjo. La
   evaluación del producto vive aparte, en `evals/`. No se mezclan.
5. **Trazabilidad:** toda decisión del agente o del enrutador deja un registro con su `trace_id`.

## Comentarios que justifican decisiones
- Cuando el código materializa una decisión de la matriz (`docs/decisiones/`), un comentario corto cita su ID y explica el porqué
  en primera persona y en tono personal, por ejemplo `// D05: SQL directo porque la seguridad por filas vive en Postgres`.
- El comentario explica por qué se eligió así y qué se descartó; no repite lo que el código ya dice.
- Si la decisión cambia, el comentario y la matriz se actualizan en el mismo commit.

## Fronteras entre módulos
- `src/modules/<modulo>` expone solo `index.ts`. Importar desde la carpeta interna de otro módulo está prohibido. Lo verifica
  `tests/unit/fronteras.test.ts`, también en el CI.
- Solo `src/modules/lms` conoce el LMS. Ningún otro código usa su URL ni su esquema.
- El identificador del alumno lo resuelve siempre el servidor desde la sesión; **nunca** lo decide el modelo.
- Las cifras de notas y asistencia salen de una consulta determinista; el modelo explica, no calcula.
- Las acciones que escriben (por ejemplo, solicitar justificación) requieren confirmación explícita y
  quedan en el registro de auditoría. El agente **solicita**; una persona aprueba.

## Commits
- Formato Conventional Commits: `tipo(ámbito): qué cambió`.
- El **cuerpo explica por qué**, y enlaza la spec o el ADR cuando corresponda.
- Un commit por paso lógico. No mezclar estructura, documentación y código en un mismo commit.
- **Sin atribuciones** a herramientas o modelos en commits, PRs ni documentos (sin `Co-authored-by`
  de ningún bot).

## Secretos
- Nunca en el repo ni en logs. Solo en variables de entorno; `.env.example` lleva nombres sin valores.
- No imprimir claves en la terminal ni en la salida de las pruebas.

## Skills de calidad (D18)
Además de las `speckit-*`, `.claude/skills/` tiene cinco skills propias de calidad, escritas para STEP. Todas observan y dejan
evidencia con oráculos que no son un modelo de lenguaje; ninguna arregla: un hallazgo se cierra con su spec y su prueba en rojo.
- `qa-step-recorrido`: guion y ejecución del recorrido del padre y de secretaría con la puerta de pruebas (cifras = LMS, `decision_log`
  con `trace_id`, solicitud con su estado).
- `qa-step-sondeo-seguridad`: sondas en vivo contra el portal local (alumno ajeno, puerta, cabeceras falsas, CSRF, inyección, RLS,
  redacción en MLflow) con tabla PASA/FALLA/BLOQUEADA. `uv run --python 3.12 python -I .claude/skills/qa-step-sondeo-seguridad/sondeo.py`
- `qa-step-cobertura`: matriz decisión/spec → prueba con el estado de la corrida de hoy y sus huecos (`matriz.py`).
- `qa-step-visual`: revisión a 390 y 1440 px con los criterios de `docs/diseno.md`.
- `juez-step`: genera jueces que simulan actores (padres, secretaría, revisor técnico) y documenta el veredicto en `docs/reviews/`.
Las salidas locales van a `.qa/` (ignorada por git); lo que se conserva, a `docs/evidencia/`. Última validación: `docs/evidencia/qa-skills.md`.

## Comandos
Arranque local, Docker Compose, pruebas por servicio y evaluación: secciones «Cómo arrancarlo» y «Pruebas» del [README](README.md).
Antes de dar algo por hecho: `npx tsc --noEmit` y las pruebas del servicio que tocaste, con la salida guardada en `docs/evidencia/`.
