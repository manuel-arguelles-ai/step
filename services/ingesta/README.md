# services/ingesta

Servicio de ingesta documental en Python (ADR 0003; D21, D22, D23, D24, D38). Convierte las políticas de la institución
(PDF nativos y escaneados) en fragmentos con embeddings dentro de Postgres, con su versión y vigencia, para que
`buscar_hibrido` las encuentre y las cite.

## Flujo
1. SHA-256 del archivo. Si ya existe en `documentos`, no se reprocesa (idempotente).
2. Extracción por bloques con PyMuPDF. Una página con menos de 25 caracteres de texto se trata como imagen y pasa por OCR
   (Tesseract, idioma `spa`).
3. Fragmentación (D23): por secciones (títulos numerados), hasta **900 caracteres** por fragmento, con **solapamiento de
   150 caracteres** (cortado en palabra) entre fragmentos de una misma sección; cada fragmento repite el título de su sección.
4. Embeddings `bge-m3` por Ollama (`POST /api/embed`), 1024 dimensiones, normalizados (L2). La consulta usa la misma función.
5. Escritura con el rol `step_ingesta` en una sola transacción (`documentos` + `fragmentos`). Si entra una versión nueva
   de un documento (mismo título), la anterior queda con `vigente_hasta` = día anterior al inicio de la nueva.

Los metadatos salen de un archivo lateral por documento, `<archivo>.meta.json`:

```json
{"titulo": "Reglamento de asistencia y tardanzas", "version": "v2", "vigente_desde": "2026-03-01",
 "vigente_hasta": null, "origen": "..."}
```

Sin ese archivo la carga falla; no invento una vigencia.

## Requisitos
- `uv` y Python 3.12 (`.python-version` lo fija; el Python del sistema es 3.15 y no tiene ruedas para todo).
- Tesseract instalado (`brew install tesseract`) y `spa.traineddata` en `.tessdata/` (no versionado):
  ```
  mkdir -p .tessdata && cp /opt/homebrew/share/tessdata/eng.traineddata .tessdata/
  curl -L -o .tessdata/spa.traineddata https://github.com/tesseract-ocr/tessdata_fast/raw/main/spa.traineddata
  ```
  (2 MB; **no** instalar `tesseract-lang`, pesa ~650 MB).
- Postgres 17 + pgvector en `127.0.0.1:5433` con las migraciones aplicadas (`cd ../../db && npm run migrate`).
- Ollama con `bge-m3` (`ollama pull bge-m3`).

## Comandos
```
uv sync
uv run ingesta cargar corpus/                          # carga los PDF de una carpeta
uv run ingesta buscar "¿cómo justifico una falta?" -k 5   # llama a buscar_hibrido y muestra título, versión y vigencia
uv run python generar_corpus.py                        # regenera corpus/ (los PDF son deterministas)
uv run pytest                                          # 39 pruebas; crea y borra la base step_f_test
```

## Variables de entorno (solo nombres; los valores por defecto son los de desarrollo)
| Variable | Por defecto | Para qué |
|---|---|---|
| `STEP_DB_HOST` / `STEP_DB_PORT` | `127.0.0.1` / `5433` | Postgres |
| `STEP_DB_NAME` | `step` | base de la carga real (las pruebas usan `step_f_test` y la fijan solas) |
| `STEP_INGESTA_DB_USER` | `step_ingesta` | rol de escritura (D38; nunca el dueño ni un superusuario) |
| `STEP_INGESTA_DB_PASSWORD` | vacío | solo si el clúster no es `trust` |
| `OLLAMA_URL` | `http://localhost:11434` | embeddings |
| `TESSDATA_PREFIX` | `./.tessdata` | datos de idioma de Tesseract |

Las pruebas crean y borran su base como superusuario `postgres` y necesitan `npm` para correr las migraciones de `db/`.

## Corpus de demostración (`corpus/`)
Cinco políticas de una academia ficticia «STEP» (texto propio, sin copiar ninguna institución real, D34/D36), seis PDF:
asistencia y tardanzas (**dos versiones**, la v1 queda cerrada al cargar la v2), evaluación y calificaciones (escala 0 a 20),
pensiones y pagos, canales de comunicación con apoderados, y uso de la plataforma y datos personales (**PDF escaneado**,
solo imagen, para ejercitar el OCR).

## Limitaciones conocidas
- **Licencia:** PyMuPDF es AGPL-3.0. Para una demo local es aceptable; en un producto cerrado habría que comprar la licencia
  comercial de Artifex o cambiar de extractor. Está fijado a `<1.27`: la serie 2.x arrastra `pymupdf-layout` y `onnxruntime`
  (~170 MB) que no necesito.
- La detección de títulos es una heurística (numeración o «Artículo N», corta y sin punto final). Un PDF sin numeración se
  fragmenta por tamaño, no por sección.
- El OCR es de una sola pasada, sin corrección de inclinación ni limpieza de imagen; con escaneos malos la calidad baja.
- Dos versiones del mismo título con la misma `vigente_desde` se rechazan (`VersionDuplicada`). Si el mismo PDF se vuelve a cargar con otro `.meta.json`, no se reescribe y el CLI muestra `AVISO`.
- Las versiones se agrupan por **título exacto**. Un cambio de título crea un documento distinto y no cierra al anterior.
- Una página con muy poco texto y gráficos puede disparar OCR de más (umbral de 25 caracteres).
- Sin cola ni reintentos: si Ollama no responde, la carga de ese archivo falla sin escribir nada y se repite a mano.
- `buscar_hibrido` usa `websearch_to_tsquery` (todas las palabras de la consulta a la vez): una pregunta larga casi siempre
  deja vacía la rama de texto y decide solo el vector. Es propio de la función de `db/` (004), no de este servicio.
