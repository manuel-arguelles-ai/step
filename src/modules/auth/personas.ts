// Personas simuladas de la puerta de pruebas (D41). Solo referencias del LMS simulado: ningún correo vive aquí.
export interface PersonaPrueba {
  clave: string;
  rol: 'apoderado' | 'secretaria';
  /** Referencia del apoderado en el LMS simulado (solo apoderados). */
  lmsApoderadoRef?: string;
  etiqueta: string;
  descripcion: string;
}

export const PERSONAS_PRUEBA: readonly PersonaPrueba[] = [
  { clave: 'apoderado-01', rol: 'apoderado', lmsApoderadoRef: 'gua-01', etiqueta: 'Apoderado 01', descripcion: 'Padre con dos hijos' },
  { clave: 'apoderado-02', rol: 'apoderado', lmsApoderadoRef: 'gua-02', etiqueta: 'Apoderada 02', descripcion: 'Madre con un hijo' },
  { clave: 'apoderado-05', rol: 'apoderado', lmsApoderadoRef: 'gua-05', etiqueta: 'Apoderado 05', descripcion: 'Padre con un hijo, sin cuenta de Google' },
  { clave: 'secretaria', rol: 'secretaria', etiqueta: 'Secretaría', descripcion: 'Revisa y decide las justificaciones' },
];

/** Apoderados de la puerta que la provisión debe dejar en step. */
export const SLUGS_PERSONAS: string[] = PERSONAS_PRUEBA.filter((p) => p.rol === 'apoderado').map((p) => p.clave);

export const NOMBRE_SECRETARIA = 'Secretaría (persona simulada)';
