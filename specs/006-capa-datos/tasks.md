# Tareas · 001 (cada tarea de código va precedida de su prueba)

- [x] T1 Escribir spec, plan, tasks.
- [x] T2 Infra mínima: `up.sh`, `down.sh`, `migrate.ts`, helpers de prueba.
- [x] T3 Pruebas 01-10 (`db/tests/*.test.ts`) escritas; ejecutarlas y ver ROJO (evidencia).
- [x] T4 `roles.sql` + migración 001 roles/contexto.
- [x] T5 Migración 002 identidad, solicitudes, chat + RLS/CLS.
- [x] T6 Migración 003 `decision_log` solo de añadir.
- [x] T7 Migración 004 RAG + `buscar_hibrido`.
- [x] T8 Ver VERDE; correr dos veces (idempotencia).
- [x] T9 Evidencia en `docs/evidencia/db.md`; apagar clúster y confirmar puerto 5433 libre.

# Endurecimiento (inspección QA, H3-H8)
- [x] T10 Pruebas `08-endurecimiento` (23) escritas y ejecutadas en ROJO (15 fallan: H3, H4, H6, H7); las de H5 y H8 nacen verdes porque cubren mutaciones que sobrevivían o lo ya hecho en 001.
- [x] T11 Migración `005_endurecimiento.sql`: trigger de estados de `solicitudes` + recorte de columnas, trigger de `sesion_tipo`, UPDATE mínimo de `step_ingesta`.
- [x] T12 Ajustar pruebas 02, 03 y 04 al comportamiento nuevo (el contexto fija `sesion_tipo`; la ingesta solo cierra vigencia; `decidida_por` lo pone el trigger); VERDE 70/70.
- [x] T13 Mutaciones manuales sobre las políticas y triggers nuevos (evidencia en `docs/evidencia/db.md`).
- [x] T14 Documentar límites H1, H6, H8 en `db/README.md`.
- [x] T15 Aplicar 005 a la base `step` y comprobar la ingesta (`uv run pytest -q`).
