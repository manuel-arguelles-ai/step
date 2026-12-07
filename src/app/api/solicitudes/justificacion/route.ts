import { rutasPortal } from '../../rutas';

export const dynamic = 'force-dynamic';
// D31: la justificación nace del clic del padre en la tarjeta del chat (confirmado: true + clave de idempotencia).
export const POST = (req: Request) => rutasPortal().confirmarJustificacion(req);
