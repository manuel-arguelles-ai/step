# 008 · Tareas (cada tarea de código va precedida de su prueba)

- [x] T1 Prueba (rojo): puerta D41 (sin variable 404 y sin proveedor; otra IP 403; producción cerrada; loopback abierta), sesión sin id de alumno (R2, R3).
- [x] T2 Implementación `src/modules/auth` (puerta, personas, identidad, config) y `src/auth.ts`.
- [x] T3 Prueba (rojo) de integración: provisión idempotente; Google con correo conocido/desconocido; contexto desde la sesión (R1, R4, R9).
- [x] T4 Prueba (rojo) de rutas: justificación sin confirmación 400, hijo ajeno 404, doble clic una sola fila, mensaje con visibilidad,
      secretaría aprueba (step + LMS) y no ve mensajes, apoderado no entra al panel (R5 a R7).
- [x] T5 Implementación `src/modules/portal`, rutas de API y modo «proponer» en el agente.
- [x] T6 Interfaz: inicio, chat, solicitudes, secretaría, entrar, puerta, acceso denegado. `docs/diseno.md`.
- [x] T7 Prueba e2e (rojo → verde) con Playwright y el modelo simulado; capturas 390/1440.
- [x] T8 `scripts/dev.sh`, `scripts/provisionar.ts`; corrida real con DeepSeek por la puerta; evidencia `docs/evidencia/portal.md`.

Pendiente fuera de estas tareas: persistir el historial del chat en `mensajes_chat`; revisión de diseño con jueces (`docs/reviews/`).

## Cierre de la inspección QA D (27-nov, `docs/reviews/2026-11-27-qa-D.md`)
- [x] T9 Hallazgos 1 a 9 y 11 a 12 con prueba en rojo ejecutada (o mutación que la prueba mata), arreglo y verde; salida en `docs/evidencia/portal.md` §11.
      Pruebas: `tests/unit/puerta-y-sesion.test.ts` (1, 2), `tests/unit/portal-seguridad.test.ts` (3, 6, 7, 8 y fechas del modelo simulado),
      `tests/portal/rutas.test.ts` (5, 7, 8, 9), `tests/portal/identidad.test.ts` (4), `tests/portal/faltas-unica.test.ts` (3), `tests/e2e/recorrido.spec.ts` (CSP en navegador, texto de la tarjeta).
- Hallazgo 10 sigue como decisión de Manu (ver spec, «Desviaciones»).

## Ajustes de cierre (27-nov, juez de diseño 2)
- [x] T10 Pruebas en rojo de R13 a R15 (`tests/unit/ajustes-cierre.test.ts`, `tests/unit/portal-seguridad.test.ts`, `tests/e2e/recorrido.spec.ts`).
- [x] T11 Formatos movidos a `modules/formato` (reexportados en `components/formato`), modelo simulado con fecha legible y referencias «el mayor»/«mi hija», `hijoContexto` con nacimiento y sexo.
- [x] T12 Opcionales del juez 2: texto de faltas, botón «Enviar» deshabilitado `bg-linea`/`text-tinta-suave` (4,77:1) y 13 px en los textos informativos del chat.
      Sin hacer: cabecera fija en los loading.
