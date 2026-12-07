'use client';
import { useChat } from '@ai-sdk/react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { fechaCorta } from './formato';
import { TarjetaBorrador, TarjetaPropuesta } from './tarjetas-accion';
import { TextoRespuesta } from './texto-respuesta';

type Parte = { type: string; text?: string; id?: string; data?: unknown };
type Meta = { traceId: string; sesionTipo: string; estado: string; cifrasOk?: boolean; noRespaldadas?: string[]; proveedores?: string[] };
type Cita = { titulo: string; version: string; desde: string; hasta: string | null };
type Paso = { herramienta: string; etiqueta: string; ok: boolean };
/** 019: aviso de la cola de peticiones al modelo (lo manda el servidor en la parte data-cola). */
type AvisoCola = { estado: 'en_cola' | 'listo' } | { estado: 'saturado'; segundos: number };

function sugerencias(hijos: string[]) {
  const a = hijos[0] ?? 'mi hijo';
  const s = [
    `¿Cómo va la asistencia de ${a} este mes?`,
    `¿Cuál es el promedio de ${a} y en qué cursos debe reforzar?`,
    '¿Qué dice el reglamento sobre las tardanzas?',
    `Quiero escribirle un mensaje de ánimo a ${a}`,
  ];
  if (hijos.length > 1) s.splice(1, 0, `Compara las notas de ${hijos.join(' y ')}`);
  return s;
}

function Escribiendo() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      <span className="punto-escribiendo size-1.5 rounded-full bg-step-700" />
      <span className="punto-escribiendo size-1.5 rounded-full bg-step-700" />
      <span className="punto-escribiendo size-1.5 rounded-full bg-step-700" />
    </span>
  );
}

function Pasos({ pasos, enCurso, enCola }: { pasos: Paso[]; enCurso: boolean; enCola?: boolean }) {
  if (!pasos.length && !enCurso) return null;
  return (
    <ul className="mb-2 grid gap-1 text-xs text-tinta-suave" aria-label="Pasos del asistente">
      {pasos.map((p, i) => (
        <li key={i} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={p.ok ? 'text-ok' : 'text-alerta'}>{p.ok ? '✓' : '•'}</span>{p.etiqueta}
        </li>
      ))}
      {enCurso && <li className="inline-flex items-center gap-2"><Escribiendo />{enCola ? 'En cola, enseguida te respondo…' : 'Consultando…'}</li>}
    </ul>
  );
}

function Citas({ citas }: { citas: Cita[] }) {
  return (
    <div className="mt-3 border-t border-linea pt-2">
      <p className="text-xs font-semibold text-tinta-suave">Fuentes</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {citas.map((c) => (
          <li key={`${c.titulo}-${c.version}`} className="rounded-lg bg-step-50 px-2 py-1 text-xs text-step-700">
            <span className="font-semibold">{c.titulo}</span> · versión {c.version} · vigente desde {fechaCorta(c.desde)}{c.hasta ? ` hasta ${fechaCorta(c.hasta)}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Chat({ hijos, preguntaInicial }: { hijos: string[]; preguntaInicial: string }) {
  const { messages, sendMessage, status, error, regenerate, clearError } = useChat();
  const [entrada, setEntrada] = useState(preguntaInicial);
  const fin = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const ocupado = status === 'submitted' || status === 'streaming';
  // 019: si el turno se rindió porque los proveedores están saturados, el error dice cuánto esperar en vez del mensaje genérico.
  const ultimaCola = (messages.at(-1)?.role === 'assistant' ? (messages.at(-1)!.parts as Parte[]).find((p) => p.type === 'data-cola')?.data : undefined) as AvisoCola | undefined;
  const saturado = ultimaCola?.estado === 'saturado' ? ultimaCola.segundos : undefined;

  // Anuncio solo al pasar de respuesta en curso a lista, no por cada fragmento que llega.
  const [avisoListo, setAvisoListo] = useState('');
  const estabaOcupado = useRef(false);
  useEffect(() => {
    if (estabaOcupado.current && !ocupado && !error) setAvisoListo('Respuesta lista');
    if (ocupado) setAvisoListo('');
    estabaOcupado.current = ocupado;
  }, [ocupado, error]);
  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, status]);
  useEffect(() => { if (preguntaInicial) { campo.current?.focus(); campo.current?.setSelectionRange(preguntaInicial.length, preguntaInicial.length); } }, [preguntaInicial]);

  const enviar = (texto: string) => {
    const t = texto.trim();
    if (!t || ocupado) return;
    clearError();
    void sendMessage({ text: t });
    setEntrada('');
  };
  const alEnviar = (e: FormEvent) => { e.preventDefault(); enviar(entrada); };
  const alTeclear = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar(entrada); }
  };

  return (
    <main id="contenido" className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <p className="sr-only" role="status" aria-live="polite">{avisoListo}</p>
        {messages.length === 0 ? (
          <section className="mx-auto grid max-w-xl gap-5 pt-4 text-center sm:pt-10">
            <div>
              <h1 className="text-2xl font-extrabold text-step-800">¿En qué te ayudo hoy?</h1>
              <p className="mt-2 text-tinta-suave">
                Pregunta por la asistencia, las notas o los reglamentos. Las cifras salen del sistema académico y, si algo requiere una persona, te lo digo.
              </p>
            </div>
            <ul className="grid gap-2 text-left sm:grid-cols-2">
              {sugerencias(hijos).map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => enviar(s)}
                    className="h-full w-full rounded-xl border border-linea bg-superficie px-4 py-3 text-left text-sm font-medium text-step-800 shadow-tarjeta hover:border-step-700/40 hover:bg-step-50">
                    {s}
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-[13px] text-tinta-suave">Para justificar una falta, dime el nombre de tu hijo, la fecha y el motivo. Nada se envía sin tu confirmación.</p>
          </section>
        ) : (
          // La pista de la grilla con mínimo 0: si no, una tabla ancha estira la burbuja más allá de la pantalla en 390 px.
          <ol className="grid grid-cols-[minmax(0,1fr)] gap-5">
            {messages.map((m, idx) => {
              const partes = m.parts as Parte[];
              if (m.role === 'user') {
                return (
                  <li key={m.id} className="flex justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-step-700 px-4 py-2.5 text-white">
                      <span className="sr-only">Tú: </span>{partes.filter((p) => p.type === 'text').map((p) => p.text).join('\n')}
                    </p>
                  </li>
                );
              }
              const texto = partes.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
              const pasos = partes.filter((p) => p.type === 'data-paso').map((p) => p.data as Paso);
              const citas = (partes.find((p) => p.type === 'data-citas')?.data as Cita[] | undefined) ?? [];
              const propuestas = partes.filter((p) => p.type === 'data-propuesta');
              const borradores = partes.filter((p) => p.type === 'data-borrador');
              const aclaracion = partes.find((p) => p.type === 'data-aclaracion')?.data as { opciones: string[] } | undefined;
              const meta = partes.find((p) => p.type === 'data-meta')?.data as Meta | undefined;
              const cola = partes.find((p) => p.type === 'data-cola')?.data as AvisoCola | undefined;
              const esUltimo = idx === messages.length - 1;
              return (
                <li key={m.id} className="flex gap-3">
                  <span aria-hidden="true" className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-oro-100 text-xs font-extrabold text-oro-texto">S</span>
                  <div className="min-w-0 max-w-[90%] flex-1">
                    <div className="rounded-2xl rounded-tl-md border border-linea bg-superficie px-4 py-3 shadow-tarjeta">
                      <span className="sr-only">Asistente: </span>
                      <Pasos pasos={pasos} enCurso={esUltimo && ocupado && !texto} enCola={cola?.estado === 'en_cola'} />
                      {texto && <TextoRespuesta texto={texto} />}
                      {meta && meta.cifrasOk === false && (
                        <p role="note" className="mt-3 rounded-lg bg-alerta-suave px-3 py-2 text-[13px] text-alerta-texto">
                          Algunas cifras de esta respuesta no coinciden con el sistema académico. Revisa las cifras en las tarjetas de tu hijo en Inicio.
                        </p>
                      )}
                      {aclaracion && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {aclaracion.opciones.map((o) => (
                            <button key={o} type="button" disabled={ocupado} onClick={() => enviar(`De ${o}`)}
                              className="min-h-11 rounded-lg border border-step-700/30 bg-step-50 px-3 text-sm font-semibold text-step-700 hover:bg-step-100 disabled:opacity-50">
                              {o}
                            </button>
                          ))}
                          {aclaracion.opciones.length > 1 && (
                            <button type="button" disabled={ocupado} onClick={() => enviar('De ambos')}
                              className="min-h-11 rounded-lg border border-step-700/30 px-3 text-sm font-semibold text-step-700 hover:bg-step-50 disabled:opacity-50">Ambos</button>
                          )}
                        </div>
                      )}
                      {citas.length > 0 && <Citas citas={citas} />}
                    </div>
                    {propuestas.map((p) => <TarjetaPropuesta key={`${m.id}-${p.id}`} p={p.data as { hijo: string; fecha: string; motivo: string }} traceId={meta?.traceId} />)}
                    {borradores.map((b) => <TarjetaBorrador key={`${m.id}-${b.id}`} b={b.data as { hijo: string; texto: string; visibilidad: 'solo_hijo' | 'hijo_y_docentes' }} traceId={meta?.traceId} />)}
                    {meta?.traceId && meta.estado === 'listo' && (
                      <p className="mt-1.5 px-1 text-xs text-tinta-suave" title={`trace_id ${meta.traceId}${meta.proveedores?.length ? ` · ${meta.proveedores.join(', ')}` : ''}`}>
                        Ref. {meta.traceId.slice(0, 8)}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
            {status === 'submitted' && (
              <li className="flex gap-3" aria-label="El asistente está consultando">
                <span aria-hidden="true" className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-oro-100 text-xs font-extrabold text-oro-texto">S</span>
                <div className="rounded-2xl rounded-tl-md border border-linea bg-superficie px-4 py-3 text-sm text-tinta-suave shadow-tarjeta">
                  <span className="inline-flex items-center gap-2"><Escribiendo /> Consultando…</span>
                </div>
              </li>
            )}
          </ol>
        )}
        {error && (
          <div role="alert" className="mx-auto mt-5 flex max-w-xl flex-col items-start gap-2 rounded-xl border border-error/30 bg-error-suave p-4 text-sm text-error-texto">
            <p className="font-semibold">{saturado ? `Hay mucha demanda; vuelve a intentar en ${saturado} segundos.` : 'No pude responder en este momento.'}</p>
            <p>{saturado ? 'Tu pregunta no se perdió.' : 'Puede ser un corte momentáneo. Tu pregunta no se perdió.'}</p>
            <button type="button" onClick={() => { clearError(); void regenerate(); }} className="min-h-11 rounded-lg bg-error px-3 font-semibold text-white hover:bg-error-texto">
              Intentar de nuevo
            </button>
          </div>
        )}
        <div ref={fin} />
      </div>

      <form onSubmit={alEnviar} className="sticky bottom-0 border-t border-linea bg-papel/95 px-4 pb-4 pt-3 backdrop-blur sm:px-6">
        <label htmlFor="pregunta" className="sr-only">Escribe tu pregunta</label>
        <div className="flex items-end gap-2 rounded-2xl border border-linea-fuerte bg-superficie p-2 shadow-tarjeta focus-within:border-step-700">
          <textarea id="pregunta" ref={campo} value={entrada} onChange={(e) => setEntrada(e.target.value)} onKeyDown={alTeclear} rows={1} maxLength={1500}
            placeholder="Escribe tu pregunta…" className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 outline-none placeholder:text-tinta-suave" />
          <button type="submit" disabled={ocupado || !entrada.trim()}
            className="min-h-11 rounded-xl bg-step-700 px-4 font-semibold text-white hover:bg-step-800 disabled:cursor-not-allowed disabled:bg-linea disabled:text-tinta-suave">
            {ocupado ? 'Enviando…' : 'Enviar'}
          </button>
        </div>
        <p className="mt-1.5 px-1 text-[13px] text-tinta-suave">El asistente puede equivocarse; las cifras oficiales están en Inicio. Datos simulados.</p>
      </form>
    </main>
  );
}
