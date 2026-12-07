"""Genera el corpus de demostración: políticas de una academia preuniversitaria peruana FICTICIA («STEP»).
Todo el texto es propio y simulado (D34, D36); no copia ninguna institución real.
Los PDF salen sin fecha de creación para que el mismo texto dé siempre el mismo SHA-256.

Uso: uv run python generar_corpus.py
"""
import json
import math
from pathlib import Path

import pymupdf

SALIDA = Path(__file__).parent / "corpus"
PIE = "Documento simulado para demostración de la academia ficticia STEP. No corresponde a ninguna institución real."

ASISTENCIA_V1 = ("Reglamento de asistencia y tardanzas", "v1", "2025-03-01", None, "Corpus simulado STEP · PDF nativo", [
    "REGLAMENTO DE ASISTENCIA Y TARDANZAS (VERSIÓN 1)",
    "1. Objetivo y alcance",
    "Este reglamento fija las reglas de asistencia y puntualidad de los alumnos de la academia STEP en todas las sedes y ciclos.",
    "2. Horario y tolerancia",
    "Las clases comienzan a la hora indicada en el horario de cada ciclo. Se concede una tolerancia de 5 minutos. Pasado ese tiempo el alumno ingresa con tardanza.",
    "3. Tardanzas",
    "Tres tardanzas en un mismo mes se cuentan como una falta injustificada.",
    "4. Justificación de inasistencias",
    "El apoderado justifica una inasistencia presentando una solicitud escrita en secretaría dentro de las 24 horas siguientes a la falta. Pasado ese plazo la falta queda como injustificada y no se reconsidera.",
    "Si la falta fue por enfermedad, se adjunta el certificado médico original.",
    "5. Consecuencias",
    "El alumno que acumule más de 20 % de inasistencias injustificadas en el ciclo pierde el derecho a rendir el examen final.",
    PIE])

ASISTENCIA_V2 = ("Reglamento de asistencia y tardanzas", "v2", "2026-03-01", None, "Corpus simulado STEP · PDF nativo", [
    "REGLAMENTO DE ASISTENCIA Y TARDANZAS (VERSIÓN 2)",
    "1. Objetivo y alcance",
    "Este reglamento fija las reglas de asistencia y puntualidad de los alumnos de la academia STEP en todas las sedes y ciclos. Reemplaza a la versión 1.",
    "2. Horario y tolerancia",
    "Las clases comienzan a la hora indicada en el horario de cada ciclo. Se concede una tolerancia de 10 minutos. Pasado ese tiempo el alumno ingresa con tardanza y el docente la registra en el aula virtual.",
    "3. Tardanzas",
    "Cuatro tardanzas en un mismo mes se cuentan como una falta injustificada.",
    "4. Justificación de inasistencias",
    "El apoderado justifica una inasistencia a través del portal de apoderados o en secretaría, dentro de las 48 horas hábiles siguientes a la falta. En el portal se registra una solicitud de justificación con la fecha y el motivo; la solicitud queda en estado pendiente hasta que secretaría la apruebe o la rechace.",
    "Si la inasistencia fue de dos o más días consecutivos por enfermedad, se adjunta el certificado médico en la misma solicitud, escaneado o en foto legible.",
    "Una solicitud rechazada puede presentarse de nuevo con el sustento que faltaba, siempre dentro del plazo. Una falta justificada no cuenta para el porcentaje de inasistencias.",
    "5. Consecuencias",
    "El alumno que acumule más de 25 % de inasistencias injustificadas en el ciclo pierde el derecho a rendir el examen final del curso. Secretaría avisa al apoderado por el portal cuando el alumno llega al 15 %.",
    PIE])

EVALUACION = ("Evaluación y calificaciones", "v1", "2026-03-01", None, "Corpus simulado STEP · PDF nativo", [
    "POLÍTICA DE EVALUACIÓN Y CALIFICACIONES",
    "1. Escala de calificación",
    "Las notas usan la escala vigesimal, de 0 a 20. La nota mínima aprobatoria es 11. Las notas se registran con un decimal.",
    "2. Tipos de evaluación",
    "Cada curso tiene prácticas calificadas semanales, un examen parcial y un examen final. Las prácticas pesan 30 %, el parcial 30 % y el final 40 % del promedio del curso.",
    "3. Publicación de notas",
    "Los docentes publican las notas de cada práctica dentro de los 5 días hábiles posteriores a la evaluación. Las notas se consultan en el portal de apoderados.",
    "4. Reclamos",
    "El apoderado puede pedir la revisión de una nota dentro de los 3 días hábiles posteriores a su publicación, mediante una solicitud dirigida al docente del curso. La revisión no baja la nota si no se encuentran errores.",
    "5. Evaluaciones perdidas",
    "Quien falta a una práctica calificada con falta justificada rinde una evaluación de recuperación en la semana siguiente. Sin justificación, la práctica se califica con 0.",
    PIE])

PENSIONES = ("Pensiones y pagos", "v1", "2026-03-01", None, "Corpus simulado STEP · PDF nativo", [
    "POLÍTICA DE PENSIONES Y PAGOS",
    "1. Pensión y matrícula",
    "La matrícula se paga una vez por ciclo. La pensión es mensual y se divide en cuatro cuotas por ciclo. Los montos vigentes se publican en secretaría al inicio de cada ciclo.",
    "2. Fecha de pago",
    "Las pensiones se pagan los primeros cinco días de cada mes, en las agencias bancarias autorizadas o con transferencia a la cuenta de la academia.",
    "3. Pagos atrasados",
    "Pasado el día cinco se cobra una mora de S/ 10 por semana de atraso. Con dos pensiones vencidas, secretaría contacta al apoderado para acordar un cronograma.",
    "4. Descuentos",
    "Los hermanos matriculados en el mismo ciclo reciben 10 % de descuento en la pensión del segundo y siguientes. El pago de todo el ciclo por adelantado recibe 5 % de descuento. Los descuentos no se acumulan.",
    "5. Retiros y devoluciones",
    "Quien se retira antes de iniciar las clases puede pedir la devolución de la pensión pagada, menos S/ 50 por gastos administrativos. Una vez iniciadas las clases no hay devolución.",
    PIE])

COMUNICACION = ("Canales de comunicación con apoderados", "v1", "2026-03-01", None, "Corpus simulado STEP · PDF nativo", [
    "POLÍTICA DE CANALES DE COMUNICACIÓN CON APODERADOS",
    "1. Canal oficial",
    "El portal de apoderados es el canal oficial para avisos, notas, asistencia y solicitudes. Lo que se comunique por otro medio no reemplaza al portal.",
    "2. Mensajes a docentes y a secretaría",
    "El apoderado escribe a un docente desde el portal; el mensaje se envía solo después de que el apoderado lo confirma. Los docentes responden dentro de 2 días hábiles. Para asuntos administrativos, secretaría atiende de lunes a viernes de 8:00 a 17:00 horas.",
    "3. Avisos institucionales",
    "Los avisos generales, como cambios de horario o suspensión de clases, se publican en el portal y se envían al correo registrado del apoderado.",
    "4. Urgencias",
    "En una urgencia durante el horario de clases, la academia llama al teléfono principal registrado. El apoderado mantiene sus datos de contacto actualizados en el portal.",
    "5. Quejas y sugerencias",
    "Las quejas se presentan por escrito a la coordinación académica y reciben respuesta en un máximo de 7 días hábiles.",
    PIE])

DATOS = ("Uso de la plataforma y datos personales", "v1", "2026-03-01", None, "Corpus simulado STEP · PDF escaneado (OCR)", [
    "POLÍTICA DE USO DE LA PLATAFORMA Y DATOS PERSONALES",
    "1. Qué datos guardamos",
    "La academia guarda los datos del alumno y de su apoderado que necesita para dictar las clases: nombres, grado, asistencia, notas y un teléfono de contacto.",
    "2. Quién puede ver los datos",
    "Cada apoderado ve únicamente la información de su propio hijo. Los docentes ven a los alumnos de sus cursos y secretaría ve los datos administrativos. Ninguna otra persona accede a ellos.",
    "3. Uso de la plataforma",
    "La cuenta del portal es personal y no se comparte. El apoderado cierra su sesión en equipos compartidos. La academia no pide la clave por teléfono ni por mensaje.",
    "4. Derechos del apoderado",
    "El apoderado puede pedir que se corrijan sus datos o los de su hijo, y puede pedir su eliminación cuando el alumno termina su ciclo, escribiendo a secretaría.",
    "5. Conservación",
    "Los datos se conservan mientras el alumno esté matriculado y hasta un año después de terminar el ciclo; pasado ese tiempo se eliminan.",
    PIE])

CORPUS = [("asistencia-v1", ASISTENCIA_V1, False), ("asistencia-v2", ASISTENCIA_V2, False),
          ("evaluacion", EVALUACION, False), ("pensiones", PENSIONES, False),
          ("comunicacion", COMUNICACION, False), ("datos-personales-escaneado", DATOS, True)]

FUENTE, TAM, ANCHO_CAJA = "helv", 11, 484


def _pdf_nativo(parrafos: list[str]) -> pymupdf.Document:
    doc = pymupdf.open()
    pagina, y = doc.new_page(), 60
    for p in parrafos:
        titulo = p[:2].rstrip(".").isdigit() and len(p) < 60
        tam = 13 if titulo or p.isupper() else TAM
        fuente = "hebo" if titulo or p.isupper() else FUENTE
        lineas = max(1, math.ceil(pymupdf.get_text_length(p, fontname=fuente, fontsize=tam) / (ANCHO_CAJA - 6)))
        alto = lineas * (tam + 4) + 6
        if titulo:
            y += 12  # aire antes de cada título, como en un documento real (y para que el OCR no lo pegue al párrafo anterior)
        if y + alto > 790:
            pagina, y = doc.new_page(), 60
        sobra = pagina.insert_textbox(pymupdf.Rect(56, y, 56 + ANCHO_CAJA, y + alto), p, fontname=fuente, fontsize=tam)
        assert sobra >= 0, f"el cuadro quedó chico para: {p[:40]}"
        y += alto + (8 if titulo else 6)
    return doc


def _escanear(doc: pymupdf.Document) -> pymupdf.Document:
    """Lo convierte en imágenes sin capa de texto (JPEG), como saldría de una fotocopiadora."""
    esc = pymupdf.open()
    for pagina in doc:
        jpg = pagina.get_pixmap(dpi=200).tobytes("jpeg", jpg_quality=70)
        nueva = esc.new_page(width=pagina.rect.width, height=pagina.rect.height)
        nueva.insert_image(nueva.rect, stream=jpg)
    return esc


def main() -> None:
    SALIDA.mkdir(exist_ok=True)
    for nombre, (titulo, version, desde, hasta, origen, parrafos), escaneado in CORPUS:
        doc = _pdf_nativo(parrafos)
        if escaneado:
            doc = _escanear(doc)
        doc.set_metadata({})
        ruta = SALIDA / f"{nombre}.pdf"
        doc.save(str(ruta), deflate=True, no_new_id=True)
        (SALIDA / f"{nombre}.meta.json").write_text(json.dumps(
            {"titulo": titulo, "version": version, "vigente_desde": desde, "vigente_hasta": hasta, "origen": origen},
            ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"{ruta.name}: {len(doc)} pág., {ruta.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
