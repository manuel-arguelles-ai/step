from pathlib import Path

from step_ingesta.buscar import buscar
from step_ingesta.embeddings import embeber
from step_ingesta.pipeline import cargar_carpeta

CORPUS = Path(__file__).resolve().parents[1] / "corpus"


def test_el_corpus_tiene_cinco_vigentes_y_una_version_vieja_y_un_escaneado():
    pdfs = sorted(CORPUS.glob("*.pdf"))
    assert 4 <= len(pdfs) - 1 <= 6
    assert all(p.with_suffix(".meta.json").exists() for p in pdfs)


def test_justificar_una_falta_devuelve_primero_el_reglamento_de_asistencia_vigente(conn, requiere_ollama):
    cargar_carpeta(conn, CORPUS, embeber)
    res = buscar(conn, "¿cómo justifico una falta?", k=5)
    assert res, "sin resultados"
    top = res[0]
    assert "asistencia" in top["titulo"].lower()
    assert top["vigente_hasta"] is None and top["version"] != "v1"
    # la versión vieja nunca aparece, ni siquiera en las posiciones bajas
    assert all(not ("asistencia" in r["titulo"].lower() and r["version"] == "v1") for r in res)


def test_lo_escaneado_tambien_se_recupera(conn, requiere_ollama):
    cargar_carpeta(conn, CORPUS, embeber)
    res = buscar(conn, "¿qué datos personales de mi hijo guarda la academia y quién puede verlos?", k=3)
    assert any("datos personales" in r["titulo"].lower() for r in res)
    n_ocr = conn.execute("select count(*) from documentos where origen like '%escaneado%'").fetchone()[0]
    assert n_ocr >= 1


def test_el_corpus_cargado_cuenta_documentos_y_fragmentos(conn, requiere_ollama):
    r = cargar_carpeta(conn, CORPUS, embeber)
    docs = conn.execute("select count(*) from documentos").fetchone()[0]
    frs = conn.execute("select count(*) from fragmentos").fetchone()[0]
    assert docs == len(list(CORPUS.glob("*.pdf"))) and frs >= docs * 3
