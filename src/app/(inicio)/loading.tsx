// Carga del inicio: la misma forma de la libreta (aviso, leyenda y filas por curso) para que la página no salte al llegar los datos.
export default function Cargando() {
  return (
    <main className="mx-auto grid max-w-6xl gap-5 px-4 py-8 sm:px-6" aria-busy="true" aria-live="polite">
      <p className="sr-only">Cargando la libreta de tus hijos…</p>
      <div className="esqueleto h-8 w-56 rounded-lg" />
      <div className="esqueleto h-16 w-full rounded-tarjeta" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className={`grid gap-4 rounded-tarjeta border border-linea bg-superficie p-5 ${i ? 'hidden lg:grid' : ''}`}>
            <div className="flex items-center gap-3"><div className="esqueleto size-11 rounded-full" /><div className="esqueleto h-5 w-48 rounded" /></div>
            <div className="grid grid-cols-2 gap-3"><div className="esqueleto h-20 rounded-xl" /><div className="esqueleto h-20 rounded-xl" /></div>
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <div key={k} className="grid gap-2"><div className="esqueleto h-5 w-40 rounded" /><div className="flex gap-1.5">{[0, 1, 2, 3, 4].map((j) => <div key={j} className="esqueleto size-11 rounded-lg" />)}</div></div>
            ))}
          </div>
        ))}
      </div>
    </main>
  );
}
