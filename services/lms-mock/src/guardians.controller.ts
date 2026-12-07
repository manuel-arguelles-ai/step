import { Controller, Get, Headers, Inject, Param, Query } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { Guardian, GuardianStudentsResponse, z } from '../../../contracts/lms';
import { AccessService } from './common/access.service';
import { ApiError } from './common/errors';
import { PRISMA } from './common/tokens';
import { out, parseIn } from './common/zod';

@Controller('v1/guardians')
export class GuardiansController {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient, @Inject(AccessService) private readonly access: AccessService) {}

  @Get()
  async byEmail(@Query() q: unknown) {
    const { email } = parseIn(z.object({ email: z.string().email() }).strict(), q);
    const g = await this.prisma.guardian.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!g) throw new ApiError(404, 'apoderado_no_encontrado', 'No existe un apoderado con ese correo');
    return out(Guardian, g);
  }

  @Get(':id/students')
  async students(@Param('id') id: string, @Headers('x-guardian-id') guardianHeader?: string, @Headers('x-role') roleH?: string) {
    // Defensa en profundidad (D38: el aislamiento en la API): si el portal declara quién consulta, solo puede pedir sus propios hijos.
    this.access.checkGuardianHeader(roleH, guardianHeader);
    if (guardianHeader !== undefined && guardianHeader !== id) throw new ApiError(403, 'apoderado_ajeno', 'No puedes consultar a los hijos de otro apoderado');
    const g = await this.prisma.guardian.findUnique({ where: { id }, include: { students: { orderBy: { id: 'asc' } } } });
    if (!g) throw new ApiError(404, 'apoderado_no_encontrado', 'No existe el apoderado');
    return out(GuardianStudentsResponse, { students: g.students });
  }
}
