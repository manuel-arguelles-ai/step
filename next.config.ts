import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

/**
 * Cabeceras de seguridad (hallazgo 6 de QA D). La CSP es la que Next admite sin nonces: sus scripts de arranque van en línea, así que
 * script-src lleva 'unsafe-inline'; descarté los nonces porque obligan a un proxy/middleware que renderice cada página en dinámico y el portal
 * es un demo. Lo que sí cierra: nada de recursos de otros orígenes (default-src 'self'), ni objetos, ni <base> ajeno, ni formularios hacia
 * otro sitio (salvo Google, destino del inicio de sesión), ni que otro sitio lo enmarque (frame-ancestors). 'unsafe-eval' solo en desarrollo:
 * lo pide el webpack de `next dev`; el build de producción no lo necesita.
 */
export function cabecerasDeSeguridad(produccion: boolean): { key: string; value: string }[] {
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${produccion ? '' : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // En desarrollo el HMR usa websocket al mismo host.
    `connect-src 'self'${produccion ? '' : ' ws: wss:'}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
  ].join('; ');
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  ];
}

const nextConfig: NextConfig = {
  // D12: la imagen de producción lleva solo lo que la app usa (.next/standalone). La raíz de trazado es esta carpeta, no el package-lock de más arriba.
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('./', import.meta.url)),
  // D02: el agente, las claves y el conector viven solo en el servidor; pg no se empaqueta para el navegador.
  serverExternalPackages: ['pg'],
  // 016: el system prompt se lee del sistema de archivos en tiempo de ejecución (prompts/agente-padres); el trazado no lo ve solo, así que lo incluyo
  // en todas las rutas del servidor para que viaje dentro de .next/standalone.
  outputFileTracingIncludes: { '/**/*': ['./prompts/agente-padres/**/*'] },
  // La raíz es esta carpeta: si hay otro package-lock más arriba, Turbopack la adivina mal.
  turbopack: { root: fileURLToPath(new URL('./', import.meta.url)) },
  // El e2e levanta su propio `next dev` en otro puerto mientras el demo corre en 3000: cada uno con su carpeta de compilación.
  distDir: process.env.STEP_NEXT_DIST_DIR || '.next',
  // `next dev` no escribe su bloque en AGENTS.md: las reglas del repo las escribo yo. Sin el indicador de desarrollo en las capturas.
  // Hallazgo 6 de QA D: ni la versión del framework en cada respuesta, y las cabeceras de seguridad en todas las rutas.
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: cabecerasDeSeguridad(process.env.NODE_ENV === 'production') }],
  agentRules: false,
  devIndicators: false,
};

export default nextConfig;
