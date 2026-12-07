// D41: 404 sin STEP_TEST_AUTH=1 o en producción; 403 fuera de 127.0.0.1/::1.
import { crearRutaPuerta } from '@/modules/auth';

export const dynamic = 'force-dynamic';

export const GET = (req: Request) => crearRutaPuerta(process.env).GET(req);
