// D29: trazas OpenTelemetry por HTTP hacia MLflow. Proveedor propio, sin register() global: Next ya instala el suyo y no quiero pelear con él.
import { randomBytes } from 'node:crypto';
import { ROOT_CONTEXT, SpanStatusCode, trace, type Attributes, type Span } from '@opentelemetry/api';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BasicTracerProvider, BatchSpanProcessor, type IdGenerator, type SpanExporter } from '@opentelemetry/sdk-trace-base';
import { publicarTurno, retirarTurno, type OpcionesTurno, type SpanTraza, type Trazador, type TurnoTraza } from '@/modules/agent';
import { redactar, redactarTextoLibre, salDeHash, seudonimo } from './redactar';

const MAX_ATRIBUTO = 1500;
const MAX_JSON = 8000;

/** D28: el trace id OTel ES el trace_id de decision_log (uuid sin guiones): la traza se encuentra por id sin tabla de correspondencia. */
class GeneradorDeIds implements IdGenerator {
  proximo: string | undefined;
  generateTraceId = () => { const t = this.proximo; this.proximo = undefined; return t ?? randomBytes(16).toString('hex'); };
  generateSpanId = () => randomBytes(8).toString('hex');
}

export interface OpcionesTrazador {
  /** Endpoint OTLP completo, por ejemplo http://127.0.0.1:5055/v1/traces. */
  url?: string;
  /** Experimento de MLflow (cabecera x-mlflow-experiment-id). */
  experimentId?: string;
  /** Exportador propio (pruebas). Tiene prioridad sobre url. */
  exportador?: SpanExporter;
  sal?: string;
  servicio?: string;
  /** Tiempo máximo que el turno espera a que se envíen las trazas pendientes (por defecto 1500 ms). */
  esperaVaciadoMs?: number;
}

export interface TrazadorOtel extends Trazador { apagar(): Promise<void> }

export function crearTrazador(op: OpcionesTrazador): TrazadorOtel {
  const sal = op.sal ?? salDeHash();
  const exportador = op.exportador ?? new OTLPTraceExporter({ url: op.url ?? 'http://127.0.0.1:5055/v1/traces', headers: { 'x-mlflow-experiment-id': op.experimentId ?? '0' } });
  const ids = new GeneradorDeIds();
  const provider = new BasicTracerProvider({
    resource: resourceFromAttributes({ 'service.name': op.servicio ?? 'step-agente' }),
    idGenerator: ids,
    spanProcessors: [new BatchSpanProcessor(exportador, { scheduledDelayMillis: 500 })],
  });
  const tracer = provider.getTracer('step.agente');

  return {
    iniciarTurno(o: OpcionesTurno): TurnoTraza {
      // D36: el texto libre (del padre o del modelo) pasa además por la política de nombres; los datos que arma el servidor, solo por la lista.
      const red = (t: string, libre: boolean) => (libre ? redactarTextoLibre(t, o.datosProtegidos) : redactar(t, o.datosProtegidos));
      const proteger = (x: unknown): string => {
        const t = typeof x === 'string' ? x : JSON.stringify(x ?? null);
        return red(t, true).slice(0, MAX_ATRIBUTO);
      };
      // Entradas y salidas de MLflow son JSON. Redacto cada cadena ANTES de serializar: redactar el JSON ya escrito fallaría con «\n» seguido de «Ana»,
      // donde la n del salto de línea pega con el nombre. Si queda demasiado largo lo recorto como texto, porque cortar un JSON lo rompe.
      const json = (x: unknown, libre = true): string => {
        const rojo = JSON.stringify(x ?? null, (_k, v) => (typeof v === 'string' ? red(v, libre) : v));
        return rojo.length <= MAX_JSON ? rojo : JSON.stringify(rojo.slice(0, MAX_JSON));
      };
      const limpiar = (a: Record<string, string | number | boolean> = {}): Attributes =>
        Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === 'string' ? proteger(v) : v]));
      const cerrar = (s: Span, op2: { salida?: unknown; error?: unknown; atributos?: Record<string, string | number | boolean> } = {}, salidaLibre = true) => {
        if (op2.salida !== undefined) s.setAttribute('mlflow.spanOutputs', json(op2.salida, salidaLibre));
        s.setAttributes(limpiar(op2.atributos));
        if (op2.error !== undefined) {
          // Solo el nombre del error y un mensaje redactado: un mensaje crudo podría traer un correo o un nombre.
          s.setAttribute('error.tipo', (op2.error as Error)?.name ?? 'Error');
          s.setStatus({ code: SpanStatusCode.ERROR, message: proteger((op2.error as Error)?.message ?? String(op2.error)).slice(0, 200) });
        } else {
          s.setStatus({ code: SpanStatusCode.OK });
        }
        s.end();
      };

      // El trace id OTel es el trace_id del registro. Lo fijo justo antes de crear la raíz (síncrono: no hay carrera).
      ids.proximo = o.traceId.replaceAll('-', '').toLowerCase();
      const raiz = tracer.startSpan('agent.turn', {
        attributes: {
          'mlflow.spanType': JSON.stringify('AGENT'),
          'mlflow.spanInputs': json({ pregunta: o.pregunta }),
          'session.id': o.conversacionId,
          'user.id': seudonimo(o.apoderadoId, sal),
          'mlflow.traceTag.trace_id': o.traceId,
          'step.trace_id': o.traceId,
          'step.sesion_tipo': o.sesionTipo,
          'step.prompt_version': o.promptVersion,
        },
      }, ROOT_CONTEXT);
      const ctxRaiz = trace.setSpan(ROOT_CONTEXT, raiz);

      const turno: TurnoTraza = {
        span(nombre, tipo, entrada, atributos): SpanTraza {
          const s = tracer.startSpan(nombre, {
            attributes: {
              'mlflow.spanType': JSON.stringify(tipo),
              ...(entrada !== undefined ? { 'mlflow.spanInputs': json(entrada) } : {}),
              ...limpiar(atributos),
            },
          }, ctxRaiz);
          // La salida de una herramienta la arma el servidor con datos de los hijos de la sesión (ya protegidos) y del sílabo.
          return { fin: (x) => cerrar(s, x, tipo !== 'TOOL') };
        },
        fin: (x) => { retirarTurno(o.traceId); cerrar(raiz, x); },
      };
      // D42: publico el turno para que el recuperador cuelgue el span del reranking sin que el bucle tenga que pasárselo.
      publicarTurno(o.traceId, turno);
      return turno;
    },
    // R6: ni un exportador caído ni uno lento rompen o retrasan el turno. Con MLflow apagado, el exportador OTLP reintenta con espera
    // y el padre esperaba unos 7 s (lo medí); ahora espero como mucho esperaVaciadoMs y lo pendiente sigue en segundo plano.
    async vaciar() {
      let reloj: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([provider.forceFlush(), new Promise<void>((ok) => { reloj = setTimeout(ok, op.esperaVaciadoMs ?? 1500); })]);
      } catch { /* el padre no debe enterarse de que MLflow está caído */ } finally { clearTimeout(reloj); }
    },
    async apagar() { try { await provider.shutdown(); } catch { /* idem */ } },
  };
}

/** MLFLOW_TRACKING_URI (y MLFLOW_EXPERIMENT_ID) activan las trazas; sin ellas devuelve undefined y el agente funciona igual. */
export function trazadorDesdeEntorno(env: Record<string, string | undefined> = process.env): TrazadorOtel | undefined {
  if (!env.MLFLOW_TRACKING_URI) return undefined;
  return crearTrazador({ url: `${env.MLFLOW_TRACKING_URI.replace(/\/$/, '')}/v1/traces`, experimentId: env.MLFLOW_EXPERIMENT_ID });
}
