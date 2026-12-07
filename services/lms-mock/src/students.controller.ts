import { Controller, Get, Headers, Inject, Param } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { Student, StudentCoursesResponse } from '../../../contracts/lms';
import { AccessService } from './common/access.service';
import { PRISMA } from './common/tokens';
import { out } from './common/zod';

@Controller('v1/students')
export class StudentsController {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient, @Inject(AccessService) private readonly access: AccessService) {}

  @Get(':id')
  async one(@Param('id') id: string, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    return out(Student, await this.access.student(id, gh, roleH));
  }

  @Get(':id/courses')
  async courses(@Param('id') id: string, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    await this.access.student(id, gh, roleH);
    const enr = await this.prisma.enrollment.findMany({
      where: { studentId: id },
      orderBy: { courseId: 'asc' },
      include: { course: { include: { teacher: true, topics: { orderBy: { position: 'asc' } } } } },
    });
    // Respeto el orden del plan de estudios (el de creación), no el alfabético.
    const orden = ['cur-arit', 'cur-alge', 'cur-geom', 'cur-trig', 'cur-rm', 'cur-rv'];
    enr.sort((a, b) => orden.indexOf(a.courseId) - orden.indexOf(b.courseId));
    return out(StudentCoursesResponse, {
      courses: enr.map((e) => ({ id: e.course.id, name: e.course.name, teacher: e.course.teacher, enrollment: { section: e.section }, syllabus: e.course.topics })),
    });
  }
}
