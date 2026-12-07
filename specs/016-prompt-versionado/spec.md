# 016 · System prompt del agente: 9 componentes, versionado y fuera del código

## Objetivo
Que el system prompt del agente de padres sea un artefacto versionado del repositorio (no un template literal) con estructura de 9 componentes,
y que cada respuesta registre exactamente qué texto se usó (versión, variante por modo y hash). Pedido de Manu (27-nov ~09:00).

## Requisitos
- R1: `prompts/agente-padres/<version>.md` con frontmatter (`version`, `fecha`, `autor`, `cambios`, `eval_run`, `estado: activa|retirada`, `estructura`) y cuerpo.
- R2: la versión `2026-11-27.4` reconstruida como archivo: renderiza **idéntico** al texto que generaba `sistema.ts` (prueba contra un golden tomado antes del cambio). Queda `retirada`.
- R3: la versión `2026-11-27.5` con 8 secciones XML en orden (`rol`, `objetivo`, `contexto`, `fuente`, `formato`, `instrucciones`, `ejemplos`; los delimitadores son las propias
  etiquetas y todo dato variable va dentro de `<hoy>` e `<hijos>`). El componente 9 (iteración) es el proceso: versión + CHANGELOG + corrida de evaluación.
- R4: variantes por modo con bloques `{{#modo crear}}…{{/modo}}`; cada variante tiene id `<version>/<modo>` y SHA-256 de su plantilla (sin datos del padre).
- R5: `prompts/agente-padres/activa.json` apunta a la versión activa; `STEP_PROMPT_VERSION` la fija sin tocar código (rollback).
- R6: cargador con Zod: frontmatter válido, secciones obligatorias presentes y en orden (si `estructura: 9-componentes`), sin variables sin resolver, variable desconocida = error.
  Devuelve `{ texto, version, variante, hash, id }`.
- R7: `decision_log.prompts_version`, la etiqueta `step.prompt_version` de MLflow y `ResultadoAgente.promptVersion` guardan `version/variante#hash8`. `/api/salud` muestra la versión activa y sus variantes.
- R8: `next.config.ts` incluye `prompts/**` en el trazado del standalone y el `Dockerfile` copia la carpeta al build.
- R9: corrida de evaluación real con la versión nueva, comparada por scorer con `751710f223be480fb29f5100515a2b78`; tabla en evidencia y CHANGELOG.

## Fuera de alcance
Cambiar scorers o el conjunto de evaluación. Tocar los módulos de la libreta (spec 015, en paralelo).
