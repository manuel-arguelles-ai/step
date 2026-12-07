import type { ReactNode } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', display: 'swap' });

export const metadata = {
  title: { default: 'STEP · Portal de familias', template: '%s · STEP' },
  description: 'Portal de familias con asistente (datos 100 % simulados)',
};

export const viewport = { themeColor: '#1b3a6b', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-PE" className={jakarta.variable}>
      <body className="min-h-dvh bg-papel font-sans text-tinta antialiased">{children}</body>
    </html>
  );
}
