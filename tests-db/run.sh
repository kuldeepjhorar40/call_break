#!/usr/bin/env bash
# Runs the migration and security checks on a throwaway local PostgreSQL.
# Needs PostgreSQL installed. Usage: bash tests-db/run.sh
set -e
cd "$(dirname "$0")/.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)
[ -n "$BIN" ] && PATH="$BIN:$PATH"
DIR=$(mktemp -d)
AS=""
if [ "$(id -u)" = 0 ]; then chown postgres "$DIR"; AS="runuser -u postgres --"; fi
$AS "$(command -v initdb)" -D "$DIR/data" -A trust -U postgres >/dev/null
$AS "$(command -v pg_ctl)" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
trap '$AS "$(command -v pg_ctl)" -D "$DIR/data" -w stop >/dev/null; rm -rf "$DIR"' EXIT
for f in tests-db/stub.sql supabase/migrations/001_init.sql tests-db/security.sql; do
  psql -h "$DIR" -U postgres -d postgres -q -v ON_ERROR_STOP=1 < "$f"
done
