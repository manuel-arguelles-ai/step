// Errores del portal con su estado HTTP. El mensaje es para el padre: claro y sin detalles internos.
export class ErrorPortal extends Error {
  constructor(readonly status: number, readonly codigo: string, message: string) {
    super(message);
    this.name = 'ErrorPortal';
  }
}

export const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export const respuestaDeError = (e: ErrorPortal) => json(e.status, { error: e.codigo, mensaje: e.message });
