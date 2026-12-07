from pdfs import crear_pdf, escribir_meta
from step_ingesta.pipeline import cargar_documento

PARRAFOS = ["1. Objetivo", "Este reglamento fija las reglas de asistencia de la academia.",
            "2. Plazos", "El apoderado justifica la inasistencia dentro de 48 horas."]


def _pdf(tmp_path, nombre="a.pdf", parrafos=PARRAFOS, version="v1", desde="2026-01-01"):
    p = crear_pdf(tmp_path / nombre, parrafos)
    escribir_meta(p, "Reglamento de prueba", version, desde)
    return p


def contar(conn, tabla):
    return conn.execute(f"select count(*) from {tabla}").fetchone()[0]


def test_segunda_carga_del_mismo_archivo_no_duplica(conn, tmp_path, falso):
    p = _pdf(tmp_path)
    r1 = cargar_documento(conn, p, falso)
    docs, frags = contar(conn, "documentos"), contar(conn, "fragmentos")
    llamadas = falso.llamadas
    r2 = cargar_documento(conn, p, falso)
    assert r1.estado == "cargado" and r1.fragmentos == frags > 0
    assert r2.estado == "ya_existia"
    assert (contar(conn, "documentos"), contar(conn, "fragmentos")) == (docs, frags) == (1, frags)
    assert falso.llamadas == llamadas  # ni siquiera se pidieron embeddings


def test_mismo_contenido_con_otro_nombre_tampoco_se_duplica(conn, tmp_path, falso):
    p = _pdf(tmp_path, "a.pdf")
    q = tmp_path / "copia.pdf"
    q.write_bytes(p.read_bytes())
    escribir_meta(q, "Reglamento de prueba", "v1", "2026-01-01")
    cargar_documento(conn, p, falso)
    assert cargar_documento(conn, q, falso).estado == "ya_existia"
    assert contar(conn, "documentos") == 1


def test_contenido_distinto_es_otro_documento(conn, tmp_path, falso):
    cargar_documento(conn, _pdf(tmp_path, "a.pdf"), falso)
    cargar_documento(conn, _pdf(tmp_path, "b.pdf", PARRAFOS + ["3. Anexo", "Texto nuevo."], "v2", "2026-02-01"), falso)  # otra fecha: la misma lo rechaza (QA F-3)
    assert contar(conn, "documentos") == 2
    sha = [r[0] for r in conn.execute("select sha256 from documentos")]
    assert len(set(sha)) == 2 and all(len(s) == 64 for s in sha)
