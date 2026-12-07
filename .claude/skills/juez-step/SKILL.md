---
name: juez-step
description: Genera jueces que simulan a los actores de STEP (padres y madres con perfiles distintos, secretaría, revisor técnico) con su rol, su brief y su rúbrica, los corre por separado y sintetiza un veredicto único con bloqueantes ordenados, documentado en docs/reviews/. Usar antes de construir o después de rediseñar algo que verá una familia o secretaría, al preparar una revisión técnica, o cuando tiente aprobar un cambio con una sola opinión.
---

# juez-step — actores simulados con rol y rúbrica, por separado y luego juntos

Una sola revisión cubre algunas dimensiones por suerte. Aquí cada actor intenta **tumbar** la propuesta desde su asiento, sin ver lo
que dijeron los demás; después se reconcilia en una síntesis con decisión. Los jueces revisan diseño y experiencia; la evaluación del
producto vive en `evals/` y no se mezcla (AGENTS.md, punto 4).

## 1. Elegir el elenco (mínimo tres, siempre uno que no sea padre)
| Actor | Asiento | Ataca la propuesta en |
|---|---|---|
| Padre con dos hijos, poco tecnológico, desde el celular | «¿entiendo en 5 segundos cómo van mis hijos?» | jerarquía, vocabulario, qué busca primero, qué le asusta tocar |
| Madre con prisa, una hija, entra entre turnos de trabajo | «¿resuelvo lo mío en un minuto?» | pasos de más, justificar una falta, retomar después |
| Apoderado que no usa Google o comparte el celular | «¿puedo entrar y confío en lo que veo?» | acceso, privacidad, lo que ve otro en su pantalla |
| Secretaría de la academia | «¿decido rápido y sin errores?» | cola de pendientes, datos para decidir, deshacer, volumen |
| Revisor técnico | «¿esto resiste producción y se puede defender técnicamente?» | decisiones D01-D41 coherentes, seguridad, trazabilidad, pruebas, costo |

Los perfiles son personas simuladas (D34, D36): sin nombres reales ni datos de menores reales.

## 2. Escribir el brief de cada juez
Un archivo por actor en `docs/encargos/juez-<actor>-<tema>.md`, con el patrón de `docs/encargos/jueces-padres-inicio.md`:
- **Quién eres** (perfil concreto), **qué no eres** (no diseñador ni programador, salvo el revisor técnico) y «no modifiques archivos».
- **Qué mirar:** capturas reales a 390 y 1440 px (`docs/revisiones-diseno/…` o `docs/evidencia/capturas/`) con ruta relativa al repo, y
  como mucho dos archivos de código si el actor es técnico.
- **La propuesta** que se evalúa, descrita sin defenderla.
- **Preguntas cerradas** que obligan a mirar lo que importa (primera impresión en 5 s, qué falta o sobra, cómo lo haría en el celular).
- **Rúbrica 1 a 5 por criterio** y un **veredicto**: puntaje y las 5 mejoras en orden. Límite de palabras (500).
No incluyas tu hipótesis ni lo que «esperas» que digan: un juez con la respuesta en el brief la confirma.

## 3. Correr
Cada juez en una sesión aparte, en paralelo y de solo lectura, sin acceso a los veredictos de los otros. Guarda la respuesta íntegra.
Si un juez no miró las capturas (no cita nada concreto de ellas), se repite; no se rellena.

## 4. Síntesis (documento en `docs/reviews/AAAA-MM-DD-juez-<n>.md`)
```markdown
# Revisión · juez <n> · <tema> · <fecha>, ~HH:MM (Lima)
- **Rol:** … · **Rúbrica:** … · **Brief entregado (resumen):** …
- **Veredicto:** APROBADO / APROBADO CON CAMBIOS / NO APROBADO · <promedio>/5 (criterio a criterio)

## Por actor
### <actor> — 🔴 bloqueante / 🟡 arreglar pronto / 🟢 nota, cada hallazgo con su porqué
## Síntesis
- **Decisión:** sigue / sigue con cambios / no sigue
- **Bloqueantes ordenados** (de cualquier actor): 1. … 2. …
- **Contradicciones entre actores** y cómo se resolvieron (con el motivo)
- **Se difiere** (y por qué) · **Se rechaza** (y por qué)
## Antes y después (si hubo cambios): capturas en `docs/reviews/capturas/`
```
Agrega la fila al índice de `docs/reviews/README.md`. Cada cambio aceptado se construye con su spec y su prueba; si la propuesta
cambió mucho, se pide un rejuicio con los mismos actores y la misma rúbrica.

## Errores comunes
- Mezclar los actores en un solo párrafo: se pierden dimensiones. Una sección por actor.
- Elenco solo de padres: nadie ataca la operación de secretaría ni la defensa técnica.
- Un actor «sin hallazgos» sin haber intentado tumbar la propuesta: dilo explícitamente tras mirar, o repite el juicio.
- Cuatro listas sin decisión: la síntesis con bloqueantes ordenados es obligatoria.
