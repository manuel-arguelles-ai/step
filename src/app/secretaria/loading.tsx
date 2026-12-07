// Carga del panel de secretaría: esqueleto con la forma de la lista para que la página no quede en blanco mientras llegan los datos.
export default function Cargando() {
  return (
    <main className="mx-auto grid max-w-6xl gap-4 px-4 py-8 sm:px-6" aria-busy="true" aria-live="polite">
      <p className="sr-only">Cargando las justificaciones por revisar…</p>
      <div className="esqueleto h-8 w-56 rounded-lg" />
      {[0, 1].map((i) => (
        <div key={i} className="esqueleto h-28 rounded-tarjeta" />
      ))}
    </main>
  );
}
