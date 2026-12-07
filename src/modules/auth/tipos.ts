// Lo que guarda la sesión de Auth.js. D32: nunca un id de alumno; los hijos los resuelve el servidor en cada petición.
export type SesionTipo = 'google' | 'prueba';

export type SesionApoderado = {
  rol: 'apoderado';
  /** Id del apoderado en step (uuid v5 del id del LMS); fija la RLS. */
  apoderadoId: string;
  /** Id del apoderado en el LMS, para la cabecera x-guardian-id. */
  lmsApoderadoId: string;
  nombre: string;
  sesionTipo: SesionTipo;
};

export type SesionSecretaria = { rol: 'secretaria'; nombre: string; sesionTipo: 'prueba' };

export type SesionStep = SesionApoderado | SesionSecretaria;
