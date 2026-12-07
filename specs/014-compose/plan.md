# Plan · 014 compose

1. `db/Dockerfile` (migrate), `services/ingesta/Dockerfile` (Python con uv), `Dockerfile` raíz multietapa y `.dockerignore`.
2. `compose.yaml` con núcleo y perfiles; puertos en 127.0.0.1 distintos a los de desarrollo.
3. `scripts/compose-smoke.sh`: proyecto `step-humo`, secretos aleatorios en archivo temporal 600, espera de salud, comprobaciones, `down -v`.
4. Evidencia en `docs/evidencia/compose.md`; comandos en `infra/compose/README.md`.

Desviaciones: Postgres con auth `trust` en red privada porque `roles.sql` crea roles sin contraseña (D38); Ollama queda en el host.
No verificado: perfiles `observabilidad` e `ingesta` (por disco).
