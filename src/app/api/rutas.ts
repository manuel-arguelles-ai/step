// Une las rutas del portal con la sesión de Auth.js y los servicios del entorno. Las rutas de app/api/* solo delegan aquí.
import { sesionStep } from '@/auth';
import { crearRutasPortal, serviciosDesdeEntorno } from '@/modules/portal';

export const rutasPortal = () => crearRutasPortal({ ...serviciosDesdeEntorno(), sesion: sesionStep, env: process.env });
