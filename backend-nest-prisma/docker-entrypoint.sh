#!/bin/sh
set -e
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  attempt=1
  until npx prisma migrate deploy; do
    if [ "$attempt" -ge 4 ]; then
      echo "prisma migrate deploy failed after ${attempt} attempts; starting app anyway to avoid crash-loop on transient pooler wake"
      break
    fi
    echo "prisma migrate deploy failed (attempt ${attempt}/4); retrying in $((attempt * 2))s..."
    sleep $((attempt * 2))
    attempt=$((attempt + 1))
  done
fi
exec node dist/src/main
