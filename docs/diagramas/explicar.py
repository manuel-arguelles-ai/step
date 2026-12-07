#!/usr/bin/env python3
"""Inserta en cada diagrama de Archify un panel que, al hacer clic en un nodo, explica qué hace, de dónde recibe y a quién entrega.

Las descripciones viven en descripciones.json; las conexiones se leen de la especificación (.json) de cada diagrama.
Volver a ejecutar después de cada `archify deliver`: el bloque insertado se reemplaza, no se duplica.
"""
import json
import re
from pathlib import Path

AQUI = Path(__file__).resolve().parent
INICIO, FIN = "<!-- explicar:inicio -->", "<!-- explicar:fin -->"

SCRIPT = r"""
<style>
#xp{position:fixed;right:16px;bottom:16px;z-index:99999;width:min(420px,calc(100vw - 32px));max-height:60vh;overflow:auto;
  background:#fff;color:#1d2330;border:1px solid #cdd3dd;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.18);
  font:13.5px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;padding:14px 16px}
#xp[hidden]{display:none}
#xp h3{margin:0 26px 2px 0;font-size:15px}#xp .sub{color:#5b6474;font-size:12px;margin-bottom:8px}
#xp .que{margin:0 0 10px}#xp h4{margin:10px 0 4px;font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:#5b6474}
#xp ul{margin:0;padding-left:18px}#xp li{margin:2px 0}#xp b{font-weight:600}#xp .et{color:#2b4fd8}
#xp .x{position:absolute;top:8px;right:10px;border:0;background:none;font-size:18px;cursor:pointer;color:#5b6474}
@media (prefers-color-scheme:dark){#xp{background:#191d25;color:#e7eaf0;border-color:#2c323d}#xp .sub,#xp h4,#xp .x{color:#9aa3b2}#xp .et{color:#7d9bff}}
</style>
<div id="xp" hidden role="dialog" aria-label="Qué hace este elemento"><button class="x" aria-label="Cerrar">×</button><div id="xp-c"></div></div>
<script>
(() => {
  const X = __DATOS__;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nombre = (id) => X.nodos[id]?.label || id;
  const li = (e, campo) => `<li><b>${esc(nombre(e[campo]))}</b>${e.label ? ` <span class="et">· ${esc(e.label)}</span>` : ''}</li>`;
  const panel = document.getElementById('xp'), cont = document.getElementById('xp-c');
  panel.querySelector('.x').onclick = () => { panel.hidden = true; };
  function mostrar(id) {
    const n = X.nodos[id]; if (!n) return;
    const entra = X.aristas.filter((e) => e.to === id), sale = X.aristas.filter((e) => e.from === id);
    const tope = X.secuencia ? 8 : 20;
    cont.innerHTML = `<h3>${esc(n.label)}</h3>${n.sublabel ? `<div class="sub">${esc(n.sublabel)}</div>` : ''}
      <p class="que">${esc(n.que || 'Sin descripción todavía.')}</p>
      <h4>${X.secuencia ? 'Recibe' : 'Viene de (lo anterior)'}</h4>${entra.length ? `<ul>${entra.slice(0, tope).map((e) => li(e, 'from')).join('')}</ul>` : '<div class="sub">Es un punto de entrada: nada lo alimenta en este diagrama.</div>'}
      <h4>${X.secuencia ? 'Envía' : 'Sigue con (lo siguiente)'}</h4>${sale.length ? `<ul>${sale.slice(0, tope).map((e) => li(e, 'to')).join('')}</ul>` : '<div class="sub">Es un punto final: aquí termina este flujo.</div>'}`;
    panel.hidden = false;
  }
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('#xp')) return;
    const el = ev.target.closest('[data-node-id]');
    if (el && X.nodos[el.getAttribute('data-node-id')]) mostrar(el.getAttribute('data-node-id'));
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') panel.hidden = true; });
})();
</script>
"""


def datos(spec: dict, desc: dict) -> dict:
    nodos_src = spec.get("nodes") or spec.get("components") or spec.get("participants") or []
    aristas_src = spec.get("flows") or spec.get("edges") or spec.get("connections") or spec.get("messages") or []
    nodos = {n["id"]: {"label": n.get("label", n["id"]), "sublabel": n.get("sublabel", ""), "que": desc.get(n["id"], "")} for n in nodos_src}
    aristas = [{"from": a["from"], "to": a["to"], "label": a.get("label", "")} for a in aristas_src if a.get("from") and a.get("to")]
    return {"nodos": nodos, "aristas": aristas, "secuencia": spec.get("diagram_type") == "sequence"}


def main():
    descs = json.loads((AQUI / "descripciones.json").read_text())
    for spec_path in sorted(AQUI.glob("*.json")):
        if spec_path.name == "descripciones.json":
            continue
        clave = spec_path.stem
        html_path = AQUI / f"{clave}.html"
        if not html_path.exists():
            continue
        d = datos(json.loads(spec_path.read_text()), descs.get(clave, {}))
        faltan = [i for i, n in d["nodos"].items() if not n["que"]]
        bloque = INICIO + SCRIPT.replace("__DATOS__", json.dumps(d, ensure_ascii=False).replace("</", "<\\/")) + FIN
        html = html_path.read_text()
        html = re.sub(re.escape(INICIO) + ".*?" + re.escape(FIN), "", html, flags=re.S)
        html = html.replace("</body>", bloque + "\n</body>", 1) if "</body>" in html else html + bloque
        html_path.write_text(html)
        print(f"{clave}: {len(d['nodos'])} nodos, {len(d['aristas'])} conexiones" + (f" · sin descripción: {faltan}" if faltan else ""))


if __name__ == "__main__":
    main()
