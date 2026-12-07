from step_ingesta.extraccion import Bloque
from step_ingesta.fragmentacion import MAX_CARACTERES, SOLAPE, fragmentar

LARGO = " ".join(f"La regla número {i} se aplica a todos los alumnos matriculados en la academia." for i in range(1, 40))


def bloques():
    return [Bloque(1, "1. Asistencia", False), Bloque(1, LARGO, False),
            Bloque(1, "2. Pagos", False), Bloque(1, "Las pensiones se pagan los primeros cinco días del mes.", False)]


def test_es_estable():
    assert fragmentar(bloques()) == fragmentar(bloques())


def test_ningun_fragmento_pasa_del_maximo_y_ninguno_queda_vacio():
    fr = fragmentar(bloques())
    assert len(fr) > 2
    assert all(0 < len(f) <= MAX_CARACTERES for f in fr)


def test_una_seccion_nueva_abre_fragmento_nuevo_y_conserva_su_titulo():
    fr = fragmentar(bloques())
    pagos = [f for f in fr if "pensiones" in f]
    assert len(pagos) == 1 and pagos[0].startswith("2. Pagos")
    assert not any("pensiones" in f and "regla número 3 " in f for f in fr)  # no se mezclan secciones


def test_los_fragmentos_de_una_seccion_larga_se_solapan_y_repiten_el_titulo():
    asistencia = [f for f in fragmentar(bloques()) if f.startswith("1. Asistencia")]
    assert len(asistencia) >= 2
    for a, b in zip(asistencia, asistencia[1:]):
        cola = a[-SOLAPE:].split(" ", 1)[1]  # la cola cortada en palabra
        assert cola[: SOLAPE // 3] in b, "el siguiente fragmento debe retomar el final del anterior"


def test_sin_titulos_igual_fragmenta():
    fr = fragmentar([Bloque(1, LARGO, False)])
    assert len(fr) >= 2 and all(len(f) <= MAX_CARACTERES for f in fr)
