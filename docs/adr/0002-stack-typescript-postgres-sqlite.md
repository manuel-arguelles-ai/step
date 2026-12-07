# 0002 · Stack: TypeScript de punta a punta, Postgres con pgvector y SQLite en el LMS

- **Estado:** aceptada; enmendada por el ADR 0003 (Python se usa solo en el servicio de ingesta documental)
- **Fecha:** 2026-11-27
- **Decide:** Manuel Argüelles
- **Relacionadas:** ADR 0001

## Contexto y problema

El proyecto se construye con un stack moderno de aplicaciones web con IA: TypeScript, React y Next.js, APIs, SQL,
autenticación, pruebas, Git y despliegue; además Docker, SQLite, RAG y plataformas LMS. Hay que elegir
lenguaje y base de datos para cada uno de los dos servicios (ADR 0001) y justificarlo.

Se consideró Python para el LMS simulado y se descartó para mantener una sola cadena de herramientas.

## Factores de decisión

1. Un solo lenguaje y stack coherente en ambos servicios.
2. Recuperación semántica de calidad para el RAG sin añadir un servicio de vectores aparte.
3. Que el LMS simulado se parezca a un sistema externo con su propia base, sin acoplarse a la de la aplicación.
4. Una sola cadena de herramientas de pruebas y tipos para reducir el costo de coordinación.

## Opciones consideradas

- **A. TypeScript en ambos servicios; `step` con Postgres y pgvector; `lms-mock` con SQLite (elegida).**
- **B. Python (FastAPI) para el LMS simulado:** buen stack de agentes, pero se aparta del stack del portal y
  duplica herramientas de prueba y tipado.
- **C. SQLite también en `step`:** más simple, pero sin índice HNSW para vectores, y mezclar datos de la
  aplicación, vectores y registro de decisiones en una base embebida limita la concurrencia y el aislamiento.
- **D. Postgres también en el LMS simulado:** funcionaría, pero no distingue las dos bases y se pierde la
  demostración de que el agente no conoce el motor del LMS.

## Decisión

1. **TypeScript** en ambos servicios. `step`: Next.js (App Router) con React. `lms-mock`: servicio HTTP en
   TypeScript con su propio contrato.
2. **`step` usa Postgres con la extensión pgvector** para datos de la aplicación, vectores del RAG y registro
   de decisiones. Los vectores usan índice HNSW. Los embeddings los genera un modelo multilingüe local.
3. **`lms-mock` usa SQLite** con su propia base, independiente de la de `step`.
4. **Docker Compose** orquesta los servicios y la infraestructura de trazas.

## Consecuencias

**Positivas**
- Mantiene el stack coherente y permite justificar cada elección.
- Un solo almacén para datos, vectores y decisiones en `step` simplifica consultas y consistencia.
- El agente no puede depender del motor del LMS: el contrato HTTP es lo único que ve.

**Negativas y riesgos**
- Dos motores de base de datos que mantener y probar.
- pgvector exige instalar la extensión en el contenedor de Postgres; Prisma no maneja nativamente el tipo
  `vector`, así que esa parte usa consultas SQL explícitas.
- El modelo de embeddings corre fuera de los contenedores y debe poder reemplazarse (variable `EMBEDDINGS_URL`).

**Hipótesis no verificada:** que el LMS real de una institución use un motor distinto del de la aplicación.
Es lo habitual, pero no se ha confirmado con ninguna institución concreta.
