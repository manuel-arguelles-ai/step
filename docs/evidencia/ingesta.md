# Evidencia · ingesta (specs/010-ingesta)

Salidas reales, recortadas, de las corridas del 27-nov-2026 (hora de Lima). Python 3.12.12 con uv, Postgres 17 en 127.0.0.1:5433
(base de pruebas `step_f_test`, creada y borrada por la propia suite), Ollama con `bge-m3` real.

## 1. ROJO (pruebas escritas antes que el código)
Hora: 2026-11-27 02:48 -05. Estado: `src/step_ingesta/` vacío. Comando: `cd services/ingesta && uv run pytest -q`

```
E   ModuleNotFoundError: No module named 'step_ingesta.buscar'
E   ModuleNotFoundError: No module named 'step_ingesta.embeddings'
E   ModuleNotFoundError: No module named 'step_ingesta.extraccion'
E   ModuleNotFoundError: No module named 'step_ingesta.pipeline'
ERROR tests/test_01_hash_idempotente.py
ERROR tests/test_02_ocr.py
ERROR tests/test_03_fragmentacion.py
ERROR tests/test_04_vigencia.py
ERROR tests/test_06_embeddings.py
ERROR tests/test_07_corpus.py
!!!!!!!!!!!!!!!!!!! Interrupted: 6 errors during collection !!!!!!!!!!!!!!!!!!!!
6 errors in 0.10s
```

`tests/test_05_roles.py` (roles), corrida aparte:

```
E       ModuleNotFoundError: No module named 'step_ingesta.db'
7 errors in 0.42s
```

El rojo es de importación (no existe ningún módulo), no de aserción. Para compensar, ver la sección 3: con el código escrito, rompí a propósito el cierre de vigencias y las pruebas que deben detectarlo fallaron.

## 2. Un fallo de prueba durante el verde (error mío en la prueba, no en el código)
Las dos pruebas de vigencia fallaban con `assert set() == {'v1'}`. Causa: usé la consulta «justificar falta plazo» y `buscar_hibrido`
usa `websearch_to_tsquery`, que exige TODAS las palabras en un mismo fragmento; el texto de mi fixture no decía «plazo». Cambié la
consulta de la prueba a «justificar falta». La función de `db/` no se tocó.

## 3. VERDE
Hora: 2026-11-27 02:52 -05. Comando: `cd services/ingesta && uv run pytest -v`

```
collecting ... collected 31 items

tests/test_01_hash_idempotente.py::test_segunda_carga_del_mismo_archivo_no_duplica PASSED
tests/test_01_hash_idempotente.py::test_mismo_contenido_con_otro_nombre_tampoco_se_duplica PASSED
tests/test_01_hash_idempotente.py::test_contenido_distinto_es_otro_documento PASSED
tests/test_02_ocr.py::test_pdf_nativo_se_extrae_por_bloques_sin_ocr PASSED
tests/test_02_ocr.py::test_pagina_sin_texto_usa_ocr_en_espanol PASSED
tests/test_02_ocr.py::test_pdf_mixto_hace_ocr_solo_en_la_pagina_vacia PASSED
tests/test_03_fragmentacion.py::test_es_estable PASSED
tests/test_03_fragmentacion.py::test_ningun_fragmento_pasa_del_maximo_y_ninguno_queda_vacio PASSED
tests/test_03_fragmentacion.py::test_una_seccion_nueva_abre_fragmento_nuevo_y_conserva_su_titulo PASSED
tests/test_03_fragmentacion.py::test_los_fragmentos_de_una_seccion_larga_se_solapan_y_repiten_el_titulo PASSED
tests/test_03_fragmentacion.py::test_sin_titulos_igual_fragmenta PASSED
tests/test_04_vigencia.py::test_la_version_nueva_cierra_la_anterior_y_solo_la_nueva_se_busca PASSED
tests/test_04_vigencia.py::test_cargar_primero_la_nueva_y_despues_la_vieja_tambien_cierra_la_vieja PASSED
tests/test_04_vigencia.py::test_otro_titulo_no_se_toca PASSED
tests/test_04_vigencia.py::test_sin_archivo_lateral_falla_claro_y_no_escribe PASSED
tests/test_04_vigencia.py::test_si_fallan_los_embeddings_no_queda_nada_a_medias PASSED
tests/test_04_vigencia.py::test_cargar_carpeta_ordena_cuenta_y_es_idempotente PASSED
tests/test_05_roles.py::test_ingesta_no_es_superusuario_ni_se_salta_rls PASSED
tests/test_05_roles.py::test_ingesta_solo_toca_documentos_y_fragmentos[select * from solicitudes] PASSED
tests/test_05_roles.py::test_ingesta_solo_toca_documentos_y_fragmentos[select * from apoderados] PASSED
tests/test_05_roles.py::test_ingesta_solo_toca_documentos_y_fragmentos[select * from decision_log] PASSED
tests/test_05_roles.py::test_ingesta_solo_toca_documentos_y_fragmentos[delete from documentos] PASSED
tests/test_05_roles.py::test_ingesta_solo_toca_documentos_y_fragmentos[truncate fragmentos] PASSED
tests/test_05_roles.py::test_ingesta_si_puede_escribir_y_leer_sus_tablas PASSED
tests/test_06_embeddings.py::test_bge_m3_devuelve_1024_dimensiones_normalizadas PASSED
tests/test_06_embeddings.py::test_el_mismo_texto_da_el_mismo_vector PASSED
tests/test_06_embeddings.py::test_se_guardan_modelo_y_dimension_en_la_base PASSED
tests/test_07_corpus.py::test_el_corpus_tiene_cinco_vigentes_y_una_version_vieja_y_un_escaneado PASSED
tests/test_07_corpus.py::test_justificar_una_falta_devuelve_primero_el_reglamento_de_asistencia_vigente PASSED
tests/test_07_corpus.py::test_lo_escaneado_tambien_se_recupera PASSED
tests/test_07_corpus.py::test_el_corpus_cargado_cuenta_documentos_y_fragmentos PASSED

============================== 31 passed in 8.65s ==============================
```

Ollama respondió en la corrida: 0 pruebas omitidas (`skipped`).

### Prueba de mutación (¿las pruebas detectan un código malo?)
Quité la llamada a `_ajustar_vigencias` en `pipeline.py` y corrí la suite:

```
FAILED tests/test_04_vigencia.py::test_la_version_nueva_cierra_la_anterior_y_solo_la_nueva_se_busca
FAILED tests/test_04_vigencia.py::test_cargar_primero_la_nueva_y_despues_la_vieja_tambien_cierra_la_vieja
FAILED tests/test_07_corpus.py::test_justificar_una_falta_devuelve_primero_el_reglamento_de_asistencia_vigente
3 failed, 28 passed
```

Restaurado el archivo: 31 passed.

## 4. Carga real en la base `step` (CLI)
`cd services/ingesta && uv run ingesta cargar corpus/` (primera vez) y otra vez inmediatamente:

```
cargado    asistencia-v1.pdf  (6 fragmentos)
cargado    asistencia-v2.pdf  (6 fragmentos)
cargado    comunicacion.pdf  (6 fragmentos)
cargado    datos-personales-escaneado.pdf  (6 fragmentos, 1 pág. con OCR)
cargado    evaluacion.pdf  (6 fragmentos)
cargado    pensiones.pdf  (6 fragmentos)
-- 6 cargados, 0 ya existían
-- la base tiene 6 documentos y 36 fragmentos
(segunda corrida) -- 0 cargados, 6 ya existían
(segunda corrida) -- la base tiene 6 documentos y 36 fragmentos
```

Estado en la base (`select titulo, version, vigente_desde, vigente_hasta ...`): la v1 de asistencia quedó con `vigente_hasta = 2026-02-28`
(cerrada por la carga de la v2, no escrita a mano en el metadato); las otras cinco, sin vencimiento.

`uv run ingesta buscar "¿cómo justifico una falta?" -k 3`:

```
1. Reglamento de asistencia y tardanzas · versión v2 · vigente 2026-03-01 a sin vencimiento · score 0.0164
   4. Justificación de inasistencias El apoderado justifica una inasistencia a través del portal de apoderados ...
2. Reglamento de asistencia y tardanzas · versión v2 · vigente 2026-03-01 a sin vencimiento · score 0.0161
3. Evaluación y calificaciones · versión v1 · vigente 2026-03-01 a sin vencimiento · score 0.0159
```

La versión v1 (24 horas) no aparece. OCR del escaneado: 1 página, texto en español con tildes y eñe leído correctamente.

## 5. Decisiones y desviaciones
- `pymupdf` fijado a `<1.27`: la 2.x trae `pymupdf-layout` + `onnxruntime` (el `.venv` pasó de 70 MB a 239 MB). Con 5 GB libres elegí no pagarlo.
- Metadatos en JSON (stdlib) y no YAML: el encargo permitía ambos; una dependencia menos.
- OCR por subproceso `tesseract`, sin `pytesseract`: permitido por el encargo.
- Respecto de D21, D22, D23, D24, D36: sin desviaciones de decisión. **D38: el `UPDATE` mínimo de `step_ingesta` (solo `documentos.vigente_hasta`) no es obra de esta etapa**: sale de `db/migrations/005_endurecimiento.sql` (bloque H7: `revoke update on documentos, fragmentos` + `grant update (vigente_hasta) on documentos`), corregido por la inspección QA F. Esta etapa solo lo usa (`_ajustar_vigencias`). Corrección de la afirmación original «sin desviaciones»: esa frase omitía que el permiso viene de la migración 005 y no de lo que entregó F, y el diff de restauración de las mutaciones de QA lo verificó el inspector, no consta aquí.


## 6. Cierre de los hallazgos 1 a 6 de la inspección QA F (TDD)
Informe: `docs/reviews/2026-11-27-qa-F.md`. Los hallazgos 1 y 2 son pruebas que faltaban (el código ya era correcto), así que su «rojo» se obtiene
demostrando que la prueba nueva detecta el código malo (mutación), y luego se restaura.

### Hallazgo 1 · normalización L2 (rojo por mutación M4, verde al restaurar)
`tests/test_06_embeddings.py::test_embeber_normaliza_los_vectores_que_devuelve_el_servidor` (httpx `MockTransport`, vectores de norma 5 y 1000).
Rojo, con `embeddings.py` sin `_normalizar` (`Fri Nov 27 03:02:01 -05 2026`):
```
FAILED tests/test_06_embeddings.py::test_embeber_normaliza_los_vectores_que_devuelve_el_servidor
1 failed, 4 passed
```
Restaurado: `5 passed` en `test_06` (incluye la de dimensión ≠ 1024 con el mismo servidor simulado).

### Hallazgos 2, 3 y 4 · `tests/test_08_robustez_documentos.py`
Rojo (se creó solo `VersionDuplicada` vacío y el campo `advertencia`, sin lógica) — `Fri Nov 27 03:02:20 -05 2026`:
```
FAILED tests/test_08_robustez_documentos.py::test_dos_versiones_con_mismo_titulo_y_misma_vigente_desde_se_rechazan
FAILED tests/test_08_robustez_documentos.py::test_mismo_pdf_con_metadatos_distintos_avisa_y_no_reescribe
FAILED tests/test_08_robustez_documentos.py::test_el_cli_muestra_el_aviso_de_metadatos_distintos
3 failed, 3 passed, 5 warnings in 0.60s
```
La prueba de inyección (hallazgo 2) pasó en el primer intento, como se esperaba: documenta que ya era seguro. Se guarda el texto literal, la tabla
`documentos` sigue existiendo y la búsqueda devuelve el fragmento con su cita.

### Verde (implementación en `pipeline.py` y `cli.py`) — `Fri Nov 27 03:02:50 -05 2026`
```
39 passed, 5 warnings in 9.31s
```
Detalle: al endurecer H3, `test_01::test_contenido_distinto_es_otro_documento` fallaba porque sus dos versiones compartían `vigente_desde`
(el caso que ahora se rechaza); le di otra fecha. Total: 31 antes, 39 después (+2 en `test_06`, +6 en `test_08`).

| Hallazgo | Prueba que lo cierra |
|---|---|
| 1 L2 sin prueba | `test_06::test_embeber_normaliza_los_vectores_que_devuelve_el_servidor` (+ `..._rechaza_dimension_distinta_de_1024`) |
| 2 inyección | `test_08::test_un_pdf_con_instrucciones_inyectadas_se_guarda_como_texto_y_no_hace_nada`; nota en `specs/010-ingesta/spec.md` («Seguridad y licencia») |
| 3 misma vigente_desde | `test_08::test_dos_versiones_con_mismo_titulo_y_misma_vigente_desde_se_rechazan` (+ control con otra fecha) |
| 4 metadatos distintos | `test_08::test_mismo_pdf_con_metadatos_distintos_avisa_y_no_reescribe`, `..._misma_carga_repetida_sin_cambios_no_avisa`, `..._el_cli_muestra_el_aviso...` |
| 5 AGPL | spec («Seguridad y licencia») y comentario junto a `pymupdf` en `pyproject.toml` (sin prueba: es documentación) |
| 6 evidencia | corrección en la sección 5 de este archivo |
