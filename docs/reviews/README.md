# docs/reviews

Revisiones hechas por jueces e inspectores independientes (modelos de lenguaje con un rol y una rúbrica, sin acceso a la hipótesis de quien
construyó). Un archivo por revisión con: fecha, rol y rúbrica, brief entregado, veredicto y la decisión que produjo. Separado de `evals/`,
que mide el producto.

| Archivo | Qué revisó | Veredicto |
|---|---|---|
| [2026-11-27-qa-A-y-B.md](2026-11-27-qa-A-y-B.md) | Inspección QA del LMS simulado y la capa de datos | Apta con observaciones |
| [2026-11-27-qa-F.md](2026-11-27-qa-F.md) | Inspección QA de la ingesta documental | Apta con observaciones |
| [2026-11-27-qa-C.md](2026-11-27-qa-C.md) | Inspección QA del conector y el agente | Apta con observaciones |
| [2026-11-27-qa-E.md](2026-11-27-qa-E.md) | Inspección QA del enrutador Jev, decision_log y trazas | Apta con observaciones |
| [2026-11-27-juez-1.md](2026-11-27-juez-1.md) | Juez de diseño 1 del portal | Aprobado con cambios (3,7/5) |
| [2026-11-27-qa-D.md](2026-11-27-qa-D.md) | Inspección QA de la autenticación y el portal | Apta con observaciones |
| [2026-11-27-qa-G-H.md](2026-11-27-qa-G-H.md) | Inspección QA del servidor MCP, la automatización y el correo | Apta con observaciones |
| [2026-11-27-juez-2.md](2026-11-27-juez-2.md) | Juez de diseño 2 (rejuicio del portal y del correo) | Aprobado con cambios (4,2/5) |

## Rúbrica común de las inspecciones QA
1. Conformidad con las decisiones D01 a D41 (cada desviación cita su ID).
2. Seguridad: saltarse RLS, leer un alumno ajeno, abrir la puerta de pruebas sin la variable, inyección de instrucciones.
3. Calidad de las pruebas: mutación manual de 3 a 5 casos; una mutación que sobrevive es un hallazgo.
4. Trazabilidad: cada decisión del agente deja su fila en `decision_log` con `trace_id`.
5. Comentarios que citan el ID de la decisión y coinciden con ella.

Desde el 27-nov los jueces se generan con la skill del proyecto `juez-step` (elenco de actores, brief por actor, síntesis con
bloqueantes) y las inspecciones se apoyan en `qa-step-sondeo-seguridad` y `qa-step-cobertura` (ver `AGENTS.md`, sección «Skills de calidad»).

Cada hallazgo se arregló con TDD (prueba en rojo primero) o se documentó con su motivo. El rojo, las mutaciones y el verde de cada cierre
están en `docs/evidencia/`. Capturas antes y después: `capturas/`.
