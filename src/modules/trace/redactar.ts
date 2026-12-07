// D36: el servidor de MLflow no enmascara OTLP, así que anonimizo en la app antes de poner nada en un atributo.
import { createHmac } from 'node:crypto';

const CORREO = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/giu;
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const DIGITOS = /(?<![\p{N}])(?:\d{8,9}|\d{3}[ -]\d{3}[ -]\d{3})(?![\p{N}])/gu;
const SOLO_MARCAS_O_ANCHO_CERO = /[\p{M}\u200B-\u200D\u2060\uFEFF]/u;

/**
 * H1: texto comparable (NFD, sin diacríticos ni ancho cero) con el mapa a las posiciones del original, para redactar sobre el texto
 * original aunque la comparación sea sobre el normalizado. Cada unidad UTF-16 normalizada recuerda de dónde viene.
 */
function normalizar(texto: string): { n: string; ini: number[]; fin: number[] } {
  let n = '';
  const ini: number[] = [];
  const fin: number[] = [];
  let pos = 0;
  for (const cp of texto) {
    const siguiente = pos + cp.length;
    for (const ch of cp.normalize('NFD')) {
      if (SOLO_MARCAS_O_ANCHO_CERO.test(ch)) { if (fin.length) fin[fin.length - 1] = siguiente; continue; }
      for (let i = 0; i < ch.length; i++) { n += ch[i]; ini.push(pos); fin.push(siguiente); }
    }
    pos = siguiente;
  }
  return { n, ini, fin };
}
const comparable = (s: string) => normalizar(s).n;

/**
 * Cambia correos, números de 8 o 9 dígitos (DNI, teléfono) y los nombres protegidos por marcadores.
 * Compara sin mayúsculas, sin tildes (también las combinadas) y sin caracteres de ancho cero, tanto el texto como la lista protegida.
 * Respeta límites de palabra: «Ana» no toca «banana» ni «Analizar».
 * Límite conocido (H1): no cubre diminutivos ni apodos que no estén en la lista (Anita, Lucho, «Ani»); el alias hay que dárselo en `protegidos`.
 */
export function redactar(texto: string, protegidos: readonly string[] = []): string {
  const sinCorreo = texto.replace(CORREO, '[correo]');
  const { n, ini, fin } = normalizar(sinCorreo);
  const nombres = [...new Set(protegidos.filter((p) => !p.includes('@')).map(comparable).filter((p) => p.trim().length >= 2))].sort((a, b) => b.length - a.length);
  const rangos: { d: number; h: number; m: string }[] = [];
  if (nombres.length) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${nombres.map(escapar).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    for (const m of n.matchAll(re)) rangos.push({ d: m.index, h: m.index + m[0].length, m: '[nombre]' });
  }
  for (const m of n.matchAll(DIGITOS)) rangos.push({ d: m.index, h: m.index + m[0].length, m: '[número]' });
  let r = '';
  let desde = 0;
  for (const x of rangos.sort((a, b) => a.d - b.d)) {
    const o = ini[x.d]!;
    if (o < desde) continue;
    r += sinCorreo.slice(desde, o) + x.m;
    desde = fin[x.h - 1]!;
  }
  return r + sinCorreo.slice(desde);
}

/** HMAC-SHA256 en hex. D36: en decision_log va el hash de la entrada, nunca el texto. Con sal, una pregunta corta no se adivina por diccionario. */
export const hashEntrada = (texto: string, sal: string): string => createHmac('sha256', sal).update(texto, 'utf8').digest('hex');

/** Usuario seudónimo para las trazas: estable por apoderado, sin correo ni id interno. */
export const seudonimo = (valor: string, sal: string): string => `u_${hashEntrada(`usuario:${valor}`, sal).slice(0, 16)}`;

/** H2: sal del HMAC. Sin STEP_HASH_SAL, en producción falla en cerrado; en desarrollo y prueba hay un valor por defecto conocido. */
export function salDeHash(env: Record<string, string | undefined> = process.env): string {
  if (env.STEP_HASH_SAL) return env.STEP_HASH_SAL;
  if (env.NODE_ENV === 'production') throw new Error('falta STEP_HASH_SAL: en producción no se usa la sal por defecto');
  return 'step-dev-sal';
}

// Palabras con mayúscula que no son nombres de personas: inicios de frase frecuentes, cursos y vocabulario de la academia, días y meses.
// Se comparan sin tildes y en minúsculas. Lo que no esté aquí y empiece con mayúscula se trata como nombre.
const NO_SON_NOMBRES = new Set(`
a al algo algun alguna algunas alguno algunos ambos ambas ante antes aqui asi aun ademas actualmente ahora ayer
buen buena buenas bueno buenos bien
claro como con cual cuales cuando cuanto cuanta cuantos cuantas cuyo
de del desde despues dime dame donde durante
el ella ellos ellas en entonces entre era es esa esas ese eso esos esta estas este esto estos esta estan estoy excelente
gracias genial
ha habia hay hola hoy
igual ignora importante incluso
la las le les lo los luego lamentablemente lamento listo
mas me mi mis muy mucho mucha mañana manana muestrame
nada ni ningun ninguna ninguno no nos nota notas nuestro nuestra
o ojo otra otro otros otras
para pero perfecto por porque primero puedes puedo pues
que quien quiero quisiera quieres
recuerda resumen revise reviso
se segun si sin sobre son su sus solo segundo
tal tambien te tenemos tiene tienen todo toda todos todas total tu tus
un una uno unos unas usted
va vamos veo
y ya yo
asistencia asistencias falta faltas tardanza tardanzas inasistencia inasistencias justificacion justificaciones solicitud solicitudes
promedio promedios curso cursos bimestre bimestres ciclo seccion nivel notas evaluacion evaluaciones practica examen tema temas silabo
fortalezas debilidades fortaleza debilidad recomendacion recomendaciones tendencia mejora estable
reglamento reglamentos politica politicas version vigente vigencia academia secretaria docente docentes tutor tutoria coordinacion
mensaje mensajes borrador fecha fechas motivo estado pendiente aprobada rechazada enviada portal inicio chat asistente
hijo hija hijos hijas mayor menor apoderado apoderada padre madre familia
aritmetica algebra geometria trigonometria razonamiento matematico matematica matematicas verbal
lunes martes miercoles jueves viernes sabado domingo
enero febrero marzo abril mayo junio julio agosto septiembre setiembre octubre noviembre diciembre
step lms dni pdf ok uni aaaa mm dd
`.split(/\s+/).filter(Boolean));

const PALABRA = /[\p{L}\p{M}]+/gu;

/**
 * D36: texto libre del padre o del modelo (pregunta, respuesta, argumentos de herramientas) antes de salir hacia una traza. K mostró que la lista
 * de protegidos (los hijos de la sesión) no basta: el padre escribe nombres de otros alumnos (la alumna ajena del paso 8, los hijos de otro
 * apoderado) y esos salían tal cual a MLflow. El LMS no tiene un directorio que pueda consultar sin tocar su contrato, así que paso a una política
 * por forma: toda palabra que empieza con mayúscula y no está en el vocabulario de arriba la trato como nombre. Prefiero tapar de más (un inicio
 * de frase raro, un tema del sílabo) que dejar pasar el nombre de un menor. Las salidas de las herramientas son datos del servidor y no pasan por aquí.
 */
export function redactarTextoLibre(texto: string, protegidos: readonly string[] = []): string {
  const base = redactar(texto, protegidos);
  return base.replace(PALABRA, (p, pos: number) => {
    if (!/^\p{Lu}/u.test(p) || p.length < 2) return p;
    if (base[pos - 1] === '[') return p;
    return NO_SON_NOMBRES.has(comparable(p).toLowerCase()) ? p : '[nombre]';
  }).replace(/\[nombre\](\s+\[nombre\])+/g, '[nombre]');
}
