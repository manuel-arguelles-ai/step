#!/usr/bin/env bash
# Clúster Postgres propio y aislado para desarrollo. Idempotente.
# SOLO DESARROLLO: autenticación trust, escucha únicamente en 127.0.0.1.
set -euo pipefail
PGBIN=/opt/homebrew/opt/postgresql@17/bin
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
PGDATA="$DIR/.pgdata"
PORT="${STEP_DB_PORT:-5433}"
if [ ! -f "$PGDATA/PG_VERSION" ]; then
  # D38: trust solo en local y solo para desarrollo; en producción cada rol tendría credenciales propias.
  "$PGBIN/initdb" -D "$PGDATA" -U postgres --auth-local=trust --auth-host=trust -E UTF8 --locale=C >/dev/null
fi
if ! "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  "$PGBIN/pg_ctl" -D "$PGDATA" -w -t 30 -l "$PGDATA/server.log" \
    -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=$PGDATA" start >/dev/null
fi
"$PGBIN/pg_isready" -h 127.0.0.1 -p "$PORT"
