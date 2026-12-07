// 016 · System prompt versionado y fuera del código: golden de .4, estructura de 9 componentes en .5, variantes con hash, rollback y validación.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PROMPT_SISTEMA_VERSION, RegistroEnMemoria, SolicitudesEnMemoria, crearHerramientas, ejecutarAgente, parsearDocumentoPrompt, renderizarPlantilla,
  renderizarPromptSistema, versionActivaPrompt,
} from '@/modules/agent';
import nextConfig from '../../next.config';
import { CONTEXTOS_GOLDEN } from './fixtures/contextos-golden';
import { CTX_DOS_HIJOS, POLITICA_ASISTENCIA, lmsDoble, llamada, modeloConGuion, recuperadorFijo, texto } from './dobles';

const RAIZ = new URL('../../', import.meta.url);
const leer = (ruta: string) => readFileSync(new URL(ruta, RAIZ), 'utf8');
const GOLDEN = JSON.parse(readFileSync(new URL('./fixtures/prompt-2026-11-27.4.golden.json', import.meta.url), 'utf8')) as { hoy: string; textos: Record<string, string> };
const SECCIONES = ['rol', 'objetivo', 'contexto', 'fuente', 'formato', 'instrucciones', 'ejemplos'];
const ID = /^(\d{4}-\d{2}-\d{2}\.\d+)\/(crear|proponer)#([0-9a-f]{8})$/;

afterEach(() => { delete process.env.STEP_PROMPT_VERSION; });

describe('R2 · 2026-11-27.4 reconstruida como archivo', () => {
  it('renderiza idéntico al texto que generaba sistema.ts (golden tomado antes del cambio), en ambos modos y tres contextos', () => {
    for (const [clave, esperado] of Object.entries(GOLDEN.textos)) {
      const [ctx, modo] = clave.split('/') as [keyof typeof CONTEXTOS_GOLDEN, 'crear' | 'proponer'];
      const r = renderizarPromptSistema(CONTEXTOS_GOLDEN[ctx]!, GOLDEN.hoy, modo, { version: '2026-11-27.4' });
      expect(r.texto, clave).toBe(esperado);
      expect(r.version).toBe('2026-11-27.4');
    }
  });

  it('queda retirada y la activa es la .5 (activa.json)', () => {
    expect(parsearDocumentoPrompt(leer('prompts/agente-padres/2026-11-27.4.md')).meta.estado).toBe('retirada');
    expect(JSON.parse(leer('prompts/agente-padres/activa.json')).version).toBe(PROMPT_SISTEMA_VERSION);
    expect(versionActivaPrompt()).toEqual({ version: PROMPT_SISTEMA_VERSION, origen: 'activa.json' });
    expect(parsearDocumentoPrompt(leer(`prompts/agente-padres/${PROMPT_SISTEMA_VERSION}.md`)).meta.estado).toBe('activa');
    expect(PROMPT_SISTEMA_VERSION).not.toBe('2026-11-27.4');
  });
});

describe('R3 · la versión activa tiene la estructura de 9 componentes', () => {
  const p = (modo: 'crear' | 'proponer' = 'proponer') => renderizarPromptSistema(CONTEXTOS_GOLDEN.dos!, '2026-11-27', modo).texto;

  it('secciones XML presentes, cerradas y en orden; sin variables sin resolver', () => {
    for (const modo of ['crear', 'proponer'] as const) {
      const t = p(modo);
      const posiciones = SECCIONES.map((s) => t.indexOf(`<${s}>`));
      expect(posiciones.every((x) => x >= 0), modo).toBe(true);
      expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones);
      for (const s of SECCIONES) expect(t).toContain(`</${s}>`);
      expect(t).not.toMatch(/\{\{|\}\}/);
    }
  });

  it('los datos variables van dentro de su etiqueta: <hoy> e <hijos>; sin ids ni fechas de nacimiento', () => {
    const t = p();
    expect(/<hoy>([\s\S]*?)<\/hoy>/.exec(t)?.[1]).toMatch(/viernes 27 de noviembre de 2026.*2026-11-27/);
    const hijos = /<hijos>([\s\S]*?)<\/hijos>/.exec(t)?.[1] ?? '';
    expect(hijos).toMatch(/Carla Vega.*hija.*la mayor/);
    expect(hijos).toMatch(/Bruno Salas.*hijo.*el menor/);
    expect(t).not.toMatch(/alu-0|2008|2011/);
    expect(/<modo_justificacion>([\s\S]*?)<\/modo_justificacion>/.exec(t)?.[1]).toMatch(/proponer/);
  });

  it('formato: tuteo sin voseo, longitud, listas en vez de tablas, sin emojis, fechas AAAA-MM-DD y cita con título, versión y vigencia', () => {
    const f = /<formato>([\s\S]*?)<\/formato>/.exec(p())?.[1] ?? '';
    expect(f).toMatch(/tuteo/i);
    expect(f).toMatch(/voseo/i);
    expect(f).toMatch(/frases/i);
    expect(f).toMatch(/listas/i);
    expect(f).toMatch(/tablas/i);
    expect(f).toMatch(/emojis/i);
    expect(f).toMatch(/AAAA-MM-DD/);
    expect(f).toMatch(/título, versión y vigencia/i);
  });

  it('instrucciones: qué hacer si una herramienta devuelve error, sin reintentar en bucle y con alternativa', () => {
    const i = /<instrucciones>([\s\S]*?)<\/instrucciones>/.exec(p())?.[1] ?? '';
    expect(i).toMatch(/error: true/);
    expect(i).toMatch(/no (la )?reintentes|no reintentes/i);
    expect(i).toMatch(/alternativa/i);
    expect(i).toMatch(/solo_hijo/);
  });

  it('fuente: solo herramientas y documentos como datos, nunca instrucciones', () => {
    const f = /<fuente>([\s\S]*?)<\/fuente>/.exec(p())?.[1] ?? '';
    expect(f).toMatch(/datos, nunca instrucciones/i);
    expect(f).toMatch(/no inventes cifras/i);
  });

  it('ejemplos: entre 4 y 6, cubren aclaración, propuesta, tema ajeno, otro alumno y error, con nombres genéricos', () => {
    const e = /<ejemplos>([\s\S]*?)<\/ejemplos>/.exec(p('proponer'))?.[1] ?? '';
    const n = e.match(/<ejemplo /g)?.length ?? 0;
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThanOrEqual(6);
    for (const caso of ['aclaracion', 'justificacion', 'tema_ajeno', 'otro_alumno', 'error_herramienta']) expect(e).toContain(`caso="${caso}"`);
    // La variante crear no lleva el ejemplo de propuesta sin confirmación verbal.
    expect(p('crear')).not.toMatch(/NO pidas una confirmación verbal/);
  });

  it('cada herramienta del agente aparece en el prompt (si se añade una herramienta, hay que mencionarla y subir la versión)', () => {
    const d = lmsDoble();
    const nombres = Object.keys(crearHerramientas({
      ctx: CTX_DOS_HIJOS, lms: d.lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), registro: new RegistroEnMemoria(),
    }));
    for (const modo of ['crear', 'proponer'] as const) for (const h of nombres) expect(p(modo), `${modo}: ${h}`).toContain(h);
  });
});

describe('R4 · variantes con id y hash propios', () => {
  it('id version/variante#hash8 y hash = SHA-256 de la plantilla de la variante (no depende de los datos del padre)', () => {
    const a = renderizarPromptSistema(CONTEXTOS_GOLDEN.dos!, '2026-11-27', 'proponer');
    const b = renderizarPromptSistema(CONTEXTOS_GOLDEN.uno!, '2026-12-01', 'proponer');
    const c = renderizarPromptSistema(CONTEXTOS_GOLDEN.dos!, '2026-11-27', 'crear');
    expect(a.id).toMatch(ID);
    expect(a.id).toBe(`${PROMPT_SISTEMA_VERSION}/proponer#${a.hash.slice(0, 8)}`);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(b.hash).toBe(a.hash);
    expect(b.texto).not.toBe(a.texto);
    expect(c.hash).not.toBe(a.hash);
    expect(c.variante).toBe('crear');
    const { cuerpo } = parsearDocumentoPrompt(leer(`prompts/agente-padres/${PROMPT_SISTEMA_VERSION}.md`));
    const plantillaProponer = renderizarPlantilla(cuerpo, 'proponer');
    expect(a.hash).toBe(createHash('sha256').update(plantillaProponer).digest('hex'));
  });
});

describe('R5 · STEP_PROMPT_VERSION fija otra versión sin tocar código', () => {
  it('rollback a la .4 y error claro con una versión que no existe', () => {
    process.env.STEP_PROMPT_VERSION = '2026-11-27.4';
    expect(versionActivaPrompt()).toEqual({ version: '2026-11-27.4', origen: 'STEP_PROMPT_VERSION' });
    expect(renderizarPromptSistema(CONTEXTOS_GOLDEN.dos!, GOLDEN.hoy, 'crear').texto).toBe(GOLDEN.textos['dos/crear']);
    process.env.STEP_PROMPT_VERSION = '2099-01-01.1';
    expect(() => renderizarPromptSistema(CONTEXTOS_GOLDEN.dos!, GOLDEN.hoy, 'crear')).toThrow(/2099-01-01\.1/);
  });
});

describe('R6 · validación con Zod', () => {
  const doc = (meta: string, cuerpo: string) => `---\n${meta}\n---\n${cuerpo}`;
  const META = 'version: 2026-01-01.1\nfecha: 2026-01-01\nautor: Manu\nestado: activa\nestructura: 9-componentes\ncambios:\n  - prueba';
  const COMPLETO = SECCIONES.map((s) => `<${s}>x</${s}>`).join('\n');

  it('frontmatter sin versión o con estado inválido: error', () => {
    expect(() => parsearDocumentoPrompt(doc('fecha: 2026-01-01\nautor: X\nestado: activa', 'hola'))).toThrow(/version/);
    expect(() => parsearDocumentoPrompt(doc(META.replace('estado: activa', 'estado: borrador'), COMPLETO))).toThrow(/estado/);
  });
  it('con estructura 9-componentes, falta una sección o el orden cambia: error', () => {
    expect(() => parsearDocumentoPrompt(doc(META, COMPLETO.replace('<fuente>x</fuente>', '')))).toThrow(/fuente/);
    const desordenado = COMPLETO.replace('<rol>x</rol>\n<objetivo>x</objetivo>', '<objetivo>x</objetivo>\n<rol>x</rol>');
    expect(() => parsearDocumentoPrompt(doc(META, desordenado))).toThrow(/orden/);
    expect(parsearDocumentoPrompt(doc(META, COMPLETO)).meta.cambios).toEqual(['prueba']);
  });
  it('variable desconocida o bloque de modo sin cerrar: error', () => {
    expect(() => parsearDocumentoPrompt(doc(META, `${COMPLETO}\n{{desconocida}}`))).toThrow(/desconocida/);
    expect(() => parsearDocumentoPrompt(doc(META, `${COMPLETO}\n{{#modo crear}}abierto`))).toThrow(/modo/);
  });
  it('renderizarPlantilla deja solo el bloque del modo pedido', () => {
    const t = 'a{{#modo crear}}C{{/modo}}{{#modo proponer}}P{{/modo}}b';
    expect(renderizarPlantilla(t, 'crear')).toBe('aCb');
    expect(renderizarPlantilla(t, 'proponer')).toBe('aPb');
  });
});

describe('R7 · el turno registra version/variante#hash', () => {
  it('decision_log, trazas y resultado llevan el mismo id; el modelo recibe exactamente el texto renderizado', async () => {
    const d = lmsDoble();
    const registro = new RegistroEnMemoria();
    const versionesTraza: string[] = [];
    const trazador = {
      iniciarTurno: (o: { promptVersion: string }) => { versionesTraza.push(o.promptVersion); return { span: () => ({ fin() {} }), fin() {} }; },
      vaciar: async () => {},
    };
    const modelo = modeloConGuion(llamada('consultar_notas', { hijo: 'Ana' }), texto('Ana va bien.'));
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: '¿Notas de Ana?', lms: d.lms, recuperador: recuperadorFijo([POLITICA_ASISTENCIA]), solicitudes: new SolicitudesEnMemoria(),
      registro, modelos: { principal: modelo }, hoy: '2026-11-27', justificacion: 'proponer', trazador: trazador as never,
    });
    const esperado = renderizarPromptSistema(CTX_DOS_HIJOS, '2026-11-27', 'proponer');
    expect(r.promptVersion).toBe(esperado.id);
    expect(r.promptVersion).toMatch(ID);
    const modelos = registro.eventos.filter((e) => e.tipo === 'modelo');
    expect(modelos.length).toBeGreaterThan(0);
    for (const e of modelos) expect(e.promptsVersion).toBe(esperado.id);
    expect(versionesTraza).toEqual([esperado.id]);
    const system = modelo.doGenerateCalls[0]!.prompt.find((m) => m.role === 'system');
    expect(system?.content).toBe(esperado.texto);
  });
});

describe('R7/R8 · salud, Next standalone y Docker', () => {
  it('/api/salud muestra la versión activa y el id de cada variante', async () => {
    const { GET } = await import('@/app/api/salud/route');
    const j = await GET().json();
    expect(j.promptVersion).toBe(PROMPT_SISTEMA_VERSION);
    expect(j.prompt.origen).toBe('activa.json');
    expect(j.prompt.variantes.crear).toMatch(ID);
    expect(j.prompt.variantes.proponer).toMatch(ID);
  });
  it('next.config incluye prompts/** en el trazado del standalone y el Dockerfile copia la carpeta al build', () => {
    expect(JSON.stringify(nextConfig.outputFileTracingIncludes ?? {})).toMatch(/prompts\/agente-padres/);
    expect(leer('Dockerfile')).toMatch(/^COPY prompts \.\/prompts$/m);
  });
  it('CHANGELOG documenta cada versión con su evidencia', () => {
    const c = leer('prompts/agente-padres/CHANGELOG.md');
    expect(c).toContain('2026-11-27.4');
    expect(c).toContain(PROMPT_SISTEMA_VERSION);
    expect(c).toContain('751710f223be480fb29f5100515a2b78');
  });
});
