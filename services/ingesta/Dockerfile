# Ingesta (perfil `ingesta`, bajo demanda). Contexto: services/ingesta/. uv con Python 3.12 (el del sistema, 3.15, no tiene ruedas para todo).
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
# Tesseract con el idioma español para las páginas escaneadas (D21); no se instala el paquete de todos los idiomas.
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-spa \
 && rm -rf /var/lib/apt/lists/* && useradd --create-home ingesta
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never PATH="/app/.venv/bin:$PATH" \
    TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata
COPY pyproject.toml uv.lock README.md ./
COPY src ./src
RUN uv sync --frozen --no-dev
COPY corpus ./corpus
COPY generar_corpus.py ./
USER ingesta
CMD ["ingesta", "cargar", "corpus/"]
