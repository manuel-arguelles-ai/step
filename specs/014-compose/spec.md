# 014 · Docker Compose (etapa J, D12)

## Objetivo
Levantar el stack de STEP en contenedores con un solo comando, sin tocar el desarrollo (3000, 3100, 5433, 5055).

## Requisitos
- R1: `postgres` (pgvector pg17), `migrate` de un solo uso (roles y migraciones con el admin), `lms-mock` y `step` (Next standalone, no root).
- R2: `step` conecta como `step_app`, que no es superusuario ni BYPASSRLS (D38).
- R3: la puerta de pruebas no existe en la imagen: `NODE_ENV=production`, sin `STEP_TEST_AUTH`, `/api/prueba` = 404 (D41).
- R4: perfiles opcionales `observabilidad` (mlflow, D29) e `ingesta` (bajo demanda).
- R5: healthchecks, `depends_on` con `condition`, red y volúmenes con nombre; secretos solo por `env_file`, nunca en el YAML (D36).
- R6: puertos solo en 127.0.0.1: 5434, 3101, 3001, 5056.

## Criterio de aceptación
`scripts/compose-smoke.sh` termina con 0 fallos y apaga el stack.
