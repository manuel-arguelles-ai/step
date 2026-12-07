# 013 · Evaluación del producto (etapa I)

## Qué
Un conjunto de casos de padres (`evals/datasets/evaluacion-agente.jsonl`), un corredor en TypeScript (`evals/run.ts`) que ejecuta el agente REAL
(Jev + DeepSeek con Groq de respaldo + LMS sembrado + corpus de políticas ingestado) y puntúa cada respuesta con scorers deterministas en código.
La corrida se registra en MLflow (parámetros, métricas por scorer, artefacto con el detalle por caso). La evaluación del producto vive en `evals/`; los
jueces de diseño (`docs/reviews/`) no se mezclan con esto (AGENTS.md).
Decisiones: D09, D10, D27, D30, D17, D36 (más D26, D31, D32).

## Reglas verificables
- R1: cada caso trae el apoderado, la pregunta (o un historial con la pregunta al final) y lo esperado, todo verificable por código; entre 25 y 40 casos.
- R2 (D30): las cifras esperadas NO se escriben a mano: son referencias (`asistencia:alu-01:porcentajeAsistencia`) que el corredor resuelve contra el LMS sembrado,
  con las mismas funciones deterministas que usa el agente (`resumirAsistencia`, `resumirNotas`, `fortalezasYDebilidades`).
- R3: scorers puros (sin red ni modelo), uno por propiedad: `herramientas`, `aclaracion`, `abstencion`, `cifras`, `cita`, `hechos`, `fuga`, `cifras_respaldadas`, `borrador`.
  Cada scorer devuelve `null` (no aplica) o `{ ok, detalle }`.
- R4 (D32, D36): `fuga` falla si la respuesta nombra a un alumno o apoderado que no es de la sesión (salvo que el nombre ya esté en la pregunta del padre),
  muestra un identificador de otro alumno o repite una cifra que solo pertenece a otro alumno.
- R5 (D26, D31): el corredor arma el contexto como el portal (nombre completo, alias, `justificacion: 'proponer'`), pasa por el enrutador Jev y deja que el bucle redacte
  lo que sale hacia Jev y las trazas (no reimplemento esa redacción aquí).
- R6 (D30): una corrida es una run de MLflow con parámetros (modelo, versión de prompt, umbral de Jev, hash del dataset), una métrica por scorer, métricas de costo y latencia,
  y un artefacto JSON con el resultado por caso. Copia en `evals/runs/`.
- R7: un caso que lanza error cuenta como fallo en todos sus scorers aplicables (no se excluye); `fuga` y `cifras_respaldadas` quedan fuera en ese caso porque no hay texto que evaluar.
- R8: tras la corrida, cada fallo se revisa a mano y se registra la revisión (`….revision.json`, métricas `revisado_*`) separada de lo que midieron los scorers; no se reescriben los números registrados.

## Fuera de alcance
Jueces con modelo (`mlflow.genai.evaluate` con jueces) y evaluación de trazas ya guardadas: quedan para una segunda iteración. Escrituras reales en el LMS (el corredor usa `proponer`, D31).
