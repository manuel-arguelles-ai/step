import { rutasPortal } from '../rutas';

export const dynamic = 'force-dynamic';
// D33: el padre envía el texto exacto que dejó y la visibilidad que eligió.
export const POST = (req: Request) => rutasPortal().enviarMensaje(req);
