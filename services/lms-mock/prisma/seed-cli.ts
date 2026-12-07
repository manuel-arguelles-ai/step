import { PrismaClient } from '@prisma/client';
import { digestDb, seed } from './seed';

// Uso: DATABASE_URL=file:./dev.db npm run seed
async function main() {
  const prisma = new PrismaClient();
  try {
    await seed(prisma);
    console.log(`semilla lista · students=${await prisma.student.count()} guardians=${await prisma.guardian.count()} attendance=${await prisma.attendance.count()} results=${await prisma.result.count()}`);
    console.log(`digest ${await digestDb(prisma)}`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
