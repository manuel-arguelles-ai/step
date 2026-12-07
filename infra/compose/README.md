# Compose de STEP

Núcleo: postgres, migrate, lms-mock, step. Todo en 127.0.0.1.

| Servicio | Puerto host |
|---|---|
| step | 3001 |
| lms-mock | 3101 |
| postgres | 5434 |
| mlflow (perfil) | 5056 |

Secretos: copia `.env.example` a `.env` (ignorado) o apunta `STEP_ENV_FILE` a otro archivo.

```bash
docker compose up -d --build                      # núcleo (si solo tienes el binario: docker-compose)
docker compose --profile observabilidad up -d     # añade mlflow
docker compose --profile ingesta run --rm ingesta # carga corpus/ bajo demanda
docker compose down                               # apaga; `down -v` también borra volúmenes
scripts/compose-smoke.sh                          # humo en el proyecto aparte `step-humo`
HUMO_CONSERVAR=1 scripts/compose-smoke.sh         # deja el stack del humo arriba
```
Ollama queda en el host (`host.docker.internal:11434`).
