// Módulo auth: identidad del apoderado (Google y puerta de pruebas), sesión y provisión. Solo este archivo es público.
export type { SesionApoderado, SesionSecretaria, SesionStep, SesionTipo } from './tipos';
export { PERSONAS_PRUEBA, SLUGS_PERSONAS, NOMBRE_SECRETARIA, type PersonaPrueba } from './personas';
export { evaluarPuerta, puertaHabilitada, crearRutaPuerta, type EstadoPuerta } from './puerta';
export { apoderadoIdDesdeLms, leerApoderadoStep, resolverApoderadoPorEmail, resolverPersonaPrueba, type DepsIdentidad, type FilaApoderado } from './identidad';
export { provisionarApoderados, type ResultadoProvision } from './provision';
export { crearConfigAuth, type DepsAuth } from './config';
