// Automatización propia (D20, D37, D40). Solo este archivo es la superficie pública del módulo.
export { ambitoDeEnvio, crearEnviadorCorreo, type AmbitoEnvio, REMITENTE_POR_DEFECTO, type Correo, type EnviadorCorreo, type OpcionesCorreo, type ResultadoCorreo } from './correo';
export { crearFreshdeskSimulado, crearWhatsappSimulado, idTicketSimulado, MARCA_SIMULADO, type AdaptadorFreshdesk, type AdaptadorWhatsapp } from './adaptadores';
export { plantillaAvisoSecretaria, plantillaResumenSemanal, LEYENDA_SIMULADOS, URL_PORTAL_POR_DEFECTO, type OpcionesResumen } from './plantillas';
export { adquirirBloqueo, type Bloqueo } from './bloqueo';
export { interpretarArgumentos, type Argumentos } from './cli';
export { registroEnArchivo, registroEnMemoria, type Registro } from './registro';
export { avisarSecretaria, type DepsAvisos, type FuenteSolicitudes, type ResultadoAvisos } from './avisos';
export { armarResumenSemanal, enviarResumenesSemanales, semanaIso, type DepsSemanal, type ResultadoSemanal } from './semanal';
export { apoderadosPg, solicitudesPendientesPg } from './fuentes';
export type { ApoderadoDestino, HijoSemanal, ResumenSemanalApoderado, SolicitudPendiente } from './tipos';
