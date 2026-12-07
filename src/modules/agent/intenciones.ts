// D26: qué herramientas ve el modelo cuando Jev da una pista segura. Vive aquí y no en el enrutador porque el agente es quien conoce sus herramientas.
import type { Intencion } from '@/modules/intent-router';
import type { Herramientas } from './herramientas';

type Nombre = keyof Herramientas;

// Siempre dejo salida: listar_hijos (para aclarar de quién habla) y escalar_a_persona. Si Jev se equivoca con 0,8 el modelo igual puede
// abstenerse; descarté dejarlo sin salida porque un ruteo erróneo no debe convertir una pregunta legítima en una respuesta inventada.
const ESCAPE: Nombre[] = ['listar_hijos', 'escalar_a_persona'];

export const HERRAMIENTAS_POR_INTENCION: Record<Exclude<Intencion, 'fuera_de_alcance'>, readonly Nombre[]> = {
  asistencia: ['consultar_asistencia', ...ESCAPE],
  notas: ['consultar_notas', ...ESCAPE],
  silabo: ['consultar_silabo', ...ESCAPE],
  fortalezas: ['fortalezas_y_debilidades', 'consultar_notas', ...ESCAPE],
  politicas: ['buscar_politicas', ...ESCAPE],
  // Para justificar el modelo necesita ver qué día faltó y las reglas de plazo, además de crear la solicitud.
  justificacion: ['solicitar_justificacion', 'consultar_asistencia', 'buscar_politicas', ...ESCAPE],
  mensaje_hijo: ['preparar_mensaje_al_hijo', ...ESCAPE],
  saludo: [...ESCAPE],
};

export const herramientasParaIntencion = (i: Exclude<Intencion, 'fuera_de_alcance'>): Nombre[] => [...HERRAMIENTAS_POR_INTENCION[i]];
