import type { EventoDecision, RegistroDecisiones } from './tipos';

/** Registro en memoria: lo uso en pruebas y en desarrollo. La etapa E pone la implementación sobre decision_log. */
export class RegistroEnMemoria implements RegistroDecisiones {
  readonly eventos: EventoDecision[] = [];
  registrar(evento: EventoDecision) { this.eventos.push(evento); }
}
