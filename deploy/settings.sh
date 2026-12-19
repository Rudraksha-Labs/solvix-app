#!/usr/bin/env bash
# Write the production settings that GitHub's Settings workflow sends (ticket 46; follows the
# CRM's settings.sh).
#
#   settings.sh apply <keep-db-password|change-db-password> <who> [reason=<base64url>]   < bundle
#   settings.sh undo  <who> [reason=<base64url>]
#   settings.sh check                      fails unless every settings file is there
#
# Run by ci-entry.sh (the locked deploy key), or by hand on the server. The values live in GitHub
# (solvix-app's `production-settings` environment, behind the owner's approval); this script only
# checks and writes them. The bundle on standard input is, line by line:
#
#   SOLVIX-SETTINGS 1
#   FILE <.env|.env.postgres|.env.app>
#   NAME=VALUE            (any number, for the file above)
#   ...                   (every file once, each with all of its required names)
#   END
#
# Every name must be in settings-map.txt (beside this script) for that file; every value is one
# line of printable characters without a single quote, at most 4096 bytes. Anything else refuses
# the whole bundle and writes nothing. Names marked `fixed` can't change once set; the database
# password (`dbpass`) changes only with change-db-password, which first changes it in PostgreSQL.
#
# Files are written whole and atomically (mode 600) as NAME='VALUE', which both Docker Compose and
# bash read literally. .env.app also gets DATABASE_URL, made here from POSTGRES_DB, POSTGRES_USER
# and POSTGRES_PASSWORD, so the password is kept in one place. The set they replace is kept in
# settings.previous/ for one `undo`. Then only what reads a changed file is restarted (deploy.sh
# restart): the app and the worker for .env.app, the tunnel for TUNNEL_TOKEN. If that isn't
# healthy, the old settings are put back and restarted. Values are never printed or logged.
set -euo pipefail
export LC_ALL=C

here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
cd "$here"

MAP_FILE="${SETTINGS_MAP_FILE:-$here/settings-map.txt}"
STATE_DIR="${DEPLOY_STATE_DIR:-$here/state}"
PREVIOUS_DIR="${SETTINGS_PREVIOUS_DIR:-$here/settings.previous}"
LOCK_WAIT_SECONDS="${LOCK_WAIT_SECONDS:-600}"
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-solvix-postgres-1}"
readonly FILES=(.env .env.postgres .env.app)
readonly MAX_BUNDLE_BYTES=65536
readonly MAX_VALUE_BYTES=4096
readonly NAME_PATTERN='^[A-Z][A-Z0-9_]{0,63}$'
readonly WHO_PATTERN='^(github:[A-Za-z0-9._-]+:[0-9]+:[A-Za-z0-9-]+|server:[A-Za-z0-9._-]+)$'
# No {m,n} above 255: musl's regex refuses them, so lengths are checked apart.
readonly REASON_PATTERN='^reason=[A-Za-z0-9_-]+$'
readonly DB_USER_PATTERN='^[a-z_][a-z0-9_]{0,62}$'
# It goes into DATABASE_URL unescaped, so only characters an address may hold as they are.
readonly DB_PASSWORD_PATTERN='^[A-Za-z0-9_-]+$'
readonly MIN_DB_PASSWORD_LENGTH=24

say() { printf '%s\n' "$*"; }
note() {
  # One line for the server's log (journal) and the run's output; never a value.
  if command -v logger >/dev/null 2>&1; then logger -t solvix-settings "$1: $2" || true; fi
  printf '%s settings: %s\n' "$1" "$2"
}
refuse() {
  note ERROR "refused ($1); nothing was written"
  exit 2
}
usage() {
  sed -n '4,6p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 2
}

# --- The map ------------------------------------------------------------------------------------

declare -A MAP_FILES=() MAP_NEED=() MAP_RULE=()
load_map() {
  [[ -f "$MAP_FILE" ]] || refuse "settings-map.txt is missing beside settings.sh"
  local name files kind need rule extra
  while read -r name files kind need rule extra; do
    [[ -z "$name" || "$name" == \#* ]] && continue
    [[ "$name" =~ $NAME_PATTERN && -n "$rule" && -z "$extra" ]] || refuse "settings-map.txt has a bad line"
    [[ "$kind" == secret || "$kind" == var ]] || refuse "settings-map.txt has a bad kind"
    [[ "$need" == required || "$need" == optional ]] || refuse "settings-map.txt has a bad need"
    [[ "$rule" == - || "$rule" == fixed || "$rule" == dbpass ]] || refuse "settings-map.txt has a bad rule"
    MAP_FILES[$name]=",$files,"
    MAP_NEED[$name]="$need"
    MAP_RULE[$name]="$rule"
  done <"$MAP_FILE"
}

is_settings_file() {
  local file
  for file in "${FILES[@]}"; do [[ "$1" == "$file" ]] && return 0; done
  return 1
}

# --- Reading what is on the server ---------------------------------------------------------------

# The value of NAME in FILE as stored (NAME='VALUE' or a hand-written NAME=VALUE); empty if none.
stored_value() {
  local file="$1" name="$2" line value
  [[ -f "$file" ]] || return 0
  line="$(grep -m1 -E "^${name}=" -- "$file" || true)"
  value="${line#*=}"
  if [[ "$value" == \'*\' && ${#value} -ge 2 ]]; then value="${value:1:${#value}-2}"; fi
  printf '%s' "$value"
}

# --- Checking the bundle -----------------------------------------------------------------------

declare -A NEW=()   # "<file>|<name>" -> value
declare -A SEEN_FILE=()
read_bundle() {
  local bundle="$1"
  local size
  size="$(wc -c <"$bundle")"
  ((size > 0)) || refuse "no settings were sent"
  ((size <= MAX_BUNDLE_BYTES)) || refuse "the settings are too big"
  if [[ "$(LC_ALL=C tr -d '\000' <"$bundle" | wc -c)" != "$size" ]]; then refuse "a NUL byte"; fi
  [[ "$(tail -c 1 "$bundle" | od -An -c | tr -d ' ')" == '\n' ]] || refuse "the settings don't end with a line break"

  local line number=0 file="" ended=false name value
  while IFS= read -r line; do
    number=$((number + 1))
    $ended && refuse "something after END"
    if [[ "$line" =~ [[:cntrl:]] ]]; then refuse "a control character on line $number"; fi
    if ((number == 1)); then
      [[ "$line" == "SOLVIX-SETTINGS 1" ]] || refuse "not a settings bundle"
      continue
    fi
    case "$line" in
      END) ended=true ;;
      "FILE "*)
        file="${line#FILE }"
        is_settings_file "$file" || refuse "an unknown file on line $number"
        [[ -z "${SEEN_FILE[$file]:-}" ]] || refuse "$file sent twice"
        SEEN_FILE[$file]=1
        ;;
      *=*)
        [[ -n "$file" ]] || refuse "a value before any FILE line"
        name="${line%%=*}"
        value="${line#*=}"
        [[ "$name" =~ $NAME_PATTERN ]] || refuse "a bad name on line $number"
        [[ -n "${MAP_FILES[$name]:-}" ]] || refuse "$name isn't in settings-map.txt"
        [[ "${MAP_FILES[$name]}" == *",$file,"* ]] || refuse "$name doesn't belong in $file"
        [[ -z "${NEW[$file|$name]+x}" ]] || refuse "$name sent twice for $file"
        [[ -n "$value" ]] || refuse "$name is empty (leave an optional value out instead)"
        ((${#value} <= MAX_VALUE_BYTES)) || refuse "$name is too long"
        [[ "$value" != *\'* ]] || refuse "$name has a single quote, which isn't allowed"
        NEW[$file|$name]="$value"
        ;;
      *) refuse "a line that isn't FILE, NAME=VALUE or END (line $number)" ;;
    esac
  done <"$bundle"
  $ended || refuse "the settings stop before END"

  local missing=() name_ f
  for f in "${FILES[@]}"; do
    [[ -n "${SEEN_FILE[$f]:-}" ]] || refuse "$f is missing from the settings"
  done
  for name_ in "${!MAP_FILES[@]}"; do
    [[ "${MAP_NEED[$name_]}" == required ]] || continue
    for f in "${FILES[@]}"; do
      if [[ "${MAP_FILES[$name_]}" == *",$f,"* && -z "${NEW[$f|$name_]+x}" ]]; then missing+=("$name_"); break; fi
    done
  done
  if ((${#missing[@]} > 0)); then
    refuse "required values missing: $(printf '%s\n' "${missing[@]}" | sort | tr '\n' ' ' | sed 's/ $//')"
  fi
  # A name in several files must be the same everywhere.
  for name_ in "${!MAP_FILES[@]}"; do
    local first="" have=false
    for f in "${FILES[@]}"; do
      [[ -n "${NEW[$f|$name_]+x}" ]] || continue
      if ! $have; then first="${NEW[$f|$name_]}"; have=true
      elif [[ "${NEW[$f|$name_]}" != "$first" ]]; then refuse "$name_ differs between files"; fi
    done
  done
  local db_user="${NEW[.env.postgres|POSTGRES_USER]}" db_name="${NEW[.env.postgres|POSTGRES_DB]}"
  local db_password="${NEW[.env.postgres|POSTGRES_PASSWORD]}"
  [[ "$db_user" =~ $DB_USER_PATTERN ]] || refuse "POSTGRES_USER must be small letters, digits and _"
  [[ "$db_name" =~ $DB_USER_PATTERN ]] || refuse "POSTGRES_DB must be small letters, digits and _"
  [[ "$db_password" =~ $DB_PASSWORD_PATTERN && ${#db_password} -ge $MIN_DB_PASSWORD_LENGTH ]] ||
    refuse "POSTGRES_PASSWORD must be $MIN_DB_PASSWORD_LENGTH or more letters, digits, _ or - (openssl rand -hex 24)"
}

# --- Writing ---------------------------------------------------------------------------------

# The new contents of one file, in the map's order.
render() {
  local file="$1" name
  printf "# Written by settings.sh from GitHub's production-settings; change values there, not here.\n"
  while read -r name _; do
    [[ -z "$name" || "$name" == \#* ]] && continue
    if [[ -n "${NEW[$file|$name]+x}" ]]; then printf "%s='%s'\n" "$name" "${NEW[$file|$name]}"; fi
  done <"$MAP_FILE"
  if [[ "$file" == .env.app ]]; then
    printf "DATABASE_URL='postgres://%s:%s@postgres:5432/%s'\n" "${NEW[.env.postgres|POSTGRES_USER]}" \
      "${NEW[.env.postgres|POSTGRES_PASSWORD]}" "${NEW[.env.postgres|POSTGRES_DB]}"
  fi
}

write_file() {
  # write_file <target> <source>: replaced in one step, never half-written, mode 600.
  local target="$1" source="$2"
  (umask 077 && cat -- "$source" >"$target.new")
  chmod 600 "$target.new"
  mv -f -- "$target.new" "$target"
}

take_lock() {
  mkdir -p "$STATE_DIR"
  exec 9>"$STATE_DIR/lock"
  if ! flock -n 9; then
    say "A deploy is running; waiting up to $LOCK_WAIT_SECONDS s for it to finish..."
    flock -w "$LOCK_WAIT_SECONDS" 9 || refuse "a deploy is still running after $LOCK_WAIT_SECONDS s"
  fi
}

# What restarts for the changed "<file>|<name>" entries given.
services_for() {
  local entry services=()
  for entry in "$@"; do
    case "$entry" in
      .env.app\|*) services+=(app worker) ;;
      .env.postgres\|POSTGRES_PASSWORD) services+=(app worker) ;;
      .env\|TUNNEL_TOKEN) services+=(cloudflared) ;;
    esac
  done
  ((${#services[@]} > 0)) && printf '%s\n' "${services[@]}" | awk '!seen[$0]++' | tr '\n' ' ' | sed 's/ $//'
  return 0
}

restart() {
  # restart <who> <service>...; true when they are healthy (or nothing is live yet).
  local who="$1"
  shift
  (($# > 0)) || return 0
  DEPLOY_LOCK_HELD=1 DEPLOY_STATE_DIR="$STATE_DIR" "$here/deploy.sh" restart "$@" "$who"
}

change_database_password() {
  # ALTER ROLE inside the database container, the SQL on standard input (never a command line).
  local user="$1" password="$2"
  say "Changing the database password in PostgreSQL first..."
  if ! printf "SET log_statement = 'none';\nSET log_min_duration_statement = -1;\nALTER ROLE \"%s\" WITH PASSWORD '%s';\n" \
    "$user" "$password" |
    docker exec -i "$POSTGRES_CONTAINER" sh -c 'psql -q -v ON_ERROR_STOP=1 --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" >/dev/null'; then
    refuse "PostgreSQL didn't take the new password"
  fi
}

history() {
  # who, what, names, result, reason
  local reason_text=""
  [[ -n "$5" ]] && reason_text="$(decode_reason "$5")"
  printf '%s | %s | %s | %s | %s | reason: %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$1" "$2" "${3:-none}" "$4" \
    "${reason_text:-none}" >>"$STATE_DIR/settings-history.log"
}

decode_reason() {
  local encoded="${1#reason=}"
  encoded="${encoded//-/+}"
  encoded="${encoded//_//}"
  while ((${#encoded} % 4)); do encoded+="="; done
  printf '%s' "$encoded" | base64 -d 2>/dev/null | LC_ALL=C tr -cd "A-Za-z0-9 .,:;()'/_-" | cut -c1-120
}

snapshot() {
  # Keep the set on the server now, for one undo.
  rm -rf -- "$PREVIOUS_DIR.new"
  (umask 077 && mkdir -p "$PREVIOUS_DIR.new")
  local f
  for f in "${FILES[@]}"; do [[ -f "$f" ]] && cp -p -- "$f" "$PREVIOUS_DIR.new/$f"; done
  rm -rf -- "$PREVIOUS_DIR"
  mv -- "$PREVIOUS_DIR.new" "$PREVIOUS_DIR"
}

# Put the files from DIR back (a file DIR doesn't have is removed); used by undo and after a
# failed restart.
put_back() {
  local dir="$1" f
  for f in "${FILES[@]}"; do
    if [[ -f "$dir/$f" ]]; then write_file "$f" "$dir/$f"; else rm -f -- "$f"; fi
  done
}

# --- Commands --------------------------------------------------------------------------------

apply() {
  local mode="$1" who="$2" reason="${3:-}"
  [[ "$mode" == keep-db-password || "$mode" == change-db-password ]] || usage
  load_map
  WORK="$(mktemp -d)"
  trap 'rm -rf -- "$WORK"' EXIT
  local work="$WORK"
  head -c $((MAX_BUNDLE_BYTES + 1)) >"$work/bundle"
  read_bundle "$work/bundle"
  take_lock

  # What changes, and whether it may.
  local changed=() changed_names=() f name old new_value first_time=true
  for f in "${FILES[@]}"; do [[ -f "$f" ]] && first_time=false; done
  for f in "${FILES[@]}"; do
    render "$f" >"$work/$f"
    while read -r name _; do
      [[ -z "$name" || "$name" == \#* || "${MAP_FILES[$name]:-}" != *",$f,"* ]] && continue
      old="$(stored_value "$f" "$name")"
      new_value="${NEW[$f|$name]:-}"
      [[ "$old" == "$new_value" ]] && continue
      changed+=("$f|$name")
      [[ " ${changed_names[*]} " == *" $name "* ]] || changed_names+=("$name")
      if [[ -n "$old" && "${MAP_RULE[$name]}" == fixed ]]; then
        refuse "$name can't change once set (it would break stored data); change it by hand on the server only if you are sure"
      fi
    done <"$MAP_FILE"
  done

  local password_changes=false
  [[ " ${changed_names[*]} " == *" POSTGRES_PASSWORD "* ]] && ! $first_time &&
    [[ -n "$(stored_value .env.postgres POSTGRES_PASSWORD)" ]] && password_changes=true
  if $password_changes && [[ "$mode" != change-db-password ]]; then
    refuse "POSTGRES_PASSWORD differs from the server's; run the Database password workflow to change it"
  fi
  if ! $password_changes && [[ "$mode" == change-db-password ]]; then
    refuse "the Database password workflow was run but POSTGRES_PASSWORD is the same"
  fi

  if ((${#changed[@]} == 0)) && cmp -s "$work/.env.app" .env.app && cmp -s "$work/.env" .env \
    && cmp -s "$work/.env.postgres" .env.postgres; then
    note INFO "no change (by $who)"
    history "$who" apply "" "no change" "$reason"
    return 0
  fi

  snapshot
  if $password_changes; then
    change_database_password "${NEW[.env.postgres|POSTGRES_USER]}" "${NEW[.env.postgres|POSTGRES_PASSWORD]}"
  fi
  for f in "${FILES[@]}"; do write_file "$f" "$work/$f"; done
  local names
  names="$(printf '%s\n' "${changed_names[@]}" | sort | tr '\n' ' ' | sed 's/ $//')"
  if $first_time; then
    note INFO "written for the first time: ${#changed_names[@]} names (by $who)"
  else
    note INFO "written; changed: ${names:-formatting only} (by $who)"
  fi

  local services
  services="$(services_for "${changed[@]}")"
  if [[ -z "$services" ]] || $first_time; then
    $first_time && say "First settings: the first deploy starts everything with them."
    [[ -z "$services" ]] && ! $first_time && say "Nothing needs a restart (deploy.sh and backup.sh read .env each time)."
    history "$who" apply "$names" ok "$reason"
    return 0
  fi
  say "Restarting: $services"
  # shellcheck disable=SC2086 # the service names are single words chosen above
  if restart "$who" $services; then
    history "$who" apply "$names" ok "$reason"
    note INFO "done; restarted $services"
    return 0
  fi
  if $password_changes; then
    history "$who" apply "$names" "failed to restart" "$reason"
    note ERROR "the restart wasn't healthy and the database password already changed; fix the values and run the Settings workflow again"
    exit 1
  fi
  say "Not healthy: putting the old settings back..."
  put_back "$PREVIOUS_DIR"
  # shellcheck disable=SC2086
  restart "$who" $services || true
  history "$who" apply "$names" "rolled back (not healthy)" "$reason"
  note ERROR "the new settings weren't healthy; the old ones are back"
  exit 1
}

undo() {
  local who="$1" reason="${2:-}"
  load_map
  take_lock
  [[ -d "$PREVIOUS_DIR" ]] || refuse "there is nothing to undo"
  if [[ "$(stored_value .env.postgres POSTGRES_PASSWORD)" != "$(stored_value "$PREVIOUS_DIR/.env.postgres" POSTGRES_PASSWORD)" ]]; then
    refuse "the last change changed the database password; change it back with the Settings workflow instead"
  fi
  local changed=() f name
  for f in "${FILES[@]}"; do
    while read -r name _; do
      [[ -z "$name" || "$name" == \#* || "${MAP_FILES[$name]:-}" != *",$f,"* ]] && continue
      [[ "$(stored_value "$f" "$name")" == "$(stored_value "$PREVIOUS_DIR/$f" "$name")" ]] || changed+=("$f|$name")
    done <"$MAP_FILE"
  done
  put_back "$PREVIOUS_DIR"
  rm -rf -- "$PREVIOUS_DIR"
  local names="" services=""
  if ((${#changed[@]} > 0)); then
    names="$(printf '%s\n' "${changed[@]#*|}" | sort -u | tr '\n' ' ' | sed 's/ $//')"
    services="$(services_for "${changed[@]}")"
  fi
  note INFO "undone; back to the settings before: ${names:-no names differed} (by $who)"
  if [[ -n "$services" ]]; then
    say "Restarting: $services"
    # shellcheck disable=SC2086
    if ! restart "$who" $services; then
      history "$who" undo "$names" "failed to restart" "$reason"
      note ERROR "the settings before weren't healthy either; look at the server"
      exit 1
    fi
  fi
  history "$who" undo "$names" ok "$reason"
}

check() {
  local f missing=()
  for f in "${FILES[@]}"; do [[ -f "$f" ]] || missing+=("$f"); done
  if ((${#missing[@]} > 0)); then
    say "Missing on the server: ${missing[*]}. Run the Settings workflow first."
    exit 1
  fi
  say "Every settings file is there."
}

read_who_reason() {
  # <who> [reason]
  (($# >= 1 && $# <= 2)) || usage
  [[ "$1" =~ $WHO_PATTERN ]] || refuse "bad who"
  if (($# == 2)); then [[ "$2" =~ $REASON_PATTERN && ${#2} -le 407 ]] || refuse "bad reason"; fi
}

main() {
  (($# > 0)) || usage
  local command="$1"
  shift
  case "$command" in
    apply)
      (($# >= 2)) || usage
      local mode="$1"
      shift
      read_who_reason "$@"
      apply "$mode" "$@"
      ;;
    undo)
      read_who_reason "$@"
      undo "$@"
      ;;
    check)
      (($# == 0)) || usage
      check
      ;;
    *) usage ;;
  esac
}

main "$@"
