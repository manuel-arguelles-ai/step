// Error que ve el padre cuando la cola no alcanza. Sin tecnicismos: ni «429», ni «rate limit», ni el proveedor.
export type CausaDemanda = 'espera_maxima' | 'espera_larga' | 'segundo_429' | 'segundo_503';

export class ErrorCola extends Error {
  readonly tipo = 'demanda' as const;
  constructor(readonly segundos: number, readonly causa: CausaDemanda) {
    super(`Hay mucha demanda; vuelve a intentar en ${segundos} segundos.`);
    this.name = 'ErrorCola';
  }
}
