// Módulo intent-router: Jev clasifica la intención del padre; el agente decide qué hacer con ella. Solo este archivo es público.
export { INTENCIONES, UMBRAL_POR_DEFECTO, TIEMPO_JEV_MS, esIntencion, type Intencion } from './categorias';
export { ErrorJev, crearClienteJev, clienteJevDesdeEntorno, type ClienteJev, type ResultadoJev, type TipoErrorJev, type OpcionesClienteJev } from './jev';
export { crearEnrutador, type Enrutador, type DecisionRuta, type MotivoRuta, type OpcionesEnrutador } from './enrutador';
