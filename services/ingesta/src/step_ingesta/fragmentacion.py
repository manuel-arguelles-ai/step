"""Fragmentación determinista por secciones (D23)."""
import re

from .extraccion import Bloque

# D23: ~900 caracteres (unas 150 palabras): cabe cómodo en el contexto de bge-m3 y es lo bastante corto para que una
# cita apunte a una regla concreta. Descarté fragmentos por página porque una política puede cortarse a la mitad.
MAX_CARACTERES = 900
# Solapamiento de 150 caracteres (cortado en palabra) para que una regla que cae en la frontera no se pierda.
SOLAPE = 150

# Un título de sección es corto, empieza con numeración o «Artículo N» y no termina como una oración.
# Acepto «4,» además de «4.» porque el OCR confunde el punto con la coma.
_TITULO = re.compile(r"^(\d+(\.\d+)*[.),]?\s+\S|art[ií]culo\s+\d+|cap[ií]tulo\s+\S)", re.IGNORECASE)


def es_titulo(t: str) -> bool:
    return len(t) <= 90 and not t.endswith((".", ":", ";", ",")) and bool(_TITULO.match(t))


def _trozos(parrafo: str, maximo: int) -> list[str]:
    """Parte un párrafo largo por oraciones; si una oración sola excede el máximo, por palabras."""
    if len(parrafo) <= maximo:
        return [parrafo]
    salida: list[str] = []
    actual = ""
    for frase in re.split(r"(?<=[.!?;])\s+", parrafo):
        while len(frase) > maximo:
            corte = frase.rfind(" ", 0, maximo)
            corte = corte if corte > 0 else maximo
            if actual:
                salida.append(actual)
                actual = ""
            salida.append(frase[:corte].strip())
            frase = frase[corte:].strip()
        if actual and len(actual) + 1 + len(frase) > maximo:
            salida.append(actual)
            actual = frase
        else:
            actual = f"{actual} {frase}".strip()
    if actual:
        salida.append(actual)
    return salida


def _cola(texto: str) -> str:
    """Los últimos SOLAPE caracteres sin la palabra cortada del principio."""
    if len(texto) <= SOLAPE:
        return texto
    cola = texto[-SOLAPE:]
    if texto[-SOLAPE - 1] != " ":
        cola = cola.split(" ", 1)[1] if " " in cola else ""
    return cola.strip()


def _seccion(titulo: str | None, parrafos: list[str]) -> list[str]:
    prefijo = f"{titulo}\n" if titulo else ""
    limite = MAX_CARACTERES - len(prefijo)
    # Cada trozo deja sitio al solapamiento, así el fragmento siguiente siempre cabe.
    trozos = [t for p in parrafos for t in _trozos(p, limite - SOLAPE - 1)]
    fragmentos: list[str] = []
    cuerpo = ""   # texto del fragmento en armado (con el solapamiento al inicio)
    nuevos = 0    # trozos propios (no heredados) dentro de `cuerpo`
    for t in trozos:
        if cuerpo and len(cuerpo) + 1 + len(t) > limite:
            fragmentos.append(prefijo + cuerpo)
            cuerpo, nuevos = _cola(cuerpo), 0
        cuerpo = f"{cuerpo} {t}".strip()
        nuevos += 1
    if cuerpo and nuevos:
        fragmentos.append(prefijo + cuerpo)
    return fragmentos


def fragmentar(bloques: list[Bloque]) -> list[str]:
    secciones: list[tuple[str | None, list[str]]] = [(None, [])]
    for b in bloques:
        if es_titulo(b.texto):
            secciones.append((b.texto, []))
        else:
            secciones[-1][1].append(b.texto)
    salida: list[str] = []
    for titulo, parrafos in secciones:
        salida += _seccion(titulo, parrafos)
    return salida
