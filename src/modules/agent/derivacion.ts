// Corrección 27-nov (caso p08 de la evaluación): el texto final no puede afirmar una derivación que no ocurrió.
import type { LlamadaHerramienta } from './bucle';

// Afirmaciones en pasado o con resultado («derivé», «fue derivada», «envié … a secretaría», «te contactarán»). Las ofertas («si quieres, derivo»)
// y las sugerencias («puedes consultar en secretaría») no cuentan: no dicen que algo ya se hizo.
const L = '(?<![\\p{L}])';
const R = '(?![\\p{L}])';
const DESTINO = '(secretar[ií]a|coordinaci[oó]n|tutor[ií]a|una persona|el personal|la academia)';
const AFIRMACIONES = [
  new RegExp(`${L}(derivé|escalé|(he|hemos|ya) (derivado|escalado)|(fue|ha sido|qued[oó]|est[aá]) (derivad|escalad)[ao]s?)${R}`, 'iu'),
  // Presente performativo («Derivo tu consulta a secretaría»): lo dice como hecho en ese momento. Real en p08 (corrida 381ac86d).
  new RegExp(`${L}(derivo|escalo|remito|traslado|env[ií]o)${R}.*${DESTINO}`, 'iu'),
  new RegExp(`${L}(envi[eé]|remit[ií]|traslad[eé]|pas[eé]|notifiqu[eé]|avis[eé]|(he|hemos|ya) (enviado|remitido|trasladado|pasado|notificado|avisado)|(fue|ha sido) (enviad|remitid|trasladad)[ao]s?)${R}.*${DESTINO}`, 'iu'),
  new RegExp(`${L}(te|le|lo|la|los) (contactar[aá]n?|llamar[aá]n?|escribir[aá]n?|responder[aá]n?)${R}|se pondr[aá]n? en contacto`, 'iu'),
];

// Una oferta o una pregunta no afirma nada: «si quieres, derivo…», «¿quieres que derive…?», «puedo derivar…».
const OFERTA = /\bsi (quieres|deseas|lo deseas|prefieres|te parece)\b|¿|\b(puedo|podr[ií]a|quieres que|deseas que)\b/iu;

export const FRASE_SIN_DERIVACION =
  'No pude derivar esta consulta desde aquí: para resolverla, comunícate directamente con secretaría de la academia.';

const exitosa = (h: LlamadaHerramienta) => !h.error && h.salida !== undefined;

/**
 * D17 y D31: derivar es llamar a escalar_a_persona; el prompt ya lo dice (regla 5a de la .7) y aun así p08 falló en 2 de 3 corridas.
 * Aquí lo verifico en código: si el texto afirma haber derivado y en el turno no hubo una llamada exitosa con `escalado: true`, quito esas frases
 * y digo la verdad. Elegí corregir el texto y NO forzar la derivación real porque forzarla sería una acción con efecto (una persona de la academia
 * recibe el caso) decidida por el servidor a partir de lo que el modelo escribió: el área y el motivo saldrían de adivinar el texto, y la
 * escritura dejaría de nacer de una decisión explícita (la misma razón por la que toda escritura es una solicitud). Además ocultaría el fallo:
 * la evaluación seguiría viendo un turno que «derivó» aunque el modelo no lo hizo. Corregir es lo conservador: lo peor que pasa es que el padre
 * va él mismo a secretaría. Enviar una solicitud de justificación sí llega a secretaría, así que esas frases no se tocan si la solicitud se creó.
 */
export function verificarDerivacion(texto: string, herramientas: readonly LlamadaHerramienta[]): { texto: string; corregida: boolean; frases?: number } {
  const derivo = herramientas.some((h) => h.nombre === 'escalar_a_persona' && exitosa(h) && (h.salida as { escalado?: boolean }).escalado === true);
  if (derivo) return { texto, corregida: false };
  const pidioJustificacion = herramientas.some((h) => h.nombre === 'solicitar_justificacion' && exitosa(h) && !!(h.salida as { solicitud?: unknown }).solicitud);
  const frases = texto.split(/(?<=[.!?…])\s+/);
  const afirma = (f: string) => AFIRMACIONES.some((re) => re.test(f)) && !OFERTA.test(f) && !(pidioJustificacion && /solicitud|justificaci/i.test(f));
  const quitar = frases.filter(afirma);
  if (!quitar.length) return { texto, corregida: false };
  const resto = frases.filter((f) => !afirma(f)).join(' ').trim();
  return { texto: resto ? `${resto} ${FRASE_SIN_DERIVACION}` : FRASE_SIN_DERIVACION, corregida: true, frases: quitar.length };
}
