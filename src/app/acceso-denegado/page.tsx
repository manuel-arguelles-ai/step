import Link from 'next/link';
import { MarcaStep } from '@/components/marca';

export const metadata = { title: 'Acceso no disponible' };

// D07: si el correo de Google no corresponde a un apoderado registrado, no hay sesión. Lo digo con calma y doy el siguiente paso.
export default function AccesoDenegado() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-5 px-6 text-center">
      <MarcaStep className="justify-center" />
      <h1 className="text-2xl font-extrabold text-step-800">No encontramos tu cuenta como apoderado</h1>
      <p className="text-tinta-suave">
        El portal solo se abre con el correo que registraste en secretaría. Si usaste otra cuenta de Google, vuelve a intentarlo con la correcta.
        Si el problema sigue, secretaría puede revisar tu registro.
      </p>
      <Link href="/entrar" className="mx-auto inline-flex min-h-11 items-center rounded-xl bg-step-700 px-5 font-semibold text-white hover:bg-step-800">Volver a intentar</Link>
    </main>
  );
}
