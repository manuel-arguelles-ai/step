// Módulo agent: herramientas con Zod, bucle con el AI SDK y puertos inyectables. Solo este archivo es público.
export type {
  ContextoAgente, ContextoBusqueda, EventoDecision, InfoReranking, FragmentoPolitica, HijoContexto, OpcionesTurno, Recuperador, RegistroDecisiones, RepositorioSolicitudes, SolicitudCreada, SpanTraza,
  TipoEvento, Trazador, TurnoTraza,
} from './tipos';
export { resolverHijos, normalizar, concordarGenero, type ResolucionHijos } from './hijos';
export { areaDeAbstencion, temaDeLaAcademia } from './abstencion';
export { resumirAsistencia, clasificarFaltas, resumirNotas, fortalezasYDebilidades, verificarCifras, cifrasDe, textosDe, NOTA_APROBATORIA, NOTA_FORTALEZA } from './calculos';
export { ocultarSecretos } from './redaccion';
export { RegistroEnMemoria } from './registro';
export { crearHerramientas, AVISO_DATOS, type Herramientas, type DependenciasHerramientas } from './herramientas';
export { PROMPT_SISTEMA_VERSION, construirPromptSistema, renderizarPromptSistema } from './prompt/sistema';
export { versionActivaPrompt, leerVersionPrompt, dirPrompts, type PromptRenderizado, type OpcionesPrompt } from './prompt/cargador';
export { parsearDocumentoPrompt, renderizarPlantilla, SECCIONES_PROMPT, type MetaPrompt, type ModoJustificacion } from './prompt/plantilla';
export { crearModeloConRespaldo, modelosDesdeEntorno, MODELO_DEEPSEEK, MODELO_GROQ, type OpcionesRespaldo, type TurnoModelos } from './proveedores';
export { ejecutarAgente, hoyEnLima, type OpcionesAgente, type ResultadoAgente, type LlamadaHerramienta } from './bucle';
export { SolicitudesEnMemoria, repositorioSolicitudesPg, enviarMensajeConfirmado, ErrorSolicitud } from './solicitudes';
export { recuperadorPostgres, embebedorOllama, type Embebedor } from './recuperador';
export { verificarDerivacion, FRASE_SIN_DERIVACION } from './derivacion';
export { HERRAMIENTAS_POR_INTENCION, herramientasParaIntencion } from './intenciones';
export { publicarTurno, retirarTurno, turnoAbierto } from './turnos';
