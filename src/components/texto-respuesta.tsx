// Markdown mínimo para las respuestas del asistente: párrafos, listas, títulos, tablas y **negritas**. Construyo nodos de React (nada de
// HTML crudo): el texto del modelo nunca se inyecta como HTML.
import { Fragment, type ReactNode } from 'react';
import { bloquesMarkdown } from './markdown';

function enLinea(t: string): ReactNode[] {
  return t.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? <strong key={i} className="font-semibold text-step-800">{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>);
}

export function TextoRespuesta({ texto }: { texto: string }) {
  const bloques = bloquesMarkdown(texto).map((b, k): ReactNode => {
    switch (b.tipo) {
      case 'lista': {
        const Etiqueta = b.ordenada ? 'ol' : 'ul';
        return (
          <Etiqueta key={k} className={`my-1.5 grid gap-1 pl-5 ${b.ordenada ? 'list-decimal' : 'list-disc'} marker:text-oro-500`}>
            {b.items.map((it, i) => <li key={i}>{enLinea(it)}</li>)}
          </Etiqueta>
        );
      }
      case 'tabla':
        // En 390 px una tabla ancha se desplaza dentro de la burbuja, no empuja la página.
        return (
          <div key={k} className="my-2 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-linea">
                  {b.cabecera.map((c, i) => <th key={i} scope="col" className="px-2 py-1.5 font-semibold text-step-800">{enLinea(c)}</th>)}
                </tr>
              </thead>
              <tbody>
                {b.filas.map((f, i) => (
                  <tr key={i} className="border-b border-linea/60 last:border-0">
                    {f.map((c, j) => <td key={j} className="px-2 py-1.5 align-top">{enLinea(c)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'titulo':
        return <p key={k} className="mt-2 font-bold text-step-800">{enLinea(b.texto)}</p>;
      default:
        return <p key={k} className="my-1">{enLinea(b.texto)}</p>;
    }
  });
  return <div className="leading-relaxed">{bloques}</div>;
}
