"""Extracción por bloques con PyMuPDF; las páginas sin texto pasan por OCR (D24)."""
import os
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

import pymupdf

from .config import tessdata

# D24: una página con menos de esto es una imagen (o casi). 25 caracteres evita que un número de página
# suelto en un escaneado haga creer que la página es nativa.
MIN_CARACTERES_PAGINA = 25
IDIOMA_OCR = "spa"
DPI_OCR = 300


@dataclass(frozen=True)
class Bloque:
    pagina: int
    texto: str
    ocr: bool


def _limpiar(t: str) -> str:
    # Los saltos de línea dentro de un bloque son del renglón, no del párrafo.
    return re.sub(r"\s+", " ", t).strip()


def _ocr(pagina: "pymupdf.Page") -> list[str]:
    exe = shutil.which("tesseract")
    if not exe:
        raise RuntimeError("no encuentro `tesseract` en el PATH (brew install tesseract)")
    pix = pagina.get_pixmap(dpi=DPI_OCR)
    with tempfile.TemporaryDirectory() as d:
        img = Path(d) / "pagina.png"
        pix.save(str(img))
        # Subproceso en vez de pytesseract: es una sola llamada y me ahorro una dependencia.
        r = subprocess.run([exe, str(img), "stdout", "-l", IDIOMA_OCR],
                           capture_output=True, text=True, env={**os.environ, "TESSDATA_PREFIX": tessdata()})
    if r.returncode != 0:
        raise RuntimeError(f"tesseract falló: {r.stderr.strip()[:300]}")
    # Tesseract separa los párrafos con una línea en blanco.
    return [_limpiar(p) for p in re.split(r"\n\s*\n", r.stdout) if _limpiar(p)]


def extraer(ruta: Path | str) -> list[Bloque]:
    salida: list[Bloque] = []
    with pymupdf.open(str(ruta)) as doc:
        for n, pagina in enumerate(doc, start=1):
            bloques = [_limpiar(b[4]) for b in pagina.get_text("blocks", sort=True) if b[6] == 0]
            bloques = [b for b in bloques if b]
            if sum(len(b) for b in bloques) >= MIN_CARACTERES_PAGINA:
                salida += [Bloque(n, b, False) for b in bloques]
            else:
                salida += [Bloque(n, p, True) for p in _ocr(pagina)]
    return salida
