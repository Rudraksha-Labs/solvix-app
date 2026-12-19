#!/usr/bin/env bash
# Restore a decrypted database backup into a NEW, empty database (ticket 46; follows the CRM's).
#
#   deploy/restore.sh <file.dump> <new database name>
#
# Runs pg_restore inside the PostgreSQL container (POSTGRES_CONTAINER, default
# solvix-postgres-1, as on the server), into a database that must not exist yet, so the
# live one is never touched. It asks you to type the new name to go on; without a terminal, set
# RESTORE_CONFIRM=<new database name>. At the end it prints the schemas and tables restored.
#
# To make the restored copy live (on the server, after telling the Students), swap the names, so
# no setting changes (POSTGRES_DB is fixed, and DATABASE_URL is made from it):
#   1. docker compose -f compose.prod.yaml stop app worker
#   2. in the database container, as POSTGRES_USER, on the `postgres` database:
#        ALTER DATABASE solvix RENAME TO solvix_before_restore;
#        ALTER DATABASE <new database name> RENAME TO solvix;
#   3. ./deploy.sh restart app worker: they start again, health-checked, on the restored copy.
# The old database stays as solvix_before_restore until you drop it yourself.
set -euo pipefail

readonly DB_PATTERN='^[a-z][a-z0-9_]{0,40}$'
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-solvix-postgres-1}"

fail() {
  printf 'ERROR %s\n' "$*" >&2
  if command -v logger >/dev/null 2>&1; then logger -t solvix-restore "ERROR $*" 2>/dev/null || true; fi
  exit 1
}

(($# == 2)) || {
  sed -n '4p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 2
}
dump="$1"
target="$2"
[[ -f "$dump" && -s "$dump" ]] || fail "No backup file at $dump."
[[ "$dump" != *.age ]] || fail "$dump is still encrypted; decrypt it first with deploy/fetch-backup.sh."
[[ "$target" =~ $DB_PATTERN ]] || fail "The new database name may hold only small letters, digits and _, starting with a letter."
docker inspect "$POSTGRES_CONTAINER" >/dev/null 2>&1 || fail "The database container $POSTGRES_CONTAINER is not running."

psql_in() {
  # psql_in <database> <sql>: one value per line, inside the container.
  docker exec "$POSTGRES_CONTAINER" sh -c 'psql -v ON_ERROR_STOP=1 -At --username="$POSTGRES_USER" --dbname="$1" -c "$2"' \
    psql "$1" "$2"
}
live="$(docker exec "$POSTGRES_CONTAINER" sh -c 'printf %s "$POSTGRES_DB"')"
[[ "$target" != "$live" ]] || fail "$target is the live database; restore into a new name."
exists="$(psql_in "$live" "SELECT count(*) FROM pg_database WHERE datname = '$target'")"
[[ "$exists" == 0 ]] || fail "A database called $target already exists; pick a new name."

if [[ -t 0 ]]; then
  printf 'This restores %s into a new database, %s. Type %s to go on: ' "$dump" "$target" "$target"
  read -r typed
else
  typed="${RESTORE_CONFIRM:-}"
fi
[[ "$typed" == "$target" ]] || fail "Not confirmed; nothing was restored."

started=$SECONDS
psql_in "$live" "CREATE DATABASE $target" >/dev/null || fail "Could not create $target."
if ! docker exec -i "$POSTGRES_CONTAINER" sh -c \
  'pg_restore --exit-on-error --no-owner --username="$POSTGRES_USER" --dbname="$1"' psql "$target" <"$dump"; then
  fail "pg_restore stopped; $target is incomplete. Drop it (DROP DATABASE $target) and try again."
fi
schemas="$(psql_in "$target" "SELECT count(*) FROM pg_namespace WHERE nspname NOT LIKE 'pg\_%' AND nspname <> 'information_schema'")"
tables="$(psql_in "$target" "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema')")"
printf 'INFO Restored %s into %s in %ss: %s schemas, %s tables.\n' "$(basename -- "$dump")" "$target" "$((SECONDS - started))" "$schemas" "$tables"
if command -v logger >/dev/null 2>&1; then logger -t solvix-restore "INFO restored into $target" 2>/dev/null || true; fi
