# Evidencia · etapa J (compose)

## Rojo
Primer humo, 27-nov-2026 (imágenes ya construidas): 10 OK y 1 FALLO.
```
FALLO step no está healthy (starting)
RESULTADO: 1 fallos
```
Causa: el healthcheck corre cada 10 s y `/api/salud` ya respondía 200 antes de que Docker marcara healthy. Arreglo: el script espera el estado hasta ~90 s.
(El rojo previo, sin Dockerfiles, no quedó guardado: un intento anterior se cortó por disco lleno.)

## Verde
`TZ=America/Lima`: vie 27-nov-2026 06:53 -05, `scripts/compose-smoke.sh`, proyecto `step-humo`.
```
OK    migrate terminó con código 0
OK    postgres healthy
OK    lms-mock healthy
OK    step healthy
OK    GET /api/salud de step = 200 {"ok":true,"promptVersion":"2026-11-27.2","agente":true}
OK    GET /v1/health del LMS = 200 {"status":"ok"}
OK    LMS sin x-service-key = 401
OK    dentro del contenedor step_app no es superusuario ni BYPASSRLS (false|step_app)
OK    puerta de pruebas D41 en la imagen de producción = 404
OK    step: NODE_ENV=production TEST_AUTH=ausente UID=100
OK    ningún puerto publicado fuera de 127.0.0.1
RESULTADO: 0 fallos
stack apagado (down -v del proyecto step-humo)
```

## Tamaños de imagen
| Imagen | Tamaño |
|---|---|
| step (Next standalone) | 309 MB |
| lms-mock | 642 MB |
| migrate | 318 MB |
| pgvector/pgvector:pg17 | 676 MB |

## No verificado
Perfiles `observabilidad` (mlflow) e `ingesta` (no se construyó por disco). Búsqueda con embeddings vía Ollama del host. Desviación D38: auth `trust` en red privada.
