export interface SolicitudPendiente {
  id: string;
  alumnoRef: string;
  alumnoNombre?: string;
  apoderadoNombre: string;
  /** Fecha de la falta que se pide justificar. */
  fecha: string;
  motivo: string;
  creadaEn: string;
}

export interface ApoderadoDestino {
  apoderadoId: string;
  nombre: string;
  email: string;
  /** Referencia al apoderado en el LMS: con ella se piden SUS hijos y solo los suyos. */
  lmsRef: string;
}

export interface HijoSemanal {
  nombre: string;
  nombreCorto: string;
  seccion: string;
  asistencia: { total: number; presente: number; tardanza: number; falta: number; faltaJustificada: number; porcentaje: number };
  notas: {
    promedioGeneral: number | null;
    cursos: { curso: string; promedio: number }[];
    nuevas: { curso: string; titulo: string; fecha: string; score: number }[];
    cursosEnRiesgo: { curso: string; promedio: number }[];
  };
  error?: string;
}

export interface ResumenSemanalApoderado {
  apoderadoNombre: string;
  semana: string;
  desde: string;
  hasta: string;
  hijos: HijoSemanal[];
}
