# Constitución de STEP

## Principios fundamentales

### I. Especificación primero (SDD)
Toda funcionalidad empieza con una especificación en `specs/NNN-nombre/` (`spec.md`, `plan.md`, `tasks.md`).
No se escribe código de una funcionalidad sin su spec. El plan registra la decisión de estructura y la
revisión contra esta constitución. Los cambios de alcance se hacen primero en la spec y después en el código.

### II. Prueba primero (TDD) — NO NEGOCIABLE
Ciclo obligatorio: prueba escrita → prueba que falla → implementación mínima → refactor. En `tasks.md` cada
tarea de código va precedida de su prueba. Un commit de código sin su prueba no se acepta. Spec Kit trata
las pruebas como opcionales por defecto; en este proyecto **son obligatorias**.

### III. Servicios separados, una frontera
Cada servicio es independiente y tiene su propia base de datos. La aplicación y el LMS simulado hablan solo por HTTP a través
de `src/modules/lms`; ningún otro módulo conoce la URL ni el esquema del LMS. Dentro de la aplicación, cada módulo expone solo
su `index.ts`. (ADR 0001.)

### IV. La verdad sale del servidor
- El identificador del alumno lo resuelve el servidor desde la sesión; el modelo nunca lo decide.
- Las cifras de notas y asistencia salen de una consulta determinista; el modelo explica, no calcula.
- Si no hay política o dato que respalde una respuesta, el agente lo dice y escala a una persona; no rellena.
- Toda acción que escribe se registra como **solicitud con estado** y requiere confirmación explícita. Quién decide depende
  del tipo: las justificaciones de inasistencia las aprueba la institución; los mensajes al hijo los decide el padre, que
  elige si los lee solo su hijo o también los docentes.

### V. Toda decisión deja rastro
Cada decisión del enrutador de intenciones y del agente se registra con su `trace_id`, entrada, decisión,
versión del modelo y de los prompts, herramienta elegida, evidencia usada, costo y latencia. Una respuesta
debe poder reconstruirse. La trazabilidad respalda las 9 capas de arquitectura y las 9 etapas de preparación.

### VI. Evidencia honesta
Los datos son simulados y así se declara. El estado de cada capa y etapa es uno de: sin evaluar, diseñada,
implementada, verificada, operada, no aplicable (con justificación). Las revisiones por jueces se documentan
en `docs/reviews/` con brief, rúbrica, veredicto y decisión resultante; la evaluación del producto vive en
`evals/`. Un veredicto de juez es una señal de debilidades, no una prueba de éxito.

### VII. Secretos y datos
Ningún secreto en el repositorio ni en la salida de comandos. `.env.example` lista nombres, nunca valores.
Ningún dato real de menores, en ninguna etapa del proyecto.

## Restricciones de tecnología
La pila se elige para responder a las necesidades del producto, y cada elección se justifica en un ADR dentro de
`docs/adr/`. Esta constitución no repite la lista de tecnologías, para no quedar desactualizada cuando una decisión cambie.

## Flujo de desarrollo
- Conventional Commits: el título dice qué cambió; el cuerpo, por qué, con enlace a la spec o al ADR.
- Un commit por paso lógico; sin atribuciones a herramientas o modelos.
- Toda decisión de arquitectura difícil de revertir lleva su ADR (MADR) con alternativas y consecuencias.
- `speckit-analyze` y `speckit-converge` se ejecutan antes de dar una funcionalidad por terminada.

## Gobernanza
Esta constitución prevalece sobre otras prácticas. Se enmienda con un commit que explique el cambio y su
motivo, y que actualice la versión.

**Versión**: 1.0.0 | **Ratificada**: 2026-11-27 | **Última enmienda**: 2026-11-27
