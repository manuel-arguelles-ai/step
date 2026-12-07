"""Flujo de carga (D24): SHA-256 -> extraer -> fragmentar -> embeddings -> escribir con el rol step_ingesta."""
import hashlib
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import psycopg

from .db import vector_sql
from .embeddings import DIM, MODELO, embeber
from .extraccion import extraer
from .fragmentacion import fragmentar
from .metadatos import MetadatosFaltantes, leer

__all__ = ["Resultado", "MetadatosFaltantes", "SinTexto", "VersionDuplicada", "cargar_documento", "cargar_carpeta"]

Embedder = Callable[[list[str]], list[list[float]]]


class SinTexto(Exception):
    pass


class VersionDuplicada(Exception):
    pass


@dataclass(frozen=True)
class Resultado:
    archivo: str
    estado: str          # "cargado" | "ya_existia"
    documento_id: str
    fragmentos: int
    paginas_ocr: int = 0
    advertencia: str | None = None


def sha256_de(ruta: Path) -> str:
    return hashlib.sha256(ruta.read_bytes()).hexdigest()


def _existente(conn: psycopg.Connection, sha: str) -> str | None:
    fila = conn.execute("select id from documentos where sha256 = %s", (sha,)).fetchone()
    return str(fila[0]) if fila else None


def _diferencias(conn: psycopg.Connection, doc_id: str, meta) -> str | None:
    """Mismo PDF (mismo sha256) con metadatos distintos a los guardados: no reescribo (una versión nueva es otra fila,
    D38), pero tampoco lo callo: quien edita el .meta.json espera un efecto y tiene que enterarse de que no lo hubo.
    `vigente_hasta` solo cuenta si el .meta.json lo trae: la base lo cierra sola al entrar una versión más nueva."""
    t, v, desde, hasta, o = conn.execute(
        "select titulo, version, vigente_desde, vigente_hasta, origen from documentos where id = %s", (doc_id,)).fetchone()
    campos = [("titulo", t, meta.titulo), ("version", v, meta.version), ("vigente_desde", desde, meta.vigente_desde), ("origen", o, meta.origen)]
    if meta.vigente_hasta is not None:
        campos.append(("vigente_hasta", hasta, meta.vigente_hasta))
    dif = [f"{n}: guardado {g!r}, ahora {a!r}" for n, g, a in campos if g != a]
    if not dif:
        return None
    return "mismo PDF ya cargado con otros metadatos, no se reescribe (" + "; ".join(dif) + ")"


def cargar_documento(conn: psycopg.Connection, pdf: Path | str, embedder: Embedder = embeber) -> Resultado:
    pdf = Path(pdf)
    meta = leer(pdf)                      # primero los metadatos: sin ellos no hay nada que hacer
    sha = sha256_de(pdf)
    previo = _existente(conn, sha)
    if previo:                            # D24: idempotente; no extraigo ni pido embeddings otra vez
        return Resultado(pdf.name, "ya_existia", previo, 0, advertencia=_diferencias(conn, previo, meta))

    bloques = extraer(pdf)
    fragmentos = fragmentar(bloques)
    if not fragmentos:
        raise SinTexto(f"{pdf.name}: no salió texto ni con OCR")
    # Los embeddings se calculan ANTES de abrir la transacción: si Ollama falla, no queda nada a medias y no
    # mantengo una transacción abierta mientras espero a un servicio externo.
    vectores = embedder(fragmentos)
    if len(vectores) != len(fragmentos) or any(len(v) != DIM for v in vectores):
        raise RuntimeError(f"el embedder no devolvió {len(fragmentos)} vectores de {DIM} dimensiones")

    with conn.transaction():
        # Dos versiones del mismo título con la misma vigente_desde no tienen orden: ambas quedarían vigentes y el
        # agente citaría las dos. Prefiero fallar a elegir una por mi cuenta (D23).
        choque = conn.execute("select version from documentos where titulo = %s and vigente_desde = %s and sha256 <> %s",
                              (meta.titulo, meta.vigente_desde, sha)).fetchone()
        if choque:
            raise VersionDuplicada(f"«{meta.titulo}» ya tiene la versión {choque[0]} con vigente_desde {meta.vigente_desde}; "
                                   f"la versión {meta.version} necesita otra fecha de inicio, no cargo ninguna de las dos como vigente")
        fila = conn.execute(
            """insert into documentos (sha256, titulo, version, vigente_desde, vigente_hasta, origen)
               values (%s,%s,%s,%s,%s,%s) on conflict (sha256) do nothing returning id""",
            (sha, meta.titulo, meta.version, meta.vigente_desde, meta.vigente_hasta, meta.origen)).fetchone()
        if fila is None:                  # otra carga lo insertó entre mi consulta y mi escritura
            return Resultado(pdf.name, "ya_existia", _existente(conn, sha) or "", 0)
        doc_id = fila[0]
        with conn.cursor() as cur:
            cur.executemany(
                """insert into fragmentos (documento_id, orden, texto, embedding, embedding_modelo, embedding_dim)
                   values (%s,%s,%s,%s::vector,%s,%s)""",
                [(doc_id, i, t, vector_sql(v), MODELO, DIM) for i, (t, v) in enumerate(zip(fragmentos, vectores), start=1)])
        _ajustar_vigencias(conn, doc_id, meta.titulo, meta.vigente_desde)
    return Resultado(pdf.name, "cargado", str(doc_id), len(fragmentos), sum(1 for p in {b.pagina for b in bloques if b.ocr}))


def _ajustar_vigencias(conn: psycopg.Connection, doc_id, titulo: str, desde) -> None:
    """Misma política (mismo título) con otra versión: la más vieja termina el día antes de que empiece la más nueva.
    Nunca borro la versión vieja: hay que poder decir «esto regía hasta tal fecha». Ver `buscar_hibrido` (004_rag.sql),
    que filtra por vigencia antes de buscar."""
    # La anterior: se cierra justo antes de mi inicio.
    conn.execute(
        """update documentos set vigente_hasta = %s::date - 1
           where titulo = %s and id <> %s and vigente_desde < %s
             and (vigente_hasta is null or vigente_hasta >= %s)""",
        (desde, titulo, doc_id, desde, desde))
    # Si ya había una más nueva cargada (entré en desorden), yo termino antes de ella.
    conn.execute(
        """update documentos d set vigente_hasta = least(coalesce(d.vigente_hasta, s.sig - 1), s.sig - 1)
           from (select min(vigente_desde) as sig from documentos where titulo = %s and vigente_desde > %s) s
           where d.id = %s and s.sig is not null""",
        (titulo, desde, doc_id))


def cargar_carpeta(conn: psycopg.Connection, carpeta: Path | str, embedder: Embedder = embeber) -> list[Resultado]:
    # Orden alfabético: determinista, y mis nombres de corpus ponen la versión vieja antes que la nueva.
    return [cargar_documento(conn, p, embedder) for p in sorted(Path(carpeta).glob("*.pdf"))]
