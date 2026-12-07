// Tanda 1 de la inspección QA de la etapa C: H1 (nombres mezclados) y H2 (cifras enteras y tolerancia).
import { describe, expect, it } from 'vitest';
import { resolverHijos, verificarCifras } from '@/modules/agent';
import { CTX_DOS_HIJOS } from './dobles';

describe('H1 nombres mezclados no resuelven a un hijo', () => {
  // Cada token de la consulta debe pertenecer al MISMO hijo: con `some` bastaría un token suelto y se mezclarían dos alumnos.
  it('«Luis Pedro Ajeno» (un nombre real + un token ajeno) no se encuentra', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'Luis Pedro Ajeno')).toEqual({ tipo: 'no_encontrado' });
  });
  it('«Ana Pedro» no se encuentra', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'Ana Pedro')).toEqual({ tipo: 'no_encontrado' });
  });
  it('«Pedro Quispe» (apellido compartido + nombre ajeno) no se encuentra', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'Pedro Quispe')).toEqual({ tipo: 'no_encontrado' });
  });
  it('«Ana Alberto» (nombre de un hijo + segundo nombre del otro) no se encuentra', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'Ana Alberto')).toEqual({ tipo: 'no_encontrado' });
  });
  it('contraste: los nombres completos reales sí resuelven', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'Luis Alberto')).toMatchObject({ tipo: 'ok', hijos: [{ alumnoId: 'alu-02' }] });
  });
});

describe('H2 verificarCifras: enteros asociados a conteos y tolerancia', () => {
  const cifras = [90, 4, 2, 12.1, 14];
  it('marca un conteo entero que no sale de las herramientas', () => {
    expect(verificarCifras('Tiene 7 faltas este año.', cifras).noRespaldadas).toEqual(['7 faltas']);
    expect(verificarCifras('Acumula 9 inasistencias y 3 tardanzas.', cifras).noRespaldadas).toEqual(['9 inasistencias', '3 tardanzas']);
  });
  it('acepta un conteo entero respaldado', () => {
    expect(verificarCifras('Tiene 4 faltas y 2 tardanzas.', cifras)).toEqual({ ok: true, noRespaldadas: [] });
  });
  it('marca un promedio entero inventado y acepta el respaldado', () => {
    expect(verificarCifras('Su promedio 17 es excelente.', cifras).noRespaldadas).toEqual(['promedio 17']);
    expect(verificarCifras('Su promedio de 14 es regular.', cifras).noRespaldadas).toEqual([]);
  });
  it('el conteo con etiqueta antes del número también se revisa («Faltas totales: 7»)', () => {
    expect(verificarCifras('Faltas totales: 7', cifras).noRespaldadas).toEqual(['Faltas totales: 7']);
  });
  it('un entero sin relación con conteos (fecha, año) no se marca', () => {
    expect(verificarCifras('El 12 de mayo de 2026 faltó a clase.', cifras).ok).toBe(true);
  });
  it('tolerancia de decimales 0,05: 12,4 NO está respaldado por 12,1 (con 0,5 pasaría)', () => {
    expect(verificarCifras('Promedio 12,4 en total.', [12.1]).noRespaldadas).toEqual(['12,4']);
    expect(verificarCifras('Promedio 12,15 en total.', [12.1]).noRespaldadas).toEqual([]);
  });
});
