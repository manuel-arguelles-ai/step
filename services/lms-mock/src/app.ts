import 'reflect-metadata';
import { INestApplication, Module } from '@nestjs/common';
import { APP_FILTER, NestFactory } from '@nestjs/core';
import type { PrismaClient } from '@prisma/client';
import { AccessService } from './common/access.service';
import { ErrorFilter } from './common/errors';
import { serviceKeyMiddleware } from './common/service-key.middleware';
import { PRISMA, SERVICE_KEY } from './common/tokens';
import { AcademicController } from './academic.controller';
import { GuardiansController } from './guardians.controller';
import { JustificationsController } from './justifications.controller';
import { MessagesController } from './messages.controller';
import { HealthController } from './health.controller';
import { LibretaController } from './libreta.controller';
import { StudentsController } from './students.controller';

export interface AppOptions {
  prisma: PrismaClient;
  serviceKey?: string;
}

export async function createApp(opts: AppOptions): Promise<INestApplication> {
  const serviceKey = opts.serviceKey ?? process.env.LMS_SERVICE_KEY;
  // D38: sin valor por defecto para la clave entre servicios; si falta, prefiero no arrancar a quedar abierto.
  if (!serviceKey) throw new Error('Falta la variable de entorno LMS_SERVICE_KEY');

  @Module({
    controllers: [HealthController, GuardiansController, StudentsController, AcademicController, JustificationsController, MessagesController, LibretaController],
    providers: [
      { provide: PRISMA, useValue: opts.prisma },
      { provide: SERVICE_KEY, useValue: serviceKey },
      AccessService,
      { provide: APP_FILTER, useClass: ErrorFilter },
    ],
  })
  class AppModule {}

  const app = await NestFactory.create(AppModule, { logger: process.env.NODE_ENV === 'test' || process.env.VITEST ? false : ['error', 'warn', 'log'] });
  app.use(serviceKeyMiddleware(serviceKey));
  return app;
}
