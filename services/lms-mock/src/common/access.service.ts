import { Inject, Injectable } from '@nestjs/common';
import type { PrismaClient, Student } from '@prisma/client';
import { Role } from '../../../../contracts/lms';
import { ApiError } from './errors';
import { PRISMA } from './tokens';

@Injectable()
export class AccessService {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient) {}

  // D19/D31: el rol simulado llega por x-role; sin rol válido no hay permiso (403, no 401: la clave de servicio sí era válida).
  role(header: string | undefined): Role | undefined {
    const r = Role.safeParse(header);
    return r.success ? r.data : undefined;
  }

  requireRole(header: string | undefined, allowed: Role[]): Role {
    const r = this.role(header);
    if (!r || !allowed.includes(r)) throw new ApiError(403, 'rol_no_permitido', `Se requiere uno de estos roles: ${allowed.join(', ')}`);
    return r;
  }

  // D38: aquí el aislamiento lo doy yo en la API (SQLite no tiene RLS). La cabecera vacía cuenta como presente e inválida
  // (antes '' se trataba como ausente y dejaba pasar), y quien declara el rol apoderado debe declarar quién es:
  // sin x-guardian-id no puedo comprobar nada y no escribo ni leo en su nombre.
  checkGuardianHeader(roleHeader: string | undefined, guardianHeader: string | undefined): void {
    if (guardianHeader !== undefined && guardianHeader.trim() === '') throw new ApiError(400, 'guardian_id_invalido', 'x-guardian-id no puede ir vacío');
    if (roleHeader === 'apoderado' && guardianHeader === undefined) throw new ApiError(400, 'guardian_id_requerido', 'Con el rol apoderado, x-guardian-id es obligatorio');
  }

  // Defensa en profundidad: el LMS no decide quién puede ver a quién (lo decide el portal con RLS),
  // pero si me llega x-guardian-id y el alumno no es su hijo, respondo 403.
  async student(id: string, guardianHeader?: string, roleHeader?: string): Promise<Student> {
    this.checkGuardianHeader(roleHeader, guardianHeader);
    const s = await this.prisma.student.findUnique({ where: { id } });
    // No devuelvo el id recibido: no reflejo en la respuesta lo que mandó el cliente.
    if (!s) throw new ApiError(404, 'alumno_no_encontrado', 'No existe el alumno');
    if (guardianHeader !== undefined && s.guardianId !== guardianHeader) throw new ApiError(403, 'alumno_ajeno', 'El alumno no es hijo de ese apoderado');
    return s;
  }
}
