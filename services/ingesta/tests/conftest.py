import hashlib
import math
import os
import subprocess
from pathlib import Path

import httpx
import psycopg
import pytest

BASE_PRUEBA = "step_f_test"  # base asignada a esta etapa; la creo y la borro yo
RAIZ_BORRADOR = Path(__file__).resolve().parents[3]
os.environ["STEP_DB_NAME"] = BASE_PRUEBA


def _admin(base: str = "postgres"):
    return psycopg.connect(
        host=os.environ.get("STEP_DB_HOST", "127.0.0.1"), port=int(os.environ.get("STEP_DB_PORT", "5433")),
        dbname=base, user="postgres", autocommit=True)


@pytest.fixture(scope="session", autouse=True)
def base_de_pruebas():
    # Base limpia en cada corrida, migrada con el ejecutor de db/ para no duplicar el esquema.
    with _admin() as a:
        a.execute(f"drop database if exists {BASE_PRUEBA} with (force)")
    env = {**os.environ, "STEP_DB_NAME": BASE_PRUEBA}
    subprocess.run(["npm", "run", "migrate", "--silent"], cwd=RAIZ_BORRADOR / "db", env=env, check=True, capture_output=True)
    yield
    with _admin() as a:
        a.execute(f"drop database if exists {BASE_PRUEBA} with (force)")


@pytest.fixture(autouse=True)
def tablas_vacias(base_de_pruebas):
    # Ingesta no puede borrar (D38), así que limpio como superusuario entre pruebas.
    with _admin(BASE_PRUEBA) as a:
        a.execute("truncate documentos, fragmentos restart identity cascade")
    yield


@pytest.fixture
def conn():
    from step_ingesta.db import conectar
    c = conectar()  # rol step_ingesta
    yield c
    c.close()


class EmbedderFalso:
    """Vectores deterministas de 1024 dimensiones para las pruebas de estructura. Cuenta cuántas veces lo llaman."""
    def __init__(self):
        self.llamadas = 0

    def __call__(self, textos):
        self.llamadas += 1
        salida = []
        for t in textos:
            h = hashlib.sha256(t.encode()).digest()
            v = [((h[i % 32] + i) % 17) - 8.0 for i in range(1024)]
            n = math.sqrt(sum(x * x for x in v))
            salida.append([x / n for x in v])
        return salida


@pytest.fixture
def falso():
    return EmbedderFalso()


def ollama_vivo() -> bool:
    try:
        r = httpx.get(os.environ.get("OLLAMA_URL", "http://localhost:11434") + "/api/tags", timeout=3)
        return any(m["name"].startswith("bge-m3") for m in r.json().get("models", []))
    except Exception:
        return False


@pytest.fixture
def requiere_ollama():
    if not ollama_vivo():
        pytest.skip("Ollama o bge-m3 no responden en localhost:11434")


@pytest.fixture
def admin_prueba():
    with _admin(BASE_PRUEBA) as a:
        yield a
