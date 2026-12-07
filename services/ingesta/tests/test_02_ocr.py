from pdfs import crear_pdf
from step_ingesta.extraccion import extraer

TEXTO = ["Reglamento de asistencia",
         "La inasistencia se justifica por el portal dentro de 48 horas. El niño o la niña presenta el certificado médico.",
         "Pensión mensual y comunicación con el apoderado."]


def test_pdf_nativo_se_extrae_por_bloques_sin_ocr(tmp_path):
    bloques = extraer(crear_pdf(tmp_path / "n.pdf", TEXTO))
    assert len(bloques) >= 3  # un bloque por párrafo
    assert not any(b.ocr for b in bloques)
    assert any("inasistencia se justifica" in b.texto for b in bloques)
    assert all(b.pagina == 1 for b in bloques)


def test_pagina_sin_texto_usa_ocr_en_espanol(tmp_path):
    bloques = extraer(crear_pdf(tmp_path / "e.pdf", TEXTO, escaneado=True))
    assert bloques and all(b.ocr for b in bloques)
    texto = " ".join(b.texto for b in bloques).lower()
    # Palabras con tilde y eñe: solo salen bien con el modelo `spa`; con `eng` se rompen.
    for palabra in ["inasistencia", "niño", "médico", "pensión", "comunicación"]:
        assert palabra in texto, f"el OCR no leyó «{palabra}»: {texto!r}"


def test_pdf_mixto_hace_ocr_solo_en_la_pagina_vacia(tmp_path):
    import pymupdf
    nativo = crear_pdf(tmp_path / "n.pdf", TEXTO)
    esc = crear_pdf(tmp_path / "e.pdf", TEXTO, escaneado=True)
    doc = pymupdf.open(str(nativo))
    doc.insert_pdf(pymupdf.open(str(esc)))
    mix = tmp_path / "m.pdf"
    doc.save(str(mix))
    bloques = extraer(mix)
    assert {b.pagina: b.ocr for b in bloques} == {1: False, 2: True}
