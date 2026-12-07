import { rutasPortal } from '../../rutas';

export const dynamic = 'force-dynamic';
export const GET = (req: Request) => rutasPortal().pendientesSecretaria(req);
