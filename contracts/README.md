# contracts

Esquemas Zod: fuente única de los contratos HTTP entre servicios y de las herramientas del agente. De aquí se exporta
JSON Schema para definir las herramientas del modelo y el contrato del LMS.

## Archivos
- `lms.ts`: contrato del LMS simulado (entidades, entradas y respuestas de `/v1`). Dependencia: `zod` (ver `package.json`).
  El servicio `services/lms-mock` lo importa por ruta relativa y valida con él entradas y salidas.
