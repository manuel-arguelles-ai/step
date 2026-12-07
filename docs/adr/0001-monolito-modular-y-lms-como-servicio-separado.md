# 0001 · Monolito modular para la solución agéntica y LMS como servicio separado

- **Estado:** aceptada; enmendada por el ADR 0003 (se añade un tercer servicio, el de ingesta documental)
- **Fecha:** 2026-11-27
- **Decide:** Manuel Argüelles
- **Relacionadas:** ADR 0002 (Postgres + pgvector), ADR 0003 (frontera HTTP con el LMS), ADR 0004 (trazabilidad y evaluación) — por redactar

## Contexto y problema

STEP es un portal de padres con un agente que consulta asistencia, notas, sílabo y políticas de una
institución educativa. Los datos académicos viven en un **sistema de gestión de aprendizaje (LMS)**
que, en una institución real, es un producto de terceros con su propia base de datos, su propio
ciclo de despliegue y su propio equipo.

La solución agéntica no debe depender del almacenamiento ni del despliegue del LMS. Si lo hiciera,
cambiar de LMS, o simplemente actualizarlo, rompería al agente, y el agente podría leer datos que
nadie le autorizó.

Hay además una restricción de plazo: el primer corte debe estar funcionando de punta a punta en horas,
no en semanas, con una sola persona.

## Factores de decisión

1. **Aislamiento del LMS:** el agente solo conoce un contrato, no la base de datos ni el esquema.
2. **Realismo de producción:** lo más probable es que en producción sean dos servicios separados.
3. **Simplicidad de la parte agéntica:** router, RAG, agente y trazas deben poder probarse juntos.
4. **Trazabilidad:** cada decisión del agente debe poder reconstruirse (ver ADR 0004).
5. **Costo de coordinación:** no pagar complejidad de microservicios sin necesidad.

## Opciones consideradas

- **A. Todo en un solo proceso y una sola base:** el LMS simulado es un conjunto de tablas más en la
  base de la app. Rápido, pero el agente quedaría acoplado al esquema del LMS y no se demuestra la frontera.
- **B. Monolito modular para la solución agéntica + LMS como servicio separado (elegida):** dos
  unidades desplegables. Dentro de la app, módulos con fronteras explícitas.
- **C. Un microservicio por módulo (agente, router, RAG, trazas):** máxima separación, pero costo de red,
  despliegue y observabilidad sin beneficio hoy; ninguno de esos módulos tiene un ciclo de vida independiente.
- **D. Monorepo con workspaces y paquetes por módulo:** útil cuando hay paquetes con dependencias
  compartidas y comandos propios. Hoy no los hay; añadiría configuración sin beneficio.

## Decisión

Se adopta la **opción B**:

1. **Dos servicios desplegables y separados**, cada uno con su Dockerfile y su base:
   - `step` (la aplicación): portal Next.js y los módulos agente, enrutador de intenciones, RAG,
     conector LMS y trazas. Base: Postgres con pgvector.
   - `lms-mock` (el LMS simulado): expone una API HTTP con alumnos, asistencia, notas y sílabos.
     Base propia, independiente de la de `step`.
2. **La única vía entre ambos es HTTP** a través del módulo `src/modules/lms` (conector). Ningún otro
   módulo conoce la URL ni el esquema del LMS. Cambiar de LMS implica escribir otro adaptador del conector.
3. **Dentro de `step`, monolito modular:** carpetas `src/modules/<modulo>` con una API pública
   (`index.ts`); los demás módulos importan solo por esa API. Sin paquetes npm independientes por ahora.
4. **Se reserva** el paso a workspaces o a un servicio propio para cuando un módulo tenga ciclo de vida o
   escalado independiente; esa decisión tendrá su propio ADR.

## Consecuencias

**Positivas**
- El agente se prueba contra un contrato y no contra un esquema. Se puede sustituir el LMS simulado
  por uno real sin tocar el agente.
- La arquitectura refleja lo que ocurre en producción y se puede explicar sin reescribirla.
- Los módulos agentéricos se prueban juntos y se despliegan juntos: menos piezas móviles.

**Negativas y riesgos**
- Hay que mantener un contrato HTTP versionado entre servicios y un `compose.yaml` con más piezas.
- Una llamada de red más por consulta: latencia y fallos parciales que el conector debe manejar
  (tiempos de espera, reintentos acotados, error explícito al usuario).
- Si las fronteras entre módulos no se vigilan, el monolito modular degenera en un monolito común.
  Mitigación: regla en `AGENTS.md` y verificación en CI.

**Hipótesis no verificada:** que el LMS real de una institución se comporte como un servicio externo con
API propia. Es lo más probable en la práctica, pero no se ha confirmado con ninguna institución concreta.

## Referencias
- Convención de estructura de proyecto Next.js (App Router): documentación oficial de Next.js.
- Formato de este documento: MADR 4.0.
