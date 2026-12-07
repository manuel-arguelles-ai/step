#!/usr/bin/env bash
# Demo local de STEP: lms-mock sembrado, base `step` migrada y provisionada, y el portal en http://localhost:3000.
#   scripts/dev.sh                     solo Google (D08): la puerta de pruebas queda apagada
#   STEP_TEST_AUTH=1 scripts/dev.sh    además la puerta de pruebas (D41), solo desde esta máquina
#   scripts/dev.sh --resembrar         vuelve a sembrar el lms-mock y vacía las solicitudes de step (empezar de cero)
# Las claves se leen de ~/.ssh a variables de este proceso; nunca se imprimen ni se escriben en archivos.
# Postgres 17 tiene que estar arriba en 127.0.0.1:5433 (db/dev/up.sh); este script no lo enciende ni lo apaga.
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
DEV="$RAIZ/.dev"
LMS="$RAIZ/services/lms-mock"
PUERTO_LMS="${PUERTO_LMS:-3100}"
PUERTO_WEB=3000
mkdir -p "$DEV"
chmod 700 "$DEV"

valor_de() { # valor_de ARCHIVO CLAVE: lee CLAVE=valor sin mostrarlo
  sed -n "s/^$2=//p" "$1" | head -n 1
}

# --- Claves (en memoria) ---
export AUTH_GOOGLE_ID="$(valor_de "$HOME/.ssh/GOOGLE_OAUTH_STEP" GOOGLE_CLIENT_ID)"
export AUTH_GOOGLE_SECRET="$(valor_de "$HOME/.ssh/GOOGLE_OAUTH_STEP" GOOGLE_CLIENT_SECRET)"
export DEEPSEEK_API_KEY="$(cat "$HOME/.ssh/DEEPSEEK_STEP_KEY")"
if [ -f "$HOME/.ssh/GROQ_STEP_KEY" ]; then export GROQ_API_KEY="$(cat "$HOME/.ssh/GROQ_STEP_KEY")"; fi
if [ -z "${JEV_API_KEY:-}" ] && [ -f "$HOME/.ssh/credenciales.md" ]; then
  # Sección «Jev (TypeSafe)», línea «API key: `...`». Si no aparece, el agente funciona sin Jev (decide el modelo, D26).
  JEV_API_KEY="$(python3 -I -c '
import os, re
t = open(os.path.expanduser("~/.ssh/credenciales.md")).read()
s = t[t.find("## Jev"):]
s = s[: s.find("\n## ", 4)] if "\n## " in s[4:] else s
m = re.search(r"API key:\s*`([^`]+)`", s)
print(m.group(1) if m else "", end="")
')"
  export JEV_API_KEY
fi
for v in AUTH_GOOGLE_ID AUTH_GOOGLE_SECRET DEEPSEEK_API_KEY; do
  if [ -z "${!v}" ]; then echo "falta $v (revisa ~/.ssh)"; exit 1; fi
done
echo "claves: Google $([ -n "$AUTH_GOOGLE_ID" ] && echo sí) · DeepSeek sí · Groq $([ -n "${GROQ_API_KEY:-}" ] && echo sí || echo no) · Jev $([ -n "${JEV_API_KEY:-}" ] && echo sí || echo no)"

# AUTH_SECRET en .env.local (ignorado por git, 600). Se genera una vez.
if ! grep -q '^AUTH_SECRET=' "$RAIZ/.env.local" 2>/dev/null; then
  printf 'AUTH_SECRET=%s\n' "$(openssl rand -base64 32)" >> "$RAIZ/.env.local"
fi
chmod 600 "$RAIZ/.env.local"

# Clave de servicio del LMS: aleatoria por arranque, solo en memoria.
export LMS_SERVICE_KEY="$(openssl rand -hex 24)"

# --- lms-mock: compilado en .dev/ (no toco su dist/), base SQLite en .dev/ y sembrado con data/cuentas-prueba.local.json ---
LMS_DB="file:$DEV/lms.sqlite"
echo "compilando lms-mock…"
(cd "$LMS" && node_modules/.bin/tsc -p tsconfig.json --outDir "$DEV/lms-dist")
# El dist queda dentro de la raíz, cuyo package.json es ESM; el lms-mock compila a CommonJS.
printf '{ "type": "commonjs" }\n' > "$DEV/lms-dist/package.json"
RESEMBRAR=0
[ "${1:-}" = "--resembrar" ] && RESEMBRAR=1
if [ ! -f "$DEV/lms.sqlite" ] || [ "$RESEMBRAR" = 1 ]; then
  echo "sembrando lms-mock (datos simulados)…"
  (cd "$LMS" && DATABASE_URL="$LMS_DB" node_modules/.bin/prisma db push --skip-generate --accept-data-loss >/dev/null)
  (cd "$LMS" && DATABASE_URL="$LMS_DB" NODE_PATH="$LMS/node_modules" node "$DEV/lms-dist/services/lms-mock/prisma/seed-cli.js" >/dev/null) \
    || { rm -f "$DEV/lms.sqlite"; echo "falló la siembra del lms-mock"; exit 1; }
  RESEMBRAR=1
fi
(cd "$LMS" && DATABASE_URL="$LMS_DB" NODE_PATH="$LMS/node_modules" PORT="$PUERTO_LMS" node "$DEV/lms-dist/services/lms-mock/src/main.js" >"$DEV/lms.log" 2>&1) &
PID_LMS=$!
trap 'kill $PID_LMS 2>/dev/null || true' EXIT INT TERM
for _ in $(seq 1 60); do curl -sf "http://127.0.0.1:$PUERTO_LMS/v1/health" >/dev/null && break; sleep 0.5; done
curl -sf "http://127.0.0.1:$PUERTO_LMS/v1/health" >/dev/null || { echo "el lms-mock no arrancó (ver .dev/lms.log)"; exit 1; }
export LMS_BASE_URL="http://127.0.0.1:$PUERTO_LMS"

# --- Postgres: migrar `step` y provisionar apoderados y vínculos (D38) ---
(cd "$RAIZ/db" && STEP_DB_NAME=step npx tsx migrate.ts >/dev/null)
if [ "$RESEMBRAR" = 1 ]; then
  # El LMS se resembró: las solicitudes viejas de step apuntarían a justificaciones que ya no existen.
  psql -h 127.0.0.1 -p 5433 -U postgres -d step -qc 'truncate solicitudes' >/dev/null
fi
(cd "$RAIZ" && STEP_DB_NAME=step npx tsx scripts/provisionar.ts)

# --- MLflow (etapa E) si está arriba ---
URL_MLFLOW="${MLFLOW_TRACKING_URI:-http://127.0.0.1:5055}"
if curl -sf "$URL_MLFLOW/health" >/dev/null 2>&1; then
  export MLFLOW_TRACKING_URI="$URL_MLFLOW"
  export MLFLOW_EXPERIMENT_ID="${MLFLOW_EXPERIMENT_ID:-$(curl -sf "$URL_MLFLOW/api/2.0/mlflow/experiments/get-by-name?experiment_name=step-agente" | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["experiment"]["experiment_id"], end="")' 2>/dev/null || true)}"
  echo "trazas: MLflow en $MLFLOW_TRACKING_URI (experimento ${MLFLOW_EXPERIMENT_ID:-?})"
else
  unset MLFLOW_TRACKING_URI
  echo "trazas: MLflow apagado (scripts/mlflow.sh up para encenderlo)"
fi

# --- Portal ---
export DATABASE_URL="postgres://step_app@127.0.0.1:5433/step"
export AUTH_URL="http://localhost:$PUERTO_WEB"   # el redirect autorizado en Google es localhost:3000
export STEP_TEST_AUTH="${STEP_TEST_AUTH:-0}"     # D41: apagada salvo que se pida
unset STEP_MODELO_SIMULADO
echo "portal: http://localhost:$PUERTO_WEB  (puerta de pruebas: $([ "$STEP_TEST_AUTH" = 1 ] && echo encendida || echo apagada))"
# Enlazo Next solo a 127.0.0.1: la puerta mira la IP, pero la barrera real es que nadie de fuera llegue al puerto.
# --webpack: Turbopack recarga la página cada vez que MLflow escribe su base en infra/mlflow (dentro de la raíz).
cd "$RAIZ" && node_modules/.bin/next dev --webpack -H 127.0.0.1 -p "$PUERTO_WEB"
