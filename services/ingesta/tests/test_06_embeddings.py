import math

from step_ingesta.embeddings import DIM, MODELO, embeber
from pdfs import crear_pdf, escribir_meta
from step_ingesta.pipeline import cargar_documento


def test_bge_m3_devuelve_1024_dimensiones_normalizadas(requiere_ollama):
    vs = embeber(["¿cómo justifico una falta?", "Las pensiones se pagan los primeros cinco días."])
    assert MODELO == "bge-m3" and DIM == 1024
    assert len(vs) == 2 and all(len(v) == 1024 for v in vs)
    assert all(abs(math.sqrt(sum(x * x for x in v)) - 1) < 1e-3 for v in vs)


def test_el_mismo_texto_da_el_mismo_vector(requiere_ollama):
    a, b = embeber(["asistencia"]), embeber(["asistencia"])
    cos = sum(x * y for x, y in zip(a[0], b[0]))
    assert cos > 0.999


def test_se_guardan_modelo_y_dimension_en_la_base(conn, tmp_path, requiere_ollama):
    p = crear_pdf(tmp_path / "x.pdf", ["1. Plazo", "El plazo para justificar es de 48 horas."])
    escribir_meta(p, "Reglamento", "v1", "2026-01-01")
    cargar_documento(conn, p, embeber)
    modelo, dim, real = conn.execute("select embedding_modelo, embedding_dim, vector_dims(embedding) from fragmentos limit 1").fetchone()
    assert (modelo, dim, real) == ("bge-m3", 1024, 1024)


# --- QA F hallazgo 1: la normalización L2 se prueba sin Ollama, con un servidor HTTP simulado ---
def _servidor_simulado(monkeypatch, vectores_por_llamada):
    import httpx
    from step_ingesta import embeddings
    pedidos = []

    def responder(request: httpx.Request) -> httpx.Response:
        pedidos.append(request)
        import json
        n = len(json.loads(request.content)["input"])
        return httpx.Response(200, json={"embeddings": vectores_por_llamada(n)})

    real = httpx.Client
    monkeypatch.setattr(embeddings.httpx, "Client", lambda **kw: real(transport=httpx.MockTransport(responder), **kw))
    return pedidos


def test_embeber_normaliza_los_vectores_que_devuelve_el_servidor(monkeypatch):
    # El servidor simulado devuelve vectores de norma 5 y de norma 1000: Ollama no promete normalizar (D23).
    def sin_normalizar(n):
        return [[3.0, 4.0] + [0.0] * 1022 if k % 2 == 0 else [1000.0] + [0.0] * 1023 for k in range(n)]
    pedidos = _servidor_simulado(monkeypatch, sin_normalizar)
    vs = embeber(["uno", "dos", "tres"], url="http://ollama.simulado")
    assert len(pedidos) == 1 and str(pedidos[0].url) == "http://ollama.simulado/api/embed"
    assert [abs(math.sqrt(sum(x * x for x in v)) - 1) < 1e-9 for v in vs] == [True] * 3
    assert vs[0][:2] == [0.6, 0.8]  # la dirección se conserva, solo cambia la escala


def test_embeber_rechaza_dimension_distinta_de_1024(monkeypatch):
    import pytest
    _servidor_simulado(monkeypatch, lambda n: [[1.0, 2.0, 3.0]] * n)
    with pytest.raises(RuntimeError, match="1024"):
        embeber(["uno"], url="http://ollama.simulado")
