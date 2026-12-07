"""Matriz de cobertura de STEP: requisito (decisión D01-D41 o spec NNN) -> prueba que lo cubre, con el estado sacado de la corrida de hoy.

Uso (desde la raíz del repo):
  npx vitest run --project unit --reporter=json --outputFile=.qa/vitest-unit.json
  uv run --python 3.12 python .claude/skills/qa-step-cobertura/matriz.py --resultados .qa/vitest-unit.json [--resultados otro.json] \
      --salida .qa/matriz.md

Solo biblioteca estándar. El estado lo decide la tabla de SKILL.md, no el criterio de quien corre el script.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ESTADOS = ("cubierta", "indirecta", "falla", "sin_correr", "hueco", "fuera_de_pruebas")
# Decisiones de proceso o de entorno: no se prueban con código. Solo cuentan como fuera_de_pruebas si además nadie las cita en una prueba.
FUERA = {
    "D11": "flujo de git y commits: se revisa en el historial del repositorio limpio",
    "D13": "despliegue fuera de la laptop: opcional y posterior",
    "D14": "flujo de desarrollo con Spec Kit: evidencia en specs/ y .specify/",
    "D18": "skills del proyecto: evidencia en .claude/skills/ y docs/evidencia/qa-skills.md",
    "D09": "método: se comprueba con el rojo y el verde guardados en docs/evidencia/",
    "D10": "herramientas: se comprueba porque las suites existen y corren con ellas",
}
# Mapa manual y visible: requisitos que sus pruebas cubren sin citar el ID (prefijos de ruta). Cuenta como enlace directo «manual».
# Agrega una línea aquí solo si leíste la prueba y de verdad comprueba el requisito.
MANUAL = {
    "D03": ["services/lms-mock/test/"],
    "D06": ["services/lms-mock/test/seed.spec.ts"],
    "D25": ["services/lms-mock/test/api-base.spec.ts", "services/lms-mock/test/hardening.spec.ts"],
    "D35": ["services/lms-mock/test/dataset.spec.ts"],
    "D21": ["services/ingesta/tests/"],
    "D22": ["services/ingesta/tests/test_06_embeddings.py", "db/tests/06-busqueda-hibrida.test.ts"],
    "D24": ["services/ingesta/tests/"],
    "D30": ["evals/tests/"],
    "006": ["db/tests/"],
    "010": ["services/ingesta/tests/"],
    "011": ["services/mcp/test/"],
    "012": ["tests/unit/automatizacion.test.ts"],
}
IGNORAR = {"node_modules", ".venv", ".next", ".pgdata", ".git", ".dev", ".test", "test-results", ".qa"}
PATRON_PRUEBA = re.compile(r"(\.test\.ts|\.spec\.ts|^test_.*\.py)$")


def pruebas(raiz: Path) -> list[Path]:
    salida = []
    for p in raiz.rglob("*"):
        if any(parte in IGNORAR for parte in p.relative_to(raiz).parts):
            continue
        if p.is_file() and PATRON_PRUEBA.search(p.name):
            salida.append(p.relative_to(raiz))
    return sorted(salida)


def decisiones_en_modulos(raiz: Path) -> dict[str, set[str]]:
    """modulo -> IDs de decisión citados en sus comentarios (src/modules/<m>/**)."""
    mapa: dict[str, set[str]] = {}
    for p in (raiz / "src/modules").rglob("*.ts"):
        modulo = p.relative_to(raiz / "src/modules").parts[0]
        mapa.setdefault(modulo, set()).update(re.findall(r"\bD[0-4]\d\b", p.read_text(errors="ignore")))
    return mapa


def resultados(archivos: list[Path], raiz: Path) -> dict[str, str]:
    """ruta relativa de la prueba -> 'verde' | 'rojo' según los JSON de Vitest de HOY."""
    estado: dict[str, str] = {}
    for a in archivos:
        datos = json.loads(a.read_text())
        for r in datos.get("testResults", []):
            nombre = Path(r["name"])
            try:
                rel = str(nombre.relative_to(raiz.resolve()))
            except ValueError:
                rel = str(nombre)
            fallos = [t for t in r.get("assertionResults", []) if t.get("status") == "failed"]
            estado[rel] = "rojo" if (r.get("status") == "failed" or fallos) else "verde"
    return estado


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", default=".")
    ap.add_argument("--resultados", action="append", default=[], help="JSON de Vitest de esta corrida (repetible)")
    ap.add_argument("--salida", default="-")
    a = ap.parse_args()
    raiz = Path(a.raiz).resolve()

    decisiones = json.loads((raiz / "docs/decisiones/decisiones.json").read_text())["decisiones"]
    specs = sorted(d for d in (raiz / "specs").iterdir() if d.is_dir() and re.match(r"\d{3}-", d.name))
    lista = pruebas(raiz)
    textos = {str(p): (raiz / p).read_text(errors="ignore") for p in lista}
    modulos = decisiones_en_modulos(raiz)
    corrida = resultados([Path(x) for x in a.resultados], raiz)

    def importa_modulos(texto: str) -> set[str]:
        return set(re.findall(r"(?:@/modules/|src/modules/)([a-z0-9-]+)", texto))

    filas = []
    for req_id, titulo, directas, indirectas in (
        *(
            (
                d["id"], d["titulo"],
                {p for p, t in textos.items() if re.search(rf"\b{d['id']}\b", t)},
                {p for p, t in textos.items() if any(d["id"] in modulos.get(m, set()) for m in importa_modulos(t))},
            )
            for d in decisiones
        ),
        *(
            (
                s.name[:3], s.name,
                {
                    p for p, t in textos.items()
                    if Path(p).name in "\n".join(f.read_text(errors="ignore") for f in s.glob("*.md"))
                    or re.search(rf"\b(?:spec|Spec|specs/){s.name[:3]}\b", t)
                },
                set(),
            )
            for s in specs
        ),
    ):
        directas |= {p for p in textos if any(p.startswith(pref) for pref in MANUAL.get(req_id, []))}
        indirectas -= directas
        todas = directas | indirectas
        rojas = sorted(p for p in todas if corrida.get(p) == "rojo")
        dir_verdes = sorted(p for p in directas if corrida.get(p) == "verde")
        ind_verdes = sorted(p for p in indirectas if corrida.get(p) == "verde")
        if rojas:
            estado, evid = "falla", rojas
        elif dir_verdes:
            estado, evid = "cubierta", dir_verdes
        elif ind_verdes:
            estado, evid = "indirecta", ind_verdes
        elif todas:
            estado, evid = "sin_correr", sorted(todas)
        elif req_id in FUERA:
            estado, evid = "fuera_de_pruebas", [FUERA[req_id]]
        else:
            estado, evid = "hueco", []
        filas.append((req_id, titulo, estado, evid, len(directas), len(indirectas)))

    # Comprobación mecánica: cada requisito una vez, vocabulario cerrado, sin «cubierta» sin evidencia.
    ids = [f[0] for f in filas]
    errores = [f"duplicado {i}" for i in set(ids) if ids.count(i) > 1]
    errores += [f"{f[0]}: estado fuera de vocabulario {f[2]}" for f in filas if f[2] not in ESTADOS]
    errores += [f"{f[0]}: {f[2]} sin evidencia" for f in filas if f[2] in ("cubierta", "indirecta", "falla") and not f[3]]
    esperados = {d["id"] for d in decisiones} | {s.name[:3] for s in specs}
    errores += [f"falta {i}" for i in sorted(esperados - set(ids))]

    cuenta = {e: sum(1 for f in filas if f[2] == e) for e in ESTADOS}
    corridas = sorted(corrida)
    out = [
        "# Matriz de cobertura de STEP",
        f"Pruebas encontradas: {len(lista)} · archivos ejecutados hoy: {len(corridas)} "
        f"({sum(1 for v in corrida.values() if v == 'verde')} verdes, {sum(1 for v in corrida.values() if v == 'rojo')} rojos).",
        f"**{len(filas)} requisitos ({len(decisiones)} decisiones + {len(specs)} specs) · "
        + " · ".join(f"{cuenta[e]} {e}" for e in ESTADOS) + "**",
        "",
        "| Requisito | Título | Estado | Evidencia (hoy) | Directas/indirectas |",
        "|---|---|---|---|---|",
    ]
    for req_id, titulo, estado, evid, nd, ni in filas:
        ev = "<br>".join(f"`{e}`" if " " not in e else e for e in evid[:4]) + (f" (+{len(evid) - 4})" if len(evid) > 4 else "")
        out.append(f"| {req_id} | {titulo[:60]} | {estado} | {ev or '—'} | {nd}/{ni} |")
    huecos = [f"- {f[0]} · {f[1]}" for f in filas if f[2] == "hueco"]
    out += ["", "## Huecos", *(huecos or ["- ninguno"])]
    out += ["", "## Comprobación mecánica"]
    out += [f"- ERROR {e}" for e in errores] or ["- OK: cada requisito aparece una vez, estados dentro del vocabulario y la suma da el total."]
    texto = "\n".join(out) + "\n"
    if a.salida == "-":
        sys.stdout.write(texto)
    else:
        Path(a.salida).parent.mkdir(parents=True, exist_ok=True)
        Path(a.salida).write_text(texto)
        print(texto.split("\n\n")[0])
    return 1 if errores else 0


if __name__ == "__main__":
    sys.exit(main())
