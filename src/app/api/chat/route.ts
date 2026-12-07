import { rutasPortal } from '../rutas';

export const dynamic = 'force-dynamic';
// D32: el chat arma el contexto desde la sesión; el cuerpo solo trae el historial de texto.
export const POST = (req: Request) => rutasPortal().chat(req);
