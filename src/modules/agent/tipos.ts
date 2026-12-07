// Contratos del módulo agent: contexto que arma el servidor, eventos de decisión y puertos inyectables.

export interface HijoContexto {
  /** Id del alumno en el LMS. Lo pone el servidor desde la sesión; el modelo nunca lo ve ni lo decide. */
  alumnoId: string;
  nombre: string;
  alias?: string[];
  /** D32: fecha de nacimiento (AAAA-MM-DD) y sexo del LMS, para resolver «el mayor» o «mi hija» en el servidor. Al modelo solo le llega la etiqueta derivada («hija, la mayor»), nunca la fecha. */
  nacimiento?: string;
  sexo?: 'M' | 'F';
}

export interface ContextoAgente {
  /** Id del apoderado en la base de step (uuid); es el que fija la RLS. */
  apoderadoId: string;
  /** Id del apoderado en el LMS, para la cabecera x-guardian-id. */
  lmsApoderadoId: string;
  emailApoderado: string;
  hijos: HijoContexto[];
  sesionTipo: 'google' | 'prueba';
  traceId: string;
}

export type TipoEvento =
  | 'ruteo'
  | 'modelo'
  | 'herramienta'
  | 'aclaracion'
  | 'no_encontrado'
  | 'abstencion'
  | 'solicitud_creada'
  | 'borrador_mensaje'
  | 'mensaje_enviado'
  | 'respaldo'
  | 'error_herramienta'
  | 'cifras_no_respaldadas'
  /** El texto final afirmaba una derivación a una persona sin llamada exitosa a escalar_a_persona; se corrigió el texto. */
  | 'derivacion_no_respaldada'
  /** La aprobación o el rechazo de una justificación por secretaría (lo decide una persona, no el agente). */
  | 'decision_secretaria'
  /** D42: el reranker reordenó (o intentó reordenar) los candidatos de buscar_politicas. Solo ids de fragmento, nunca texto. */
  | 'reranking'
  /** 019: una petición a un proveedor esperó en la cola más del umbral, se reintentó tras un 429/503 o se rindió por demanda. */
  | 'cola';

/**
 * Evento de decisión. `modules/trace` lo lleva a decision_log (solo inserción); las trazas se arman aparte con el mismo traceId.
 * D28: siempre con el traceId de la conversación. No lleva el texto del padre: solo ids resueltos por el servidor y metadatos.
 */
export interface EventoDecision {
  traceId: string;
  instante: string;
  tipo: TipoEvento;
  apoderadoId: string;
  sesionTipo: 'google' | 'prueba';
  herramienta?: string;
  latenciaMs?: number;
  detalle: Record<string, unknown>;
  /** Quién decidió el turno: lo estampa el bucle (D26). Sin valor, el registro asume 'modelo'. */
  modo?: 'jev' | 'modelo';
  /** HMAC de la pregunta del padre, nunca el texto (D36). Lo estampa el bucle. */
  entradaHash?: string;
  /** `proveedor/modelo` que respondió de verdad (con respaldo puede no ser el principal). */
  modeloVersion?: string;
  promptsVersion?: string;
  costoUsd?: number | null;
}

export interface RegistroDecisiones {
  registrar(evento: EventoDecision): Promise<void> | void;
}

export interface FragmentoPolitica {
  titulo: string;
  version: string;
  vigenteDesde: string;
  vigenteHasta: string | null;
  texto: string;
  origen?: string;
  score?: number;
  /** Id del fragmento en la base (para el registro del reranking y la evaluación; nunca se le pasa al modelo). */
  fragmentoId?: number;
}

/** D42: lo que el recuperador cuenta del reranking. Ids de fragmento antes y después, nunca el texto ni la consulta. */
export interface InfoReranking {
  modelo: string;
  latenciaMs: number;
  degradado: boolean;
  motivo?: string;
  candidatos: number;
  k: number;
  antes: number[];
  despues: number[];
  puntajes: (number | null)[];
  tokensEntrada?: number;
  tokensSalida?: number;
}

export interface ContextoBusqueda {
  /** trace_id del turno: para colgar el span del reranking en la traza abierta (D28). */
  traceId?: string;
  /** Se llama una vez por búsqueda reordenada; quien la recibe la lleva a decision_log. */
  alReordenar?(info: InfoReranking): void | Promise<void>;
}

export interface Recuperador {
  buscar(consulta: string, k?: number, contexto?: ContextoBusqueda): Promise<FragmentoPolitica[]>;
}

export interface SolicitudCreada {
  id: string;
  estado: 'pendiente';
  lmsJustificacionId?: string;
}

export interface RepositorioSolicitudes {
  crearJustificacion(ctx: ContextoAgente, datos: { alumnoId: string; fecha: string; motivo: string }): Promise<SolicitudCreada>;
  /**
   * Solicitudes de justificación de un alumno que step conoce (para clasificarFaltas). Opcional: un doble sin base devuelve vacío.
   * Solo lectura; bajo la RLS del apoderado de la sesión.
   */
  justificacionesDe?(ctx: Pick<ContextoAgente, 'apoderadoId' | 'sesionTipo'>, alumnoId: string): Promise<{ fecha: string; estado: string }[]>;
}

/** Span de un paso del turno (enrutador, llamada al modelo o herramienta). Quien lo implementa anonimiza antes de exportar (D36). */
export interface SpanTraza {
  fin(op?: { salida?: unknown; error?: unknown; atributos?: Record<string, string | number | boolean> }): void;
}

export interface TurnoTraza {
  span(nombre: string, tipo: 'CHAIN' | 'CHAT_MODEL' | 'TOOL' | 'RERANKER', entrada?: unknown, atributos?: Record<string, string | number | boolean>): SpanTraza;
  fin(op?: { salida?: unknown; error?: unknown; atributos?: Record<string, string | number | boolean> }): void;
}

export interface OpcionesTurno {
  /** El mismo trace_id de decision_log (D28). */
  traceId: string;
  conversacionId: string;
  apoderadoId: string;
  sesionTipo: 'google' | 'prueba';
  pregunta: string;
  /** Correos y nombres que no pueden salir en ningún atributo. */
  datosProtegidos: string[];
  promptVersion: string;
}

/** Puerto de trazas: lo implementa `modules/trace` (OpenTelemetry hacia MLflow). El bucle no conoce el exportador. */
export interface Trazador {
  iniciarTurno(op: OpcionesTurno): TurnoTraza;
  /** Envía lo pendiente. No lanza: un exportador caído no rompe el turno del padre. */
  vaciar(): Promise<void>;
}
