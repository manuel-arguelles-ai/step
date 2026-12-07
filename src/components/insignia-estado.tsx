const ESTILOS: Record<string, { texto: string; clase: string }> = {
  pendiente: { texto: 'Pendiente', clase: 'bg-alerta-suave text-alerta-texto ring-alerta/40' },
  aprobada: { texto: 'Aprobada', clase: 'bg-ok-suave text-ok-texto ring-ok/40' },
  rechazada: { texto: 'Rechazada', clase: 'bg-error-suave text-error-texto ring-error/40' },
  enviada: { texto: 'Enviada', clase: 'bg-step-100 text-step-700 ring-step-700/30' },
};

export function InsigniaEstado({ estado }: { estado: string }) {
  const e = ESTILOS[estado] ?? { texto: estado, clase: 'bg-step-50 text-tinta ring-linea' };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${e.clase}`}>{e.texto}</span>;
}
