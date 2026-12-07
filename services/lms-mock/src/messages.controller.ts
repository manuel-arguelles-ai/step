import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Post } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { CreateMessageBody, Message, MessageListResponse } from '../../../contracts/lms';
import { AccessService } from './common/access.service';
import { ApiError } from './common/errors';
import { PRISMA } from './common/tokens';
import { out, parseIn } from './common/zod';

@Controller('v1/students/:id/messages')
export class MessagesController {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient, @Inject(AccessService) private readonly access: AccessService) {}

  @Post()
  @HttpCode(201)
  async create(@Param('id') id: string, @Body() body: unknown, @Headers('x-role') roleH?: string, @Headers('x-guardian-id') gh?: string) {
    // D33: el mensaje al hijo lo decide el padre; ni secretaría ni docentes escriben aquí.
    this.access.requireRole(roleH, ['apoderado']);
    const s = await this.access.student(id, gh, roleH);
    const b = parseIn(CreateMessageBody, body);
    const m = await this.prisma.message.create({
      data: { id: `msg-${randomUUID().slice(0, 8)}`, studentId: id, guardianId: s.guardianId, body: b.body, visibility: b.visibility, status: 'enviado', createdAt: new Date().toISOString() },
    });
    return out(Message, m);
  }

  @Get()
  async list(@Param('id') id: string, @Headers('x-role') roleH?: string, @Headers('x-guardian-id') gh?: string, @Headers('x-teacher-id') teacherH?: string) {
    const role = this.access.requireRole(roleH, ['apoderado', 'docente']); // secretaría no lee: son mensajes entre la familia y el hijo
    await this.access.student(id, gh, roleH);
    let where: { studentId: string; visibility?: string } = { studentId: id };
    if (role === 'docente') {
      // D33: el docente solo ve lo que el padre marcó hijo_y_docentes, y solo de alumnos a los que dicta algún curso.
      // El filtro va en la consulta, no después, para que un mensaje privado nunca salga de la base hacia un docente.
      const dicta = teacherH ? await this.prisma.enrollment.count({ where: { studentId: id, course: { teacherId: teacherH } } }) : 0;
      if (!dicta) throw new ApiError(403, 'docente_sin_acceso', 'El docente no dicta cursos a este alumno');
      where = { studentId: id, visibility: 'hijo_y_docentes' };
    }
    const rows = await this.prisma.message.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    return out(MessageListResponse, { messages: rows });
  }
}
