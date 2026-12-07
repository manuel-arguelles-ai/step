#!/usr/bin/env bash
# Humo del stack de compose (etapa J, D12). Levanta postgres + migrate + lms-mock + step en un proyecto propio (`step-humo`, volumen propio),
# comprueba lo que importa y lo baja. No toca el proyecto `step` normal ni los puertos 3000, 5055 y 5433 del desarrollo.
#   scripts/compose-smoke.sh          construye (si falta), levanta, comprueba y baja con -v (el volumen es del humo)
#   HUMO_CONSERVAR=1 scripts/compose-smoke.sh   deja el stack arriba
# Los secretos del humo son aleatorios, viven en un archivo temporal 600 y se borran al salir; nada se imprime.
set -uo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"

# El plugin `docker compose` no siempre está registrado (aquí solo está el binario `docker-compose`).
if docker compose version >/dev/null 2>&1; then DC=(docker compose); elif command -v docker-compose >/dev/null 2>&1; then DC=(docker-compose); else echo "FALLO: no hay docker compose"; exit 1; fi

TMP="$(mktemp -d)"; chmod 700 "$TMP"
{
  echo "LMS_SERVICE_KEY=$(openssl rand -hex 24)"
  echo "AUTH_SECRET=$(openssl rand -base64 32)"
  echo "STEP_HASH_SAL=$(openssl rand -hex 16)"
  echo "DEEPSEEK_API_KEY=no-se-usa-en-el-humo"   # el humo no llama a ningún modelo
} > "$TMP/humo.env"; chmod 600 "$TMP/humo.env"
export STEP_ENV_FILE="$TMP/humo.env"
export COMPOSE_PROJECT_NAME=step-humo
WEB="${STEP_PUBLISH_WEB:-3001}"; LMS="${STEP_PUBLISH_LMS:-3101}"; PG="${STEP_PUBLISH_PG:-5434}"
export STEP_PUBLISH_WEB="$WEB" STEP_PUBLISH_LMS="$LMS" STEP_PUBLISH_PG="$PG"

fallos=0
ok() { echo "OK    $*"; }
ko() { echo "FALLO $*"; fallos=$((fallos+1)); }
limpiar() {
  if [ "${HUMO_CONSERVAR:-0}" != 1 ]; then "${DC[@]}" down -v --remove-orphans >/dev/null 2>&1; echo "stack apagado (down -v del proyecto step-humo)"; fi
  rm -rf "$TMP"
}
trap limpiar EXIT

[ -f compose.yaml ] || { ko "no existe compose.yaml"; echo "RESULTADO: $fallos fallos"; exit 1; }

echo "== levantar =="
"${DC[@]}" up -d --build 2>&1 | tail -n 15 || true

echo "== esperar salud =="
curl -sf --retry 60 --retry-delay 2 --retry-connrefused --retry-all-errors "http://127.0.0.1:$WEB/api/salud" -o "$TMP/salud.json" || true
curl -sf --retry 30 --retry-delay 2 --retry-connrefused --retry-all-errors "http://127.0.0.1:$LMS/v1/health" -o "$TMP/lms.json" || true

echo "== comprobaciones =="
cid() { "${DC[@]}" ps -aq "$1" 2>/dev/null | head -n 1; }
est() { docker inspect -f "$2" "$(cid "$1")" 2>/dev/null; }
# El healthcheck corre cada 10 s: /api/salud puede responder antes de que Docker lo marque healthy, así que espero el estado (hasta ~90 s).
for _ in $(seq 1 45); do [ "$(est step '{{.State.Health.Status}}')" = "healthy" ] && break; sleep 2; done

[ "$(est migrate '{{.State.ExitCode}}')" = "0" ] && ok "migrate terminó con código 0" || ko "migrate no terminó con código 0"
for s in postgres lms-mock step; do
  [ "$(est $s '{{.State.Health.Status}}')" = "healthy" ] && ok "$s healthy" || ko "$s no está healthy ($(est $s '{{.State.Health.Status}}'))"
done

code="$(curl -s -o "$TMP/salud.json" -w '%{http_code}' "http://127.0.0.1:$WEB/api/salud")"
if [ "$code" = 200 ] && grep -q '"ok":true' "$TMP/salud.json"; then ok "GET /api/salud de step = 200 $(cat "$TMP/salud.json")"; else ko "GET /api/salud = $code"; fi

code="$(curl -s -o "$TMP/lms.json" -w '%{http_code}' "http://127.0.0.1:$LMS/v1/health")"
[ "$code" = 200 ] && ok "GET /v1/health del LMS = 200 $(cat "$TMP/lms.json")" || ko "GET /v1/health = $code"

# Sin clave el LMS tiene que rechazar (la clave llegó por env_file, no vacía).
code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$LMS/v1/students/x")"
[ "$code" = 401 ] && ok "LMS sin x-service-key = 401" || ko "LMS sin clave = $code (esperaba 401)"

sup="$("${DC[@]}" exec -T postgres psql -U step_app -d step -tAc "select (rolsuper or rolbypassrls)::text || '|' || current_user from pg_roles where rolname = current_user" 2>&1 | tr -d '[:space:]')"
[ "$sup" = "false|step_app" ] && ok "dentro del contenedor step_app no es superusuario ni BYPASSRLS ($sup)" || ko "step_app: $sup"

code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$WEB/api/prueba")"
[ "$code" = 404 ] && ok "puerta de pruebas D41 en la imagen de producción = 404" || ko "/api/prueba = $code (esperaba 404)"

env_step="$("${DC[@]}" exec -T step sh -c 'echo "NODE_ENV=$NODE_ENV"; echo "TEST_AUTH=${STEP_TEST_AUTH:-ausente}"; echo "UID=$(id -u)"' 2>&1 | tr '\n' ' ')"
case "$env_step" in *"NODE_ENV=production"*"TEST_AUTH=ausente"*) ok "step: $env_step";; *) ko "step: $env_step";; esac
case "$env_step" in *"UID=0"*) ko "step corre como root";; esac

pub="$(docker ps --filter "label=com.docker.compose.project=step-humo" --format '{{.Names}} {{.Ports}}' | grep -E '0\.0\.0\.0|\[::\]:[0-9]+->' || true)"
[ -z "$pub" ] && ok "ningún puerto publicado fuera de 127.0.0.1" || ko "puertos expuestos: $pub"

echo "== imágenes del proyecto =="
docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}' | grep -E '^step-humo|pgvector' || true
echo "RESULTADO: $fallos fallos"
[ "$fallos" = 0 ]
