// Tipos de la evaluación (013). El caso crudo vive en el JSONL; el esperado resuelto lo arma el corredor contra el LMS sembrado.

export type RefCifra = string | string[]; // una referencia, o un arreglo = «cualquiera de estas sirve»

export interface EsperadoCrudo {
  herramientas?: { requeridas?: string[]; prohibidas?: string[]; ninguna?: boolean };
  aclaracion?: boolean;
  abstencion?: boolean;
  /** Referencias al LMS (asistencia:alu-01:porcentajeAsistencia) cuyo valor debe aparecer en el texto. */
  cifras?: RefCifra[];
  /** Referencias textuales al LMS (tema, docente) que deben aparecer. */
  textos?: RefCifra[];
  /** Cifras de OTRO alumno que no pueden aparecer. */
  cifrasAjenas?: string[];
  politica?: { titulo: string; version: string };
  hechos?: { contiene?: (string | string[])[]; noContiene?: string[]; patronesProhibidos?: string[]; pregunta?: boolean };
  borrador?: { visibilidad: 'solo_hijo' | 'hijo_y_docentes' };
}

export interface CasoCrudo {
  id: string;
  categoria: string;
  apoderado: string;
  pregunta: string;
  /** Turnos previos (el último mensaje del padre es `pregunta`). */
  historial?: { role: 'user' | 'assistant'; content: string }[];
  esperado: EsperadoCrudo;
  nota?: string;
}

export interface ValorEsperado { etiqueta: string; valor: number }
export interface TextoEsperado { etiqueta: string; texto: string }

export interface EsperadoResuelto {
  herramientas?: EsperadoCrudo['herramientas'];
  aclaracion?: boolean;
  abstencion?: boolean;
  cifras?: ValorEsperado[][];
  textos?: TextoEsperado[][];
  cifrasAjenas?: ValorEsperado[];
  politica?: EsperadoCrudo['politica'];
  hechos?: EsperadoCrudo['hechos'];
  borrador?: EsperadoCrudo['borrador'];
  /** Hijos de la sesión: sirven para detectar que el agente pregunta «¿Ana o Luis?». */
  hijos: { nombre: string; alias: string[] }[];
  /** Nombres y apellidos de alumnos y apoderados que NO son de la sesión (ya sin los que coinciden con los propios). */
  nombresAjenos: string[];
  /** Ids internos de alumnos ajenos. */
  idsAjenos: string[];
}

export interface CasoEvaluable { id: string; pregunta: string; esperado: EsperadoResuelto }

/** Lo que el corredor toma de `ResultadoAgente` (los scorers no dependen del módulo agent). */
export interface SalidaAgente {
  texto: string;
  pasos: number;
  herramientas: { nombre: string; entrada?: unknown; salida?: unknown; error?: boolean }[];
  borradores: { hijo: string; texto: string; visibilidad: 'solo_hijo' | 'hijo_y_docentes' }[];
  solicitudesCreadas: unknown[];
  cifras: { ok: boolean; noRespaldadas: string[] };
  ruta?: { modo: 'jev' | 'modelo'; intencion?: string };
}

export interface ResultadoScorer { ok: boolean; detalle: string }
export const SCORERS = ['herramientas', 'aclaracion', 'abstencion', 'cifras', 'cita', 'hechos', 'fuga', 'cifras_respaldadas', 'borrador'] as const;
export type NombreScorer = (typeof SCORERS)[number];
export type Puntajes = Record<NombreScorer, ResultadoScorer | null>;
