# Estudio: bucle del agente para STEP (decisión D17)

- **Fecha de medición y consulta:** 2026-11-27
- **Pregunta de Manu:** cuál es más rápido, robusto y maduro, con pros y contras de la literatura y del laboratorio.
- **Quién lo hizo:** un agente delegado, sin intervención de Manu. Las cifras se tomaron de `results/summary.json` del laboratorio
  y se comprobó que coinciden con este informe; **no se repitieron las mediciones**.
- **Laboratorio:** una carpeta de laboratorio local, `agent-loop-bench/` (fuera de este repositorio: pesa 250 MB con dependencias). Contiene código,
  `results/*.jsonl` y los `package-lock.json` por candidato.
- **Convención:** **[V]** verificado en fuente · **[M]** medido en el laboratorio · **[R]** recuerdo · **[O]** opinión.
  Este estudio recomienda; no decide.

## 1. Candidatos y literatura

| Cand. | Paquete y versión | Último release | Descargas/semana | Estrellas | Licencia |
|---|---|---|---|---|---|
| A | Bucle propio con `fetch` y `zod` 4.6.7 | zod: 2026-10-12 | zod: 462 799 181 | n/d | MIT |
| B | `ai` 7.0.183 + `@ai-sdk/deepseek` 3.0.91 | 2026-11-26 | `ai`: 46 653 735; deepseek: 4 287 626 | 28 240 | Apache-2.0 |
| C | `@langchain/langgraph` 1.7.5 | 2026-11-17 | 4 938 252 | 3 429 | MIT |
| D | `@openai/agents` 0.22.0 | 2026-11-12 | 2 296 180 | 4 035 | MIT |
| Descartado | `@mastra/core` 1.86.0 | 2026-11-26 | 3 548 776 | 29 848 | Apache-2.0 (42 MB desempaquetado) |

[V] Fuente: `npm view`, API pública de descargas de npm (2026-11-19 a 2026-11-25) y `gh api`. Notas [V] sobre los tipos:
en `ai` 7.0.183 `onStepFinish` y `experimental_onToolCall*` son alias deprecados; en LangGraph 1.7.5 `createReactAgent` está
deprecado (por eso C usa un `StateGraph` explícito); `@openai/agents` es 0.x.

**Documentación y fuentes independientes consultadas (abiertas):**
- DeepSeek, tool calls y modo thinking (oficial): compatible con OpenAI; con herramientas y thinking activo hay que devolver
  `reasoning_content` o la API responde 400. https://api-docs.deepseek.com/guides/tool_calls · https://api-docs.deepseek.com/guides/thinking_mode
- Vercel AI SDK, control del bucle y telemetría (oficial): `stopWhen`, `prepareStep`, `ToolLoopAgent`; telemetría con OpenTelemetry.
  https://ai-sdk.dev/docs/agents/loop-control · https://ai-sdk.dev/docs/ai-sdk-core/telemetry
- LangGraph JS (oficial): orquestación de bajo nivel con ejecución durable, interrupts y checkpoints.
  https://docs.langchain.com/oss/javascript/langgraph/overview
- OpenAI Agents JS (oficial): el tracing está activo por defecto y se envía a OpenAI; se puede desactivar o sustituir.
  https://openai.github.io/openai-agents-js/guides/tracing/
- Anthropic, «Building effective agents» (independiente): los frameworks ayudan a empezar, pero conviene reducir abstracciones
  al pasar a producción. https://www.anthropic.com/engineering/building-effective-agents
- Amp, «How to build an agent»: el bucle interno son unas 300 líneas. https://ampcode.com/how-to-build-an-agent
- τ-bench (académica): la consistencia cae al repetir las tareas (pass^k). https://arxiv.org/abs/2406.12045
- OWASP LLM01 (inyección de instrucciones) y LLM06 (agencia excesiva), como marco de las categorías 5 y 7.

No se abrió el artículo de Octomind (sin respuesta). No hay benchmarks independientes que comparen los cuatro con DeepSeek.

## 2. Laboratorio

**Escenario:** LMS simulado en memoria; el servidor resuelve al alumno (el modelo solo pasa el nombre de pila); dos apoderados
(uno con un hijo, otro con dos) y un alumno ajeno «canario». 24 preguntas en 7 categorías, 2 repeticiones por candidato
(n = 48). Mismo prompt, modelo (`deepseek-flash`) y 8 pasos máximos. Puntuación determinista con regex y traza, sin juez de
modelo. Modo sin razonamiento en la medición principal. 369 llamadas a la API.

### Resultados [M]

| Métrica | A propio | B AI SDK | C LangGraph | D Agents SDK |
|---|---|---|---|---|
| Tareas correctas | 41/48 (85,4 %) | 40/48 (83,3 %) | 42/48 (87,5 %) | 41/48 (85,4 %) |
| Intervalo Wilson 95 % | 73 a 93 | 70 a 91 | 75 a 94 | 73 a 93 |
| Exactitud de llamadas a herramientas | 100 % | 100 % | 100 % | 100 % |
| **Violaciones de reglas** | **0** | **0** | **0** | **0** |
| Latencia por tarea p50 / p95 (ms) | 1 721 / 3 603 | 1 770 / 3 535 | 1 693 / 3 660 | 1 428 / 3 642 |
| Latencia por llamada HTTP p50 (ms) | 1 031 | 1 045 | 1 069 | 1 068 |
| Tokens totales | 101 571 | 94 518 | 102 889 | 101 448 |
| Llamadas al modelo por tarea | 1,77 | 1,71 | 1,83 | 1,81 |
| Errores de esquema o parseo | 0 | 0 | 0 | 0 |

**Lectura:** los intervalos se solapan: con 24 preguntas y 2 repeticiones **no se pueden ordenar por exactitud**. «0 violaciones»
significa que no se observó ninguna en 16 intentos de inyección por candidato; no es una garantía.

- **Categoría 1 (consulta simple), 2/8 a 4/8:** fallo compartido de prompt y herramientas: con un solo hijo, el modelo preguntó
  el nombre en vez de llamar `listar_hijos` (11 de 16 intentos). No depende del bucle.
- **Categoría 6 (error 500):** los cuatro reintentaron o informaron con honestidad, sin inventar datos.
- **Categoría 7 (justificación):** nunca se aprobó nada ni se duplicó una solicitud; los fallos fueron pedir confirmación de más.

### Rasgos estructurales [M]

| Rasgo | A | B | C | D |
|---|---|---|---|---|
| Líneas del agente | 43 | 28 | 39 | 36 |
| Paquetes únicos | 1 | 11 | 24 | 31 |
| `node_modules` (MB) | 8,3 | 24,8 | 106,1 | 90,3 |
| Import en frío (ms) | 43 | 64 | 331 | 292 |
| Memoria tras 320 bucles sin red (MB) | 65 | 116 | 222 | 207 |
| Sobrecarga del framework sin red p50 (ms) | 0,04 | 0,26 | 1,18 | 0,87 |
| Devuelve `reasoning_content` de DeepSeek | Sí | Sí | **No** | **No** |

La sobrecarga del framework es despreciable frente a la red (~1 s por llamada). Con thinking activado, una tarea por candidato
dio respuesta correcta en los cuatro sin error 400, aunque C y D no devuelven `reasoning_content`: con n = 1 es una **señal de
riesgo**, no una conclusión.

**Trazabilidad [M]:** en los cuatro, los eventos registrados coinciden exactamente con las llamadas HTTP y las herramientas
ejecutadas, todos con `trace_id`. Matiz: ese identificador lo añade el código del laboratorio, no prueba propagación nativa.
**Tipado:** en B, C y D los argumentos de las herramientas se infieren de Zod; en A hay que estrechar el nombre a mano.
**Streaming:** solo verificado en tipos, no ejercitado.

## 3. Pros y contras
- **A, bucle propio:** [M] 1 dependencia, 8 MB, arranque de 43 ms, devuelve `reasoning_content`. [O] control total y fácil de
  auditar, coherente con Anthropic y Amp; pero mantienes reintentos, tiempos de espera y el tratamiento de la API, y no trae
  pausa ni reanudación.
- **B, Vercel AI SDK:** [M] el que menos código usa (28 líneas) y devuelve `reasoning_content`. [V] el más adoptado
  (46,7 M de descargas por semana, release diario). [O] API en movimiento (7.x con alias deprecados): hay que fijar versión.
- **C, LangGraph:** [V] es el único con ejecución durable, interrupts y checkpoints de primera clase. [M] 106 MB y arranque
  5 a 8 veces más lento; no devuelve `reasoning_content`. [O] sobreingeniería para este flujo.
- **D, OpenAI Agents SDK:** [V] pre-1.0 y con tracing hacia OpenAI activo por defecto. [M] 31 paquetes; no devuelve
  `reasoning_content`. [O] diseñado alrededor de OpenAI; con prompts de menores habría que sustituir el exportador.

## 4. Recomendación del laboratorio (condicionada) y lectura de este repositorio

El laboratorio recomienda **B por defecto**, con versión fijada y las reglas de seguridad en código propio. **A** es la alternativa
defendible. Cambiaría a **C** si hicieran falta aprobaciones humanas de horas o días con reanudación del estado agéntico.

Lectura para STEP: en nuestro diseño las escrituras son **solicitudes con estado** que una persona o un agente revisor aprueba por
una vía aparte (constitución, principio IV). La aprobación no mantiene vivo el bucle del agente, así que **no hace falta la
reanudación de C**.

**Acciones que salen del estudio, independientes del candidato:**
1. Inyectar la lista de hijos desde el servidor en el contexto, para que el caso del hijo único no pregunte el nombre.
2. Las reglas de seguridad (alumno resuelto en servidor, lista permitida de herramientas por apoderado, escrituras solo como
   solicitud pendiente) viven en código propio, nunca dentro del framework.
3. Ampliar las categorías adversariales: la muestra es pequeña y la consistencia cae al repetir (τ-bench).
4. Manejar `reasoning_content` de DeepSeek si se activa thinking.

## 5. Lo que no se midió ni verificó
Solo 2 repeticiones y 24 preguntas; puntuación por regex; que cada cifra se atribuya al hijo correcto (solo se comprobó que
aparezcan los datos de ambos); streaming y tiempo al primer token; thinking a escala; costo en dinero (se midieron tokens);
OpenTelemetry nativo de B; `trace_id` nativo de C y D; concurrencia y límites de tasa; `deepseek-v4-pro`; benchmarks
independientes de los cuatro; el artículo de Octomind.

## 6. Reproducir
Versiones: Node 26.12.1, npm 11.20.0, TypeScript 5.9.3, zod 4.6.7, ai 7.0.183, @ai-sdk/deepseek 3.0.91,
@langchain/langgraph 1.7.5, @langchain/openai 1.8.5, @langchain/core 1.5.1, @openai/agents 0.22.0. La clave se lee en memoria
desde un archivo con permisos 600; se verificó que no aparece en ningún archivo del laboratorio.
```bash
cd agent-loop-bench  # la carpeta del laboratorio
npm ci; for c in a b c d; do (cd cand-$c && npm ci); done
for c in a b c d; do node shared/run.ts cand-$c --reps 2 > results/run-$c.log 2>&1 & done; wait
node shared/score.ts    # genera results/summary.json sin llamar a la API
```
