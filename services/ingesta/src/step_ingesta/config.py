"""Configuración por variables de entorno. Aquí solo van nombres y valores por defecto de desarrollo; ningún secreto."""
import os
from pathlib import Path

SERVICIO = Path(__file__).resolve().parents[2]


def ollama_url() -> str:
    return os.environ.get("OLLAMA_URL", "http://localhost:11434")


def tessdata() -> str:
    # Solo bajé spa.traineddata (tessdata_fast, 2 MB) y no `tesseract-lang` (~650 MB): el disco no da para más.
    return os.environ.get("TESSDATA_PREFIX", str(SERVICIO / ".tessdata"))


def parametros_db(base: str | None = None, usuario: str | None = None) -> dict:
    p = {
        "host": os.environ.get("STEP_DB_HOST", "127.0.0.1"),
        "port": int(os.environ.get("STEP_DB_PORT", "5433")),
        "dbname": base or os.environ.get("STEP_DB_NAME", "step"),
        # D38: la ingesta entra siempre con su rol; nunca con el dueño ni con un superusuario.
        "user": usuario or os.environ.get("STEP_INGESTA_DB_USER", "step_ingesta"),
    }
    clave = os.environ.get("STEP_INGESTA_DB_PASSWORD")
    if clave:
        p["password"] = clave  # vacío en desarrollo (trust)
    return p
