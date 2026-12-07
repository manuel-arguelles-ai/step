import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

// Todos los errores salen con la misma forma { error: { code, message } } (contrato ErrorBody).
export class ApiError extends HttpException {
  constructor(status: number, readonly code: string, message: string, readonly details?: unknown) {
    super({ code, message, details }, status);
  }
}

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Errores');
  catch(exc: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (exc instanceof ApiError) {
      return res.status(exc.getStatus()).json({ error: { code: exc.code, message: exc.message, ...(exc.details !== undefined ? { details: exc.details } : {}) } });
    }
    if (exc instanceof HttpException) {
      const status = exc.getStatus();
      return res.status(status).json({ error: { code: status === 404 ? 'no_encontrado' : 'error_http', message: exc.message } });
    }
    // Errores del parser de cuerpos (body-parser / http-errors): traen su propio status 4xx (413 por tamaño, 400 por JSON roto).
    const st = (exc as { status?: unknown } | null)?.status;
    if (typeof st === 'number' && st >= 400 && st < 500) {
      const code = st === 413 ? 'cuerpo_demasiado_grande' : 'solicitud_invalida';
      const message = st === 413 ? 'El cuerpo de la solicitud excede el tamaño permitido' : 'No se pudo leer el cuerpo de la solicitud';
      return res.status(st).json({ error: { code, message } });
    }
    this.log.error(exc instanceof Error ? exc.stack : String(exc)); // el detalle va al log, nunca al cliente
    return res.status(500).json({ error: { code: 'error_interno', message: 'Error interno del servicio' } });
  }
}
