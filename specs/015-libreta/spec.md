# 015 · Libreta de un vistazo (inicio del portal)

## Objetivo
Que el padre, apenas entra, vea la situación de cada hijo como una libreta de notas: por curso, las últimas 5 evaluaciones como fichas
(como los resultados recientes de un equipo), promedio y tendencia; conducta, asistencia y el comentario del docente. Pedido de Manu (27-nov)
con la síntesis de tres jueces que simulan padres (Carlos, Rosa, Don Teodoro): donde chocan, gana la claridad para Don Teodoro.

## Requisitos
### LMS (lms-mock, etapa A)
- R1: una evaluación cuya fecha coincide con `falta` o `falta_justificada` del alumno queda **sin `Result`**. Sin generador nuevo: es un filtro
  determinista sobre lo ya generado; asistencia, justificaciones y el resto de notas quedan idénticas.
- R2: conducta por bimestre con la escala de MINEDU (AD, A, B, C), un comentario del tutor y el tutor de la sección. Determinista (generador
  propio con semilla distinta) y coherente con tardanzas y faltas sin justificar del bimestre.
- R3: comentario del docente por alumno, curso y bimestre (1 o 2 frases) coherente con el promedio del bimestre, el cambio frente al anterior,
  la afinidad (el curso frente al resto del alumno), el tema más flojo o más fuerte y las evaluaciones no rendidas. Fecha: la de la última
  evaluación del curso en ese bimestre.
- R4: endpoints con contrato Zod en `contracts/lms.ts` y la misma autorización que los existentes (apoderado ajeno 403, sin x-guardian-id 400):
  `GET /v1/students/:id/assessments` (todas las evaluaciones de sus cursos, con `score` o `null`, y el promedio agregado de su sección por curso),
  `GET /v1/students/:id/conduct`, `GET /v1/students/:id/teacher-comments` (`?bimester=` opcional). Consultas desconocidas: 400.
- R5: el digest de la semilla cambia (nuevo valor fijado en la prueba) y la persona local (R8b) sigue funcionando.

### Portal (step)
- R6: `src/modules/lms` conoce los endpoints nuevos (solo ese módulo).
- R7: cálculo determinista `armarLibreta` (módulo portal): por curso, las 5 últimas evaluaciones con fecha ≤ hoy, de la más antigua a la más reciente,
  cada una con su estado; promedio del año y tendencia (misma función que el agente: `resumirNotas`); promedio por bimestre; último comentario del docente;
  promedio de la sección. Por hijo: conducta del último bimestre en palabras, asistencia del año y del mes rotuladas, faltas por justificar y en revisión
  (misma definición que el agente: `clasificarFaltas`), y la frase de «Atender ahora».
- R8: **regla de fichas** (final, tras los jueces):
  | Caso | Ficha | Color |
  |---|---|---|
  | Nota 0 a 10 | el número | fondo rojo claro, número rojo oscuro |
  | Nota 11 a 13 («aprueba raspando») | el número | ámbar claro |
  | Nota 14 a 16 | el número | verde claro |
  | Nota 17 a 20 | el número | verde intenso, número blanco |
  | Sin nota, falta justificada (aprobada) | «–» | gris |
  | Sin nota, justificación en revisión | «–» | gris con borde punteado y la palabra «revisión» |
  | Sin nota, práctica sin justificar | «–» | gris con borde ámbar de alerta |
  | Sin nota, examen sin justificar | «X» | rojo sólido, letra blanca (se distingue de una nota roja, que es fondo claro) |
  | Sin nota y sin falta registrada | «–» | gris («sin nota registrada») |
  «Sin justificar» incluye la falta con justificación rechazada (se puede volver a pedir).
- R9: orden de cursos: primero los que piden atención (promedio menor que 11 o una «X»), luego los de 11 a 13, una práctica sin justificar o
  tendencia a la baja, y al final el resto; dentro de cada grupo, el orden del plan de estudios.
- R10: interfaz: bloque «Atender ahora» arriba con una frase por hijo y UN enlace para justificar; leyenda con palabras pegada a la libreta y siempre
  visible; un hijo a la vez en el celular (selector arriba, sin JavaScript) y los dos lado a lado desde 1024 px; fila compacta por curso con curso, promedio,
  flecha de tendencia en palabras y 5 fichas; al desplegarla, comentario del docente con nombre y fecha («ver más» si es largo), promedio por bimestre
  y promedio de la sección. Fuera la jerga y el relleno (cifras «del sistema», «Ciclo anual 2026», «Buen nivel», «Aprobatorio», la línea larga de asistencia).
- R11: tocar una ficha abre un diálogo con nombre, tipo, fecha y nota o estado. Si es una falta sin justificar: «Justificar esta falta», motivo y
  «Enviar solicitud a secretaría» (confirmación explícita, nada se envía antes; D31). Tras enviar, la ficha pasa a «en revisión».
- R12: accesible: cada ficha con texto completo para lector de pantalla, contraste AA medido, foco visible, objetivos táctiles de 44 px.
- R13 (ronda 2 de jueces padres, 27-nov; Carlos 4/5, Rosa 3,5/5, Don Teodoro 3/5):
  - Una sola cuenta de faltas: la tarjeta de asistencia desglosa las del año en sin justificar, en revisión y justificadas, y las tres suman
    el total. «Atender ahora» usa la misma cifra y dice el periodo («en el año»); el comentario del tutor sigue hablando del bimestre.
  - Frase simple por hijo arriba: cuántos cursos aprueba de cuántos, en cuáles necesita mejorar, a qué examen faltó sin justificar y cuántas
    faltas quedan por justificar. Sin siglas ni símbolos.
  - «Justificar faltas (N)» abre una lista con cada falta sin justificar (fecha y evaluaciones que perdió ese día) y un botón por falta, con el
    mismo flujo de R11 (motivo, confirmación explícita, nace en revisión).
  - Tendencia explicada: bajo el nombre del curso, «del 1.º bimestre (12,0) al 4.º (14,5)»; la palabra sola no basta.
  - Un solo aviso de «en revisión» por hijo (con las fechas), no uno por curso.
  - La etiqueta del curso dice por qué pide atención: «Promedio bajo» o «Faltó al examen».
  - Promedio general del hijo en la cabecera de la tarjeta y enlace «Escribirle un mensaje» junto a «Preguntar al asistente».
  - En el celular, las filas de los cursos que van bien se ven plegadas (sin fichas) hasta tocarlas.

## Fuera de alcance
Herramienta del agente para conducta y comentarios (opcional). Pesos por evaluación: el LMS no los tiene (el promedio es simple).

## Criterio de aceptación
Pruebas Vitest del lms-mock y del portal en verde tras un rojo ejecutado; `tsc` limpio; e2e del portal en un puerto libre; capturas 1440 y 390
del portal vivo después de re-sembrar (locales, no se versionan: el demo usa la persona local; las del e2e van en `docs/evidencia/capturas/`).
