// D16: los esquemas Zod de este archivo son la fuente única del contrato del LMS.
// El servicio valida con ellos lo que entra y lo que sale, y de aquí se puede exportar JSON Schema para las herramientas del agente.
import { z } from 'zod';

export { z };

// Fechas como texto ISO de día: sin hora, sin zona horaria.
// Además del formato exijo que el día exista en el calendario (2026-02-30 no pasa; 2028-02-29 sí).
export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha esperada: YYYY-MM-DD')
  .refine((s) => {
    const [y, m, d] = s.split('-').map(Number);
    const f = new Date(Date.UTC(y, m - 1, d));
    return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
  }, 'fecha inexistente en el calendario');

export const Role = z.enum(['apoderado', 'docente', 'secretaria']);
export type Role = z.infer<typeof Role>;

export const Section = z.enum(['A', 'B']);
export const Bimester = z.number().int().min(1).max(4);

export const AttendanceStatus = z.enum(['presente', 'tardanza', 'falta', 'falta_justificada']);
export type AttendanceStatus = z.infer<typeof AttendanceStatus>;

// D31: toda escritura es una solicitud con estado; el LMS no decide por nadie.
export const JustificationStatus = z.enum(['pendiente', 'aprobada', 'rechazada']);
export type JustificationStatus = z.infer<typeof JustificationStatus>;

// D33: el padre decide quién ve el mensaje; por defecto solo el hijo.
export const MessageVisibility = z.enum(['solo_hijo', 'hijo_y_docentes']);
export type MessageVisibility = z.infer<typeof MessageVisibility>;

export const ErrorBody = z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
});

// ---- Entidades (nombres alineados a OneRoster donde coinciden: givenName, familyName, email) ----
export const Person = z.object({
  id: z.string(),
  givenName: z.string(),
  familyName1: z.string(),
  familyName2: z.string(),
});

export const Guardian = Person.extend({
  slug: z.string(),
  email: z.string().email(),
  relationship: z.enum(['padre', 'madre']),
});
export type Guardian = z.infer<typeof Guardian>;

export const Student = Person.extend({
  slug: z.string(),
  sex: z.enum(['M', 'F']),
  birthDate: IsoDate,
  /** Grado escolar en palabras («3.º de secundaria», «Egresado de secundaria»); coherente con birthDate. Opcional: un LMS anterior no lo manda. */
  grade: z.string().min(1).optional(),
  section: Section,
  guardianId: z.string(),
});
export type Student = z.infer<typeof Student>;

export const Teacher = Person;

export const Course = z.object({ id: z.string(), name: z.string(), teacherId: z.string() });

export const Topic = z.object({
  id: z.string(),
  courseId: z.string(),
  position: z.number().int().min(1),
  title: z.string(),
  bimester: Bimester,
});

export const Enrollment = z.object({ studentId: z.string(), courseId: z.string(), section: Section });

export const LineItem = z.object({
  id: z.string(),
  courseId: z.string(),
  topicId: z.string(),
  bimester: Bimester,
  kind: z.enum(['practica', 'examen']),
  title: z.string(),
  date: IsoDate,
});

export const ScoreResult = z.object({
  lineItemId: z.string(),
  studentId: z.string(),
  score: z.number().int().min(0).max(20), // escala vigesimal
});

export const AttendanceRecord = z.object({ studentId: z.string(), date: IsoDate, status: AttendanceStatus });

export const AbsenceJustification = z.object({
  id: z.string(),
  studentId: z.string(),
  date: IsoDate,
  reason: z.string(),
  status: JustificationStatus,
  requestedBy: Role,
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  decisionComment: z.string().nullable(),
});
export type AbsenceJustification = z.infer<typeof AbsenceJustification>;

// Archivo local opcional con cuentas de prueba: lista de { guardianSlug, email }.
// `persona` es opcional y vive solo en ese archivo local: permite que quien hace la demo se vea con su nombre y el de sus hijos
// sin que esos nombres entren al repositorio (D36: lo versionado es 100 % simulado).
export const PersonaLocal = z.object({
  nombres: z.string().min(1).optional(),
  apellido1: z.string().min(1).optional(),
  apellido2: z.string().min(1).optional(),
  hijos: z.array(z.object({ nombres: z.string().min(1), sexo: z.enum(['M', 'F']), apellido1: z.string().min(1).optional(), apellido2: z.string().min(1).optional(),
    /** Grado real del hijo («3.º de secundaria»); si falta, se deduce de `nacimiento` (o de la fecha simulada). */
    grado: z.string().min(1).optional(),
    /** Fecha de nacimiento real AAAA-MM-DD; reemplaza la simulada. */
    nacimiento: IsoDate.optional() })).optional(),
  subirPromedio: z.number().min(0).max(5).optional(),
});
export const CuentasPrueba = z.array(z.object({ guardianSlug: z.string(), email: z.string().email(), persona: PersonaLocal.optional() }));
export type CuentasPrueba = z.infer<typeof CuentasPrueba>;

// ---- Respuestas de la API (bloque 002) ----
export const GuardianStudentsResponse = z.object({ students: z.array(Student) });

export const StudentCoursesResponse = z.object({
  courses: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      teacher: Teacher,
      enrollment: z.object({ section: Section }),
      syllabus: z.array(Topic),
    }),
  ),
});
export type StudentCoursesResponse = z.infer<typeof StudentCoursesResponse>;

// ---- Asistencia y notas (bloque 003) ----
export const AttendanceSummary = z.object({
  total: z.number().int(),
  presente: z.number().int(),
  tardanza: z.number().int(),
  falta: z.number().int(),
  falta_justificada: z.number().int(),
  inasistencias: z.number().int(), // falta + falta_justificada
  porcentajeAsistencia: z.number(), // (presente + tardanza) / total, un decimal
});

export const AttendanceResponse = z.object({
  studentId: z.string(),
  from: IsoDate.nullable(),
  to: IsoDate.nullable(),
  records: z.array(z.object({ date: IsoDate, status: AttendanceStatus })),
  summary: AttendanceSummary,
});
export type AttendanceResponse = z.infer<typeof AttendanceResponse>;

export const GradeEntry = z.object({
  lineItemId: z.string(),
  courseId: z.string(),
  courseName: z.string(),
  bimester: Bimester,
  topicId: z.string(),
  topic: z.string(),
  kind: z.enum(['practica', 'examen']),
  title: z.string(),
  date: IsoDate,
  score: z.number().int().min(0).max(20),
});

const Avg = z.object({ average: z.number(), count: z.number().int() });

// Regla del proyecto (AGENTS.md): los promedios los calcula el servidor (determinista); el modelo explica, no calcula.
export const GradesResponse = z.object({
  studentId: z.string(),
  courseId: z.string().nullable(),
  bimester: Bimester.nullable(),
  results: z.array(GradeEntry),
  averages: z.object({
    general: z.number().nullable(),
    byCourseBimester: z.array(Avg.extend({ courseId: z.string(), courseName: z.string(), bimester: Bimester })),
    byCourse: z.array(Avg.extend({ courseId: z.string(), courseName: z.string() })),
    byTopic: z.array(Avg.extend({ courseId: z.string(), topicId: z.string(), topic: z.string() })),
  }),
});
export type GradesResponse = z.infer<typeof GradesResponse>;

// ---- Justificaciones (bloque 004) ----
// D31: el cuerpo es estricto; el estado lo pone el servicio (pendiente), nunca el cliente.
export const CreateJustificationBody = z.object({ date: IsoDate, reason: z.string().trim().min(3).max(500) }).strict();
// D19: solo secretaría decide, y debe dejar un comentario.
export const DecideJustificationBody = z
  .object({ status: z.enum(['aprobada', 'rechazada']), comment: z.string().trim().min(3).max(500) })
  .strict();
export const JustificationListResponse = z.object({ justifications: z.array(AbsenceJustification) });

// ---- Mensajes al hijo (bloque 005) ----
// D33: el padre decide la visibilidad; si no dice nada, solo el hijo lo ve.
export const CreateMessageBody = z
  .object({ body: z.string().trim().min(1).max(1000), visibility: MessageVisibility.default('solo_hijo') })
  .strict();
export const Message = z.object({
  id: z.string(),
  studentId: z.string(),
  guardianId: z.string(),
  body: z.string(),
  visibility: MessageVisibility,
  status: z.literal('enviado'),
  createdAt: z.string(),
});
export type Message = z.infer<typeof Message>;
export const MessageListResponse = z.object({ messages: z.array(Message) });

// ---- Libreta (spec 015) ----
// Todas las evaluaciones de los cursos del alumno; `score` es null si no la rindió (faltó ese día). El promedio de su sección
// por curso es un agregado: no expone notas de otros alumnos.
export const Assessment = GradeEntry.extend({ score: z.number().int().min(0).max(20).nullable() });
export type Assessment = z.infer<typeof Assessment>;
export const AssessmentsResponse = z.object({
  studentId: z.string(),
  assessments: z.array(Assessment),
  sectionAverages: z.array(z.object({ courseId: z.string(), average: z.number(), students: z.number().int() })),
});
export type AssessmentsResponse = z.infer<typeof AssessmentsResponse>;

// Escala de MINEDU para la conducta: AD logro destacado, A logro esperado, B en proceso, C en inicio.
export const ConductGrade = z.enum(['AD', 'A', 'B', 'C']);
export type ConductGrade = z.infer<typeof ConductGrade>;
export const ConductResponse = z.object({
  studentId: z.string(),
  conduct: z.array(z.object({ bimester: Bimester, grade: ConductGrade, comment: z.string(), tutor: Teacher, date: IsoDate })),
});
export type ConductResponse = z.infer<typeof ConductResponse>;

export const TeacherComment = z.object({
  courseId: z.string(),
  courseName: z.string(),
  bimester: Bimester,
  teacher: Teacher,
  date: IsoDate,
  body: z.string(),
});
export const TeacherCommentsResponse = z.object({ studentId: z.string(), comments: z.array(TeacherComment) });
export type TeacherCommentsResponse = z.infer<typeof TeacherCommentsResponse>;
