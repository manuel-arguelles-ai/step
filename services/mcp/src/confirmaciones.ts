// D33: el mensaje al hijo no sale hasta que el padre confirma el texto exacto. Aquí vive el borrador y su token.
import { randomBytes } from 'node:crypto';

export type Visibilidad = 'solo_hijo' | 'hijo_y_docentes';

export interface Borrador {
  apoderadoId: string;
  alumnoId: string;
  nombreHijo: string;
  texto: string;
  visibilidad: Visibilidad;
  vence: number;
}

// D33: 10 minutos. Un borrador que nadie confirma no debe quedar vivo toda la sesión del cliente.
export const VIGENCIA_MS = 10 * 60 * 1000;

export class AlmacenBorradores {
  private readonly porToken = new Map<string, Borrador>();
  constructor(private readonly ahora: () => number = Date.now) {}

  /** Borradores vivos en memoria (para pruebas y diagnóstico). */
  get tamano(): number { return this.porToken.size; }

  crear(b: Omit<Borrador, 'vence'>): { token: string; vence: string } {
    const token = randomBytes(18).toString('base64url'); // aleatorio de 144 bits: no se adivina ni se deduce del texto
    const t = this.ahora();
    // D33: purgo los vencidos al crear; sin esto un cliente que prepara y nunca confirma acumula borradores toda la sesión.
    for (const [k, v] of this.porToken) if (v.vence < t) this.porToken.delete(k);
    const vence = t + VIGENCIA_MS;
    this.porToken.set(token, { ...b, vence });
    return { token, vence: new Date(vence).toISOString() };
  }

  /**
   * Consume el token (un solo uso: se borra aunque falle la validación posterior del envío).
   * Un token de otro apoderado se trata como inexistente y NO se consume: no dejo que otra sesión queme un borrador ajeno.
   */
  consumir(token: string, apoderadoId: string): Borrador | undefined {
    const b = this.porToken.get(token);
    if (!b || b.apoderadoId !== apoderadoId) return undefined;
    this.porToken.delete(token);
    return b.vence >= this.ahora() ? b : undefined;
  }
}
