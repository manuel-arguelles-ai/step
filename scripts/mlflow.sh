#!/usr/bin/env bash
# D29: servidor MLflow local del proyecto, sin servicios globales. Uso: scripts/mlflow.sh up|down|estado
# Reutiliza un entorno Python con MLflow ya instalado (MLFLOW_VENV; MLflow 3.18, Python 3.12) en vez de instalar otro: uno nuevo pesó 587 MB y el disco es corto.
# Puerto: 5055 por defecto. El 5000 que sugería el encargo lo ocupa el receptor de AirPlay de macOS (ControlCenter), así que no sirve.
# Variables: MLFLOW_PORT, MLFLOW_DIR (almacén SQLite, artefactos, pid y log), MLFLOW_VENV.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="${MLFLOW_DIR:-$RAIZ/infra/mlflow}"
PUERTO="${MLFLOW_PORT:-5055}"
VENV="${MLFLOW_VENV:-$HOME/lab/mlflow-smoke/.venv}"
URL="http://127.0.0.1:${PUERTO}"
EXPERIMENTO="step-agente"
PIDFILE="$DIR/server.pid"

vivo() { [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }

id_experimento() {
  # Crea el experimento si no existe y devuelve su id.
  local r
  r="$(curl -sf -X POST "$URL/api/2.0/mlflow/experiments/create" -H 'Content-Type: application/json' -d "{\"name\":\"$EXPERIMENTO\"}" 2>/dev/null || true)"
  if [[ -z "$r" ]]; then
    r="$(curl -sf "$URL/api/2.0/mlflow/experiments/get-by-name?experiment_name=$EXPERIMENTO")"
    python3 -c 'import json,sys; print(json.load(sys.stdin)["experiment"]["experiment_id"])' <<<"$r"
  else
    python3 -c 'import json,sys; print(json.load(sys.stdin)["experiment_id"])' <<<"$r"
  fi
}

case "${1:-}" in
  up)
    [[ -x "$VENV/bin/mlflow" ]] || { echo "no encuentro mlflow en $VENV (defina MLFLOW_VENV)" >&2; exit 1; }
    mkdir -p "$DIR/artifacts"
    if vivo; then echo "MLflow ya está arriba (pid $(cat "$PIDFILE"))"; else
      nohup "$VENV/bin/mlflow" server --backend-store-uri "sqlite:///$DIR/mlflow.db" --default-artifact-root "$DIR/artifacts" \
        --host 127.0.0.1 --port "$PUERTO" --workers 1 >"$DIR/server.log" 2>&1 &
      echo $! >"$PIDFILE"
    fi
    for _ in $(seq 1 90); do
      curl -sf "$URL/health" >/dev/null 2>&1 && break
      vivo || { echo "MLflow murió al arrancar; vea $DIR/server.log" >&2; exit 1; }
      sleep 1
    done
    curl -sf "$URL/health" >/dev/null || { echo "MLflow no respondió en 90 s" >&2; exit 1; }
    ID="$(id_experimento)"
    echo "$ID" >"$DIR/experiment-id"
    echo "MLFLOW_TRACKING_URI=$URL"
    echo "MLFLOW_EXPERIMENT_ID=$ID"
    ;;
  down)
    if vivo; then
      PID="$(cat "$PIDFILE")"
      # Solo el PID que arrancó este script y sus hijos (workers). Nada de pkill por nombre: otros agentes usan procesos parecidos.
      pkill -P "$PID" 2>/dev/null || true
      kill "$PID" 2>/dev/null || true
      for _ in $(seq 1 20); do kill -0 "$PID" 2>/dev/null || break; sleep 0.5; done
      kill -0 "$PID" 2>/dev/null && kill -9 "$PID" 2>/dev/null || true
      echo "MLflow apagado (pid $PID)"
    else
      echo "MLflow no estaba arriba"
    fi
    rm -f "$PIDFILE"
    ;;
  estado)
    if vivo; then echo "arriba: pid $(cat "$PIDFILE"), $URL"; else echo "apagado"; fi
    ;;
  *) echo "uso: $0 up|down|estado" >&2; exit 2 ;;
esac
