import type { SesionStep } from '@/modules/auth';

declare module 'next-auth' {
  interface Session { step?: SesionStep }
}

declare module 'next-auth/jwt' {
  interface JWT { step?: SesionStep }
}
