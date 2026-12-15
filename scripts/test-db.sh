#!/usr/bin/env bash
# Applies all migrations to a throwaway local PostgreSQL cluster (with Supabase stubs)
# and runs the SQL test suite in supabase/tests. Requires PostgreSQL 15+ binaries.
# pg_cron is optional: if it is not installed, the CREATE EXTENSION line is skipped.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PGBIN="${PGBIN:-$(dirname "$(command -v pg_ctl)")}"
PORT="${PGPORT_TEST:-54329}"
WORK="$(mktemp -d)"
chmod 777 "$WORK"

run() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}

cleanup() {
  run "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

run "$PGBIN/initdb" -D "$WORK/data" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
run "$PGBIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

PSQL=(run "$PGBIN/psql" -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -f "$ROOT/supabase/tests/00_supabase_stubs.sql"

HAS_CRON=$("${PSQL[@]}" -tAc "SELECT count(*) FROM pg_available_extensions WHERE name = 'pg_cron'")

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate: $(basename "$f")"
  if [ "$HAS_CRON" = "0" ]; then
    grep -v 'CREATE EXTENSION IF NOT EXISTS pg_cron' "$f" > "$WORK/m.sql"
  else
    cp "$f" "$WORK/m.sql"
  fi
  chmod 644 "$WORK/m.sql"
  "${PSQL[@]}" -1 -f "$WORK/m.sql"
done

(cd "$ROOT" && npx --no-install tsx scripts/formula-parity-sql.ts) > "$WORK/parity.sql"
chmod 644 "$WORK/parity.sql"
echo "test: formula parity (TypeScript vs PL/pgSQL)"
"${PSQL[@]}" -f "$WORK/parity.sql"

for f in "$ROOT"/supabase/tests/[1-9]*.sql; do
  echo "test: $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done

echo "All database tests passed."
