import { redactar } from '@/modules/trace';

// Claves de proveedores y cabeceras de autorización. Se ocultan además de lo que ya redacta `redactar` (correos, nombres, DNI).
const CLAVES = /\b(?:sk|gsk)[-_][A-Za-z0-9_-]{8,}|\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;

/**
 * Un error que se copia a la salida de una herramienta puede traer lo que el proveedor o el LMS devolvieron: correo, nombre, clave.
 * Primero oculto las claves y luego redacto, ANTES de recortar: si recorto primero, una clave partida por el corte ya no cuadra con el patrón.
 */
export const ocultarSecretos = (texto: string, protegidos: readonly string[] = []): string =>
  redactar(texto.replace(CLAVES, '[clave]'), protegidos);
