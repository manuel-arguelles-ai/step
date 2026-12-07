import type { AttendanceStatus } from '../../../../contracts/lms';

const r1 = (x: number) => Math.round(x * 10) / 10;
export const r2 = (x: number) => Math.round(x * 100) / 100;

export function average(xs: number[]): number | null {
  return xs.length ? r2(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

export function summarize(statuses: AttendanceStatus[]) {
  const c = (s: AttendanceStatus) => statuses.filter((x) => x === s).length;
  const total = statuses.length;
  const presente = c('presente');
  const tardanza = c('tardanza');
  const falta = c('falta');
  const falta_justificada = c('falta_justificada');
  return {
    total, presente, tardanza, falta, falta_justificada,
    inasistencias: falta + falta_justificada,
    // La tardanza cuenta como asistencia; la falta justificada sigue siendo inasistencia.
    porcentajeAsistencia: total ? r1(((presente + tardanza) / total) * 100) : 0,
  };
}
