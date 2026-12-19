#!/usr/bin/env bash
# Try the real compose.prod.yaml and deploy.sh with the real image, on this machine (ticket 46).
# Never on a server.
#
#   docker compose build migrate && docker tag solvix-app:local solvix-app:try   (in solvix-app/)
#   deploy/test/try-real-deploy.sh
#
# Copies compose.prod.yaml, deploy.sh and settings.sh into a scratch folder (with their own
# network and volume names, so nothing meets the local development stack), pushes the image to a
# throwaway registry, writes settings with local values through settings.sh, and deploys: the
# database starts, the migrate step runs every migration, seeds the Settings and creates the first
# Admin, then the read-only app and worker start and the app's health check passes. Then it
# deploys again (the first Admin is kept, not made twice), changes one setting (only the app and
# the worker restart), and goes back. There is no R2, mail or tunnel here: the tunnel has no real
# token and keeps restarting, and the file store's check only logs. Everything is removed at the end.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
deploy_dir="$(dirname "$here")"
registry_port=5098
registry="127.0.0.1:$registry_port/solvix"
work="$(mktemp -d)"
server="$work/server"
failures=0
project=solvix-try

say() { printf '\n=== %s\n' "$*"; }
check() {
  local what="$1"
  shift
  if "$@"; then printf '  ok   %s\n' "$what"; else printf '  FAIL %s\n' "$what"; failures=$((failures + 1)); fi
}
same() { [[ "$1" == "$2" ]]; }
has() { [[ "$1" == *"$2"* ]]; }

cleanup() {
  (cd "$server" 2>/dev/null && APP_IMAGE=x TUNNEL_TOKEN=x docker compose -f compose.prod.yaml \
    --profile dump --profile migrate down --volumes --remove-orphans >/dev/null 2>&1) || true
  docker rm -f solvix-try-registry >/dev/null 2>&1 || true
  docker image ls --format '{{.Repository}}:{{.Tag}}' | grep "^$registry/" | xargs -r docker image rm >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT

docker image inspect solvix-app:try >/dev/null 2>&1 || {
  echo "Build the image first (in solvix-app/): docker compose build migrate && docker tag solvix-app:local solvix-app:try" >&2
  exit 2
}

say "A throwaway registry with the real image under two commit-like tags"
docker run -d --name solvix-try-registry -p "127.0.0.1:$registry_port:5000" registry:2 >/dev/null
sleep 2
FIRST="$(printf first | sha1sum | cut -c1-40)"
SECOND="$(printf second | sha1sum | cut -c1-40)"
for sha in "$FIRST" "$SECOND"; do
  docker tag solvix-app:try "$registry/solvix-app:$sha"
  docker push --quiet "$registry/solvix-app:$sha" >/dev/null
done

say "The server's folder: the real files, with names of their own"
mkdir -p "$server"
cp "$deploy_dir/deploy.sh" "$deploy_dir/settings.sh" "$deploy_dir/settings-map.txt" "$server/"
sed -e "s/^name: solvix$/name: $project/" -e "s/    name: solvix$/    name: $project/" \
  -e "s/name: solvix-postgres-data/name: $project-postgres-data/" \
  "$deploy_dir/compose.prod.yaml" >"$server/compose.prod.yaml"
check "the copy keeps every service" same \
  "$(cd "$server" && APP_IMAGE=x TUNNEL_TOKEN=x docker compose -f compose.prod.yaml config --services | sort | tr '\n' ' ')" \
  "app cloudflared postgres worker "

say "Settings, written by settings.sh from a bundle"
password="$(openssl rand -hex 24)"
cat >"$work/bundle" <<EOF
SOLVIX-SETTINGS 1
FILE .env
REGISTRY=$registry
REGISTRY_USER=nobody
REGISTRY_TOKEN=not-needed
TUNNEL_TOKEN=not-a-real-tunnel-token
BACKUP_AGE_RECIPIENT=age1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq
BACKUP_S3_ENDPOINT=http://127.0.0.1:9
BACKUP_S3_ACCESS_KEY_ID=x
BACKUP_S3_SECRET_ACCESS_KEY=x
FILE .env.postgres
POSTGRES_DB=solvix
POSTGRES_USER=solvix
POSTGRES_PASSWORD=$password
FILE .env.app
APP_URL=http://localhost:3000
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_USER=nobody
SMTP_PASSWORD=not-a-real-mail-password
MAIL_FROM=noreply-solvix@example.com
MAIL_REPLY_TO=support@example.com
STORAGE_ENDPOINT=http://127.0.0.1:9
STORAGE_BUCKET=solvix-documents
STORAGE_REGION=auto
STORAGE_ACCESS_KEY_ID=x
STORAGE_SECRET_ACCESS_KEY=not-a-real-storage-secret
SETTINGS_ENCRYPTION_KEY=$(openssl rand -base64 32)
SESSION_SECRET=$(openssl rand -hex 32)
FIRST_ADMIN_NAME=Rudraksha Labs
FIRST_ADMIN_EMAIL=admin@example.com
FIRST_ADMIN_PASSWORD=$(openssl rand -hex 16)
END
EOF
out="$(POSTGRES_CONTAINER="$project-postgres-1" "$server/settings.sh" apply keep-db-password server:tester <"$work/bundle" 2>&1)"
check "the first settings are written" has "$out" "written for the first time"
check "the app's DATABASE_URL points at the database service" has "$(cat "$server/.env.app")" "@postgres:5432/solvix'"

export REGISTRY_INSECURE=1 HEALTH_WAIT_SECONDS=180 BACKUP_DIR="$work/backups" USER="${USER:-tester}"
compose() { (cd "$server" && APP_IMAGE=x TUNNEL_TOKEN=x docker compose -f compose.prod.yaml "$@"); }
psql_in() { docker exec "$project-postgres-1" psql -At -U solvix -d solvix -c "$1"; }

say "1. The first deploy"
"$server/deploy.sh" deploy "$FIRST" | tee "$work/out1"
check "deployed" has "$(cat "$work/out1")" "Deployed. Live now: ${FIRST:0:12}"
check "the app is healthy" same "$(docker inspect -f '{{.State.Health.Status}}' "$project-app-1")" healthy
check "the worker runs" same "$(docker inspect -f '{{.State.Status}}' "$project-worker-1")" running
check "the app's file system is read-only" same "$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' "$project-app-1")" true
check "no port is published" same "$(docker port "$project-app-1" | wc -l)" 0
check "the app's memory limit is 384 MB" same "$(docker inspect -f '{{.HostConfig.Memory}}' "$project-app-1")" $((384 * 1024 * 1024))
health="$(docker exec "$project-app-1" node -e 'fetch("http://127.0.0.1:3000/api/health").then(r=>r.text()).then(t=>console.log(t))')"
check "health says the database answers" has "$health" '"database":"ok"'
check "the first Admin was created" same "$(psql_in "select count(*) from users where email = 'admin@example.com'")" 1
check "a database copy was made before the migrations" test -n "$(ls "$BACKUP_DIR")"
logs="$(docker logs "$project-app-1" 2>&1; compose logs --no-log-prefix worker 2>&1)"
check "no password in the app's or the worker's logs" bash -c '[[ "$1" != *"$2"* ]]' _ "$logs" "$password"

say "2. A second deploy: the first Admin is kept"
"$server/deploy.sh" deploy "$SECOND" | tee "$work/out2"
check "deployed" has "$(cat "$work/out2")" "Deployed. Live now: ${SECOND:0:12}"
check "still one first Admin" same "$(psql_in "select count(*) from users where email = 'admin@example.com'")" 1

say "3. One setting changes: only the app and the worker restart"
sed -i 's/^MAIL_REPLY_TO=.*/MAIL_REPLY_TO=help@example.com/' "$work/bundle"
out="$(POSTGRES_CONTAINER="$project-postgres-1" "$server/settings.sh" apply keep-db-password server:tester <"$work/bundle" 2>&1)"
check "names the change" has "$out" "changed: MAIL_REPLY_TO"
check "restarted app and worker" has "$out" "done; restarted app worker"
check "the app has the new value" same "$(docker exec "$project-app-1" printenv MAIL_REPLY_TO)" help@example.com

say "4. Going back"
"$server/deploy.sh" rollback | tee "$work/out4"
check "back to the first version" has "$(cat "$work/out4")" "Went back. Live now: ${FIRST:0:12}"
check "the app is healthy" same "$(docker inspect -f '{{.State.Health.Status}}' "$project-app-1")" healthy

say "Memory in use"
docker stats --no-stream --format '  {{.Name}}: {{.MemUsage}}' "$project-postgres-1" "$project-app-1" "$project-worker-1"

if ((failures > 0)); then
  printf '\n%s check(s) failed.\n' "$failures"
  exit 1
fi
printf '\nEvery check passed.\n'
