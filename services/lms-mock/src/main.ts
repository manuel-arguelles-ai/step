import { PrismaClient } from '@prisma/client';
import { createApp } from './app';

async function main() {
  const prisma = new PrismaClient();
  const app = await createApp({ prisma });
  const port = Number(process.env.PORT ?? 3100);
  await app.listen(port, '0.0.0.0');
  console.log(`lms-mock escuchando en el puerto ${port}`);
  // Cierre ordenado: suelto la base antes de salir
  const stop = async () => { await app.close(); await prisma.$disconnect(); process.exit(0); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
