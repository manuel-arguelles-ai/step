import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

// D38: autenticación entre servicios con una credencial por servicio (x-service-key). Es middleware y no guard porque así el 401 llega antes que el 404:
// quien no tiene la clave no puede ni averiguar qué rutas existen. Solo /v1/health queda libre (liveness, sin datos).
export function serviceKeyMiddleware(key: string) {
  const esperado = Buffer.from(key);
  return (req: Request, res: Response, next: NextFunction) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && req.path === '/v1/health') return next();
    const dado = Buffer.from(req.header('x-service-key') ?? '');
    // Comparación en tiempo constante para no filtrar la clave por tiempos de respuesta.
    if (dado.length === esperado.length && timingSafeEqual(dado, esperado)) return next();
    res.status(401).json({ error: { code: 'no_autenticado', message: 'Clave de servicio ausente o incorrecta' } });
  };
}
