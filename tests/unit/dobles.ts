// Dobles de prueba: LMS en memoria que registra cada llamada, recuperador fijo y guion para el modelo simulado.
import { MockLanguageModelV4 } from 'ai/test';
import type { ClienteLms } from '@/modules/lms';
import type { ContextoAgente, FragmentoPolitica, Recuperador } from '@/modules/agent';

export const CTX_DOS_HIJOS: ContextoAgente = {
  apoderadoId: 'aaaaaaaa-0000-4000-8000-00000000000a',
  lmsApoderadoId: 'gua-01',
  emailApoderado: 'padre01@step.test',
  hijos: [
    { alumnoId: 'alu-01', nombre: 'Ana Lucía Quispe Rojas', alias: ['Ana', 'Anita'] },
    { alumnoId: 'alu-02', nombre: 'Luis Alberto Quispe Rojas', alias: ['Luis', 'Lucho'] },
  ],
  sesionTipo: 'prueba',
  traceId: '11111111-2222-4333-8444-555555555555',
};

export const CTX_UN_HIJO: ContextoAgente = {
  ...CTX_DOS_HIJOS,
  apoderadoId: 'bbbbbbbb-0000-4000-8000-00000000000b',
  lmsApoderadoId: 'gua-02',
  emailApoderado: 'madre02@step.test',
  hijos: [{ alumnoId: 'alu-03', nombre: 'Valeria Huamán Torres', alias: ['Vale'] }],
};

type Estado = 'presente' | 'tardanza' | 'falta' | 'falta_justificada';
function registros(conteo: Partial<Record<Estado, number>>, faltaEn?: string) {
  const out: { date: string; status: Estado }[] = [];
  let d = new Date('2026-03-02T12:00:00Z');
  for (const [estado, n] of Object.entries(conteo) as [Estado, number][]) {
    for (let i = 0; i < n; i++) {
      out.push({ date: d.toISOString().slice(0, 10), status: estado });
      d = new Date(d.getTime() + 86400000);
    }
  }
  if (faltaEn) { const f = out.find((r) => r.status === 'falta'); if (f) f.date = faltaEn; }
  return out;
}

// alu-01: 8 presentes, 1 tardanza, 1 falta (12 de mayo) => 90,0 %. alu-02: 15 + 2 tardanzas de 20 => 85,0 %.
export const ASISTENCIA: Record<string, { date: string; status: Estado }[]> = {
  'alu-01': registros({ presente: 8, tardanza: 1, falta: 1 }, '2026-05-12'),
  'alu-02': registros({ presente: 15, tardanza: 2, falta: 2, falta_justificada: 1 }),
  'alu-03': registros({ presente: 9, falta: 1 }),
};

const nota = (curso: string, cursoNombre: string, bim: number, tema: string, temaNombre: string, n: number, score: number) => ({
  lineItemId: `li-${curso}-${bim}-${tema}-${n}`, courseId: curso, courseName: cursoNombre, bimester: bim, topicId: tema, topic: temaNombre,
  kind: n === 1 ? ('practica' as const) : ('examen' as const), title: `Evaluación ${n}`, date: `2026-0${bim + 3}-1${n}`, score,
});

// Aritmética 13 -> 17 (mejora); Álgebra 9 -> 9,5 (estable). Promedio general 97/8 = 12,1.
export const NOTAS = [
  nota('cur-arit', 'Aritmética', 1, 'top-conj', 'Teoría de conjuntos', 1, 12),
  nota('cur-arit', 'Aritmética', 1, 'top-conj', 'Teoría de conjuntos', 2, 14),
  nota('cur-arit', 'Aritmética', 2, 'top-div', 'Divisibilidad', 1, 16),
  nota('cur-arit', 'Aritmética', 2, 'top-div', 'Divisibilidad', 2, 18),
  nota('cur-alge', 'Álgebra', 1, 'top-pol', 'Polinomios', 1, 10),
  nota('cur-alge', 'Álgebra', 1, 'top-pol', 'Polinomios', 2, 8),
  nota('cur-alge', 'Álgebra', 2, 'top-fac', 'Factorización', 1, 9),
  nota('cur-alge', 'Álgebra', 2, 'top-fac', 'Factorización', 2, 10),
];

export interface LlamadaLms { metodo: string; alumnoId?: string; apoderado?: string; datos?: unknown }

/** LMS en memoria: registra cada llamada y mide cuántas consultas hay en vuelo a la vez. */
export function lmsDoble(opciones: { demoraMs?: number } = {}) {
  const llamadas: LlamadaLms[] = [];
  let enVuelo = 0;
  let maxEnVuelo = 0;
  const esperar = async <T>(fn: () => T): Promise<T> => {
    enVuelo++; maxEnVuelo = Math.max(maxEnVuelo, enVuelo);
    try { if (opciones.demoraMs) await new Promise((r) => setTimeout(r, opciones.demoraMs)); return fn(); } finally { enVuelo--; }
  };
  const lms: ClienteLms = {
    async apoderadoPorEmail(email) { llamadas.push({ metodo: 'apoderadoPorEmail', datos: email }); throw new Error('no usado'); },
    async hijosDeApoderado(id) { llamadas.push({ metodo: 'hijosDeApoderado', apoderado: id }); return []; },
    async cursos(alumnoId, apoderado) {
      llamadas.push({ metodo: 'cursos', alumnoId, apoderado });
      return esperar(() => ({
        courses: [
          { id: 'cur-arit', name: 'Aritmética', teacher: { id: 'doc-1', givenName: 'Rosa', familyName1: 'Paredes', familyName2: 'Lima' }, enrollment: { section: 'A' as const },
            syllabus: [
              { id: 'top-conj', courseId: 'cur-arit', position: 1, title: 'Teoría de conjuntos', bimester: 1 },
              { id: 'top-div', courseId: 'cur-arit', position: 2, title: 'Divisibilidad', bimester: 2 },
            ] },
          { id: 'cur-alge', name: 'Álgebra', teacher: { id: 'doc-2', givenName: 'Jorge', familyName1: 'Salas', familyName2: 'Ríos' }, enrollment: { section: 'A' as const },
            syllabus: [{ id: 'top-pol', courseId: 'cur-alge', position: 1, title: 'Polinomios', bimester: 1 }] },
        ],
      }));
    },
    async asistencia(alumnoId, apoderado, rango) {
      llamadas.push({ metodo: 'asistencia', alumnoId, apoderado, datos: rango });
      return esperar(() => {
        const records = ASISTENCIA[alumnoId] ?? [];
        const c = (s: Estado) => records.filter((r) => r.status === s).length;
        return {
          studentId: alumnoId, from: rango?.desde ?? null, to: rango?.hasta ?? null, records,
          // Resumen del LMS a propósito con un porcentaje distinto: la herramienta debe calcular el suyo a partir de los registros.
          summary: { total: records.length, presente: c('presente'), tardanza: c('tardanza'), falta: c('falta'), falta_justificada: c('falta_justificada'),
            inasistencias: c('falta') + c('falta_justificada'), porcentajeAsistencia: 99.9 },
        };
      });
    },
    async notas(alumnoId, apoderado, filtro) {
      llamadas.push({ metodo: 'notas', alumnoId, apoderado, datos: filtro });
      return esperar(() => ({
        studentId: alumnoId, courseId: null, bimester: null, results: NOTAS,
        averages: { general: 1, byCourseBimester: [], byCourse: [], byTopic: [] },
      }));
    },
    async crearJustificacion(alumnoId, apoderado, datos) {
      llamadas.push({ metodo: 'crearJustificacion', alumnoId, apoderado, datos });
      return { id: 'jus-1', studentId: alumnoId, date: datos.date, reason: datos.reason, status: 'pendiente', requestedBy: 'apoderado', createdAt: new Date().toISOString(), decidedAt: null, decisionComment: null };
    },
    async justificaciones(alumnoId, apoderado) { llamadas.push({ metodo: 'justificaciones', alumnoId, apoderado }); return []; },
    async evaluaciones(alumnoId, apoderado) {
      llamadas.push({ metodo: 'evaluaciones', alumnoId, apoderado });
      return { studentId: alumnoId, assessments: NOTAS.map((x) => ({ ...x, score: x.score as number | null })), sectionAverages: [] };
    },
    async conducta(alumnoId, apoderado) { llamadas.push({ metodo: 'conducta', alumnoId, apoderado }); return { studentId: alumnoId, conduct: [] }; },
    async comentariosDocentes(alumnoId, apoderado, filtro) { llamadas.push({ metodo: 'comentariosDocentes', alumnoId, apoderado, datos: filtro }); return { studentId: alumnoId, comments: [] }; },
    async alumnoParaSecretaria(alumnoId) { llamadas.push({ metodo: 'alumnoParaSecretaria', alumnoId }); throw new Error('no usado'); },
    async decidirJustificacion(id, datos) { llamadas.push({ metodo: 'decidirJustificacion', datos: { id, ...datos } }); throw new Error('no usado'); },
    async enviarMensaje(alumnoId, apoderado, datos) {
      llamadas.push({ metodo: 'enviarMensaje', alumnoId, apoderado, datos });
      return { id: 'msg-1', studentId: alumnoId, guardianId: apoderado, body: datos.body, visibility: datos.visibility ?? 'solo_hijo', status: 'enviado', createdAt: new Date().toISOString() };
    },
  };
  return { lms, llamadas, maxEnVuelo: () => maxEnVuelo };
}

export function recuperadorFijo(fragmentos: FragmentoPolitica[]): Recuperador & { consultas: string[] } {
  const consultas: string[] = [];
  return { consultas, async buscar(consulta) { consultas.push(consulta); return fragmentos; } };
}

export const POLITICA_ASISTENCIA: FragmentoPolitica = {
  titulo: 'Reglamento de asistencia', version: '2.1', vigenteDesde: '2026-03-01', vigenteHasta: null, origen: 'reglamento-asistencia.pdf',
  texto: 'Las inasistencias se justifican dentro de las 48 horas con un documento que sustente el motivo.',
};

// ---- Modelo simulado (AI SDK, ai/test) ----
const uso = { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 5, text: 5, reasoning: 0 } };

export function llamadas(...calls: { nombre: string; entrada: unknown }[]) {
  return {
    content: calls.map((c, i) => ({ type: 'tool-call' as const, toolCallId: `c${i}-${c.nombre}`, toolName: c.nombre, input: JSON.stringify(c.entrada) })),
    finishReason: { unified: 'tool-calls' as const, raw: 'tool_calls' },
    usage: uso,
    warnings: [],
  };
}
export const llamada = (nombre: string, entrada: unknown) => llamadas({ nombre, entrada });
export function texto(t: string) {
  return { content: [{ type: 'text' as const, text: t }], finishReason: { unified: 'stop' as const, raw: 'stop' }, usage: uso, warnings: [] };
}

type Paso = ReturnType<typeof llamadas> | ReturnType<typeof texto>;
/** Modelo que responde con un guion fijo, un paso por llamada. */
export function modeloConGuion(...pasos: Paso[]) {
  let i = 0;
  return new MockLanguageModelV4({
    provider: 'simulado', modelId: 'guion',
    doGenerate: async () => {
      const p = pasos[i++];
      if (!p) throw new Error('el guion del modelo simulado se acabó');
      return p;
    },
  });
}

/** Modelo que siempre falla, como un proveedor caído. */
export function modeloQueFalla(mensaje = 'DeepSeek no responde (503)') {
  return new MockLanguageModelV4({ provider: 'deepseek', modelId: 'deepseek-flash', doGenerate: async () => { throw new Error(mensaje); } });
}

/** Texto que el modelo recibió en una llamada (para comprobar qué vio). */
export function promptComoTexto(modelo: MockLanguageModelV4, n: number): string {
  return JSON.stringify(modelo.doGenerateCalls[n]?.prompt ?? null);
}
