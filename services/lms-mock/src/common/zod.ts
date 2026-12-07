import { z } from 'zod';
import { ApiError } from './errors';

// D16: valido entradas y salidas con los esquemas de contracts/, que son la fuente única.
export function parseIn<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) throw new ApiError(400, 'solicitud_invalida', 'La solicitud no cumple el contrato', r.error.issues);
  return r.data;
}

export function out<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  // Si lo que yo mismo produje no cumple el contrato, es un bug mío: 500 y no dato malo hacia el portal.
  if (!r.success) throw new ApiError(500, 'respuesta_invalida', 'La respuesta no cumple el contrato', r.error.issues);
  return r.data;
}
