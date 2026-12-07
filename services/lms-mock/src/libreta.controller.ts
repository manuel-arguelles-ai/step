// Spec 015 (libreta): evaluaciones con o sin nota, conducta y comentarios del docente. Misma autorización que el resto (AccessService).
import { Controller, Get, Headers, Inject, Param, Query } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { AssessmentsResponse, Bimester, ConductResponse, TeacherCommentsResponse, z } from '../../../contracts/lms';
import { AccessService } from './common/access.service';
import { PRISMA } from './common/tokens';
import { out, parseIn } from './common/zod';

const Vacia = z.object({}).strict();
const ComentariosQuery = z.object({ bimester: z.string().regex(/^[1-4]$/, 'bimestre esperado: 1 a 4').transform(Number).pipe(Bimester).optional() }).strict();
const ORDEN = ['cur-arit', 'cur-alge', 'cur-geom', 'cur-trig', 'cur-rm', 'cur-rv'];
const r1 = (x: number) => Math.round(x * 10) / 10;
const persona = (t: { id: string; givenName: string; familyName1: string; familyName2: string }) =>
  ({ id: t.id, givenName: t.givenName, familyName1: t.familyName1, familyName2: t.familyName2 });

@Controller('v1/students/:id')
export class LibretaController {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient, @Inject(AccessService) private readonly access: AccessService) {}

  @Get('assessments')
  async assessments(@Param('id') id: string, @Query() query: unknown, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    const s = await this.access.student(id, gh, roleH);
    parseIn(Vacia, query);
    const cursos = (await this.prisma.enrollment.findMany({ where: { studentId: id } })).map((e) => e.courseId);
    const items = await this.prisma.lineItem.findMany({
      where: { courseId: { in: cursos } },
      include: { course: true, topic: true, results: { where: { studentId: id } } },
    });
    items.sort((a, b) => a.date.localeCompare(b.date) || ORDEN.indexOf(a.courseId) - ORDEN.indexOf(b.courseId) || a.id.localeCompare(b.id));
    // Promedio de la sección por curso: solo el agregado (suma y conteo en la base); ninguna nota individual sale de aquí.
    const deSeccion = (await this.prisma.student.findMany({ where: { section: s.section }, select: { id: true } })).map((x) => x.id);
    const sectionAverages = [];
    for (const c of [...cursos].sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b))) {
      const g = await this.prisma.result.aggregate({ where: { studentId: { in: deSeccion }, lineItem: { courseId: c } }, _avg: { score: true } });
      if (g._avg.score !== null) sectionAverages.push({ courseId: c, average: r1(g._avg.score), students: deSeccion.length });
    }
    return out(AssessmentsResponse, {
      studentId: id,
      assessments: items.map((l) => ({
        lineItemId: l.id, courseId: l.courseId, courseName: l.course.name, bimester: l.bimester, topicId: l.topicId, topic: l.topic.title,
        kind: l.kind, title: l.title, date: l.date, score: l.results[0]?.score ?? null,
      })),
      sectionAverages,
    });
  }

  @Get('conduct')
  async conduct(@Param('id') id: string, @Query() query: unknown, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    await this.access.student(id, gh, roleH);
    parseIn(Vacia, query);
    const rows = await this.prisma.conduct.findMany({ where: { studentId: id }, orderBy: { bimester: 'asc' }, include: { tutor: true } });
    return out(ConductResponse, {
      studentId: id,
      conduct: rows.map((c) => ({ bimester: c.bimester, grade: c.grade, comment: c.comment, tutor: persona(c.tutor), date: c.date })),
    });
  }

  @Get('teacher-comments')
  async comments(@Param('id') id: string, @Query() query: unknown, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    await this.access.student(id, gh, roleH);
    const q = parseIn(ComentariosQuery, query);
    const rows = await this.prisma.teacherComment.findMany({
      where: { studentId: id, ...(q.bimester ? { bimester: q.bimester } : {}) },
      include: { course: true, teacher: true },
    });
    rows.sort((a, b) => a.bimester - b.bimester || ORDEN.indexOf(a.courseId) - ORDEN.indexOf(b.courseId));
    return out(TeacherCommentsResponse, {
      studentId: id,
      comments: rows.map((c) => ({ courseId: c.courseId, courseName: c.course.name, bimester: c.bimester, teacher: persona(c.teacher), date: c.date, body: c.body })),
    });
  }
}
