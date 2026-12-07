#!/usr/bin/env bash
# Etapa K: corre el recorrido de punta a punta (tests/e2e/k) contra el demo real ya levantado:
#   scripts/mlflow.sh up
#   STEP_TEST_AUTH=1 scripts/dev.sh          (en otra terminal)
#   scripts/k-punta-a-punta.sh [filtro de Playwright, por ejemplo "6 ·"]
# La clave del lms-mock la genera dev.sh al arrancar y vive solo en memoria: la tomo del entorno del proceso que escucha en 3100 y
# la paso a Playwright por variable, sin imprimirla. Cuesta tokens reales de DeepSeek (y llamadas a Jev).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PUERTO_LMS="${PUERTO_LMS:-3100}"

curl -sf http://127.0.0.1:3000/api/salud >/dev/null || { echo "el portal no responde en 3000 (STEP_TEST_AUTH=1 scripts/dev.sh)"; exit 1; }
curl -sf http://127.0.0.1:5055/health >/dev/null || { echo "MLflow no responde en 5055 (scripts/mlflow.sh up)"; exit 1; }
PID_LMS="$(lsof -nP -t -iTCP:"$PUERTO_LMS" -sTCP:LISTEN | head -n 1)"
[ -n "$PID_LMS" ] || { echo "el lms-mock no escucha en $PUERTO_LMS"; exit 1; }
STEP_K_LMS_KEY="$(ps -wwE -p "$PID_LMS" -o command= | tr ' ' '\n' | sed -n 's/^LMS_SERVICE_KEY=//p' | head -n 1)"
[ -n "$STEP_K_LMS_KEY" ] || { echo "no pude leer la clave del lms-mock del proceso $PID_LMS"; exit 1; }
export STEP_K_LMS_KEY
export LMS_BASE_URL="http://127.0.0.1:$PUERTO_LMS"
export MLFLOW_TRACKING_URI="http://127.0.0.1:5055"
export MLFLOW_EXPERIMENT_ID="$(cat "$RAIZ/infra/mlflow/experiment-id" 2>/dev/null || echo 1)"

cd "$RAIZ"
FILTRO=()
[ -n "${1:-}" ] && FILTRO=(-g "$1")
STEP_K=1 STEP_E2E_BASE_URL=http://localhost:3000 npx playwright test tests/e2e/k ${FILTRO[@]+"${FILTRO[@]}"} --reporter=list
