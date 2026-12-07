# Diagramas de STEP

Cada diagrama está en tres formas: la especificación (`*.json`, la fuente), la página interactiva (`*.html`, se abre en el navegador con
animación, vistas guiadas y modo presentación) y una imagen (`png/`) para leerlo aquí mismo. Las secuencias del chat están además en
Mermaid en [chat-secuencias.mermaid.md](chat-secuencias.mermaid.md), que GitHub dibuja solo.

Todo sale del código de este repositorio: cada caja, flecha y nombre existe en `src/`, `services/` o `db/`. Lo que no estaba en el código quedó fuera.
Se generan con [Archify](https://github.com/tt-a1i/archify): `archify validate <tipo> <spec>.json` y `archify deliver <tipo> <spec>.json`.

## Panorama: los tres servicios
`step` (Next.js con el agente), `lms-mock` (NestJS, Prisma y SQLite) e `ingesta` (Python), con Postgres y pgvector, MLflow y los proveedores externos;
fronteras de confianza entre el navegador, la máquina local y los proveedores. [Abrir interactivo](panorama.architecture.html)

![Panorama de arquitectura](png/panorama.architecture.png)

## Solución agéntica: agente e ingesta en paralelo
Solo las dos soluciones del agente: la de arriba (portal → Jev → bucle del agente → modelos, herramientas y verificaciones, con su rastro) y la de abajo
(PDF → SHA-256 → PyMuPDF u OCR → fragmentos → vigencias), que se encuentran únicamente en Postgres + pgvector y en bge-m3. [Abrir interactivo](agentica.architecture.html)

![Solución agéntica](png/agentica.architecture.png)

## Componentes y dónde viven
Vista de despliegue de la solución agéntica: la laptop con Docker Compose (Colima), donde viven step, lms-mock, MLflow, Postgres con pgvector y la ingesta
(S1 agente, S2 ingesta, compartido), Ollama con bge-m3 en el host y los proveedores externos. El VPS de Hetzner aparece como opcional, sin desplegar (D13).
[Abrir interactivo](despliegue.architecture.html)

![Componentes y dónde viven](png/despliegue.architecture.png)

## LMS simulado: cómo sirve los datos
Semilla determinista → SQLite con Prisma → API `/v1` con clave de servicio y `x-guardian-id` (403 si el alumno no es del apoderado) → conector
`src/modules/lms` validado con Zod, el único módulo que conoce el LMS (ADR 0001). [Abrir interactivo](lms.dataflow.html)

![LMS simulado](png/lms.dataflow.png)

## Ingesta de políticas: del PDF a la cita
SHA-256 para no reprocesar → PyMuPDF o Tesseract OCR → fragmentos → embeddings bge-m3 → Postgres con vigencias (la versión nueva cierra la anterior) →
`buscar_hibrido` y reranking LLM listwise (D42). [Abrir interactivo](ingesta.dataflow.html)

![Ingesta de políticas](png/ingesta.dataflow.png)

## Chat: un turno de punta a punta
Ruta con sesión, CSRF, rol y Zod → límite de tasa → hijos resueltos por el servidor → Jev (umbral 0,8 o abstención sin modelo) → bucle del agente →
cola y modelos (DeepSeek, Groq de respaldo) → herramientas → verificaciones del servidor → respuesta, `decision_log` y traza en MLflow con el mismo `trace_id`.
[Abrir interactivo](chat.workflow.html)

![Flujo de un turno del chat](png/chat.workflow.png)

## Chat: secuencias

### Consulta de asistencia y promedio (con la variante de dos hijos)
[Abrir interactivo](chat-consulta.sequence.html)

![Secuencia de consulta](png/chat-consulta.sequence.png)

### Justificar una falta: el agente propone, el padre confirma, secretaría decide (D31)
[Abrir interactivo](chat-justificacion.sequence.html)

![Secuencia de justificación](png/chat-justificacion.sequence.png)

### Pregunta de política: búsqueda híbrida, reranking y cita o abstención
[Abrir interactivo](chat-politica.sequence.html)

![Secuencia de política](png/chat-politica.sequence.png)

## Versión draw.io
Dos vistas editables en [`drawio/step.drawio`](drawio/step.drawio), generadas desde [`drawio/spec.json`](drawio/spec.json) con una skill de diagramas de arquitectura
que pasa un lint antes de escribir (flechas que no cruzan cajas, un número por paso, transversales declaradas). Los hechos salen del código y de
`compose.yaml`; todo son cajas rotuladas porque ningún componente es un servicio de nube con ícono oficial.

### Turno del chat
![Turno del chat](drawio/turno-del-chat.png)

### Componentes y dónde viven
![Componentes y dónde viven](drawio/componentes-y-despliegue.png)
