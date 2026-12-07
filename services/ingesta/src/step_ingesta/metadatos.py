"""Metadatos de cada documento, en un archivo lateral `<archivo>.meta.json` (JSON de la biblioteca estándar: sin YAML, una dependencia menos)."""
import datetime as dt
import json
from dataclasses import dataclass
from pathlib import Path


class MetadatosFaltantes(Exception):
    pass


@dataclass(frozen=True)
class Metadatos:
    titulo: str
    version: str
    vigente_desde: dt.date
    vigente_hasta: dt.date | None
    origen: str


def ruta_lateral(pdf: Path) -> Path:
    return pdf.with_suffix(".meta.json")


def leer(pdf: Path) -> Metadatos:
    lateral = ruta_lateral(pdf)
    # No invento una vigencia: un documento sin fecha podría citarse como vigente sin serlo.
    if not lateral.exists():
        raise MetadatosFaltantes(f"falta el archivo de metadatos {lateral.name} junto a {pdf.name}")
    d = json.loads(lateral.read_text(encoding="utf-8"))
    faltan = [k for k in ("titulo", "version", "vigente_desde", "origen") if not d.get(k)]
    if faltan:
        raise MetadatosFaltantes(f"{lateral.name} no trae: {', '.join(faltan)}")
    desde = dt.date.fromisoformat(d["vigente_desde"])
    hasta = dt.date.fromisoformat(d["vigente_hasta"]) if d.get("vigente_hasta") else None
    if hasta and hasta < desde:
        raise MetadatosFaltantes(f"{lateral.name}: vigente_hasta es anterior a vigente_desde")
    return Metadatos(d["titulo"], str(d["version"]), desde, hasta, d["origen"])
