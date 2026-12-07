import { Controller, Get, Headers, Inject, Param, Query } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { AttendanceResponse, Bimester, GradesResponse, IsoDate, z } from '../../../contracts/lms';
import { AccessService } from './common/access.service';
import { ApiError } from './common/errors';
import { average, summarize } from './common/stats';
import { PRISMA } from './common/tokens';
import { out, parseIn } from './common/zod';

const AttendanceQuery = z.object({ from: IsoDate.optional(), to: IsoDate.optional() }).strict().refine((q) => !q.from || !q.to || q.from <= q.to, 'from no puede ser posterior a to');
const GradesQuery = z.object({ courseId: z.string().optional(), bimester: z.string().regex(/^[1-4]$/, 'bimestre esperado: 1 a 4').transform(Number).pipe(Bimester).optional() }).strict();

@Controller('v1/students/:id')
export class AcademicController {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient, @Inject(AccessService) private readonly access: AccessService) {}

  @Get('attendance')
  async attendance(@Param('id') id: string, @Query() query: unknown, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    await this.access.student(id, gh, roleH);
    const q = parseIn(AttendanceQuery, query);
    const rows = await this.prisma.attendance.findMany({
      where: { studentId: id, date: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } },
      orderBy: { date: 'asc' },
    });
    const records = rows.map((r) => ({ date: r.date, status: r.status }));
    return out(AttendanceResponse, { studentId: id, from: q.from ?? null, to: q.to ?? null, records, summary: summarize(records.map((r) => r.status) as never) });
  }

  @Get('grades')
  async grades(@Param('id') id: string, @Query() query: unknown, @Headers('x-guardian-id') gh?: string, @Headers('x-role') roleH?: string) {
    await this.access.student(id, gh, roleH);
    const q = parseIn(GradesQuery, query);
    if (q.courseId && !(await this.prisma.course.findUnique({ where: { id: q.courseId } }))) throw new ApiError(404, 'curso_no_encontrado', 'No existe el curso');
    const rows = await this.prisma.result.findMany({
      where: { studentId: id, lineItem: { ...(q.courseId ? { courseId: q.courseId } : {}), ...(q.bimester ? { bimester: q.bimester } : {}) } },
      include: { lineItem: { include: { course: true, topic: true } } },
    });
    const orden = (courseId: string) => ['cur-arit', 'cur-alge', 'cur-geom', 'cur-trig', 'cur-rm', 'cur-rv'].indexOf(courseId);
    rows.sort((a, b) => orden(a.lineItem.courseId) - orden(b.lineItem.courseId) || a.lineItem.bimester - b.lineItem.bimester || a.lineItem.date.localeCompare(b.lineItem.date) || a.lineItem.id.localeCompare(b.lineItem.id));
    const results = rows.map((r) => ({
      lineItemId: r.lineItemId, courseId: r.lineItem.courseId, courseName: r.lineItem.course.name, bimester: r.lineItem.bimester,
      topicId: r.lineItem.topicId, topic: r.lineItem.topic.title, kind: r.lineItem.kind, title: r.lineItem.title, date: r.lineItem.date, score: r.score,
    }));

    // Agrupo conservando el orden ya establecido (curso, bimestre, tema).
    const group = <K extends string, T>(key: (r: (typeof results)[number]) => K, build: (k: K, rs: typeof results) => T) => {
      const m = new Map<K, typeof results>();
      for (const r of results) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
      return [...m.entries()].map(([k, rs]) => build(k, rs));
    };
    const avg = (rs: typeof results) => ({ average: average(rs.map((x) => x.score)) as number, count: rs.length });
    const byTopic = group((r) => r.topicId, (_k, rs) => ({ courseId: rs[0].courseId, topicId: rs[0].topicId, topic: rs[0].topic, ...avg(rs) }));
    byTopic.sort((a, b) => orden(a.courseId) - orden(b.courseId) || a.topicId.localeCompare(b.topicId));
    return out(GradesResponse, {
      studentId: id, courseId: q.courseId ?? null, bimester: q.bimester ?? null, results,
      averages: {
        general: average(results.map((r) => r.score)),
        byCourseBimester: group((r) => `${r.courseId}|${r.bimester}`, (_k, rs) => ({ courseId: rs[0].courseId, courseName: rs[0].courseName, bimester: rs[0].bimester, ...avg(rs) })),
        byCourse: group((r) => r.courseId, (_k, rs) => ({ courseId: rs[0].courseId, courseName: rs[0].courseName, ...avg(rs) })),
        byTopic,
      },
    });
  }
}
