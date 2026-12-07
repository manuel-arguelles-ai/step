import argparse
import sys
from pathlib import Path

from .buscar import buscar
from .db import conectar
from .pipeline import cargar_carpeta


def _vigencia(r: dict) -> str:
    return f"{r['vigente_desde']} a {r['vigente_hasta'] or 'sin vencimiento'}"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="ingesta", description="Ingesta documental de STEP")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("cargar", help="carga los PDF de una carpeta (cada uno con su .meta.json)")
    c.add_argument("carpeta", type=Path)
    b = sub.add_parser("buscar", help="búsqueda híbrida (buscar_hibrido) de una pregunta")
    b.add_argument("pregunta")
    b.add_argument("-k", type=int, default=5)
    a = ap.parse_args(argv)

    with conectar() as conn:
        if a.cmd == "cargar":
            if not a.carpeta.is_dir():
                print(f"no existe la carpeta {a.carpeta}", file=sys.stderr)
                return 2
            res = cargar_carpeta(conn, a.carpeta)
            for r in res:
                extra = f", {r.paginas_ocr} pág. con OCR" if r.paginas_ocr else ""
                detalle = f"({r.fragmentos} fragmentos{extra})" if r.estado == "cargado" else "(mismo SHA-256, no se reprocesa)"
                print(f"{r.estado:<10} {r.archivo}  {detalle}")
                if r.advertencia:
                    print(f"           AVISO {r.archivo}: {r.advertencia}")
            nuevos = sum(r.estado == "cargado" for r in res)
            print(f"-- {nuevos} cargados, {len(res) - nuevos} ya existían")
            docs = conn.execute("select count(*) from documentos").fetchone()[0]
            frs = conn.execute("select count(*) from fragmentos").fetchone()[0]
            print(f"-- la base tiene {docs} documentos y {frs} fragmentos")
        else:
            for i, r in enumerate(buscar(conn, a.pregunta, a.k), start=1):
                print(f"{i}. {r['titulo']} · versión {r['version']} · vigente {_vigencia(r)} · score {r['score']:.4f}")
                print(f"   {r['texto'][:220].replace(chr(10), ' ')}...")
    return 0


if __name__ == "__main__":
    sys.exit(main())
