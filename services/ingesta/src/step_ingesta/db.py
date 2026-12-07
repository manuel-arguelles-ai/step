import psycopg

from .config import parametros_db


def conectar(base: str | None = None, usuario: str | None = None) -> psycopg.Connection:
    # autocommit: cada carga abre su propia transacción explícita (`conn.transaction()`), sin transacciones largas implícitas.
    return psycopg.connect(**parametros_db(base, usuario), autocommit=True)


def vector_sql(v: list[float]) -> str:
    """pgvector acepta el literal '[a,b,...]'; así no necesito el paquete `pgvector` de Python."""
    return "[" + ",".join(f"{x:.8g}" for x in v) + "]"
