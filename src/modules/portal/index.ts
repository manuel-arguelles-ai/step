// Módulo portal: lo que el servidor de Next necesita para las páginas y las rutas de API. Solo este archivo es público.
export { ErrorPortal, json, respuestaDeError } from './errores';
export { serviciosDesdeEntorno, type ServiciosPortal } from './servicios';
export { contextoDesdeSesion, hijoContexto, hijosDeSesion, nombreCompleto, type DepsContexto } from './contexto';
export { resumenDeHijos, type ResumenHijo, type EstadoDia } from './resumen';
export {
  armarLibreta, fraseAtender, fraseSimple, libretaDeHijos, nivelDeNota,
  type Atender, type CursoLibreta, type FaltaPorJustificar, type EntradaLibreta, type EstadoFicha, type FichaLibreta, type Libreta, type LibretaDeHijo, type NivelNota,
} from './libreta';
export {
  colaSecretaria, confirmarJustificacion, confirmarMensaje, decidirJustificacion, solicitudesDeApoderado,
  type PendienteSecretaria, type SolicitudVista,
} from './solicitudes';
export { responderChat, historialAModelo, extraerTarjetas, CuerpoChat, type DepsChat } from './chat';
export { modeloSimulado, modeloSimuladoActivo } from './modelo-simulado';
export { Idempotencia } from './idempotencia';
export { LimiteTasa } from './limite-tasa';
export { crearRutasPortal, type DepsRutas } from './rutas';
