# Plan 010

Estructura (`services/ingesta`, Python 3.12 con uv):
- `extraccion.py`: PyMuPDF por bloques; página sin texto o con muy poco -> OCR por subproceso de `tesseract` (`-l spa`, `TESSDATA_PREFIX` apuntando a `.tessdata/`).
- `fragmentacion.py`: función pura. Detecta títulos de sección, agrupa párrafos hasta `MAX_CARACTERES=900` y repite hasta `SOLAPE=150` caracteres de cola (cortados en palabra) al abrir el siguiente fragmento de la misma sección.
- `embeddings.py`: `POST /api/embed` de Ollama, modelo `bge-m3`, lotes de 16, normalización L2, validación de 1024 dimensiones. La misma función sirve a la consulta.
- `metadatos.py`: lee `<archivo>.meta.json`, valida fechas.
- `db.py`: conexión psycopg como `step_ingesta`; inserción atómica con `ON CONFLICT (sha256) DO NOTHING`; cierre de vigencia de versiones vecinas.
- `pipeline.py`: `cargar_documento` / `cargar_carpeta` (el embedder se inyecta, así las pruebas de estructura no dependen de Ollama).
- `cli.py`: `ingesta cargar <carpeta>` y `ingesta buscar "<pregunta>"` (llama a `buscar_hibrido`).
- `corpus/` + `generar_corpus.py`: 5 políticas ficticias de la academia STEP (una con dos versiones, una escaneada).

Decisiones técnicas:
- Metadatos en JSON (stdlib) en vez de YAML: una dependencia menos.
- OCR por subproceso, sin `pytesseract`: es solo una llamada y evito otra dependencia.
- `pymupdf` fijado a <1.27: la 2.x arrastra `pymupdf-layout` y `onnxruntime` (~170 MB) que no necesito, con 4 GB de disco libres.
- El embedding se pasa a Postgres como texto `'[...]'::vector`: sin el paquete `pgvector` de Python.
- Pruebas: base propia `step_f_test`, migrada con el ejecutor de `db/` (no se duplica el esquema).
