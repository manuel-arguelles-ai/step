// Modelo simulado con guion para el recorrido e2e y el desarrollo sin clave. Solo existe con la puerta abierta y STEP_MODELO_SIMULADO=1.
// No sustituye la evaluación del agente: sirve para probar la interfaz y las reglas del servidor con respuestas deterministas.
import { MockLanguageModelV4 } from 'ai/test';
import { hoyEnLima, type ContextoAgente } from '@/modules/agent';
import { puertaHabilitada } from '@/modules/auth';
import { fechaEnFrase } from '@/modules/formato';

type Env = Record<string, string | undefined>;

/** D41: el modelo simulado se enciende solo junto con la puerta de pruebas; en producción o sin la variable no existe. */
export const modeloSimuladoActivo = (env: Env) => puertaHabilitada(env) && env.STEP_MODELO_SIMULADO === '1';

const uso = { inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 0, text: 0, reasoning: 0 } };
const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

type Parte = { type: string; text?: string; toolName?: string; output?: { type: string; value: unknown } };
type Mensaje = { role: string; content: string | Parte[] };

function texto(t: string) {
  return { content: [{ type: 'text' as const, text: t }], finishReason: { unified: 'stop' as const, raw: 'stop' }, usage: uso, warnings: [] };
}
function herramienta(nombre: string, entrada: Record<string, unknown>) {
  return {
    content: [{ type: 'tool-call' as const, toolCallId: `sim-${nombre}-${Date.now()}`, toolName: nombre, input: JSON.stringify(entrada) }],
    finishReason: { unified: 'tool-calls' as const, raw: 'tool_calls' }, usage: uso, warnings: [],
  };
}

function hijoMencionado(ctx: ContextoAgente, t: string): string | undefined {
  const n = sinTildes(t);
  if (/\b(ambos|los dos|las dos)\b/.test(n)) return 'ambos';
  for (const h of ctx.hijos) {
    for (const a of [h.nombre, ...(h.alias ?? [])].sort((x, y) => y.length - x.length)) {
      if (new RegExp(`\\b${sinTildes(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(n)) return h.alias?.[h.alias.length - 1] ?? h.nombre;
    }
  }
  // D32: como un modelo real, paso la descripción tal cual («el mayor», «mi hija»); la resuelve el servidor.
  return /\b(?:(?:el|la) (?:mayor|menor)|mis? hij[oa](?: (?:mayor|menor))?)\b/.exec(n)?.[0];
}

const MESES: Record<string, number> = {
  enero: 1, ene: 1, febrero: 2, feb: 2, marzo: 3, mar: 3, abril: 4, abr: 4, mayo: 5, may: 5, junio: 6, jun: 6, julio: 7, jul: 7, agosto: 8, ago: 8,
  septiembre: 9, setiembre: 9, sep: 9, set: 9, octubre: 10, oct: 10, noviembre: 11, nov: 11, diciembre: 12, dic: 12,
};
const FECHA_LEGIBLE = new RegExp(`(?<![\\d-])(\\d{1,2})\\s+(?:de\\s+)?(${Object.keys(MESES).join('|')})\\b\\.?(?:\\s+(?:de\\s+)?(\\d{4}))?`);

/**
 * Fecha del mensaje del padre como AAAA-MM-DD. Acepta ISO y la forma en que la interfaz las muestra («martes, 6 de octubre», «6 oct»).
 * Sin año asumo el de hoy en Lima; si así quedara en el futuro (diciembre pedido en noviembre), es la del año anterior. Un modelo real las
 * entiende solas: esto solo evita que el e2e tenga que traducirlas.
 */
function fechaDelMensaje(pregunta: string, hoy: string): string | undefined {
  const iso = pregunta.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  if (iso) return iso;
  const m = sinTildes(pregunta).match(FECHA_LEGIBLE);
  if (!m) return undefined;
  const dia = Number(m[1]);
  const mes = MESES[m[2]!]!;
  if (dia < 1 || dia > 31) return undefined;
  const dd = (anio: number) => `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  if (m[3]) return dd(Number(m[3]));
  const anio = Number(hoy.slice(0, 4));
  return dd(dd(anio) > hoy ? anio - 1 : anio);
}

function decidirTurno(ctx: ContextoAgente, pregunta: string, hoy: string) {
  const n = sinTildes(pregunta);
  const hijo = hijoMencionado(ctx, pregunta);
  const conHijo = (o: Record<string, unknown>) => (hijo ? { ...o, hijo } : o);
  const fecha = fechaDelMensaje(pregunta, hoy);
  if (n.includes('justific') && fecha) {
    const motivo = pregunta.split(/\bpor\b/i).slice(1).join('por').trim().replace(/[.?!]+$/, '') || 'Motivo indicado por el apoderado';
    return herramienta('solicitar_justificacion', conHijo({ fecha, motivo: motivo.slice(0, 200) }));
  }
  if (/mensaje|escrib|animo/.test(n)) {
    return herramienta('preparar_mensaje_al_hijo', conHijo({ texto: 'Estoy muy orgulloso de tu esfuerzo de estas semanas. Sigue así; cuentas conmigo para lo que necesites.' }));
  }
  if (/nota|promedio|curso/.test(n)) return herramienta('consultar_notas', conHijo({}));
  if (/asistencia|falta|tardanza/.test(n) && !/reglamento|politica|norma/.test(n)) return herramienta('consultar_asistencia', conHijo({}));
  if (/reglamento|politica|norma|uniforme/.test(n)) return herramienta('buscar_politicas', { consulta: pregunta.slice(0, 200) });
  return texto('Puedo ayudarte con la asistencia, las notas, los cursos, los reglamentos, las justificaciones de faltas y los mensajes a tus hijos. ¿Qué te gustaría revisar?');
}

function resumirResultado(nombre: string, v: Record<string, unknown>): string {
  if (v.necesitaAclaracion) return `Tienes más de un hijo registrado: ${(v.opciones as string[]).join(' y ')}. ¿De quién quieres consultar?`;
  if (v.noEncontrado) return 'No encontré a ese alumno entre tus hijos. ¿Puedes indicarme su nombre?';
  if (v.error) return String(v.mensaje ?? 'No pude completar la consulta en este momento.');
  const res = (v.resultados as Record<string, unknown>[] | undefined) ?? [];
  switch (nombre) {
    case 'consultar_asistencia':
      return res.map((r) => `La asistencia de ${r.hijo} es de ${r.porcentajeAsistencia} %: ${r.presente} días presente, ${r.tardanza} tardanzas y ${r.falta} faltas sin justificar.`).join(' ');
    case 'consultar_notas':
      return res.map((r) => `El promedio general de ${r.hijo} es ${r.promedioGeneral} sobre 20.`).join(' ');
    case 'solicitar_justificacion': {
      const p = v.propuesta as { hijo: string; fecha: string } | undefined;
      return p ? `Preparé la solicitud para justificar la falta de ${p.hijo} del ${fechaEnFrase(p.fecha)}. Revísala y, si está bien, pulsa «Enviar solicitud a secretaría». Todavía no se ha registrado nada.`
        : 'La solicitud quedó registrada como pendiente.';
    }
    case 'preparar_mensaje_al_hijo':
      return 'Te dejé un borrador del mensaje. Puedes editarlo, elegir quién lo lee y enviarlo cuando quieras.';
    case 'buscar_politicas': {
      if (v.sinResultados) return 'No encontré una política vigente que responda esto. Te sugiero consultarlo con secretaría.';
      const f = (v.fragmentos as { titulo: string; version: string; texto: string }[])[0]!;
      return `Según «${f.titulo}» (versión ${f.version}): ${f.texto.slice(0, 300)}`;
    }
    default:
      return String(v.mensaje ?? 'Listo.');
  }
}

/** Guion determinista: primer paso, una herramienta según la pregunta; segundo paso, un texto con las cifras que devolvió la herramienta. */
export function modeloSimulado(ctx: ContextoAgente, hoy: string = hoyEnLima()) {
  return new MockLanguageModelV4({
    provider: 'simulado',
    modelId: 'guion-portal',
    doGenerate: async ({ prompt }) => {
      const ms = prompt as unknown as Mensaje[];
      const ultimo = ms[ms.length - 1]!;
      if (ultimo.role === 'tool' && Array.isArray(ultimo.content)) {
        const r = ultimo.content.find((p) => p.type === 'tool-result');
        return texto(resumirResultado(r?.toolName ?? '', (r?.output?.value ?? {}) as Record<string, unknown>));
      }
      const textos = ms.filter((m) => m.role === 'user')
        .map((m) => (typeof m.content === 'string' ? m.content : m.content.map((p) => p.text ?? '').join(' ')));
      const actual = textos.at(-1) ?? '';
      // Una respuesta corta a una aclaración («De Ana», «Ambos») hereda la intención de la pregunta anterior, como haría un modelo real.
      const previo = textos.at(-2);
      if (previo && actual.length < 40 && hijoMencionado(ctx, actual) && !/justific|mensaje|nota|promedio|asistencia|falta|reglamento/i.test(actual)) {
        return decidirTurno(ctx, `${previo} ${actual}`, hoy);
      }
      return decidirTurno(ctx, actual, hoy);
    },
  });
}
