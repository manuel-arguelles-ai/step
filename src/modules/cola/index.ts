// Módulo cola: ritmo de las peticiones a los proveedores del modelo (DeepSeek, Groq, Jev). Solo este archivo es público.
export { ErrorCola, type CausaDemanda } from './errores';
export { esperaIndicada, estimarTokens } from './cabeceras';
export { crearLimitador, type Limitador, type OpcionesLimitador, type Permiso, type EstadoLimitador } from './limitador';
export { envolverFetch, type OpcionesFetchCola } from './fetch';
export { conTurnoCola, entrarTurnoCola, turnoColaActual, type AvisoCola, type EventoCola, type MotivoCola, type TurnoCola } from './turno';
export { fetchConCola, limitadorDe, limitesDesdeEntorno, reiniciarLimitadores, type LimitesProveedor, type ProveedorCola } from './config';
