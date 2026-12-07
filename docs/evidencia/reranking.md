# Evidencia · 018 reranking tras la búsqueda híbrida (D42)

Fecha: 2026-11-27, hora de Lima. Decisiones: D42 (nueva), D23, D28, D29, D30, D15. Spec: `specs/018-reranking/`.

## 1. Rojo
### 1a. Sin el módulo (las pruebas se escribieron antes que el código)
```
Fri Nov 27 09:45:49 -05 2026
 FAIL  |unit| tests/unit/reranking.test.ts [ tests/unit/reranking.test.ts ]
Error: Cannot find package '@/modules/rag' imported from tests/unit/reranking.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```
### 1b. Con un esqueleto que exporta los nombres y lanza «sin implementar» (rojo de comportamiento)
`npx vitest run --project unit tests/unit/reranking.test.ts`
```
Fri Nov 27 09:45:58 -05 2026
     × conserva el orden RRF, corta en k y no degrada 2ms
     × reordena según la salida del modelo, completa con el orden RRF y corta en k 0ms
     × a igual puntaje respeta el orden que dio el modelo, y acepta el JSON entre cercas de código 0ms
     × salida inválida (texto que no es JSON): degrada al orden RRF 0ms
     × salida inválida (puntaje fuera de 0 a 3): degrada al orden RRF 0ms
     × salida inválida (índice fuera de rango): degrada al orden RRF 0ms
     × salida inválida (índice repetido): degrada al orden RRF 0ms
     × si tarda más que el timeout, degrada sin esperar al modelo 0ms
     × si el proveedor falla, degrada con motivo error 0ms
     × sin clave de DeepSeek ni modelo inyectado, degrada sin llamar a nadie 0ms
     × con un modelo del AI SDK llama una sola vez con temperatura 0 0ms
     × con un solo candidato o ninguno no llama al modelo 0ms
     × por defecto usa el reranker que fijó D42, 20 candidatos y el k de quien llama 0ms
     × lee STEP_RERANKER, STEP_RERANK_CANDIDATOS, STEP_RERANK_K y STEP_RERANK_TIMEOUT_MS 0ms
     × un valor desconocido es un error de configuración, no un silencio 2ms
     × rerankerDesdeConfig arma la implementación pedida 0ms
     × con ninguno pide solo k a buscar_hibrido y no avisa reordenamiento 0ms
     × con reranker pide los candidatos, reordena, corta en k y conserva título, versión y vigencia 1ms
     × abre un span RERANKER en el turno abierto del trace_id, sin texto 1ms
     × emite un evento reranking con el trace_id, el modelo, la latencia y los ids 2ms
     × eventoAFila lo guarda como tipo y capa herramienta (CHECK de 003) y estima el costo por tokens 0ms
     × turnoAbierto devuelve el turno mientras dura y nada después de fin() 3ms
 Test Files  1 failed (1)
      Tests  22 failed (22)
```
`npx vitest run -c evals/vitest.config.ts evals/tests/recuperacion.test.ts`
```
Fri Nov 27 09:45:59 -05 2026
     × rangoDelEsperado da la posición 1-based del primer acierto, o null 2ms
     × hit@1, hit@3, hit@5 y MRR@5 sobre varios casos 0ms
     × MRR@k ignora aciertos más allá de k 0ms
     × la clave de fragmento es título, versión y orden 0ms
     × entre 15 y 25 consultas con ids únicos y esquema estricto 0ms
     × cada esperado apunta a un documento vigente del corpus 0ms
     × cubre las cinco políticas vigentes 0ms
 Test Files  1 failed (1)
      Tests  7 failed (7)
```
### 1c. Rojo por un hallazgo de la primera corrida real
La primera corrida (09:49) con DeepSeek dio mediana 6 661 ms y 9 de 23 búsquedas degradadas por timeout, y el AI SDK avisó que la temperatura
no tiene efecto con el razonamiento de DeepSeek encendido (su valor por defecto). Añadí la aserción de `thinking: disabled` y la ejecuté antes del arreglo:
```
Fri Nov 27 09:52:20 -05 2026
     × con un modelo del AI SDK llama una sola vez con temperatura 0 13ms
AssertionError: expected undefined to match object { deepseek: { thinking: { …(1) } } }
 Test Files  1 failed (1)
      Tests  1 failed | 21 passed (22)
```
Esa corrida se detuvo a mitad (no se registró en MLflow); queda solo como motivo del arreglo.

## 2. Verde
`npx vitest run --project unit tests/unit/reranking.test.ts --reporter=verbose` (recortado: 22 de 22)
```
Fri Nov 27 09:52:27 -05 2026
 ✓ |unit| tests/unit/reranking.test.ts > R1 reranker ninguno (línea base RRF) > conserva el orden RRF, corta en k y no degrada 1ms
 ✓ |unit| tests/unit/reranking.test.ts > R2 y R3 reranker llm-listwise > reordena según la salida del modelo, completa con el orden RRF y corta en k 1ms
 ✓ |unit| tests/unit/reranking.test.ts > R2 y R3 reranker llm-listwise > a igual puntaje respeta el orden que dio el modelo, y acepta el JSON entre cercas de código 0ms
 …
 Test Files  1 passed (1)
      Tests  22 passed (22)
```
Raíz completa, con `llm-listwise` ya por defecto: `npx vitest run`
```
Fri Nov 27 09:54:42 -05 2026
 Test Files  26 passed | 2 skipped (28)
      Tests  373 passed | 4 skipped (377)
```
(Antes de esta spec eran 326 + 4 saltadas; la diferencia incluye mis 22 pruebas y las de las specs que avanzaban en paralelo.)
`npx vitest run -c evals/vitest.config.ts`
```
Fri Nov 27 09:55:06 -05 2026
 Test Files  4 passed (4)
      Tests  64 passed (64)
```
`npx tsc --noEmit` (raíz) y `npx tsc --noEmit -p evals/tsconfig.json`: sin errores.

## 3. Evaluación de recuperación (corrida real)
Comando: `MLFLOW_TRACKING_URI=http://127.0.0.1:5055 MLFLOW_EXPERIMENT_ID=1 npx tsx evals/recuperacion.ts --repeticiones 3`
Base `step` en solo lectura (`default_transaction_read_only=on`), Ollama `bge-m3`, 23 consultas, 20 candidatos, k=5.
Antes de medir, el script verifica cada etiqueta contra la base: el fragmento (título, versión, orden) existe, está vigente y contiene la cita copiada.
```
Fri Nov 27 09:52:34 -05 2026   (las horas entre corchetes del script están en UTC: 14:52 UTC = 09:52 Lima)
[14:52:35] 23 consultas; 21 fragmentos esperados verificados contra la base (36 fragmentos en total)
[14:52:37] ninguno#1: hit@1 0.913 · hit@3 1 · hit@5 1 · MRR@5 0.949 · p50 1 ms · degradados 0
[14:53:11] llm-listwise#1: hit@1 1 · hit@3 1 · hit@5 1 · MRR@5 1 · p50 1391 ms · degradados 0
[14:53:41] llm-listwise#2: hit@1 1 · hit@3 1 · hit@5 1 · MRR@5 1 · p50 1324 ms · degradados 0
[14:54:15] llm-listwise#3: hit@1 1 · hit@3 1 · hit@5 1 · MRR@5 1 · p50 1432 ms · degradados 0
[14:54:15] resultado guardado en evals/runs/recuperacion-2026-11-27T14-54-15.json
┌─────────┬──────────────────┬───────┬───────┬───────┬───────┬───────┬────────┬────────┬────────────┬───────────┐
│ (index) │ variante         │ hit@1 │ hit@3 │ hit@5 │ MRR@5 │ doc@1 │ p50 ms │ p95 ms │ degradados │ USD total │
├─────────┼──────────────────┼───────┼───────┼───────┼───────┼───────┼────────┼────────┼────────────┼───────────┤
│ 0       │ 'ninguno#1'      │ 0.913 │ 1     │ 1     │ 0.949 │ 1     │ 1      │ 1      │ 0          │ 0         │
│ 1       │ 'llm-listwise#1' │ 1     │ 1     │ 1     │ 1     │ 1     │ 1391   │ 2240   │ 0          │ 0.005835  │
│ 2       │ 'llm-listwise#2' │ 1     │ 1     │ 1     │ 1     │ 1     │ 1324   │ 1469   │ 0          │ 0.005835  │
│ 3       │ 'llm-listwise#3' │ 1     │ 1     │ 1     │ 1     │ 1     │ 1432   │ 1946   │ 0          │ 0.005835  │
└─────────┴──────────────────┴───────┴───────┴───────┴───────┴───────┴────────┴────────┴────────────┴───────────┘
[14:54:15] techo: el esperado está entre los 20 candidatos en 100 % de las consultas
MLFLOW_RUN_ID=efa1edc71b464f39a3c40a46cb80de66
[exited with code 0]
```
Resultado: `evals/runs/recuperacion-2026-11-27T14-54-15.json`. MLflow, experimento 1: corrida padre `efa1edc71b464f39a3c40a46cb80de66`
con una hija por variante (`ninguno#1`, `llm-listwise#1..3`).

### Tabla antes y después
| Variante | hit@1 | hit@3 | hit@5 | MRR@5 | Latencia p50 | Latencia p95 | Degradadas | Costo (23 consultas) |
|---|---|---|---|---|---|---|---|---|
| Sin reranking (RRF, k=5) | 0,913 | 1,0 | 1,0 | 0,949 | 1 ms* | 1 ms* | — | USD 0 |
| LLM listwise, repetición 1 | 1,0 | 1,0 | 1,0 | 1,0 | 1 391 ms | 2 240 ms | 0 | USD 0,005835 |
| LLM listwise, repetición 2 | 1,0 | 1,0 | 1,0 | 1,0 | 1 324 ms | 1 469 ms | 0 | USD 0,005835 |
| LLM listwise, repetición 3 | 1,0 | 1,0 | 1,0 | 1,0 | 1 432 ms | 1 946 ms | 0 | USD 0,005835 |

\* Sin contar el embedding de Ollama: cada consulta se embebe una vez y se reutiliza en todas las variantes, para no mezclar latencias.
Tokens por repetición: 32 245 de entrada y 4 715 de salida (unos 1 400 y 205 por búsqueda). Costo estimado con la tabla de `modules/trace/costos.ts`
(USD 0,14 y 0,28 por millón; no contrastado con factura): unos USD 0,00025 por búsqueda.
Techo: el fragmento esperado está entre los 20 candidatos en el 100 % de las consultas.

Qué cambió: solo dos consultas. `r09` (urgencias: «si a mi hijo le pasa algo durante la clase, ¿cómo me avisan?») estaba en el puesto 3 detrás de
«avisos institucionales» y «tolerancia», y `r17` («¿cuándo suben las notas de las prácticas?») en el puesto 2 detrás de «tipos de evaluación». Con
reranking ambas quedan primeras en las tres repeticiones.

### Lectura honesta
- Mejora, pero poco: +2 de 23 en el primer puesto; hit@3 y hit@5 ya estaban en 1,0 sin reranking. El conjunto es chico, el corpus tiene 30 fragmentos
  vigentes y las consultas las etiqueté yo leyendo el corpus (sesgo posible a favor de preguntas «resolubles»).
- El agente recibe 4 fragmentos, no 1: que el correcto suba del 3 al 1 probablemente cambia poco la respuesta final. Eso no lo medí
  (no corrí `evals/run.ts` completo con y sin reranking).
- Costo de activarlo: +1,4 s de mediana (hasta ~2,2 s en p95) en cada `buscar_politicas`, y una dependencia más de DeepSeek, cubierta por la degradación.
- Decisión: la consigna era activarlo si mejora, y mejora de forma estable en tres repeticiones, así que `RERANKER_POR_DEFECTO = 'llm-listwise'`.
  `STEP_RERANKING=false` lo apaga sin tocar código (pedido de Manu: interruptor booleano; el modelo va en `STEP_RERANKER_MODELO`). Si Manu prioriza la latencia, esa es la palanca.

## 4. Trazabilidad
- decision_log: evento `reranking` → fila tipo `herramienta`, capa `herramienta` (admitidos por el CHECK de 003, sin migración), herramienta
  `buscar_politicas`, `modelo_version`, `latencia_ms`, `costo_usd` estimado por tokens y `decision` con `antes`/`despues` (ids de fragmento),
  `puntajes`, `degradado`, `motivo`, `candidatos`, `k`. Sin texto de la consulta ni de los fragmentos (prueba lo verifica).
- MLflow: span `rerank.llm-listwise` de tipo `RERANKER` colgado del turno abierto (el trazador publica el turno por trace_id en `agent/turnos.ts`).

## 5. No verificado
- Inserción real del evento `reranking` en decision_log del Postgres compartido y el span en el servidor MLflow 5055 desde el portal: probado con
  `eventoAFila`, el registro en memoria y un turno de traza simulado, no con una conversación real del portal.
- El efecto en las respuestas del agente (evaluación de punta a punta con y sin reranking).
- Cross-encoder local: solo documentado, no instalado.
