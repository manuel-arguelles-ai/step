'use client';
import { signIn } from 'next-auth/react';
import { useState } from 'react';

type Persona = { clave: string; rol: string; etiqueta: string; descripcion: string };

export function EntrarPrueba({ personas }: { personas: Persona[] }) {
  const [entrando, setEntrando] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function entrar(p: Persona) {
    setEntrando(p.clave); setError('');
    const r = await signIn('prueba', { persona: p.clave, redirect: false });
    if (r?.error) { setError('No se pudo entrar con esa persona. ¿Corriste la provisión de apoderados?'); setEntrando(null); return; }
    window.location.assign(p.rol === 'secretaria' ? '/secretaria' : '/');
  }

  return (
    <div className="grid gap-3">
      <ul className="grid gap-3">
        {personas.map((p) => (
          <li key={p.clave}>
            <button type="button" onClick={() => entrar(p)} disabled={!!entrando} data-persona={p.clave}
              className="flex w-full items-center justify-between gap-3 rounded-tarjeta border border-linea bg-superficie p-4 text-left shadow-tarjeta hover:border-step-700/40 hover:bg-step-50 disabled:opacity-60">
              <span>
                <span className="block font-bold text-step-800">{p.etiqueta}</span>
                <span className="block text-sm text-tinta-suave">{p.descripcion}</span>
              </span>
              <span className="text-sm font-semibold text-step-700">{entrando === p.clave ? 'Entrando…' : 'Entrar'}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-error-texto">{error}</p>}
    </div>
  );
}
