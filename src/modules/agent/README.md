# src/modules/agent

Bucle del agente: herramientas, confirmación de escrituras, solicitudes. Expone solo index.ts.

Etapa E (spec `009-jev-y-trazas`): `ejecutarAgente` acepta `enrutador` (Jev; con pista segura restringe las herramientas según `intenciones.ts`, y `fuera_de_alcance`
va directo a abstención sin llamar al modelo), `trazador` (puerto de trazas, lo implementa `modules/trace`) y `conversacionId`. Estampa `modo` y el hash de la entrada en
todos los eventos del turno y emite un evento `modelo` por cada llamada (versión de modelo y de prompt, latencia, tokens). `RegistroEnMemoria` sigue sirviendo para pruebas.

Spec `018-reranking` (D42): `recuperadorPostgres(pool, { embeber, reranking })` acepta un `Reranker` de `modules/rag` (sin `reranking`, lo lee de
`STEP_RERANKING`, `STEP_RERANKER_MODELO`, `STEP_RERANK_*`). `Recuperador.buscar(consulta, k, contexto)` recibe `{ traceId, alReordenar }`: `buscar_politicas` lo usa para emitir el evento
`reranking`, y el span del reranking se cuelga del turno abierto que publica el trazador en `turnos.ts` (`publicarTurno`/`turnoAbierto`), porque el
bucle no le pasa el turno a las herramientas.
