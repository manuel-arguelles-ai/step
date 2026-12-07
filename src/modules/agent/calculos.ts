// Cifras deterministas. AGENTS.md: el modelo explica, no calcula. Todo número que el agente muestra sale de estas funciones.
type Estado = 'presente' | 'tardanza' | 'falta' | 'falta_justificada';

const r1 = (x: number) => Math.round(x * 10) / 10;
const prom = (xs: number[]) => (xs.length ? r1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const porNombre = (a: string, b: string) => a.localeCompare(b, 'es');

export function resumirAsistencia(registros: { date: string; status: Estado }[]) {
  const c = (s: Estado) => registros.filter((r) => r.status === s).length;
  const total = registros.length;
  const presente = c('presente');
  const tardanza = c('tardanza');
  const falta = c('falta');
  const falta_justificada = c('falta_justificada');
  // Calculo yo a partir de los registros, con la misma regla que publica el contrato del LMS:
  // la tardanza cuenta como asistencia y la falta justificada sigue siendo inasistencia.
  const porcentajeAsistencia = total ? r1(((presente + tardanza) / total) * 100) : 0;
  return {
    total, presente, tardanza, falta, falta_justificada,
    inasistencias: falta + falta_justificada,
    porcentajeAsistencia,
    porcentajeInasistencia: total ? r1(((falta + falta_justificada) / total) * 100) : 0,
  };
}

export interface NotaEntrada { courseName: string; bimester: number; topic: string; score: number }

export function resumirNotas(notas: NotaEntrada[]) {
  const cursos = [...new Set(notas.map((n) => n.courseName))].sort(porNombre).map((curso) => {
    const delCurso = notas.filter((n) => n.courseName === curso);
    const porBimestre = [...new Set(delCurso.map((n) => n.bimester))].sort((a, b) => a - b)
      .map((b) => ({ bimestre: b, promedio: prom(delCurso.filter((n) => n.bimester === b).map((n) => n.score))! }));
    let tendencia: 'mejora' | 'baja' | 'estable' | 'sin_datos' = 'sin_datos';
    if (porBimestre.length >= 2) {
      // Comparo el primer bimestre con notas contra el último: un punto vigesimal o más es un cambio que vale la pena contar.
      const d = porBimestre.at(-1)!.promedio - porBimestre[0]!.promedio;
      tendencia = d >= 1 ? 'mejora' : d <= -1 ? 'baja' : 'estable';
    }
    return { curso, promedio: prom(delCurso.map((n) => n.score))!, evaluaciones: delCurso.length, porBimestre, tendencia };
  });
  return { promedioGeneral: prom(notas.map((n) => n.score)), cursos };
}

export const NOTA_APROBATORIA = 11; // escala vigesimal peruana
export const NOTA_FORTALEZA = 14;

export function fortalezasYDebilidades(notas: NotaEntrada[]) {
  const claves = [...new Set(notas.map((n) => `${n.courseName}\u0000${n.topic}`))];
  const temas = claves.map((k) => {
    const [curso, tema] = k.split('\u0000') as [string, string];
    const xs = notas.filter((n) => n.courseName === curso && n.topic === tema).map((n) => n.score);
    return { tema, curso, promedio: prom(xs)!, evaluaciones: xs.length };
  });
  const fortalezas = temas.filter((t) => t.promedio >= NOTA_FORTALEZA).sort((a, b) => b.promedio - a.promedio || porNombre(a.tema, b.tema)).slice(0, 5);
  const debilidades = temas.filter((t) => t.promedio < NOTA_APROBATORIA).sort((a, b) => a.promedio - b.promedio || porNombre(a.tema, b.tema)).slice(0, 5);
  return {
    fortalezas, debilidades,
    criterio: `Por tema: fortaleza si el promedio es ${NOTA_FORTALEZA} o más; debilidad si está por debajo de ${NOTA_APROBATORIA} (aprobatorio en escala de 0 a 20).`,
  };
}

/** Todos los números que aparecen en los resultados de las herramientas. */
export function cifrasDe(valor: unknown, acc: number[] = []): number[] {
  if (typeof valor === 'number' && Number.isFinite(valor)) acc.push(valor);
  else if (Array.isArray(valor)) for (const v of valor) cifrasDe(v, acc);
  else if (valor && typeof valor === 'object') for (const v of Object.values(valor)) cifrasDe(v, acc);
  return acc;
}

/** Todos los textos (cadenas) que aparecen en los resultados de las herramientas. */
export function textosDe(valor: unknown, acc: string[] = []): string[] {
  if (typeof valor === 'string') acc.push(valor);
  else if (Array.isArray(valor)) for (const v of valor) textosDe(v, acc);
  else if (valor && typeof valor === 'object') for (const v of Object.values(valor)) textosDe(v, acc);
  return acc;
}

const aNumero = (s: string) => Number(s.replace(',', '.'));
const PCT = /(?<![\d.,])(\d{1,3}(?:[.,]\d+)?)\s?(?:%|por ciento)/g;
const DECIMAL = /(?<![\d.,-])(\d{1,3}[.,]\d{1,2})(?![.,]?\d)/g;

/**
 * Revisa el texto final: todo porcentaje y todo número con decimales debe estar entre las cifras deterministas
 * (acepto el redondeo a entero). Lo que no esté queda marcado; así un número inventado por el modelo no pasa callado.
 * `textos` son las cadenas que devolvieron las herramientas de esta conversación (fragmentos de buscar_politicas incluidos).
 * Descarté volcar todos sus números al conjunto de cifras: un «30 %» de una política respaldaría «30 faltas» o «promedio 30».
 * De los textos solo aceptan un porcentaje los que ahí también van con % (o «por ciento») y un decimal los que ahí figuran
 * como decimal (la versión «1.2» de una política). Los conteos y promedios enteros siguen saliendo solo de las cifras deterministas.
 */
export function verificarCifras(texto: string, cifras: number[], opciones: { textos?: readonly string[] } = {}) {
  const textos = opciones.textos ?? [];
  const pctDeTextos = textos.flatMap((t) => [...t.matchAll(PCT)].map((m) => aNumero(m[1]!)));
  const decDeTextos = textos.flatMap((t) => [...t.matchAll(DECIMAL)].map((m) => aNumero(m[1]!)));
  const cerca = (xs: number[], x: number) => xs.some((v) => Math.abs(v - x) < 0.051);
  const respaldada = (x: number) => cifras.some((v) => Math.abs(v - x) < 0.051 || (Number.isInteger(x) && Math.round(v) === x));
  const noRespaldadas: string[] = [];
  let resto = texto;
  for (const m of texto.matchAll(PCT)) {
    const x = aNumero(m[1]!);
    if (!respaldada(x) && !cerca(pctDeTextos, x)) noRespaldadas.push(m[0].trim());
    resto = resto.replace(m[0], ' ');
  }
  for (const m of resto.matchAll(DECIMAL)) {
    const x = aNumero(m[1]!);
    if (!respaldada(x) && !cerca(decDeTextos, x) && !cerca(pctDeTextos, x)) noRespaldadas.push(m[1]!);
  }
  // Enteros asociados a un conteo («7 faltas», «Faltas totales: 7») o a un promedio («promedio 14»): un entero suelto puede ser una fecha,
  // pero estos son cifras que el padre toma como hechos. Un conteo debe coincidir exacto; el promedio acepta el redondeo como arriba.
  // Limitación conocida: solo comprueba pertenencia al conjunto de cifras, no a qué dato se refiere (Groq dijo «2 faltas» con 2 justificadas y 4 en total).
  const N = '(?<![\\d.,-])(\\d{1,3})(?![.,]?\\d)';
  const SUST = '(?:faltas?|inasistencias?|tardanzas?|clases|evaluaciones|asistencias?)';
  const reConteo = new RegExp(`${N}\\s+${SUST}\\b|\\b${SUST}(?:\\s+totales)?\\s*:?\\s+${N}|\\bpromedio(?:\\s+general)?(?:\\s+de)?\\s+${N}`, 'gi');
  for (const m of resto.matchAll(reConteo)) {
    const n = Number(m[1] ?? m[2] ?? m[3]);
    const esPromedio = /^promedio/i.test(m[0]);
    const ok = esPromedio ? respaldada(n) : cifras.some((v) => Math.abs(v - n) < 0.051);
    if (!ok) noRespaldadas.push(m[0].trim());
  }
  return { ok: noRespaldadas.length === 0, noRespaldadas };
}

/**
 * Hallazgo 3 de la inspección de QA D: la tarjeta decía «5 faltas» y el chat «6» porque cada una contaba distinto (la justificación
 * pendiente vive en el LMS y la asistencia sigue marcando «falta» hasta que secretaría aprueba). Esta es la ÚNICA definición:
 *  - sinJustificar: falta sin ninguna justificación ni solicitud vigente. Una rechazada no cuenta (se puede volver a pedir).
 *  - enRevision: falta con una justificación pendiente en el LMS o una solicitud pendiente en step.
 * Una falta con justificación o solicitud aprobada no está en ninguna lista. Las fechas salen ordenadas de la más antigua a la más reciente.
 */
export function clasificarFaltas(e: {
  asistencia: { date: string; status: Estado }[];
  justificaciones: { date: string; status: string }[];
  solicitudes: { fecha: string; estado: string }[];
}): { sinJustificar: string[]; enRevision: string[] } {
  const con = (estado: string) => new Set([
    ...e.justificaciones.filter((j) => j.status === estado).map((j) => j.date),
    ...e.solicitudes.filter((s) => s.estado === estado).map((s) => s.fecha),
  ]);
  const pendientes = con('pendiente');
  const aprobadas = con('aprobada');
  const faltas = [...new Set(e.asistencia.filter((r) => r.status === 'falta').map((r) => r.date))].sort();
  return {
    enRevision: faltas.filter((f) => pendientes.has(f) && !aprobadas.has(f)),
    sinJustificar: faltas.filter((f) => !pendientes.has(f) && !aprobadas.has(f)),
  };
}
