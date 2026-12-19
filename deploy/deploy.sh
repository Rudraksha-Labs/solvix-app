#!/usr/bin/env bash
# Deploy, go back and look, on the server (ticket 46; decision 206). Follows the CRM's deploy.sh.
#
#   ./deploy.sh deploy <sha>    [who] [reason=<base64url>]
#   ./deploy.sh rollback        [who] [reason=<base64url>]
#   ./deploy.sh status
#   ./deploy.sh restart <app|worker|cloudflared>... [who]
#
# A sha is the full 40-character commit CI built; the image is $REGISTRY/solvix-app:<sha> (one
# image runs as the app, the worker and the migrate step). `who` is what started it:
# github:<repo>:<run id>:<actor> (from ci-entry.sh) or server:<user> (the default). `reason` is an
# optional note, base64url-encoded so it passes the locked SSH key's checks.
#
# A deploy: one at a time (a lock); checks that the image exists; pulls it while the old version
# runs; starts the database and the tunnel if they aren't running; copies the database and runs the
# migrate step (a migration that fails stops it here, before anything is switched); switches the
# app and the worker and waits until the app is healthy. If it isn't healthy in time, it switches
# back to the version that was running and fails. A deploy never logs anyone out: .env.app is
# never touched here.
#
# `restart` starts the named services again on the live version so they read changed settings; it
# is what settings.sh runs after the Settings workflow wrote new values.
#
# Needs deploy/.env (REGISTRY, REGISTRY_USER, REGISTRY_TOKEN, TUNNEL_TOKEN, ...), .env.postgres and
# .env.app beside this script, all written by settings.sh from GitHub's production-settings
# environment; a deploy stops at once when one is missing. State is kept in deploy/state/.
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"

COMPOSE_FILE_NAME="${COMPOSE_FILE_NAME:-compose.prod.yaml}"
STATE_DIR="${DEPLOY_STATE_DIR:-state}"
HEALTH_WAIT_SECONDS="${HEALTH_WAIT_SECONDS:-120}"
LOCK_WAIT_SECONDS="${LOCK_WAIT_SECONDS:-600}"
KEPT_DUMPS=5
SHA_PATTERN='^[0-9a-f]{40}$'
WHO_PATTERN='^(github:[A-Za-z0-9._-]+:[0-9]+:[A-Za-z0-9-]+|server:[A-Za-z0-9._-]+)$'
REASON_PATTERN='^reason=[A-Za-z0-9_-]+$'
MAX_REASON_LENGTH=407

say() { printf '%s\n' "$*"; }
fail() {
  printf 'Deploy stopped: %s\n' "$*" >&2
  exit 1
}

usage() {
  sed -n '4,7p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 2
}

# --- Settings -------------------------------------------------------------------------------

# Every env file the compose file names, and deploy/.env itself, must be there before anything runs.
check_settings_files() {
  local missing=() file
  if [[ -z "${DEPLOY_ENV_FILE:-}" && ! -f .env ]]; then missing+=(.env); fi
  while read -r file; do
    [[ -n "$file" && ! -f "$file" ]] && missing+=("$file")
  done < <(sed -n 's/^[[:space:]]*env_file:[[:space:]]*\([^[:space:]#]*\).*/\1/p' "$COMPOSE_FILE_NAME" | sort -u)
  if ((${#missing[@]} > 0)); then
    fail "missing on the server: ${missing[*]}. Run the Settings workflow first."
  fi
}

load_settings() {
  check_settings_files
  local env_file="${DEPLOY_ENV_FILE:-.env}"
  if [[ -f "$env_file" ]]; then
    set -a
    # shellcheck source=/dev/null
    source "$env_file"
    set +a
  fi
  : "${REGISTRY:?Put REGISTRY in deploy/.env}"
  BACKUP_DIR="${BACKUP_DIR:-/opt/solvix/backups/deploy}"
  mkdir -p "$STATE_DIR"
  compose=(docker compose -f "$COMPOSE_FILE_NAME")
}

image_of() { printf '%s/solvix-app:%s' "$REGISTRY" "$1"; }

# --- State: current, last-good, history ------------------------------------------------------

read_sha() {
  # Prints the sha in a state file, or nothing.
  local file="$STATE_DIR/$1" sha=""
  if [[ -f "$file" ]]; then
    read -r sha <"$file" || true
    [[ "$sha" =~ $SHA_PATTERN ]] && printf '%s' "$sha"
  fi
  return 0
}

write_sha() { printf '%s\n' "$2" >"$STATE_DIR/$1.new" && mv "$STATE_DIR/$1.new" "$STATE_DIR/$1"; }

describe() { if [[ -z "$1" ]]; then printf 'none'; else printf '%s' "${1:0:12}"; fi; }

# The note from `reason=<base64url>`, decoded and cut to plain, printable words.
decode_reason() {
  local encoded="${1#reason=}"
  encoded="${encoded//-/+}"
  encoded="${encoded//_//}"
  while ((${#encoded} % 4)); do encoded+="="; done
  printf '%s' "$encoded" | base64 -d 2>/dev/null | LC_ALL=C tr -cd "A-Za-z0-9 .,:;()'/_-" | cut -c1-120
}

history_line() {
  # what, old, new, result, interrupted ("<least> <most>" seconds), dump file
  local utc nepal
  utc="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  nepal="$(TZ=Asia/Kathmandu date '+%Y-%m-%d %H:%M NPT')"
  printf '%s | %s | %s | %s | before: %s | after: %s | %s | interrupted %s | dump: %s | reason: %s\n' \
    "$utc" "$nepal" "$who" "$1" "$2" "$3" "$4" "$(describe_gap "$5")" "${6:-none}" "${reason:-none}" \
    >>"$STATE_DIR/history.log"
}

# --- Registry and images ---------------------------------------------------------------------

log_in_to_registry() {
  if [[ -n "${REGISTRY_TOKEN:-}" ]]; then
    printf '%s' "$REGISTRY_TOKEN" |
      docker login "${REGISTRY%%/*}" --username "${REGISTRY_USER:?Put REGISTRY_USER in deploy/.env}" \
        --password-stdin >/dev/null
  fi
}

check_image() {
  local insecure=()
  # REGISTRY_INSECURE=1 only for the local registry of test/try-deploy.sh (plain http).
  [[ "${REGISTRY_INSECURE:-}" == 1 ]] && insecure=(--insecure)
  if ! docker manifest inspect "${insecure[@]}" "$(image_of "$1")" >/dev/null 2>&1; then
    fail "there is no image for $1 in the registry. Build it first (the manual Deploy workflow does)."
  fi
}

pull_image() { docker pull --quiet "$(image_of "$1")" >/dev/null; }

# Keep only the images of the live version and the last good one, so `rollback` needs no download.
prune_images() {
  local keep=() sha ref
  for sha in "$(read_sha current)" "$(read_sha last-good)"; do
    [[ -n "$sha" ]] && keep+=("$(image_of "$sha")")
  done
  while read -r ref; do
    [[ -z "$ref" ]] && continue
    if [[ ! " ${keep[*]} " =~ \ ${ref}\  ]]; then docker image rm "$ref" >/dev/null 2>&1 || true; fi
  done < <(docker image ls --format '{{.Repository}}:{{.Tag}}' "$REGISTRY/solvix-app")
  docker image prune -f >/dev/null
}

# --- Database copy and migrations -------------------------------------------------------------

dump_database() {
  mkdir -p "$BACKUP_DIR"
  local name file
  name="deploy-$(date -u '+%Y%m%dT%H%M%SZ')-$(describe "$1").dump"
  file="$BACKUP_DIR/$name"
  say "Copying the database to $file..." >&2
  if ! "${compose[@]}" --profile dump run --rm -T dbdump >"$file.partial" || [[ ! -s "$file.partial" ]]; then
    rm -f -- "$file.partial"
    return 1
  fi
  mv -- "$file.partial" "$file"
  # Keep the last few deploy copies only.
  find "$BACKUP_DIR" -maxdepth 1 -type f -name 'deploy-*.dump' -printf '%T@ %p\n' |
    sort -rn | tail -n "+$((KEPT_DUMPS + 1))" | cut -d' ' -f2- |
    while read -r old; do rm -f -- "$old"; done
  printf '%s' "$name"
}

run_migrations() {
  local started=$SECONDS
  say "Running the migrate step..."
  if ! "${compose[@]}" --profile migrate run --rm migrate; then return 1; fi
  say "The migrate step took $((SECONDS - started)) s."
}

# --- Switching --------------------------------------------------------------------------------

# Switch app and worker to APP_IMAGE and wait until the app is healthy. Prints how long nothing
# answered, as "<least> <most>" seconds: the least is from the new container starting to being
# healthy; the most is the whole switch, stopping the old one included.
switch() {
  local started=$SECONDS ok=0
  "${compose[@]}" up -d --no-deps --wait --wait-timeout "$HEALTH_WAIT_SECONDS" app worker >&2 || ok=1
  local most=$((SECONDS - started)) least
  least="$(seconds_since_start app)"
  ((least > most)) && least=$most
  printf '%s %s' "$least" "$most"
  return "$ok"
}

# Whole seconds since the service's container started (0 if it can't be told).
seconds_since_start() {
  local id started_at
  id="$("${compose[@]}" ps -q "$1" 2>/dev/null | head -n 1)"
  started_at="$(docker inspect -f '{{.State.StartedAt}}' "$id" 2>/dev/null || true)"
  if [[ -z "$started_at" ]]; then
    printf '0'
    return
  fi
  printf '%s' "$(($(date +%s) - $(date -d "$started_at" +%s)))"
}

describe_gap() { printf '%s-%ss' "${1% *}" "${1#* }"; }

use_image() {
  APP_IMAGE="$(image_of "$1")"
  export APP_IMAGE
}

has_service() { grep -qx "$1" < <("${compose[@]}" config --services); }

# The database and the tunnel run all the time and are never switched by a deploy; this only
# starts them when they aren't running (the first deploy, or after a reboot). The tunnel starts
# first and on its own: it also carries GitHub's way in, so it must run even when the app doesn't.
start_database_and_tunnel() {
  if has_service cloudflared; then "${compose[@]}" up -d --no-deps cloudflared >&2; fi
  if has_service postgres; then
    "${compose[@]}" up -d --no-deps --wait --wait-timeout "$HEALTH_WAIT_SECONDS" postgres >&2 ||
      fail "the database didn't start; nothing was switched."
  fi
}

# Put the version that was running back; true when it is healthy again.
switch_back() {
  if [[ -z "$1" ]]; then
    say "Nothing to go back to: this was the first deploy." >&2
    return 1
  fi
  say "Not healthy in time. Going back to $(describe "$1")..." >&2
  use_image "$1"
  switch >/dev/null
}

# --- Commands ---------------------------------------------------------------------------------

take_lock() {
  # settings.sh already holds the lock when it asks for a restart.
  [[ "${DEPLOY_LOCK_HELD:-}" == 1 ]] && return 0
  exec 9>"$STATE_DIR/lock"
  if ! flock -n 9; then
    say "Another deploy is running; waiting up to $LOCK_WAIT_SECONDS s for it to finish..."
    flock -w "$LOCK_WAIT_SECONDS" 9 || fail "another deploy is still running after $LOCK_WAIT_SECONDS s. Try again later."
  fi
}

deploy() {
  local new="$1" old
  old="$(read_sha current)"
  say "Deploying: $(describe "$old") -> $(describe "$new")"
  log_in_to_registry
  check_image "$new"
  say "Pulling the image (the running version keeps going)..."
  pull_image "$new"
  use_image "$new"
  start_database_and_tunnel

  local dump=""
  if ! dump="$(dump_database "$new")"; then
    history_line deploy "$(describe "$old")" "$(describe "$new")" "failed before switch (database copy)" "0 0"
    fail "the database copy failed, so nothing was migrated or switched."
  fi
  if ! run_migrations; then
    history_line deploy "$(describe "$old")" "$(describe "$new")" "failed before switch (migrations)" "0 0" "$dump"
    fail "the migrate step failed; the running version was left untouched."
  fi

  local took
  say "Switching the app and the worker..."
  if ! took="$(switch)"; then
    local result="rolled back"
    switch_back "$old" || result="failed (going back failed too)"
    history_line deploy "$(describe "$old")" "$(describe "$new")" "$result" "$took" "$dump"
    fail "the new version wasn't healthy within $HEALTH_WAIT_SECONDS s; $result. Live now: $(describe "$old")."
  fi
  if [[ -n "$old" && "$old" != "$new" ]]; then write_sha last-good "$old"; fi
  write_sha current "$new"
  history_line deploy "$(describe "$old")" "$(describe "$new")" "ok" "$took" "$dump"
  prune_images
  say "Deployed. Live now: $(describe "$new") (interrupted $(describe_gap "$took"))."
}

rollback() {
  local current good took
  current="$(read_sha current)"
  good="$(read_sha last-good)"
  [[ -z "$good" ]] && fail "there is no earlier good version to go back to."
  say "Going back: $(describe "$current") -> $(describe "$good")"
  use_image "$good"
  if ! took="$(switch)"; then
    history_line rollback "$(describe "$current")" "$(describe "$good")" "failed (put the version before back)" "$took"
    switch_back "$current" || true
    fail "the earlier version wasn't healthy within $HEALTH_WAIT_SECONDS s; the version before was put back."
  fi
  # The version we left was healthy, so it becomes the one to go back to.
  [[ -n "$current" ]] && write_sha last-good "$current"
  write_sha current "$good"
  history_line rollback "$(describe "$current")" "$(describe "$good")" "ok" "$took"
  say "Went back. Live now: $(describe "$good") (interrupted $(describe_gap "$took"))."
}

# Start the named services again on the live version (they read their env files only when started).
restart_services() {
  local current
  current="$(read_sha current)"
  if [[ -z "$current" ]]; then
    say "Nothing is live yet; the first deploy starts everything with these settings."
    return 0
  fi
  use_image "$current"
  local apps=() service tunnel=false
  for service in "$@"; do
    if [[ "$service" == cloudflared ]]; then tunnel=true; else apps+=("$service"); fi
  done
  if ((${#apps[@]} > 0)); then
    say "Restarting ${apps[*]} with the new settings..."
    "${compose[@]}" up -d --no-deps --force-recreate --wait --wait-timeout "$HEALTH_WAIT_SECONDS" "${apps[@]}" ||
      fail "${apps[*]} weren't healthy within $HEALTH_WAIT_SECONDS s after the restart."
  fi
  if $tunnel && has_service cloudflared; then
    say "Restarting the tunnel..."
    "${compose[@]}" up -d --no-deps --force-recreate cloudflared >&2
  fi
  history_line restart "$(describe "$current")" "$(describe "$current")" "ok (settings: $*)" "0 0"
  say "Restarted: $*."
}

status() {
  say "Live now:  $(describe "$(read_sha current)")"
  say "Last good: $(describe "$(read_sha last-good)")"
  say "Last 10 deploys:"
  if [[ -f "$STATE_DIR/history.log" ]]; then tail -n 10 "$STATE_DIR/history.log"; else say "  none yet"; fi
}

# --- Arguments --------------------------------------------------------------------------------

check_sha() { [[ "$1" =~ $SHA_PATTERN ]] || fail "\"$1\" must be a full 40-character commit SHA."; }

# The optional [who] [reason=...] after a command's own values.
read_extras() {
  who="server:${USER:-unknown}"
  reason=""
  if (($# > 0)) && [[ "$1" != reason=* ]]; then
    [[ "$1" =~ $WHO_PATTERN ]] || fail "who started it must look like github:<repo>:<run>:<actor> or server:<user>."
    who="$1"
    shift
  fi
  if (($# > 0)); then
    [[ "$1" =~ $REASON_PATTERN && ${#1} -le $MAX_REASON_LENGTH ]] || fail "the reason must be reason=<base64url>."
    reason="$(decode_reason "$1")"
    shift
  fi
  (($# == 0)) || usage
}

main() {
  (($# > 0)) || usage
  local command="$1"
  shift
  case "$command" in
    deploy)
      (($# >= 1)) || usage
      check_sha "$1"
      local sha="$1"
      shift
      read_extras "$@"
      load_settings
      take_lock
      deploy "$sha"
      ;;
    rollback)
      read_extras "$@"
      load_settings
      take_lock
      rollback
      ;;
    status)
      (($# == 0)) || usage
      load_settings
      status
      ;;
    restart)
      local services=()
      while (($# > 0)) && [[ "$1" =~ ^(app|worker|cloudflared)$ ]]; do
        services+=("$1")
        shift
      done
      ((${#services[@]} > 0)) || usage
      read_extras "$@"
      load_settings
      take_lock
      restart_services "${services[@]}"
      ;;
    *) usage ;;
  esac
}

main "$@"
