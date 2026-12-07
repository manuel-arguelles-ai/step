// Límite de tasa del chat (hallazgo 8 de QA D): cada turno llama a un modelo de pago, así que un apoderado no puede pedir sin tope.

/**
 * Ventana deslizante en memoria del proceso: `max` turnos por `ventanaMs` y por clave (el apoderado de la sesión, nunca algo que mande el
 * navegador). Basta para un servidor, como la idempotencia; con varias réplicas iría a un almacén compartido. Descarté un límite por IP:
 * detrás de un proxy todos compartirían la misma.
 */
export class LimiteTasa {
  private readonly instantes = new Map<string, number[]>();
  constructor(readonly max = 20, readonly ventanaMs = 60_000, private readonly ahora: () => number = Date.now) {}

  /** Cuenta el turno y dice si cabe. Un turno rechazado no cuenta, para que el padre pueda reintentar al liberarse la ventana. */
  permitir(clave: string): boolean {
    const t = this.ahora();
    const vigentes = (this.instantes.get(clave) ?? []).filter((x) => x > t - this.ventanaMs);
    if (vigentes.length >= this.max) { this.instantes.set(clave, vigentes); return false; }
    vigentes.push(t);
    this.instantes.set(clave, vigentes);
    for (const [k, v] of this.instantes) if (v.every((x) => x <= t - this.ventanaMs)) this.instantes.delete(k);
    return true;
  }
}
