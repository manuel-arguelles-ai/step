# 009 · Tareas (cada tarea de código va precedida de su prueba)

- [x] T1 Prueba (rojo): cliente Jev (contrato Zod, criterios completos, errores tipados, tiempo) y enrutador (0,79 / 0,8, caída, categoría desconocida) (R1, R3).
- [x] T2 Implementación `src/modules/intent-router`.
- [x] T3 Prueba (rojo): bucle con enrutador: fuera de alcance sin modelo ni herramientas, pista restringe herramientas, caída registrada (R1 a R3).
- [x] T4 Prueba (rojo): mapeo evento -> fila, hash sin texto, redacción, atributos de traza sin correo, trace id OTel (R4, R5).
- [x] T5 Implementación `src/modules/trace` y cableado mínimo en `agent`.
- [x] T6 Prueba (rojo) de integración: Postgres `step_e_test` (inserta con contexto; `step_app` no lee ni borra; sesion_tipo ajeno rechazado) y MLflow real.
- [x] T7 `scripts/mlflow.sh`, experimento `step-agente`, conversación con modelo simulado -> N filas + 1 traza con la etiqueta.
- [x] T8 Calibración de Jev (30 a 40 preguntas, llamadas reales) y su resultado en la evidencia.
- [x] T9 Corrida real: DeepSeek + Jev + MLflow + `decision_log` con su `trace_id` en ambos lados.
- [x] T10 `npm test` y `npx tsc --noEmit` verdes, README, evidencia `docs/evidencia/trazas.md`.

Nota: la prueba de integración (T6, T7) se escribió después de la implementación; su rojo se demostró con mutaciones (ver `docs/evidencia/trazas.md`, sección 3).
