"""Embeddings bge-m3 por Ollama (D22). La consulta de `step` debe usar este mismo modelo y esta misma normalización (D23)."""
import math

import httpx

from .config import ollama_url

MODELO = "bge-m3"
DIM = 1024
LOTE = 16


def _normalizar(v: list[float]) -> list[float]:
    # D23: normalizo yo (L2) para no depender de lo que haga cada versión de Ollama; con vectores unitarios
    # la distancia coseno de pgvector y la de la consulta coinciden siempre.
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / n for x in v]


def embeber(textos: list[str], url: str | None = None) -> list[list[float]]:
    salida: list[list[float]] = []
    with httpx.Client(timeout=120) as http:
        for i in range(0, len(textos), LOTE):
            r = http.post(f"{url or ollama_url()}/api/embed", json={"model": MODELO, "input": textos[i:i + LOTE]})
            r.raise_for_status()
            vs = r.json()["embeddings"]
            if len(vs) != len(textos[i:i + LOTE]) or any(len(v) != DIM for v in vs):
                raise RuntimeError(f"Ollama devolvió embeddings que no son de {DIM} dimensiones")
            salida += [_normalizar(v) for v in vs]
    return salida
