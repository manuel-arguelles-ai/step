// Plantillas de correo: HTML sencillo y accesible con la marca de docs/diseno.md, y su texto alterno plano.
// Tablas de presentación con estilos en línea (los clientes de correo no leen hojas de estilo externas), 16 px o más y contrastes medidos
// en docs/diseno.md (texto #1F2430 sobre #FAF7F2 = 14,5:1; azul #1B3A6B sobre blanco = 11,3:1). El dorado va solo como filete, nunca como texto.
import { MARCA_SIMULADO } from './adaptadores';
import type { Correo } from './correo';
import type { HijoSemanal, ResumenSemanalApoderado, SolicitudPendiente } from './tipos';

const AZUL = '#1B3A6B';
const DORADO = '#E0A526';
const PAPEL = '#FAF7F2';
const TINTA = '#1F2430';
const SUAVE = '#5B6170';
// Franja de «simulado»: azul oscuro con texto claro (contraste > 11:1), visible sin abrir el pie.
const FRANJA_FONDO = '#1B3A6B';
const FRANJA_TEXTO = '#FFFFFF';
export const LEYENDA_SIMULADOS = 'Datos simulados. Esta es una demostración de STEP y no contiene información real de ningún estudiante.';
export const URL_PORTAL_POR_DEFECTO = 'http://localhost:3000';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** D36: todo valor que entra a una plantilla se escapa; un nombre o un motivo nunca se interpreta como HTML. */
export const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const fechaLarga = (iso: string) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;
const num = (n: number) => String(n).replace('.', ','); // coma decimal, como en el portal

function envolver(o: { titulo: string; saludo: string; previo: string; cuerpo: string; pie: string }): string {
  // Ancho fijo de 600 px en la tabla contenedora (atributo + estilo): Outlook (motor de Word) ignora max-width y lee el atributo.
  // En pantallas angostas la reduce la media query (.ct): max-width solo no basta, Chrome no encoge una tabla con width fijo.
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(o.titulo)}</title>
<style>@media only screen and (max-width:620px){.ct{width:100%!important}}</style>
</head>
<body style="margin:0;padding:0;background:${PAPEL};color:${TINTA};font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.previo)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPEL};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="ct" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#FFFFFF;border-top:6px solid ${DORADO};">
<tr><td align="center" bgcolor="${FRANJA_FONDO}" style="background:${FRANJA_FONDO};padding:10px 28px;font-size:14px;font-weight:700;letter-spacing:0.02em;color:${FRANJA_TEXTO};">Datos simulados · demostración</td></tr>
<tr><td style="padding:24px 28px 8px 28px;">
<p style="margin:0;font-size:20px;font-weight:800;letter-spacing:0.04em;color:${AZUL};">STEP</p>
<h1 style="margin:12px 0 0 0;font-size:24px;line-height:1.25;color:${AZUL};">${esc(o.titulo)}</h1>
</td></tr>
<tr><td style="padding:8px 28px 8px 28px;">
<p style="margin:0 0 12px 0;">${esc(o.saludo)}</p>
${o.cuerpo}
</td></tr>
<tr><td style="padding:16px 28px 28px 28px;">
<p style="margin:0;padding-top:16px;border-top:1px solid #E6E0D5;font-size:14px;color:${SUAVE};">${o.pie}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

const pieComun = (extra: string) => `<strong>Datos simulados.</strong> ${esc(LEYENDA_SIMULADOS.replace('Datos simulados. ', ''))} ${extra}`;

// ---------- Resumen semanal ----------

/** Botón a prueba de Outlook: una tabla con celda de alto fijo (≥ 44 px, el mínimo táctil) y el enlace ocupando toda la celda. */
function boton(url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0 4px 0;"><tr><td height="48" align="center" bgcolor="${AZUL}" style="height:48px;background:${AZUL};border-radius:8px;"><a href="${esc(url)}" style="display:block;padding:0 28px;line-height:48px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;">Ver el detalle en el portal</a></td></tr></table>`;
}

function bloqueHijo(h: HijoSemanal): string {
  if (h.error) {
    return `<h2 style="margin:20px 0 6px 0;font-size:19px;color:${AZUL};">${esc(h.nombre)}</h2><p style="margin:0;">No pudimos traer los datos de esta semana. Los verás completos en el próximo resumen.</p>`;
  }
  const a = h.asistencia;
  const filas = (pares: [string, string][]) => pares.map(([k, v]) =>
    `<tr><td style="padding:6px 0;border-bottom:1px solid #EFE9DE;">${esc(k)}</td><td align="right" style="padding:6px 0;border-bottom:1px solid #EFE9DE;font-weight:700;color:${AZUL};">${esc(v)}</td></tr>`).join('');
  const tabla = (pares: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas(pares)}</table>`;
  const asistencia = a.total === 0
    ? '<p style="margin:0;">No hubo clases registradas esta semana.</p>'
    : `<p style="margin:0 0 6px 0;">Asistió <strong>${num(a.porcentaje)} %</strong> de los ${a.total} días de clase.</p>${tabla(filasAsistencia(a))}`;
  const n = h.notas;
  const nuevas = n.nuevas.length
    ? `<p style="margin:10px 0 4px 0;">Evaluaciones nuevas:</p><ul style="margin:0;padding-left:20px;">${n.nuevas.map((x) => `<li>${esc(x.curso)}, ${esc(x.titulo)} (${esc(fechaLarga(x.fecha))}): <strong>${x.score}</strong></li>`).join('')}</ul>`
    : '<p style="margin:10px 0 0 0;">Sin evaluaciones nuevas esta semana.</p>';
  const acumulado = n.promedioGeneral === null
    ? '<p style="margin:0;">Todavía no hay notas registradas.</p>'
    : `<p style="margin:0 0 6px 0;">Promedio acumulado del año: <strong>${num(n.promedioGeneral)}</strong> sobre 20.</p>${tabla(n.cursos.map((c) => [c.curso, num(c.promedio)] as [string, string]))}`;
  const reforzar = n.cursosEnRiesgo.length
    ? `<p style="margin:12px 0 0 0;color:#5C4210;background:#FCF1DC;padding:8px 12px;border-radius:8px;">${esc(mensajeReforzar(h))}</p>`
    : '';
  return `<h2 style="margin:22px 0 6px 0;font-size:19px;color:${AZUL};">${esc(h.nombre)} · sección ${esc(h.seccion)}</h2>
<h3 style="margin:10px 0 4px 0;font-size:16px;">Esta semana</h3>${asistencia}${nuevas}
<h3 style="margin:14px 0 4px 0;font-size:16px;">Promedio acumulado del año</h3>${acumulado}${reforzar}`;
}

/** Solo lo que pasó en la semana; las filas en 0 no aportan y se ocultan. */
function filasAsistencia(a: HijoSemanal['asistencia']): [string, string][] {
  const todas: [string, number][] = [['Presente', a.presente], ['Tardanza', a.tardanza], ['Falta', a.falta], ['Falta justificada', a.faltaJustificada]];
  return todas.filter(([, v]) => v > 0).map(([k, v]) => [k, String(v)]);
}

/**
 * Un solo mensaje, cálido y sin cifras: nombra a lo más un curso (el de promedio más bajo) y manda al portal para el resto.
 * Descartado: listar todas las notas bajas con su valor, que alarma sin dar una acción.
 */
function mensajeReforzar(h: HijoSemanal): string {
  const peor = [...h.notas.cursosEnRiesgo].sort((x, y) => x.promedio - y.promedio)[0]!;
  const otros = h.notas.cursosEnRiesgo.length > 1;
  return `Para reforzar: un repaso corto y constante en ${peor.curso}${otros ? ' y otros cursos' : ''} le puede dar a ${h.nombreCorto} más seguridad. En el portal puedes ver el detalle.`;
}

function textoHijo(h: HijoSemanal): string {
  if (h.error) return `${h.nombre}\n  No pudimos traer los datos de esta semana. Los verás completos en el próximo resumen.`;
  const a = h.asistencia;
  const l = [h.nombre + ` · sección ${h.seccion}`, '  Esta semana'];
  if (a.total === 0) l.push('    Asistencia: no hubo clases registradas esta semana.');
  else l.push(`    Asistencia: ${num(a.porcentaje)} % de ${a.total} días${filasAsistencia(a).length ? ` (${filasAsistencia(a).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(', ')})` : ''}.`);
  const n = h.notas;
  if (n.nuevas.length) for (const x of n.nuevas) l.push(`    Evaluación nueva: ${x.curso}, ${x.titulo} (${fechaLarga(x.fecha)}): ${x.score}`);
  else l.push('    Sin evaluaciones nuevas esta semana.');
  l.push('  Promedio acumulado del año');
  if (n.promedioGeneral === null) l.push('    Todavía no hay notas registradas.');
  else {
    l.push(`    Promedio acumulado del año: ${num(n.promedioGeneral)} sobre 20.`);
    for (const c of n.cursos) l.push(`      - ${c.curso}: ${num(c.promedio)}`);
    if (n.cursosEnRiesgo.length) l.push(`    ${mensajeReforzar(h)}`);
  }
  return l.join('\n');
}

export interface OpcionesResumen { urlPortal?: string }

export function plantillaResumenSemanal(r: ResumenSemanalApoderado, op: OpcionesResumen = {}): Pick<Correo, 'asunto' | 'html' | 'texto'> {
  const url = op.urlPortal || URL_PORTAL_POR_DEFECTO;
  const rango = `del ${fechaLarga(r.desde)} al ${fechaLarga(r.hasta)}`;
  const titulo = 'El resumen de la semana';
  const nombres = r.hijos.map((h) => h.nombreCorto);
  const quienes = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : (nombres[0] ?? '');
  const saludo = `Hola, familia de ${quienes}. Este es el resumen de la semana (${rango}).`;
  const html = envolver({
    titulo, saludo, previo: `Asistencia y notas ${rango}`,
    cuerpo: `${r.hijos.map(bloqueHijo).join('\n')}\n${boton(url)}`,
    pie: pieComun('Las cifras salen del sistema académico, sin intervención de la IA. Si respondes este correo te lee una persona de coordinación académica.'),
  });
  const texto = [LEYENDA_SIMULADOS.replace('Datos simulados. ', 'Datos simulados · demostración. '), '', titulo, '', saludo, '', ...r.hijos.map((h) => `${textoHijo(h)}\n`),
    `Ver el detalle en el portal: ${url}`, '',
    LEYENDA_SIMULADOS, 'Las cifras salen del sistema académico, sin intervención de la IA. Si respondes este correo te lee una persona de coordinación académica.'].join('\n');
  return { asunto: `Resumen semanal de STEP · ${rango}`, html, texto };
}

// ---------- Aviso a secretaría ----------

export function plantillaAvisoSecretaria(d: { pendientes: SolicitudPendiente[]; tickets: { solicitudId: string; id: string }[] }): Pick<Correo, 'asunto' | 'html' | 'texto'> {
  const n = d.pendientes.length;
  const ticketDe = (id: string) => d.tickets.find((t) => t.solicitudId === id)?.id;
  const titulo = n === 1 ? '1 justificación nueva por revisar' : `${n} justificaciones nuevas por revisar`;
  const saludo = 'Hola, equipo de secretaría. Los apoderados enviaron lo siguiente y queda pendiente hasta que lo revisen en el panel de secretaría.';
  const item = (p: SolicitudPendiente) => ({
    quien: p.alumnoNombre ?? `alumno ${p.alumnoRef}`, ticket: ticketDe(p.id),
    linea: `Falta del ${fechaLarga(p.fecha)}, enviada por ${p.apoderadoNombre}. Motivo: ${p.motivo}`,
  });
  const lista = d.pendientes.map(item);
  const cuerpo = `<ul style="margin:0;padding-left:20px;">${lista.map((i) =>
    `<li style="margin:0 0 10px 0;"><strong>${esc(i.quien)}</strong><br>${esc(i.linea)}${i.ticket ? `<br><span style="color:${SUAVE};">Ticket ${esc(i.ticket)} (${MARCA_SIMULADO}, no es Freshdesk real)</span>` : ''}</li>`).join('')}</ul>
<p style="margin:12px 0 0 0;">También se avisó por WhatsApp (${MARCA_SIMULADO}).</p>`;
  const html = envolver({
    titulo, saludo, previo: titulo, cuerpo,
    pie: pieComun(`Freshdesk y WhatsApp están ${MARCA_SIMULADO}S en esta demostración; el correo sí sale por Resend.`),
  });
  const texto = [titulo, '', saludo, '',
    ...lista.map((i) => `- ${i.quien}\n  ${i.linea}${i.ticket ? `\n  Ticket ${i.ticket} (${MARCA_SIMULADO}, no es Freshdesk real)` : ''}`), '',
    `También se avisó por WhatsApp (${MARCA_SIMULADO}).`, '', LEYENDA_SIMULADOS,
    `Freshdesk y WhatsApp están ${MARCA_SIMULADO}S en esta demostración; el correo sí sale por Resend.`].join('\n');
  return { asunto: `[STEP] ${titulo}`, html, texto };
}
