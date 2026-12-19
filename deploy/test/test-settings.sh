#!/usr/bin/env bash
# Tests for settings.sh, the Settings workflow's build-settings.py and deploy.sh's settings checks
# (ticket 46; the CRM's tests, for Solvix's files). On this machine only; nothing real restarts.
#
#   deploy/test/test-settings.sh
#
# settings.sh runs in a scratch folder beside a stand-in deploy.sh (records what it would restart;
# fails when told to) and a stand-in `docker` (records how the database password would be changed).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
deploy_dir="$(dirname "$here")"
builder="$(dirname "$deploy_dir")/.github/scripts/build-settings.py"
map="$deploy_dir/settings-map.txt"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
server="$work/server"
mkdir -p "$server" "$work/bin"
cp "$deploy_dir/settings.sh" "$map" "$server/"
cat >"$server/deploy.sh" <<'STAND_IN'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$(dirname "$0")/restarts"
[[ -f "$(dirname "$0")/fail-restart" ]] && { echo "not healthy"; exit 1; }
exit 0
STAND_IN
cat >"$work/bin/docker" <<'STAND_IN'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STAND_IN_DIR/docker-args"
cat >>"$STAND_IN_DIR/docker-stdin"
STAND_IN
chmod +x "$server/settings.sh" "$server/deploy.sh" "$work/bin/docker"
export PATH="$work/bin:$PATH" STAND_IN_DIR="$work"

failures=0
WHO="github:solvix-app:77:aayush-a"
# Every bundle carries one value with characters a shell or Compose could read as something else.
# shellcheck disable=SC2016 # kept literal on purpose
TRICKY='p$HOME a"b\\c#d ${X:-y} `id` ;|&<>'

check() {
  local what="$1"
  shift
  if "$@"; then printf '  ok   %s\n' "$what"; else printf '  FAIL %s\n' "$what"; failures=$((failures + 1)); fi
}
has() { [[ "$1" == *"$2"* ]]; }
lacks() { [[ "$1" != *"$2"* ]]; }
same() { [[ "$1" == "$2" ]]; }

# The secrets and variables GitHub would hold: every name in the map with a value of its own.
# Usage: values [NAME=value ...] (overrides); prints SECRETS_JSON and VARS_JSON lines for eval.
values() {
  python3 - "$map" "$@" <<'PY'
import json, shlex, sys
mp, overrides = sys.argv[1], dict(a.split("=", 1) for a in sys.argv[2:])
secrets, variables = {}, {}
for line in open(mp):
    w = line.split()
    if not w or w[0].startswith("#"):
        continue
    name, kind = w[0], w[2]
    value = {"POSTGRES_USER": "solvix", "POSTGRES_DB": "solvix"}.get(name, f"value-of-{name.lower()}-x7Q")
    value = overrides.pop(name, value)
    if value != "-":
        (secrets if kind == "secret" else variables)[name] = value
for name, value in overrides.items():
    secrets[name] = value
secrets["github_token"] = "ghs_not_a_setting"
secrets["DEPLOY_SSH_KEY"] = "not a setting either"
print("SECRETS_JSON=" + shlex.quote(json.dumps(secrets)))
print("VARS_JSON=" + shlex.quote(json.dumps(variables)))
PY
}
build() {
  # build [overrides...] > bundle
  local SECRETS_JSON VARS_JSON
  eval "$(values "SMTP_PASSWORD=$TRICKY" "$@")"
  SECRETS_JSON="$SECRETS_JSON" VARS_JSON="$VARS_JSON" python3 "$builder" "$map"
}
apply() {
  # apply <bundle file> [mode]; output in $out, status in $status
  status=0
  out="$("$server/settings.sh" apply "${2:-keep-db-password}" "$WHO" <"$1" 2>&1)" || status=$?
}
files_hash() { (cd "$server" && cat .env .env.postgres .env.app 2>/dev/null | sha1sum); }
restarts() { cat "$server/restarts" 2>/dev/null || true; }
clear_restarts() { rm -f "$server/restarts"; }

echo "1. The builder"
build >"$work/good" 2>"$work/err"
check "builds a bundle from every value" has "$(head -1 "$work/good")" "SOLVIX-SETTINGS 1"
check "says how many, not what" has "$(cat "$work/err")" "values not shown"
check "the SSH route's secrets and GitHub's token are left out" lacks "$(cat "$work/good")" "not a setting"
check "DATABASE_URL is never sent; the server makes it" lacks "$(cat "$work/good")" "DATABASE_URL"
builder_refuses() {
  local why="$1"
  shift
  local err status=0
  build "$@" >/dev/null 2>"$work/err" || status=$?
  err="$(cat "$work/err")"
  if ((status == 1)) && has "$err" "$why"; then printf '  ok   refuses: %s\n' "$why"; else
    printf '  FAIL refuses: %s (status %s: %s)\n' "$why" "$status" "$err"; failures=$((failures + 1)); fi
}
builder_refuses "SESSION_SECRET is missing" SESSION_SECRET=-
builder_refuses "TUNNEL_TOKEN is missing" TUNNEL_TOKEN=
builder_refuses "SEED_STUDENT_PASSWORD isn't a setting" SEED_STUDENT_PASSWORD=demo-password
builder_refuses "AI_STAND_IN isn't a setting" AI_STAND_IN=on
builder_refuses "SESSION_SECRET has a line break" "SESSION_SECRET=abc
FILE .env.app"
builder_refuses "SMTP_PASSWORD has a single quote" "SMTP_PASSWORD=it's"
builder_refuses "SESSION_SECRET is longer than 4096 bytes" "SESSION_SECRET=$(printf '%04097d' 0)"
# A secret saved as a variable (readable in GitHub's page).
SECRETS_JSON='{}' VARS_JSON='{"SESSION_SECRET": "x"}' python3 "$builder" "$map" >/dev/null 2>"$work/err" || true
check "refuses a secret saved as a variable" has "$(cat "$work/err")" "SESSION_SECRET is saved as a variable but must be a secret"
SECRETS_JSON='{"MAIL_FROM": "x"}' VARS_JSON='{}' python3 "$builder" "$map" >/dev/null 2>"$work/err" || true
check "refuses a variable saved as a secret" has "$(cat "$work/err")" "MAIL_FROM is saved as a secret"
check "a refusal never shows a value" lacks "$(cat "$work/err")" "value-of"

unmapped="$(grep -oE '^[A-Z][A-Z0-9_]+=' "$deploy_dir/sample.env" | tr -d = | while read -r n; do
  grep -qE "^${n}[[:space:]]" "$map" || echo "$n"; done)"
check "every name in sample.env is in settings-map.txt" same "$unmapped" ""

echo "2. The first settings"
build >"$work/good" 2>/dev/null
apply "$work/good"
check "accepted" same "$status" 0
check "all three files written" test -f "$server/.env" -a -f "$server/.env.postgres" -a -f "$server/.env.app"
check "each is mode 600" same "$(stat -c %a "$server/.env" "$server/.env.postgres" "$server/.env.app" | sort -u)" 600
check "values are written quoted, read literally" has "$(cat "$server/.env.app")" "SMTP_HOST='value-of-smtp_host-x7Q'"
check "a file gets only its own names" lacks "$(cat "$server/.env.postgres")" "SMTP_HOST"
# (In two parts, so no whole connection address is written here for the secret scan to find.)
check "the app gets DATABASE_URL, made from POSTGRES_*" has "$(cat "$server/.env.app")" "DATABASE_URL='postgres://solvix:"
check "with the password, the database service and the name" has "$(cat "$server/.env.app")" \
  "value-of-postgres_password-x7Q@postgres:5432/solvix'"
check "nothing restarts (nothing is live)" same "$(restarts)" ""
check "the output never shows a value" lacks "$out" "value-of"
check "bash reads a tricky value back exactly" same "$(bash -c 'set -a; source "$1"; printf %s "$SMTP_PASSWORD"' _ "$server/.env.app")" "$TRICKY"
real_docker="$(PATH="${PATH#"$work/bin:"}" command -v docker)"
printf 'services:\n  x:\n    image: busybox\n    env_file: .env.app\n' >"$server/c.yaml"
compose_value="$(cd "$server" && "$real_docker" compose -f c.yaml config --format json 2>/dev/null |
  python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["x"]["environment"]["SMTP_PASSWORD"].replace("$$", "$"), end="")')"
rm -f "$server/c.yaml"
# (`config` prints $ as $$ so its output can be read again; the container gets one $.)
check "Docker Compose reads it exactly" same "$compose_value" "$TRICKY"

echo "3. The same settings again"
apply "$work/good"
check "no change, nothing restarted" has "$out" "no change"
check "still nothing restarted" same "$(restarts)" ""

echo "4. One value changes"
build SESSION_SECRET=new-session-secret-1 >"$work/session" 2>/dev/null
apply "$work/session"
check "accepted" same "$status" 0
check "names the change" has "$out" "changed: SESSION_SECRET"
check "never the value" lacks "$out" "new-session-secret-1"
check "only the app and the worker restart" same "$(restarts)" "restart app worker $WHO"
check "the set before is kept for undo" has "$(cat "$server/settings.previous/.env.app")" "value-of-session_secret-x7Q"
check "the history has the names, not the value" has "$(tail -1 "$server/state/settings-history.log")" "SESSION_SECRET | ok"
clear_restarts
build SESSION_SECRET=new-session-secret-1 TUNNEL_TOKEN=new-tunnel >"$work/tunnel" 2>/dev/null
apply "$work/tunnel"
check "a new tunnel token restarts only the tunnel" same "$(restarts)" "restart cloudflared $WHO"
clear_restarts
build SESSION_SECRET=new-session-secret-1 TUNNEL_TOKEN=new-tunnel BACKUP_KEEP_DAYS=21 >"$work/keep" 2>/dev/null
apply "$work/keep"
check "a backup setting restarts nothing" same "$(restarts)" ""
check "and says why" has "$out" "Nothing needs a restart"

echo "5. Values that may not change"
before="$(files_hash)"
build SESSION_SECRET=new-session-secret-1 TUNNEL_TOKEN=new-tunnel BACKUP_KEEP_DAYS=21 SETTINGS_ENCRYPTION_KEY=other >"$work/fixed" 2>/dev/null
apply "$work/fixed"
check "a fixed key's change is refused" has "$out" "SETTINGS_ENCRYPTION_KEY can't change once set"
check "and nothing was written" same "$(files_hash)" "$before"
build SESSION_SECRET=new-session-secret-1 TUNNEL_TOKEN=new-tunnel BACKUP_KEEP_DAYS=21 POSTGRES_PASSWORD=new-db-password-0123456789abc >"$work/dbpass" 2>/dev/null
apply "$work/dbpass"
check "a new database password through Settings is refused" has "$out" "run the Database password workflow"
check "and nothing was written" same "$(files_hash)" "$before"
apply "$work/keep" change-db-password
check "the Database password workflow with the same password is refused" has "$out" "POSTGRES_PASSWORD is the same"

echo "6. Changing the database password"
clear_restarts
apply "$work/dbpass" change-db-password
check "accepted" same "$status" 0
check "PostgreSQL was asked first, by docker exec" has "$(cat "$work/docker-args")" "exec -i solvix-postgres-1"
check "the password went on standard input" has "$(cat "$work/docker-stdin")" "ALTER ROLE \"solvix\" WITH PASSWORD 'new-db-password-0123456789abc'"
check "never on a command line" lacks "$(cat "$work/docker-args")" "new-db-password"
check ".env.postgres has the new password" has "$(cat "$server/.env.postgres")" "POSTGRES_PASSWORD='new-db-password-0123456789abc'"
check "and the app's DATABASE_URL too" has "$(cat "$server/.env.app")" ":new-db-password-0123456789abc@postgres:5432/"
check "the app and the worker restart" same "$(restarts)" "restart app worker $WHO"
check "undo is refused after a password change" has "$("$server/settings.sh" undo "$WHO" 2>&1 || true)" "changed the database password"

echo "7. Undo"
clear_restarts
build SESSION_SECRET=new-session-secret-2 TUNNEL_TOKEN=new-tunnel BACKUP_KEEP_DAYS=21 POSTGRES_PASSWORD=new-db-password-0123456789abc >"$work/session2" 2>/dev/null
apply "$work/session2"
clear_restarts
out="$("$server/settings.sh" undo "$WHO" 2>&1)"
check "undone" has "$out" "undone; back to the settings before: SESSION_SECRET"
check "the key before is back" has "$(cat "$server/.env.app")" "SESSION_SECRET='new-session-secret-1'"
check "the app and the worker restart" same "$(restarts)" "restart app worker $WHO"
check "a second undo has nothing to undo" has "$("$server/settings.sh" undo "$WHO" 2>&1 || true)" "nothing to undo"

echo "8. Not healthy after the restart"
clear_restarts
touch "$server/fail-restart"
before="$(files_hash)"
apply "$work/session2"
rm -f "$server/fail-restart"
check "fails" same "$status" 1
check "the settings before are back" same "$(files_hash)" "$before"
check "says so" has "$out" "the old ones are back"
check "restarted twice (new, then old)" same "$(restarts | wc -l)" 2

echo "9. Bundles the server refuses (nothing written)"
before="$(files_hash)"
refused() {
  local why="$1" file="$2"
  apply "$file"
  if ((status == 2)) && has "$out" "$why" && [[ "$(files_hash)" == "$before" ]] && lacks "$out" "value-of"; then
    printf '  ok   refuses: %s\n' "$why"
  else
    printf '  FAIL refuses: %s (status %s: %s)\n' "$why" "$status" "$out"
    failures=$((failures + 1))
  fi
}
edit() { sed "$1" "$work/good" >"$work/bad"; }
edit '/^FILE .env.app/a AI_STAND_IN=on'; refused "AI_STAND_IN isn't in settings-map.txt" "$work/bad"
edit '/^FILE .env.app/a DATABASE_URL=postgres://x'; refused "DATABASE_URL isn't in settings-map.txt" "$work/bad"
edit '/^FILE .env.postgres/a SESSION_SECRET=x'; refused "SESSION_SECRET doesn't belong in .env.postgres" "$work/bad"
edit "s/^SMTP_HOST=.*/SMTP_HOST=it's/"; refused "single quote" "$work/bad"
edit 's/^SMTP_HOST=.*/SMTP_HOST=a\tb/'; refused "control character" "$work/bad"
edit 's/^SMTP_HOST=.*/SMTP_HOST=a\rb/'; refused "control character" "$work/bad"
edit 's/^SMTP_HOST=.*/SMTP_HOST=a\x00b/'; refused "NUL" "$work/bad"
edit 's/^SMTP_HOST=.*/SMTP_HOST=/'; refused "SMTP_HOST is empty" "$work/bad"
edit '/^SMTP_HOST=/d'; refused "required values missing: SMTP_HOST" "$work/bad"
edit '/^SMTP_HOST=/p'; refused "SMTP_HOST sent twice" "$work/bad"
edit 's/^FILE .env.app/FILE ..\/..\/etc\/x/'; refused "an unknown file" "$work/bad"
edit '/^END$/i FILE .env.app'; refused ".env.app sent twice" "$work/bad"
edit "\$d"; refused "stop before END" "$work/bad"
{ cat "$work/good"; echo "FILE .env"; } >"$work/bad"; refused "something after END" "$work/bad"
edit '1s/.*/SOLVIX-SETTINGS 2/'; refused "not a settings bundle" "$work/bad"
edit 's/^SMTP_HOST=/email_host=/'; refused "a bad name on line" "$work/bad"
edit 's/^SMTP_HOST=.*/just some words/'; refused "a line that isn't FILE" "$work/bad"
edit 's/^POSTGRES_USER=.*/POSTGRES_USER=Solvix;drop/'; refused "POSTGRES_USER must be" "$work/bad"
edit 's/^POSTGRES_DB=.*/POSTGRES_DB=solvix-db/'; refused "POSTGRES_DB must be" "$work/bad"
edit 's/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=short-password/'; refused "POSTGRES_PASSWORD must be 24 or more" "$work/bad"
edit 's/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=a-long-password-with-an-@-and-a-colon:x/'; refused "POSTGRES_PASSWORD must be 24 or more" "$work/bad"
printf '%s' "$(cat "$work/good")" >"$work/bad"; refused "don't end with a line break" "$work/bad"
{ cat "$work/good"; head -c 70000 /dev/zero | tr '\0' 'a'; } >"$work/bad"; refused "too big" "$work/bad"
: >"$work/bad"; refused "no settings were sent" "$work/bad"
check "a bad who is refused" has "$("$server/settings.sh" apply keep-db-password 'x;id' <"$work/good" 2>&1 || true)" "bad who"

echo "10. deploy.sh stops when a settings file is missing"
mkdir -p "$work/deploy"
cp "$deploy_dir/deploy.sh" "$work/deploy/"
printf 'services:\n  postgres:\n    image: busybox\n    env_file: .env.postgres\n  app:\n    image: busybox\n    env_file: .env.app\n' >"$work/deploy/compose.prod.yaml"
touch "$work/deploy/.env" "$work/deploy/.env.postgres"
out="$( (cd "$work/deploy" && REGISTRY=x ./deploy.sh status) 2>&1)" || true
check "names the missing file and what to do" has "$out" "missing on the server: .env.app. Run the Settings workflow"
touch "$work/deploy/.env.app"
out="$(cd "$work/deploy" && REGISTRY=x ./deploy.sh restart app worker server:tester 2>&1)"
check "restart with nothing live just says so" has "$out" "Nothing is live yet"
out="$( (cd "$work/deploy" && REGISTRY=x ./deploy.sh restart postgres) 2>&1)" || true
check "restart refuses an unknown service" has "$out" "deploy.sh restart"
rm -f "$server/.env.app"
out="$("$server/settings.sh" check 2>&1)" || true
check "settings.sh check names it too" has "$out" "Missing on the server: .env.app"

if ((failures > 0)); then
  printf '\n%s check(s) failed.\n' "$failures"
  exit 1
fi
printf '\nEvery check passed.\n'
