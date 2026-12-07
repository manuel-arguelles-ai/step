// Idempotencia de las confirmaciones del padre (doble clic, reintento de red).
import { ErrorPortal } from './errores';

export interface Resultado<T> { primera: boolean; valor: T }

/**
 * La misma clave dentro de la ventana devuelve el mismo resultado sin volver a escribir. Guardo la PROMESA, no el resultado: dos
 * clics simultáneos esperan la misma escritura. Si falla, libero la clave para que el padre pueda reintentar.
 * Hallazgo 7 de QA D: la clave se ata a la `huella` del cuerpo (un hash de lo que se confirma). Si llega la misma clave con otro cuerpo
 * no devuelvo el resultado de la primera como si fuera de esta (el padre creería que justificó otra fecha): 422, y no se escribe nada.
 * Vive en memoria del proceso: alcanza para un servidor (el demo). Con varias réplicas iría a una tabla con clave única.
 */
export class Idempotencia {
  private readonly vistas = new Map<string, { expira: number; huella?: string; promesa: Promise<unknown> }>();
  constructor(private readonly ventanaMs = 10 * 60 * 1000) {}

  async ejecutar<T>(clave: string, fn: () => Promise<T>, huella?: string): Promise<Resultado<T>> {
    const ahora = Date.now();
    for (const [k, v] of this.vistas) if (v.expira < ahora) this.vistas.delete(k);
    const previa = this.vistas.get(clave);
    if (previa) {
      if (previa.huella !== huella) throw new ErrorPortal(422, 'clave_reutilizada', 'Esa clave ya se usó para otra solicitud distinta. Vuelve a intentarlo desde la tarjeta.');
      return { primera: false, valor: (await previa.promesa) as T };
    }
    const promesa = fn();
    this.vistas.set(clave, { expira: ahora + this.ventanaMs, huella, promesa });
    try {
      return { primera: true, valor: await promesa };
    } catch (e) {
      this.vistas.delete(clave);
      throw e;
    }
  }
}
