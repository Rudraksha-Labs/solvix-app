#!/usr/bin/env bash
# Try deploy.sh for real with Docker, on this machine (ticket 46; the CRM's trial). Never on a server.
#
#   deploy/test/try-deploy.sh
#
# Starts a throwaway registry on 127.0.0.1:5099, builds tiny stand-in images (busybox serving the
# health path; a "broken" one without it; one whose migration fails), tagged with 40-character
# commit-like tags, and runs: a first deploy, a second deploy, a broken version (rolled back by
# itself), a failing migration, a missing image, a manual rollback and two deploys at once. While
# it runs, a probe asks the app every 0.2 s, so the real time it didn't answer is measured too.
# Everything is removed at the end.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
deploy_dir="$(dirname "$here")"
registry_port=5099
registry="127.0.0.1:$registry_port/solvix"
work="$(mktemp -d)"
probe_log="$work/probe.log"
failures=0

export REGISTRY="$registry"
export REGISTRY_INSECURE=1
export COMPOSE_FILE_NAME="test/compose.test.yaml"
export DEPLOY_STATE_DIR="$work/state"
export DEPLOY_ENV_FILE="$work/no-env-file"
export BACKUP_DIR="$work/backups"
export HEALTH_WAIT_SECONDS=20
export TEST_APP_PORT=18310
export USER="${USER:-tester}"

say() { printf '\n=== %s\n' "$*"; }
# check <what> <command...>: runs the command now and counts a failure.
check() {
  local what="$1"
  shift
  if "$@"; then printf '  ok   %s\n' "$what"; else printf '  FAIL %s\n' "$what"; failures=$((failures + 1)); fi
}
same() { [[ "$1" == "$2" ]]; }
has() { [[ "$1" == *"$2"* ]]; }
passed() { true; }
failed() { false; }

cleanup() {
  [[ -n "${probe_pid:-}" ]] && kill "$probe_pid" 2>/dev/null || true
  (cd "$deploy_dir" && APP_IMAGE=x docker compose -f "$COMPOSE_FILE_NAME" \
    --profile dump --profile migrate down --remove-orphans >/dev/null 2>&1) || true
  docker rm -f solvix-deploy-test-registry >/dev/null 2>&1 || true
  docker image ls --format '{{.Repository}}:{{.Tag}}' | grep "^$registry/" | xargs -r docker image rm >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT

sha_for() { printf '%s' "$1" | sha1sum | cut -c1-40; }

build() {
  # build <label> <good|broken|failing-migration>
  local image
  image="$registry/solvix-app:$(sha_for "$1")"
  local setup='mkdir -p /www/api/health && echo ok > /www/api/health/index.html'
  [[ "$2" == broken ]] && setup='mkdir -p /www'
  [[ "$2" == failing-migration ]] && setup="$setup && touch /www/fail-migrate"
  printf 'FROM busybox:1.37\nRUN %s\n' "$setup" | docker build --quiet -t "$image" - >/dev/null
  docker push --quiet "$image" >/dev/null
}

deploy() { (cd "$deploy_dir" && ./deploy.sh "$@"); }
live() { cat "$DEPLOY_STATE_DIR/current"; }
last_history() { tail -n 1 "$DEPLOY_STATE_DIR/history.log"; }

say "Starting a throwaway registry and building stand-in images"
docker run -d --name solvix-deploy-test-registry -p "127.0.0.1:$registry_port:5000" registry:2 >/dev/null
sleep 2
for label in good1 good2 good3 good4; do build "$label" good; done
build broken broken
build badmigration failing-migration
G1="$(sha_for good1)" G2="$(sha_for good2)" G3="$(sha_for good3)" G4="$(sha_for good4)"
BROKEN="$(sha_for broken)" BADMIGRATION="$(sha_for badmigration)"

say "1. First deploy"
deploy deploy "$G1" | tee "$work/out1"
check "live" same "$(live)" "$G1"
check "history says ok" has "$(last_history)" "| ok |"
check "a database copy was made" test -n "$(ls "$BACKUP_DIR")"

# From here on, measure how long the app really didn't answer.
(while true; do
  if curl -fsS -m 1 "http://127.0.0.1:$TEST_APP_PORT/api/health/" >/dev/null 2>&1; then echo "up $(date +%s.%N)"; else echo "down $(date +%s.%N)"; fi
  sleep 0.2
done) >"$probe_log" &
probe_pid=$!

say "2. A second deploy"
deploy deploy "$G2" "github:solvix-app:123:aayush" \
  "reason=$(printf 'Fix the timer' | base64 | tr '+/' '-_' | tr -d '=')" | tee "$work/out2"
check "the new version is live" same "$(live)" "$G2"
check "last good is the one before" same "$(cat "$DEPLOY_STATE_DIR/last-good")" "$G1"
check "history names who" has "$(last_history)" "github:solvix-app:123:aayush"
check "history names why" has "$(last_history)" "reason: Fix the timer"

say "3. A broken version is rolled back by itself"
if deploy deploy "$BROKEN"; then check "deploy failed" failed; else check "deploy failed" passed; fi
check "still the version before" same "$(live)" "$G2"
check "history says rolled back" has "$(last_history)" "| rolled back |"
check "the app answers again" curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$TEST_APP_PORT/api/health/"

say "4. A failing migration stops before anything is switched"
if deploy deploy "$BADMIGRATION"; then check "deploy failed" failed; else check "deploy failed" passed; fi
check "still the version before" same "$(live)" "$G2"
check "history says failed before switch" has "$(last_history)" "failed before switch (migrations)"

say "5. Bad input and a missing image are refused before anything happens"
if deploy deploy "abc123" 2>/dev/null; then check "short sha refused" failed; else check "short sha refused" passed; fi
if deploy deploy "$(sha_for never-built)" 2>/dev/null; then check "missing image refused" failed; else check "missing image refused" passed; fi
if deploy deploy "$G3" 'github:x;rm:1:a' 2>/dev/null; then check "bad who refused" failed; else check "bad who refused" passed; fi
check "still the version before" same "$(live)" "$G2"

say "6. Rollback by hand"
deploy rollback | tee "$work/out6"
check "back to the last good version" same "$(live)" "$G1"
check "and the one left is now last good" same "$(cat "$DEPLOY_STATE_DIR/last-good")" "$G2"

say "7. Two deploys at once: the second waits for the first"
deploy deploy "$G3" >"$work/first.out" 2>&1 &
first=$!
sleep 0.5
deploy deploy "$G4" >"$work/second.out" 2>&1 &
second=$!
wait "$first" && wait "$second"
check "the second waited" grep -q "Another deploy is running" "$work/second.out"
check "both finished in order" same "$(live)" "$G4"

say "8. Status"
deploy status

kill "$probe_pid" 2>/dev/null || true
probe_pid=""
say "Measured"
grep -h "Live now:.*interrupted" "$work"/out* "$work/first.out" "$work/second.out" || true
awk '
  $1 == "down" && start == "" { start = $2 }
  $1 == "up" && start != "" { total += $2 - start; if ($2 - start > longest) longest = $2 - start; start = "" }
  END { printf "  The app did not answer for %.1f s in all (longest %.1f s) during steps 2 to 7.\n", total, longest }
' "$probe_log"

if ((failures > 0)); then
  printf '\n%s check(s) failed.\n' "$failures"
  exit 1
fi
printf '\nEvery check passed.\n'
