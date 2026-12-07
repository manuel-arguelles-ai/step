// Módulo trace: registro de decisiones (decision_log) y trazas OpenTelemetry hacia MLflow. Solo este archivo es público.
export { redactar, redactarTextoLibre, hashEntrada, seudonimo, salDeHash } from './redactar';
export { estimarCostoUsd } from './costos';
export { eventoAFila, registroDecisionesPg, type FilaDecision, type OpcionesRegistroPg } from './decision-log';
export { crearTrazador, trazadorDesdeEntorno, type OpcionesTrazador, type TrazadorOtel } from './trazador';
