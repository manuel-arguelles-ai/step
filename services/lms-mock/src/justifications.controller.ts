import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Patch, Post } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AbsenceJustification, CreateJustificationBody, DecideJustificationBody, JustificationListResponse } from '../../../contracts/lms';
import { AccessService } from './common/access.service';
import { ApiError } from './common/errors';
import { PRISMA } from './common/tokens';
import { out, parseIn } from './common/zod';

const view = (j: { id: string; studentId: string; date: string; reason: string; status: string; requestedBy: string; createdAt: string; decidedAt: string | null; decisionComment: string | null }) => j;

@Controller('v1')
export class JustificationsController {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient, @Inject(AccessService) private readonly access: AccessService) {}

  @Post('students/:id/absence-justifications')
  @HttpCode(201)
  async create(@Param('id') id: string, @Body() body: unknown, @Headers('x-role') roleH?: string, @Headers('x-guardian-id') gh?: string) {
    const role = this.access.requireRole(roleH, ['apoderado', 'secretaria']); // el docente no solicita justificaciones
    await this.access.student(id, gh, roleH);
    const b = parseIn(CreateJustificationBody, body);

    const dia = await this.prisma.attendance.findUnique({ where: { studentId_date: { studentId: id, date: b.date } } });
    if (!dia || dia.status === 'presente' || dia.status === 'tardanza') throw new ApiError(422, 'no_hay_falta', 'Ese día no figura como falta del alumno');
    if (dia.status === 'falta_justificada') throw new ApiError(409, 'ya_justificada', 'Esa falta ya está justificada');
    const abierta = await this.prisma.absenceJustification.findFirst({ where: { studentId: id, date: b.date, status: { in: ['pendiente', 'aprobada'] } } });
    if (abierta) throw new ApiError(409, 'solicitud_existente', 'Ya hay una solicitud pendiente o aprobada para ese día');

    // D31: la justificación nace pendiente porque la decisión es de secretaría, no del agente ni de quien la pide.
    // La asistencia no se toca aquí: sigue en falta hasta que secretaría apruebe.
    const j = await this.prisma.absenceJustification.create({
      data: { id: `jus-${randomUUID().slice(0, 8)}`, studentId: id, date: b.date, reason: b.reason, status: 'pendiente', requestedBy: role, createdAt: new Date().toISOString() },
    });
    return out(AbsenceJustification, view(j));
  }

  @Get('students/:id/absence-justifications')
  async list(@Param('id') id: string, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    await this.access.student(id, gh, roleH);
    const rows = await this.prisma.absenceJustification.findMany({ where: { studentId: id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    return out(JustificationListResponse, { justifications: rows.map(view) });
  }

  @Patch('absence-justifications/:id')
  async decide(@Param('id') id: string, @Body() body: unknown, @Headers('x-role') roleH?: string) {
    // D19: solo secretaría aprueba o rechaza; es el paso con persona en el circuito (human in the loop).
    this.access.requireRole(roleH, ['secretaria']);
    const b = parseIn(DecideJustificationBody, body);
    const actual = await this.prisma.absenceJustification.findUnique({ where: { id } });
    if (!actual) throw new ApiError(404, 'justificacion_no_encontrada', 'No existe la justificación');

    const updated = await this.prisma.$transaction(async (tx) => {
      // Compare-and-set: solo cambia si sigue pendiente, para que dos decisiones simultáneas no se pisen.
      const r = await tx.absenceJustification.updateMany({
        where: { id, status: 'pendiente' },
        data: { status: b.status, decisionComment: b.comment, decidedAt: new Date().toISOString() },
      });
      if (r.count === 0) throw new ApiError(409, 'ya_resuelta', 'La solicitud ya fue resuelta');
      if (b.status === 'aprobada') await tx.attendance.update({ where: { studentId_date: { studentId: actual.studentId, date: actual.date } }, data: { status: 'falta_justificada' } });
      return tx.absenceJustification.findUniqueOrThrow({ where: { id } });
    });
    return out(AbsenceJustification, view(updated));
  }
}
