import datetime as dt

import psycopg
import pytest

from pdfs import crear_pdf, escribir_meta
from step_ingesta.pipeline import cargar_documento, cargar_carpeta, MetadatosFaltantes

hoy = dt.date.today()
d = lambda n: (hoy + dt.timedelta(days=n)).isoformat()


def _version(tmp_path, nombre, plazo, version, desde, hasta=None, titulo="Reglamento de asistencia"):
    p = crear_pdf(tmp_path / nombre, ["1. Justificación", f"Para justificar una falta el apoderado tiene {plazo} desde la inasistencia."])
    escribir_meta(p, titulo, version, desde, hasta)
    return p


def buscar(conn, q="justificar falta"):
    return conn.execute("select titulo, version, texto from buscar_hibrido(%s, null, 10)", (q,)).fetchall()


def test_la_version_nueva_cierra_la_anterior_y_solo_la_nueva_se_busca(conn, tmp_path, falso):
    v1 = _version(tmp_path, "v1.pdf", "24 horas", "v1", d(-400))
    v2 = _version(tmp_path, "v2.pdf", "48 horas", "v2", d(-30))
    cargar_documento(conn, v1, falso)
    assert {r[1] for r in buscar(conn)} == {"v1"}  # sola, v1 rige
    cargar_documento(conn, v2, falso)
    hasta = dict(conn.execute("select version, vigente_hasta from documentos").fetchall())
    assert hasta["v1"] == dt.date.fromisoformat(d(-31)) and hasta["v2"] is None
    res = buscar(conn)
    assert res and {r[1] for r in res} == {"v2"}
    assert all("48 horas" in r[2] for r in res)


def test_cargar_primero_la_nueva_y_despues_la_vieja_tambien_cierra_la_vieja(conn, tmp_path, falso):
    cargar_documento(conn, _version(tmp_path, "v2.pdf", "48 horas", "v2", d(-30)), falso)
    cargar_documento(conn, _version(tmp_path, "v1.pdf", "24 horas", "v1", d(-400)), falso)
    assert {r[1] for r in buscar(conn)} == {"v2"}


def test_otro_titulo_no_se_toca(conn, tmp_path, falso):
    cargar_documento(conn, _version(tmp_path, "a.pdf", "24 horas", "v1", d(-400)), falso)
    cargar_documento(conn, _version(tmp_path, "b.pdf", "10 días", "v1", d(-30), titulo="Pensiones y pagos"), falso)
    assert conn.execute("select count(*) from documentos where vigente_hasta is not null").fetchone()[0] == 0


def test_sin_archivo_lateral_falla_claro_y_no_escribe(conn, tmp_path, falso):
    p = crear_pdf(tmp_path / "x.pdf", ["Texto"])
    with pytest.raises(MetadatosFaltantes, match="x.meta.json"):
        cargar_documento(conn, p, falso)
    assert conn.execute("select count(*) from documentos").fetchone()[0] == 0


def test_si_fallan_los_embeddings_no_queda_nada_a_medias(conn, tmp_path):
    def roto(textos):
        raise RuntimeError("Ollama caído")
    with pytest.raises(RuntimeError):
        cargar_documento(conn, _version(tmp_path, "v1.pdf", "24 horas", "v1", d(-400)), roto)
    assert conn.execute("select count(*) from documentos").fetchone()[0] == 0
    assert conn.execute("select count(*) from fragmentos").fetchone()[0] == 0


def test_cargar_carpeta_ordena_cuenta_y_es_idempotente(conn, tmp_path, falso):
    _version(tmp_path, "b_v2.pdf", "48 horas", "v2", d(-30))
    _version(tmp_path, "a_v1.pdf", "24 horas", "v1", d(-400))
    r1 = cargar_carpeta(conn, tmp_path, falso)
    r2 = cargar_carpeta(conn, tmp_path, falso)
    assert [x.estado for x in r1] == ["cargado", "cargado"]
    assert [x.estado for x in r2] == ["ya_existia", "ya_existia"]
