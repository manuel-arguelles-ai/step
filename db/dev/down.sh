#!/usr/bin/env bash
# Apaga el clúster de desarrollo (idempotente).
set -euo pipefail
PGBIN=/opt/homebrew/opt/postgresql@17/bin
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
PGDATA="$DIR/.pgdata"
if [ -f "$PGDATA/postmaster.pid" ] && "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  "$PGBIN/pg_ctl" -D "$PGDATA" -m fast -w -t 30 stop >/dev/null
fi
echo "clúster apagado"
