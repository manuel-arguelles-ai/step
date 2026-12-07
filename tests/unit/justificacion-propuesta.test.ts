// D31 y D19 en el portal: en el chat la justificación solo se propone; la crea el clic del padre en otra ruta.
import { describe, expect, it } from 'vitest';
import { ejecutarAgente, RegistroEnMemoria, SolicitudesEnMemoria } from '@/modules/agent';
import { CTX_DOS_HIJOS, lmsDoble, llamada, modeloConGuion, recuperadorFijo, texto } from './dobles';

describe('solicitar_justificacion en modo proponer', () => {
  it('no escribe nada: devuelve la propuesta para que el padre confirme', async () => {
    const { lms, llamadas } = lmsDoble();
    const solicitudes = new SolicitudesEnMemoria();
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: 'Justifica la falta de Ana del 12 de mayo, estuvo con fiebre',
      modelos: { principal: modeloConGuion(llamada('solicitar_justificacion', { hijo: 'Ana', fecha: '2026-05-12', motivo: 'Fiebre' }), texto('Preparé la solicitud.')) },
      lms, recuperador: recuperadorFijo([]), solicitudes, registro: new RegistroEnMemoria(), justificacion: 'proponer',
    });
    expect(solicitudes.creadas).toHaveLength(0);
    expect(llamadas.some((l) => l.metodo === 'crearJustificacion')).toBe(false);
    const salida = r.herramientas[0]!.salida as { propuesta?: unknown; requiereConfirmacionDelPadre?: boolean };
    expect(salida.propuesta).toEqual({ hijo: 'Ana Lucía Quispe Rojas', fecha: '2026-05-12', motivo: 'Fiebre' });
    expect(salida.requiereConfirmacionDelPadre).toBe(true);
    expect(r.solicitudesCreadas).toEqual([]);
  });

  it('si ese día no figura una falta, lo dice sin proponer nada', async () => {
    const { lms } = lmsDoble();
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: 'Justifica a Ana el 2 de marzo',
      modelos: { principal: modeloConGuion(llamada('solicitar_justificacion', { hijo: 'Ana', fecha: '2026-03-02', motivo: 'Cita' }), texto('Ese día asistió.')) },
      lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), registro: new RegistroEnMemoria(), justificacion: 'proponer',
    });
    expect(r.herramientas[0]!.salida).toMatchObject({ error: true, codigo: 'no_hay_falta' });
  });

  it('por defecto (sin la opción) sigue creando la solicitud como en la etapa C', async () => {
    const { lms } = lmsDoble();
    const solicitudes = new SolicitudesEnMemoria();
    await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: 'Justifica la falta de Ana del 12 de mayo',
      modelos: { principal: modeloConGuion(llamada('solicitar_justificacion', { hijo: 'Ana', fecha: '2026-05-12', motivo: 'Fiebre' }), texto('Listo.')) },
      lms, recuperador: recuperadorFijo([]), solicitudes, registro: new RegistroEnMemoria(),
    });
    expect(solicitudes.creadas).toHaveLength(1);
  });
});
