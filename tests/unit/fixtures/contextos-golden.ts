import type { ContextoAgente } from '../../../src/modules/agent';

const base = { apoderadoId: 'aaaaaaaa-0000-4000-8000-00000000000a', lmsApoderadoId: 'gua-01', emailApoderado: 'padre01@step.test', sesionTipo: 'prueba' as const, traceId: 't-golden' };

/** Contextos del golden de 016: dos hijos con género y orden, uno sin datos de nacimiento, y ninguno. */
export const CONTEXTOS_GOLDEN: Record<string, Pick<ContextoAgente, 'hijos'>> = {
  dos: { ...base, hijos: [
    { alumnoId: 'alu-01', nombre: 'Bruno Salas', alias: ['Bruno'], nacimiento: '2011-03-02', sexo: 'M' },
    { alumnoId: 'alu-02', nombre: 'Carla Vega', alias: ['Carla', 'Carlita'], nacimiento: '2008-07-09', sexo: 'F' },
  ] },
  uno: { ...base, hijos: [{ alumnoId: 'alu-03', nombre: 'Valeria Huamán Torres', alias: ['Vale'] }] },
  ninguno: { ...base, hijos: [] },
};
