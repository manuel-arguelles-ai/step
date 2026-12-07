import psycopg
from psycopg.rows import dict_row

from .db import vector_sql
from .embeddings import embeber


def buscar(conn: psycopg.Connection, pregunta: str, k: int = 5, embedder=embeber) -> list[dict]:
    # D23: la pregunta se embebe con el mismo modelo y la misma normalización que los fragmentos.
    emb = embedder([pregunta])[0]
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("select * from buscar_hibrido(%s, %s::vector, %s)", (pregunta, vector_sql(emb), k))
        return cur.fetchall()
