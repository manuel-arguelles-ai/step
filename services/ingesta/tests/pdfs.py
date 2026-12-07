"""Ayudas de prueba: PDF nativos y escaneados armados desde texto, y su archivo lateral de metadatos."""
import json
from pathlib import Path

import pymupdf


def crear_pdf(ruta: Path, parrafos: list[str], escaneado: bool = False) -> Path:
    """Un párrafo por cuadro de texto (cada uno sale como un bloque). Si `escaneado`, la página queda como imagen sin texto."""
    doc = pymupdf.open()
    pagina = doc.new_page()
    y = 60
    for p in parrafos:
        alto = 22 + 14 * (len(p) // 80)
        pagina.insert_textbox(pymupdf.Rect(56, y, 540, y + alto), p, fontname="helv", fontsize=11)
        y += alto + 8
    if escaneado:
        pix = pagina.get_pixmap(dpi=200)
        doc2 = pymupdf.open()
        p2 = doc2.new_page(width=pagina.rect.width, height=pagina.rect.height)
        p2.insert_image(p2.rect, pixmap=pix)
        doc.close()
        doc = doc2
    doc.set_metadata({})
    doc.save(str(ruta))
    doc.close()
    return ruta


def escribir_meta(pdf: Path, titulo: str, version: str, desde: str, hasta: str | None = None, origen: str = "prueba") -> None:
    meta = {"titulo": titulo, "version": version, "vigente_desde": desde, "vigente_hasta": hasta, "origen": origen}
    pdf.with_suffix(".meta.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
