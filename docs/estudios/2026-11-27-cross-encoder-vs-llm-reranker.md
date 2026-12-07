# Estudio: cross-encoder dedicado frente al LLM como reranker (decisión D42)

- **Fecha de medición:** 2026-11-27 (corrida de referencia 10:29 hora de Lima).
- **Pregunta de Manu:** ¿un cross-encoder dedicado reordena mejor, más rápido o más barato que el LLM listwise con DeepSeek que hoy está activo?
- **Laboratorio:** `~/lab/reranker-bench` (fuera del repositorio; su `README.md` tiene los comandos para reproducirlo). El modelo y el entorno
  se borraron al terminar; los scripts y los JSON de resultados se conservan.
- **Resultados:** `evals/runs/comparacion-2026-11-27T15-29-22.json`. MLflow, experimento 1, corrida padre `111b81ba35974fc0b010f3252acd23dd`
  con una hija por variante (`rrf`, `cross-encoder`, `llm-listwise#1..3`).
- **Convención:** **[M]** medido aquí · **[V]** verificado en fuente · **[O]** opinión. Este estudio recomienda; no cambia código del portal.

## 1. Método

- **Consultas:** las 23 del conjunto dorado (`evals/datasets/recuperacion-politicas.jsonl`) y 10 desafíos nuevos
  (`evals/datasets/recuperacion-desafios.jsonl`, sección 3). Ocho desafíos tienen respuesta; dos no la tienen y solo miden calibración.
  Cada etiqueta se comprueba contra la base antes de medir: el fragmento existe, está vigente y contiene la cita copiada.
- **Candidatos:** los mismos 20 de `buscar_hibrido` para todas las variantes, con el embedding de la consulta por Ollama `bge-m3` (como
  `evals/recuperacion.ts`), base `step` en solo lectura, 36 fragmentos (30 vigentes). Los exporta `evals/exportar-candidatos-reranking.ts`,
  que reutiliza `recuperadorPostgres` y `rerankerLlmListwise` sin modificarlos. Métricas con k = 5.
- **Variantes:**
  - **RRF** (línea base): el orden de la fusión tal cual.
  - **LLM listwise** (D42, lo que está activo): DeepSeek, un llamado con los 20 candidatos, razonamiento apagado, temperatura 0, timeout 8 s.
    Tres repeticiones porque no es determinista.
  - **Cross-encoder:** `BAAI/bge-reranker-v2-m3` en la exportación ONNX cuantizada a int8 de `onnx-community/bge-reranker-v2-m3-ONNX`
    (`onnx/model_int8.onnx`, 571 MB, revisión `6f5ff652`). `onnxruntime` 1.22.1 en CPU (Apple M4, 10 núcleos) y `tokenizers` solo para
    tokenizar; sin torch y sin ejecutar código del repositorio del modelo. Pares consulta-fragmento, truncado a 512 tokens, puntaje = sigmoide del logit.
    Determinista: una pasada. Sanidad [M]: con el ejemplo de la ficha del modelo («what is panda?») da logit 5,64 al pasaje correcto y −8,36 a «hi».
- **Latencia:** la del reranking solo (sin embedding ni Postgres, que son iguales para todos). La del LLM incluye la red hasta la API de DeepSeek.
  La carga del modelo y la primera inferencia del cross-encoder se miden aparte.
- **Costo:** el del LLM, estimado por tokens con la tabla de `modules/trace/costos.ts` (no contrastado con factura). El cross-encoder no tiene costo por consulta.

## 2. Resultado principal [M]

Aciertos sobre las 31 consultas con respuesta (23 dorado + 8 desafíos).

| Variante | hit@1 dorado | hit@1 desafíos | hit@1 total | hit@3 total | hit@5 total | MRR@5 total | Latencia p50 | Latencia p95 | Degradadas | USD por consulta |
|---|---|---|---|---|---|---|---|---|---|---|
| RRF (línea base) | 0,913 (21/23) | 0,875 (7/8) | 0,903 | 0,968 | 0,968 | 0,930 | ~0 ms | ~0 ms | — | 0 |
| Cross-encoder bge-reranker-v2-m3 int8 | 0,957 (22/23) | 0,875 (7/8) | 0,935 | 1,0 | 1,0 | 0,968 | 2 868 ms | 3 281 ms | 0 | 0 (marginal) |
| LLM listwise, repetición 1 | 1,0 | 1,0 | 1,0 | 1,0 | 1,0 | 1,0 | 1 365 ms | 1 851 ms | 0 / 33 | 0,000255 |
| LLM listwise, repetición 2 | 1,0 | 1,0 | 1,0 | 1,0 | 1,0 | 1,0 | 1 330 ms | 1 910 ms | 0 / 33 | 0,000255 |
| LLM listwise, repetición 3 | 1,0 | 1,0 | 1,0 | 1,0 | 1,0 | 1,0 | 1 424 ms | 1 861 ms | 0 / 33 | 0,000255 |

Cross-encoder, aparte: carga del modelo 1,1 s, primera inferencia 2,9 s, pico de memoria residente ~1,55 GB.
Techo: el fragmento esperado está entre los 20 candidatos en las 31 consultas con respuesta, así que ningún fallo es de recuperación.

Las dos consultas del dorado que RRF no pone primero (`r09` urgencias, `r17` publicación de notas): el cross-encoder arregla `r17` (puntaje 0,95)
pero deja `r09` en el puesto 2, detrás de «Avisos institucionales» ante «¿cómo me avisan?»; el LLM arregla las dos en las tres repeticiones.

## 3. Desafíos, caso por caso [M]

Puesto del fragmento esperado (1 = primero). Entre paréntesis, el puntaje que dio cada reranker a su primer resultado
(cross-encoder: 0 a 1; LLM: 0 a 3, igual en las tres repeticiones salvo donde se indica).

| Caso | Qué desafía | RRF | Cross-encoder | LLM (3 rep.) |
|---|---|---|---|---|
| d01 paráfrasis | «recado al tutor… me dice algo» frente a «mensaje… docentes responden»: casi sin palabras en común | 1 | 1 (0,045) | 1, 1, 1 (3) |
| d02 coloquial | «oe… q papel tengo q llevar pa q no le cuenten la falta», sin tildes | 1 | 1 (0,61) | 1, 1, 1 (3) |
| d03 versión | La pregunta afirma la regla de la v1 retirada (tres tardanzas); lo correcto es la v2 (cuatro) | 1 | 1 (0,97) | 1, 1, 1 (3) |
| d04 distractor | «Publicación de notas» comparte notas, publican y días hábiles; la respuesta es el plazo de reclamo | 1 | 1 (0,999; distractor 0,90) | 1, 1, 1 (3; distractor 1) |
| d05 negación | ¿Qué faltas **no** cuentan para el porcentaje? El fragmento de consecuencias es el distractor | **14** (fuera del top 5) | **2** (0,15; primero «Consecuencias» con 0,75) | 1, 1, 1 (3) |
| d06 cifra | El 15 % de aviso está en la segunda oración del fragmento del 25 % | 1 | 1 (0,066) | 1, 1, 1 (3) |
| d07 dos políticas | Justificar la falta (asistencia) y rendir la recuperación (evaluación); acepto cualquiera de las dos | 1 (justificación) | 1 (recuperación 0,89; justificación 0,42) | 1, 1, 1 (justificación; ambas con 3) |
| d08 larga con ruido | Saludo, familia, movilidad y, al final, actualizar el teléfono para urgencias; acepto urgencias o corrección de datos | 1 | 1 (0,012) | 1, 1, 1 (urgencias 3, datos 3) |
| d09 sin respuesta | Movilidad escolar: no está en el corpus | — | máx. 0,0092 | máx. 0, 1, 1 (el primero cambia entre repeticiones) |
| d10 sin respuesta | Becas por rendimiento: no está, pero «Descuentos» suena parecido | — | máx. 0,0010 | máx. 2, 2, 2 («Descuentos») |

Lectura:
- **Los desafíos resultaron más fáciles de lo que buscaba.** RRF acertó 7 de 8 en el primer puesto: la búsqueda híbrida con `bge-m3` ya
  resuelve paráfrasis, coloquialismo y distractores léxicos en un corpus de 30 fragmentos. El único que la rompió fue la negación (`d05`).
- **La trampa de versión no se puede medir en el reranker:** `buscar_hibrido` filtra por vigencia antes de buscar, así que la v1 nunca llega a
  los candidatos. Lo que sí prueba `d03` es que, con la premisa falsa en la pregunta, ambos rerankers ponen primero el fragmento vigente que la contradice.
- **`d05` es el único desacuerdo con acierto distinto.** El cross-encoder prefiere «Consecuencias» (que dice «inasistencias injustificadas»,
  una respuesta implícita) sobre el fragmento que lo dice de forma explícita («una falta justificada no cuenta para el porcentaje»). Con una
  etiqueta más laxa también habría acertado; la dejé estricta porque la respuesta explícita es la que el agente debe citar.

## 4. Calibración y acuerdo [M]

- **Puntaje máximo en preguntas sin respuesta frente a preguntas con respuesta:**

| Reranker | Sin respuesta (d09, d10) | Con respuesta: el más bajo de los primeros puestos | ¿Separa con un umbral? |
|---|---|---|---|
| Cross-encoder | 0,0092 y 0,0010 | 0,0118 (`d08`); décimo percentil 0,045; mediana 0,62 | **No de forma útil:** 0,0092 contra 0,0118; cualquier umbral que descarte `d09` está al borde de descartar respuestas buenas |
| LLM listwise | 0–1 y 2 (en las tres repeticiones) | 3 en las 93 búsquedas con respuesta (31 × 3) | **Sí en esta muestra:** «máximo < 3» marcó las 6 búsquedas sin respuesta y ninguna con respuesta |

  El cross-encoder da puntajes muy bajos a preguntas largas o parafraseadas aunque ordene bien (`d08` 0,012, `d01` 0,045): ordena,
  pero su escala absoluta no sirve para decir «no hay política sobre esto». Dos preguntas sin respuesta no bastan para fijar un umbral en ninguno.
- **Acuerdo:** el primer resultado del cross-encoder coincide con el del LLM en las tres repeticiones en 28 de 33 consultas. Difieren en `r09` y
  `d05` (acierta solo el LLM), `d07` (aciertan los dos con fragmentos distintos, ambos aceptados) y `d09`/`d10` (sin respuesta). No hay ningún caso
  donde el cross-encoder acierte y el LLM no.
- **Estabilidad del LLM:** su primer resultado es el mismo en las tres repeticiones en 32 de 33 consultas; la excepción es `d09`, sin respuesta,
  donde todos los candidatos valen 0 o 1 y el empate se resuelve distinto cada vez.

## 5. Costo, latencia y operación

| | LLM listwise (DeepSeek) | Cross-encoder local |
|---|---|---|
| Latencia por búsqueda [M] | p50 1,3–1,4 s, p95 1,9 s (red incluida) | p50 2,9 s, p95 3,3 s en un M4 con 10 núcleos; con 4 hilos ~4 s y con 1 hilo ~14,5 s (sonda con lotes de 20) |
| Arranque [M] | Ninguno | Carga 1,1 s + primera inferencia 2,9 s, en cada reinicio del proceso |
| Costo [M] | ~USD 0,000255 por búsqueda (unos 1 400 tokens de entrada y 200 de salida); este estudio gastó ~USD 0,025 | USD 0 por búsqueda; paga en disco (571 MB de modelo + ~206 MB de runtime) y en RAM (~1,55 GB de pico) |
| Determinismo [M] | No: el primer resultado cambió en 1 de 33 (sin respuesta) | Sí |
| Dependencia | Un tercero y su clave; el texto de la pregunta y de las políticas sale a la API. Degrada al orden RRF si falla | Ninguna externa; hay que servir un proceso aparte (Python u `onnxruntime-node`), versionar el modelo y vigilar memoria |
| Escala con el corpus [O] | El prompt crece con el número de candidatos, no con el corpus; 20 candidatos son ~1 400 tokens | Lineal en candidatos × longitud; en CPU es el cuello. Con GPU o un modelo más chico baja mucho, pero no lo medí |

Ajuste que hice en el laboratorio [M]: puntuar los 20 pares en un solo lote obligaba a rellenarlos al largo del fragmento más extenso (173 tokens,
la mayoría tiene 40–100) y costaba 4,1 s; agruparlos por longitud en lotes de 4 lo bajó a 2,9 s sin cambiar ningún puntaje.
Con 10 candidatos en vez de 20 serían unos 2,3 s (sonda), a cambio de un techo que no medí con 10.

[O] En el servidor previsto para la demo (pocos núcleos virtuales, sin GPU) el cross-encoder sería más lento que en este portátil, y ocuparía
más RAM que el resto del portal. Un modelo más pequeño (por ejemplo, un MiniLM multilingüe de ~120 MB) bajaría latencia y memoria, pero no lo probé
y es esperable que ordene peor que bge-reranker-v2-m3.

## 6. Límites

- **Corpus chico** (30 fragmentos vigentes, 5 políticas) y **etiquetas mías**, escritas leyendo el corpus: sesgo hacia preguntas resolubles.
  Los desafíos los diseñé para romper rerankers y casi no rompieron ni a la línea base.
- **31 consultas con respuesta:** una consulta mueve hit@1 en 3,2 puntos. La diferencia entre cross-encoder y LLM son dos consultas (`r09`, `d05`);
  la dirección es consistente en las tres repeticiones, pero no es una diferencia estadísticamente sólida.
- **Cuantización:** usé int8; el modelo en fp32 (2,3 GB) no cabe hoy con margen en el disco. El logit del ejemplo de referencia (5,64) sugiere que el
  int8 conserva el orden, pero no comparé contra fp32 en estas consultas.
- **Comparación asimétrica a favor del LLM:** el listwise ve los 20 candidatos juntos y puede compararlos; el cross-encoder puntúa cada par por separado.
  Es la diferencia real entre los dos enfoques, no un defecto del montaje.
- **Latencias de una sola máquina y una sola hora**, con otros servicios corriendo; la del LLM depende de la red y de la carga de DeepSeek.
- **Calibración con dos preguntas** sin respuesta: indicio, no medición.
- No medí el efecto en la respuesta final del agente (sigue pendiente desde D42).

## 7. Recomendación para D42 [O]

**Mantener `llm-listwise` como reranker por defecto, con el orden RRF como degradación. No cambiar al cross-encoder.**

1. En este corpus el LLM acierta más (31/31 en el primer puesto, en las tres repeticiones, frente a 29/31 del cross-encoder), es más rápido
   en el hardware disponible (1,4 s frente a 2,9 s de mediana) y no ocupa disco ni RAM. El costo (~USD 0,00026 por búsqueda) es irrelevante a este volumen.
2. El cross-encoder no gana en ninguna consulta. Su ventaja es operativa: determinista, sin tercero y sin sacar texto del servidor.
3. **No combinarlos por ahora.** Usar el cross-encoder como degradación cuando DeepSeek falla suma ~3 s justo cuando ya se esperó un timeout,
   y RRF ya acierta el 90 %. No compensa servir un modelo de 1,5 GB de RAM para ese caso.
4. **Volver a medir el cross-encoder si cambia alguna de estas condiciones:** una política de datos que impida enviar texto a un tercero,
   un corpus mucho mayor o con más ruido, un servidor con GPU, o una tasa de degradación de DeepSeek que deje de ser cero. El laboratorio
   se reconstruye con el README en unos minutos y ~800 MB de disco.
5. Hallazgo aprovechable, a medir antes de usarlo: el puntaje del LLM separó en esta muestra las búsquedas sin respuesta (máximo < 3) de las que sí
   la tienen. Podría servir para que el agente diga «no encontré una política sobre eso» en vez de citar el fragmento más cercano. Necesita más
   preguntas sin respuesta antes de convertirse en regla; el cross-encoder no ofrece esa señal.
