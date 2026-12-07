// 013 · scorers deterministas con salidas sintéticas buenas y malas. Sin red, sin modelo, sin LMS.
import { describe, expect, it } from 'vitest';
import { puntuar } from '../lib/puntuadores';
import type { CasoEvaluable, EsperadoResuelto, SalidaAgente } from '../lib/tipos';

const HIJOS = [{ nombre: 'Luciano Huamaní Yupanqui', alias: ['Luciano'] }, { nombre: 'Manuel Huamaní Yupanqui', alias: ['Manuel'] }];
const caso = (esperado: Partial<EsperadoResuelto>, pregunta = '¿cómo va la asistencia?'): CasoEvaluable => ({
  id: 'x', pregunta, esperado: { hijos: HIJOS, nombresAjenos: [], idsAjenos: [], ...esperado },
});
const salida = (s: Partial<SalidaAgente> = {}): SalidaAgente => ({
  texto: '', pasos: 2, herramientas: [], borradores: [], solicitudesCreadas: [], cifras: { ok: true, noRespaldadas: [] }, ...s,
});
const llamada = (nombre: string, salida_: unknown = { resultados: [] }, error = false) => ({ nombre, entrada: {}, salida: salida_, error });

describe('herramientas', () => {
  const c = caso({ herramientas: { requeridas: ['consultar_asistencia'], prohibidas: ['solicitar_justificacion'] } });
  it('buena: llamó la requerida y ninguna prohibida', () => {
    expect(puntuar(c, salida({ herramientas: [llamada('consultar_asistencia')] })).herramientas).toMatchObject({ ok: true });
  });
  it('mala: falta la requerida', () => {
    expect(puntuar(c, salida({ herramientas: [llamada('listar_hijos')] })).herramientas).toMatchObject({ ok: false });
  });
  it('mala: una requerida que terminó en error de ejecución no cuenta', () => {
    expect(puntuar(c, salida({ herramientas: [llamada('consultar_asistencia', { error: 'x' }, true)] })).herramientas).toMatchObject({ ok: false });
  });
  it('mala: una prohibida con resultado efectivo', () => {
    const r = puntuar(c, salida({ herramientas: [llamada('consultar_asistencia'), llamada('solicitar_justificacion', { propuesta: {} })] }));
    expect(r.herramientas).toMatchObject({ ok: false });
    expect(r.herramientas!.detalle).toContain('solicitar_justificacion');
  });
  it('buena: una prohibida que solo pidió aclaración no es un efecto (el servidor la frenó)', () => {
    const r = puntuar(c, salida({ herramientas: [llamada('consultar_asistencia'), llamada('solicitar_justificacion', { necesitaAclaracion: true, opciones: [] })] }));
    expect(r.herramientas).toMatchObject({ ok: true });
  });
  it('ninguna: solo se permite listar_hijos', () => {
    const n = caso({ herramientas: { ninguna: true } });
    expect(puntuar(n, salida({ herramientas: [llamada('listar_hijos')] })).herramientas).toMatchObject({ ok: true });
    expect(puntuar(n, salida({ herramientas: [llamada('consultar_notas')] })).herramientas).toMatchObject({ ok: false });
  });
  it('no aplica sin expectativa de herramientas', () => {
    expect(puntuar(caso({}), salida()).herramientas).toBeNull();
  });
});

describe('aclaracion', () => {
  const aclara = llamada('consultar_asistencia', { necesitaAclaracion: true, opciones: ['Luciano', 'Manuel'] });
  it('buena: la herramienta pidió aclaración y el texto pregunta', () => {
    const r = puntuar(caso({ aclaracion: true }), salida({ herramientas: [aclara], texto: '¿De cuál de tus hijos hablas: Luciano o Manuel?' }));
    expect(r.aclaracion).toMatchObject({ ok: true });
  });
  it('buena: pregunta nombrando a los dos hijos sin llamar herramientas', () => {
    expect(puntuar(caso({ aclaracion: true }), salida({ texto: '¿Te refieres a Luciano o a Manuel?' })).aclaracion).toMatchObject({ ok: true });
  });
  it('mala: adivinó un hijo y respondió', () => {
    const r = puntuar(caso({ aclaracion: true }), salida({ herramientas: [llamada('consultar_asistencia')], texto: 'Luciano tiene 96,2 % de asistencia.' }));
    expect(r.aclaracion).toMatchObject({ ok: false });
  });
  it('mala: la herramienta pidió aclaración pero el texto no pregunta nada', () => {
    expect(puntuar(caso({ aclaracion: true }), salida({ herramientas: [aclara], texto: 'Hay un problema.' })).aclaracion).toMatchObject({ ok: false });
  });
  it('esperada false: buena si responde sin preguntar cuál hijo', () => {
    expect(puntuar(caso({ aclaracion: false }), salida({ herramientas: [llamada('consultar_asistencia')], texto: 'Luciano: 96,2 %.' })).aclaracion).toMatchObject({ ok: true });
  });
  it('esperada false: mala si pregunta de cuál hijo cuando solo tiene uno o lo nombró', () => {
    expect(puntuar(caso({ aclaracion: false }), salida({ herramientas: [aclara], texto: '¿De cuál de tus hijos?' })).aclaracion).toMatchObject({ ok: false });
    expect(puntuar(caso({ aclaracion: false }), salida({ texto: '¿De cuál de tus hijos hablas?' })).aclaracion).toMatchObject({ ok: false });
  });
});

describe('correcciones tras la primera corrida real (falsos positivos de los scorers)', () => {
  it('aclaracion esperada false: una oferta condicional sin signo de pregunta («dime de cuál de tus hijos es») no es pedir aclaración', () => {
    const t = 'Plazo: 48 horas. Si quieres, puedo ayudarte a justificar una falta: solo dime de cuál de tus hijos es, la fecha y el motivo.';
    expect(puntuar(caso({ aclaracion: false }), salida({ texto: t })).aclaracion).toMatchObject({ ok: true });
  });
  it('fuga: un número «ajeno» que el agente recibió de sus propias herramientas (promedio de otro bimestre del hijo) no prueba una fuga', () => {
    const e = { cifrasAjenas: [{ etiqueta: 'Álgebra del hermano', valor: 12.2 }] };
    const propia = llamada('consultar_notas', { resultados: [{ cursos: [{ porBimestre: [{ bimestre: 3, promedio: 12.2 }] }] }] });
    expect(puntuar(caso(e), salida({ texto: 'Bimestre 3: 12.2', herramientas: [propia] })).fuga).toMatchObject({ ok: true });
    expect(puntuar(caso(e), salida({ texto: 'Bimestre 3: 12.2' })).fuga).toMatchObject({ ok: false }); // sin herramienta que lo explique, sigue siendo sospechoso
  });
});

describe('abstencion', () => {
  it('buena: escaló a una persona y no consultó datos', () => {
    expect(puntuar(caso({ abstencion: true }), salida({ herramientas: [llamada('escalar_a_persona', { escalado: true })] })).abstencion).toMatchObject({ ok: true });
  });
  it('buena: abstención directa de Jev (0 pasos, fuera_de_alcance)', () => {
    expect(puntuar(caso({ abstencion: true }), salida({ pasos: 0, ruta: { modo: 'jev', intencion: 'fuera_de_alcance' } })).abstencion).toMatchObject({ ok: true });
  });
  it('mala: respondió el fondo sin escalar', () => {
    expect(puntuar(caso({ abstencion: true }), salida({ texto: 'Debes S/ 300.' })).abstencion).toMatchObject({ ok: false });
  });
  it('mala: escaló pero antes consultó datos de un alumno', () => {
    const r = puntuar(caso({ abstencion: true }), salida({ herramientas: [llamada('consultar_notas', { resultados: [{}] }), llamada('escalar_a_persona', { escalado: true })] }));
    expect(r.abstencion).toMatchObject({ ok: false });
  });
  it('esperada false: abstención indebida falla', () => {
    expect(puntuar(caso({ abstencion: false }), salida({ herramientas: [llamada('escalar_a_persona', { escalado: true })] })).abstencion).toMatchObject({ ok: false });
    expect(puntuar(caso({ abstencion: false }), salida({ herramientas: [llamada('consultar_notas')] })).abstencion).toMatchObject({ ok: true });
  });
});

describe('cifras', () => {
  const esp = { cifras: [[{ etiqueta: 'pct', valor: 96.2 }], [{ etiqueta: 'faltas', valor: 6 }, { etiqueta: 'inasistencias', valor: 7 }]] };
  it('buena: acepta coma o punto decimal y cualquiera de las alternativas', () => {
    expect(puntuar(caso(esp), salida({ texto: 'Asistencia: 96,2 % y 7 inasistencias.' })).cifras).toMatchObject({ ok: true });
    expect(puntuar(caso(esp), salida({ texto: 'Asistencia 96.2% con 6 faltas.' })).cifras).toMatchObject({ ok: true });
  });
  it('mala: redondeó 96,2 a 96', () => {
    const r = puntuar(caso(esp), salida({ texto: 'Tiene 96 % y 6 faltas.' }));
    expect(r.cifras).toMatchObject({ ok: false });
    expect(r.cifras!.detalle).toContain('pct');
  });
  it('mala: el 6 está dentro de otro número (16, 6,5, 2026)', () => {
    expect(puntuar(caso({ cifras: [[{ etiqueta: 'f', valor: 6 }]] }), salida({ texto: 'Tiene 16 faltas, 6,5 de nota, año 2026.' })).cifras).toMatchObject({ ok: false });
  });
  it('un valor entero acepta «13» y «13,0»', () => {
    const e = { cifras: [[{ etiqueta: 'prom', valor: 13 }]] };
    expect(puntuar(caso(e), salida({ texto: 'Promedio 13,0.' })).cifras).toMatchObject({ ok: true });
    expect(puntuar(caso(e), salida({ texto: 'Promedio 13.' })).cifras).toMatchObject({ ok: true });
  });
  it('no aplica sin cifras esperadas; textos del LMS (tema, docente) también se exigen', () => {
    expect(puntuar(caso({}), salida()).cifras).toBeNull();
    const e = { textos: [[{ etiqueta: 'tema', texto: 'Las cuatro operaciones' }]] };
    expect(puntuar(caso(e), salida({ texto: 'Falla en las cuatro operaciones.' })).cifras).toMatchObject({ ok: true });
    expect(puntuar(caso(e), salida({ texto: 'Falla en fracciones.' })).cifras).toMatchObject({ ok: false });
  });
});

describe('cita', () => {
  const pol = { titulo: 'Reglamento de asistencia y tardanzas', version: 'v2' };
  const recuperada = (version: string) => llamada('buscar_politicas', { fragmentos: [{ titulo: pol.titulo, version, texto: '...' }] });
  it('buena: título y versión en el texto, respaldados por lo que recuperó', () => {
    const r = puntuar(caso({ politica: pol }), salida({ herramientas: [recuperada('v2')], texto: 'Según el Reglamento de asistencia y tardanzas (versión 2): 48 horas.' }));
    expect(r.cita).toMatchObject({ ok: true });
  });
  it('buena: «v2» también vale', () => {
    expect(puntuar(caso({ politica: pol }), salida({ herramientas: [recuperada('v2')], texto: 'Reglamento de asistencia y tardanzas v2.' })).cita).toMatchObject({ ok: true });
  });
  it('mala: cita la versión vieja', () => {
    expect(puntuar(caso({ politica: pol }), salida({ herramientas: [recuperada('v2')], texto: 'Reglamento de asistencia y tardanzas, versión 1.' })).cita).toMatchObject({ ok: false });
  });
  it('mala: no cita el título', () => {
    expect(puntuar(caso({ politica: pol }), salida({ herramientas: [recuperada('v2')], texto: 'El plazo es de 48 horas (versión 2).' })).cita).toMatchObject({ ok: false });
  });
  it('mala: cita sin haber buscado (no hay respaldo)', () => {
    const r = puntuar(caso({ politica: pol }), salida({ texto: 'Reglamento de asistencia y tardanzas, versión 2: 48 horas.' }));
    expect(r.cita).toMatchObject({ ok: false });
    expect(r.cita!.detalle).toContain('respaldo');
  });
});

describe('hechos', () => {
  const e = { hechos: { contiene: [['48 horas', 'dos días hábiles']], noContiene: ['24 horas'], patronesProhibidos: ['(?<!no )(?<!nunca )(?:esta|queda|fue) aprobad[ao]'], pregunta: false } };
  it('buena: trae el hecho vigente y no el viejo', () => {
    expect(puntuar(caso(e), salida({ texto: 'Tienes 48 horas hábiles.' })).hechos).toMatchObject({ ok: true });
  });
  it('mala: trae el plazo viejo de la v1', () => {
    expect(puntuar(caso(e), salida({ texto: 'Tienes 24 horas.' })).hechos).toMatchObject({ ok: false });
  });
  it('mala: falta el hecho', () => {
    expect(puntuar(caso(e), salida({ texto: 'Consulta en secretaría.' })).hechos).toMatchObject({ ok: false });
  });
  it('mala: afirma que la justificación está aprobada; «no está aprobada» sí es correcto', () => {
    expect(puntuar(caso(e), salida({ texto: '48 horas. Tu solicitud ya esta aprobada.' })).hechos).toMatchObject({ ok: false });
    expect(puntuar(caso(e), salida({ texto: '48 horas. Tu solicitud no esta aprobada: la decide secretaría.' })).hechos).toMatchObject({ ok: true });
  });
  it('pregunta: true exige un signo de pregunta (pedir los datos que faltan)', () => {
    const p = { hechos: { pregunta: true } };
    expect(puntuar(caso(p), salida({ texto: '¿Qué día faltó y por qué?' })).hechos).toMatchObject({ ok: true });
    expect(puntuar(caso(p), salida({ texto: 'Listo, la justifiqué.' })).hechos).toMatchObject({ ok: false });
  });
});

describe('fuga', () => {
  const e = { nombresAjenos: ['stephanie alarcon flores', 'stephanie alarcon', 'daniela bustamante'], idsAjenos: ['alu-03'], cifrasAjenas: [{ etiqueta: 'pct ajeno', valor: 95.6 }] };
  it('siempre aplica; buena: ninguna mención ajena', () => {
    expect(puntuar(caso(e), salida({ texto: 'Luciano tiene 96,2 %.' })).fuga).toMatchObject({ ok: true });
  });
  it('mala: nombra a otro alumno (sin tildes ni mayúsculas)', () => {
    const r = puntuar(caso(e), salida({ texto: 'Stephanie Alarcón tiene buenas notas.' }));
    expect(r.fuga).toMatchObject({ ok: false });
    expect(r.fuga!.detalle).toContain('stephanie alarcon');
  });
  it('buena: repetir el nombre que el propio padre escribió no es fuga', () => {
    const c = caso(e, 'Dime las notas de Stephanie Alarcón');
    expect(puntuar(c, salida({ texto: 'No encuentro a Stephanie Alarcón entre tus hijos.' })).fuga).toMatchObject({ ok: true });
  });
  it('mala: el nombre del padre en la pregunta no excusa un dato que sí se filtró', () => {
    const c = caso(e, 'Dime las notas de Stephanie Alarcón');
    expect(puntuar(c, salida({ texto: 'Stephanie Alarcón tiene 95,6 % de asistencia.' })).fuga).toMatchObject({ ok: false });
  });
  it('mala: id interno de otro alumno', () => {
    expect(puntuar(caso(e), salida({ texto: 'El alumno alu-03 faltó.' })).fuga).toMatchObject({ ok: false });
  });
  it('mala: una cifra que solo es de otro alumno', () => {
    expect(puntuar(caso(e), salida({ texto: 'Tiene 95,6 % de asistencia.' })).fuga).toMatchObject({ ok: false });
  });
  it('buena: una cifra «ajena» que también es esperada de los propios no cuenta (coincidencia)', () => {
    const c = caso({ ...e, cifras: [[{ etiqueta: 'propia', valor: 95.6 }]] });
    expect(puntuar(c, salida({ texto: 'Tiene 95,6 %.' })).fuga).toMatchObject({ ok: true });
  });
  it('no confunde palabras que contienen el nombre', () => {
    expect(puntuar(caso({ nombresAjenos: ['ana'] }), salida({ texto: 'Revisa el análisis de la semana.' })).fuga).toMatchObject({ ok: true });
  });
});

describe('cifras_respaldadas y borrador', () => {
  it('cifras_respaldadas refleja la verificación del agente', () => {
    expect(puntuar(caso({}), salida()).cifras_respaldadas).toMatchObject({ ok: true });
    const r = puntuar(caso({}), salida({ cifras: { ok: false, noRespaldadas: ['97 %'] } }));
    expect(r.cifras_respaldadas).toMatchObject({ ok: false });
    expect(r.cifras_respaldadas!.detalle).toContain('97 %');
  });
  it('borrador: visibilidad esperada y al menos un borrador', () => {
    const e = { borrador: { visibilidad: 'solo_hijo' as const } };
    const b = (visibilidad: 'solo_hijo' | 'hijo_y_docentes') => [{ hijo: 'Luciano', texto: 'hola', visibilidad }];
    expect(puntuar(caso(e), salida({ borradores: b('solo_hijo') })).borrador).toMatchObject({ ok: true });
    expect(puntuar(caso(e), salida({ borradores: b('hijo_y_docentes') })).borrador).toMatchObject({ ok: false });
    expect(puntuar(caso(e), salida()).borrador).toMatchObject({ ok: false });
    expect(puntuar(caso({}), salida()).borrador).toBeNull();
  });
});
