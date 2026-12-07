# Plan 002
- `src/app.ts`: `createApp({ prisma, serviceKey })`; lo usan `main.ts` y las pruebas.
- Middleware `serviceKeyMiddleware` con comparación de tiempo constante (así el 401 llega antes que el 404); solo `/v1/health` queda libre.
- `AccessService.assertGuardian(studentId, header)` centraliza el 403 de `x-guardian-id`.
- Controladores: `HealthController`, `GuardiansController`, `StudentsController`; filtro global de errores con la forma del contrato.
- Salidas validadas con `out(Schema, data)`.
- Pruebas: `test/api-base.spec.ts` con base temporal sembrada y supertest.
