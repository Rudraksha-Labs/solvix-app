#!/usr/bin/env bash
# Database backups (ticket 46; follows the CRM's): pg_dump, encrypted with age, copied to Cloudflare R2.
#
#   ./backup.sh run <kind> [who] [reason=<base64url>]   make one now, copy it off the server, prune
#   ./backup.sh check                                   fail unless the newest copy is recent
#   ./backup.sh list                                    the copies in the bucket, oldest first
#   ./backup.sh send <name>                             write one encrypted copy to stdout
#   ./backup.sh prune                                   only remove copies past their time
#
# <kind> says what started it: `timer` (the systemd timer, once a day), `github` (the Backup
# workflow, through ci-entry.sh) or `manual` (someone on the server). A copy is named
#   db/<YYYY-MM-DD>T<HHMM>Z-<kind>.dump.age
# in BACKUP_BUCKET: the whole database, pg_dump's custom format,
# encrypted to BACKUP_AGE_RECIPIENT (the public key). The private key is never on the server or in
# GitHub; deploy/fetch-backup.sh decrypts on the owner's laptop, deploy/restore.sh restores.
#
# Kept: every copy for BACKUP_KEEP_DAYS (3), then the newest copy of each ISO week for
# BACKUP_KEEP_WEEKS (0: none; the owner wants only the last 3 days, 2026-11-24); older ones are
# removed here. The bucket's own lock (3 days) refuses an earlier delete; that is reported as a
# warning and tried again next time. The newest few
# encrypted copies are also kept in BACKUP_LOCAL_DIR on the server, for a quick fetch.
#
# Settings come from deploy/.env (beside this script, mode 600): BACKUP_AGE_RECIPIENT,
# BACKUP_BUCKET, BACKUP_S3_ENDPOINT, BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY, and
# optionally BACKUP_S3_PROVIDER (Cloudflare), BACKUP_LOCAL_DIR, POSTGRES_CONTAINER, RCLONE_IMAGE,
# BACKUP_RCLONE_NETWORK. Needs on the server: Docker and `age` (apt install age). The upload runs
# rclone in its pinned image; nothing else is installed.
#
# Never prints or logs a secret, a file's contents or a Student's data. Every result is one line
# (INFO, WARNING or ERROR), also sent to the system log as solvix-backup. Fails with a non-zero exit.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# Run from /: started with `sudo -u solvix-deploy` from someone's home, a folder it may not read,
# find (and so the whole backup) failed after the upload.
cd /
readonly NAME_PATTERN='^([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2})([0-9]{2})Z-([a-z]{1,12})\.dump\.age$'
readonly KIND_PATTERN='^(timer|github|manual)$'
readonly WHO_PATTERN='^(github:[A-Za-z0-9._-]+:[0-9]+:[A-Za-z0-9-]+|server:[A-Za-z0-9._-]+|timer)$'
readonly REASON_PATTERN='^reason=[A-Za-z0-9_-]{1,400}$'
readonly AGE_RECIPIENT_PATTERN='^age1[0-9a-z]{58}$'

log() {
  # log <INFO|WARNING|ERROR> <message>: one line out, and to the system log.
  local level="$1"
  shift
  if [[ "$level" == INFO ]]; then printf '%s %s\n' "$level" "$*"; else printf '%s %s\n' "$level" "$*" >&2; fi
  if command -v logger >/dev/null 2>&1; then logger -t solvix-backup "$level $*" 2>/dev/null || true; fi
}
fail() {
  log ERROR "$*"
  exit 1
}

load_settings() {
  local env_file="${BACKUP_ENV_FILE:-$here/.env}"
  if [[ -f "$env_file" ]]; then
    set -a
    # shellcheck source=/dev/null
    source "$env_file"
    set +a
  fi
  BACKUP_BUCKET="${BACKUP_BUCKET:-solvix-backups}"
  BACKUP_S3_PROVIDER="${BACKUP_S3_PROVIDER:-Cloudflare}"
  BACKUP_LOCAL_DIR="${BACKUP_LOCAL_DIR:-/opt/solvix/backups/db}"
  BACKUP_LOCAL_KEEP="${BACKUP_LOCAL_KEEP:-3}"
  BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-3}"
  BACKUP_KEEP_WEEKS="${BACKUP_KEEP_WEEKS:-0}"
  BACKUP_MAX_AGE_HOURS="${BACKUP_MAX_AGE_HOURS:-26}"
  POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-solvix-postgres-1}"
  RCLONE_IMAGE="${RCLONE_IMAGE:-rclone/rclone:1.69.3}"
  [[ "$BACKUP_BUCKET" =~ ^[a-z0-9][a-z0-9-]{1,62}$ ]] || fail "BACKUP_BUCKET is not a bucket name."
  [[ -n "${BACKUP_S3_ENDPOINT:-}" ]] || fail "Put BACKUP_S3_ENDPOINT in deploy/.env."
  [[ -n "${BACKUP_S3_ACCESS_KEY_ID:-}" && -n "${BACKUP_S3_SECRET_ACCESS_KEY:-}" ]] ||
    fail "Put BACKUP_S3_ACCESS_KEY_ID and BACKUP_S3_SECRET_ACCESS_KEY in deploy/.env."
  # Beside the local copies, not in /tmp: under the systemd timer /tmp is private (PrivateTmp),
  # but the rclone container is started by Docker, which only sees the host's folders
  # (2026-11-23: "directory not found", no timer backup).
  mkdir -p "$BACKUP_LOCAL_DIR"
  work="$(mktemp -d "$BACKUP_LOCAL_DIR/.work.XXXXXXXX")"
  trap 'rm -rf -- "$work"' EXIT
  # rclone reads the bucket's address and key from a file only this user can read, never from
  # its command line (which other users could see in `ps`).
  (
    umask 077
    {
      printf 'RCLONE_CONFIG_BK_TYPE=s3\n'
      printf 'RCLONE_CONFIG_BK_PROVIDER=%s\n' "$BACKUP_S3_PROVIDER"
      printf 'RCLONE_CONFIG_BK_ENDPOINT=%s\n' "$BACKUP_S3_ENDPOINT"
      printf 'RCLONE_CONFIG_BK_ACCESS_KEY_ID=%s\n' "$BACKUP_S3_ACCESS_KEY_ID"
      printf 'RCLONE_CONFIG_BK_SECRET_ACCESS_KEY=%s\n' "$BACKUP_S3_SECRET_ACCESS_KEY"
      printf 'RCLONE_CONFIG_BK_REGION=auto\n'
      # The token may only read and write objects in this one bucket, not create buckets.
      printf 'RCLONE_S3_NO_CHECK_BUCKET=true\n'
    } >"$work/rclone.env"
  )
}

rclone() {
  # rclone <args...> with $work mounted at /work (read-only unless RCLONE_WRITABLE=1).
  local mode=ro network=()
  [[ "${RCLONE_WRITABLE:-0}" == 1 ]] && mode=rw
  [[ -n "${BACKUP_RCLONE_NETWORK:-}" ]] && network=(--network "$BACKUP_RCLONE_NETWORK")
  docker run --rm "${network[@]}" --env-file "$work/rclone.env" \
    --user "$(id -u):$(id -g)" -v "$work:/work:$mode" "$RCLONE_IMAGE" \
    --config /dev/null --quiet "$@"
}

remote() { printf 'bk:%s/db/%s' "$BACKUP_BUCKET" "${1:-}"; }

check_name() { [[ "$1" =~ $NAME_PATTERN ]] || fail "\"${1:0:80}\" is not a backup name (db/<YYYY-MM-DD>T<HHMM>Z-<kind>.dump.age)."; }

# Seconds since the Unix epoch for a backup name, from the time in the name (UTC).
time_of() {
  [[ "$1" =~ $NAME_PATTERN ]]
  date -u -d "${BASH_REMATCH[1]} ${BASH_REMATCH[2]}:${BASH_REMATCH[3]}" +%s
}

now() { printf '%s' "${BACKUP_NOW:-$(date -u +%s)}"; }

human_size() { numfmt --to=iec --suffix=B "$1" 2>/dev/null || printf '%s bytes' "$1"; }

names_in_bucket() {
  # The backup names in the bucket, oldest first; anything else there is left alone.
  local listed name
  listed="$(rclone lsf --files-only "$(remote)")" || fail "Could not list the bucket ${BACKUP_BUCKET}."
  while IFS= read -r name; do
    [[ -z "$name" ]] && continue
    if [[ "$name" =~ $NAME_PATTERN ]]; then
      printf '%s\n' "$name"
    elif [[ "${1:-}" != quiet ]]; then
      log WARNING "Left alone in the bucket: an object that isn't a backup."
    fi
  done <<<"$listed" | sort
}

# --- Commands -------------------------------------------------------------------------------

cmd_run() {
  local kind="${1:-}" who="${2:-server:${USER:-unknown}}" reason="${3:-}"
  [[ "$kind" =~ $KIND_PATTERN ]] || fail "Say what started it: timer, github or manual."
  [[ "$who" =~ $WHO_PATTERN ]] || fail "Who started it is not in the expected form."
  [[ -z "$reason" || "$reason" =~ $REASON_PATTERN ]] || fail "The reason is not in the expected form."
  [[ "${BACKUP_AGE_RECIPIENT:-}" =~ $AGE_RECIPIENT_PATTERN ]] || fail "Put the backup public key (age1...) in BACKUP_AGE_RECIPIENT."
  command -v age >/dev/null 2>&1 || fail "age is not installed (sudo apt install age)."
  docker inspect "$POSTGRES_CONTAINER" >/dev/null 2>&1 || fail "The database container $POSTGRES_CONTAINER is not running."

  # One backup at a time; a second one waits up to 30 minutes.
  mkdir -p "$BACKUP_LOCAL_DIR"
  exec 8>"$BACKUP_LOCAL_DIR/.lock"
  flock -w 1800 8 || fail "Another backup is still running after 30 minutes."

  local started=$SECONDS name file
  name="$(date -u -d "@$(now)" +%Y-%m-%dT%H%MZ)-$kind.dump.age"
  file="$work/$name"
  [[ ! -e "$BACKUP_LOCAL_DIR/$name" ]] || fail "A $kind backup was already made this minute ($name)."

  # pg_dump inside the database container (its own socket, no password over the network), then
  # straight into age: the unencrypted dump is never written to disk.
  if ! docker exec "$POSTGRES_CONTAINER" sh -c \
    'pg_dump --format=custom --compress=6 --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' |
    age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$file"; then
    fail "The database copy failed (pg_dump or age); nothing was uploaded."
  fi
  [[ -s "$file" ]] || fail "The database copy is empty; nothing was uploaded."
  local size dumped=$((SECONDS - started))
  size="$(stat -c %s "$file")"

  local uploaded=$SECONDS
  rclone copyto "/work/$name" "$(remote "$name")" || fail "Copying $name to the bucket failed."
  local remote_size
  remote_size="$(rclone lsf --format s "$(remote "$name")" 2>/dev/null || true)"
  [[ "$remote_size" == "$size" ]] || fail "The bucket's copy of $name doesn't match (size); try again."
  mv -- "$file" "$BACKUP_LOCAL_DIR/$name"
  # Keep only the newest few locally.
  find "$BACKUP_LOCAL_DIR" -maxdepth 1 -type f -name '*.dump.age' -printf '%f\n' | sort -r |
    tail -n "+$((BACKUP_LOCAL_KEEP + 1))" | while read -r old; do rm -f -- "$BACKUP_LOCAL_DIR/$old"; done

  printf '%s %s %s %s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$name" "$size" "$who" "${reason:-reason=-}" \
    >>"$BACKUP_LOCAL_DIR/history.log"
  log INFO "Backup: $name ($(human_size "$size"); dump and encrypt ${dumped}s, upload $((SECONDS - uploaded))s; by $who)"
  cmd_prune
}

cmd_prune() {
  local names name stamp week current kept=0 removed=0 held=0
  names="$(names_in_bucket)"
  current="$(now)"
  local keep_all=$((BACKUP_KEEP_DAYS * 86400)) keep_weekly=$((BACKUP_KEEP_WEEKS * 7 * 86400))
  declare -A week_seen=()
  # Newest first, so the first copy met in a week is that week's newest.
  while IFS= read -r name; do
    [[ -z "$name" ]] && continue
    stamp="$(time_of "$name")"
    week="$(date -u -d "@$stamp" +%G-W%V)"
    if ((current - stamp < keep_all)); then
      week_seen[$week]=1
      kept=$((kept + 1))
      continue
    fi
    if ((current - stamp < keep_weekly)) && [[ -z "${week_seen[$week]:-}" ]]; then
      week_seen[$week]=1
      kept=$((kept + 1))
      continue
    fi
    printf '%s\n' "$name" >>"$work/delete.txt"
  done < <(printf '%s\n' "$names" | sort -r)
  if [[ -s "$work/delete.txt" ]]; then
    # One call for all of them; a copy the bucket lock still holds stays, and is counted below.
    rclone delete --files-from-raw /work/delete.txt "$(remote)" 2>/dev/null || true
    local left
    left="$(names_in_bucket quiet)"
    while IFS= read -r name; do
      if grep -qxF -- "$name" <<<"$left"; then held=$((held + 1)); else removed=$((removed + 1)); fi
    done <"$work/delete.txt"
    rm -f -- "$work/delete.txt"
  fi
  ((held == 0)) || log WARNING "$held old backup(s) not removed yet (the bucket lock, or the bucket didn't answer); tried again next time."
  log INFO "Kept $kept backup(s), removed $removed."
}

cmd_check() {
  local newest
  newest="$(names_in_bucket | tail -n 1)"
  [[ -n "$newest" ]] || fail "No backup in the bucket ${BACKUP_BUCKET}."
  local hours=$((($(now) - $(time_of "$newest")) / 3600))
  ((hours < BACKUP_MAX_AGE_HOURS)) || fail "The newest backup is ${hours} hours old ($newest); the timer may have stopped."
  log INFO "The newest backup is $newest (${hours} hours old)."
}

cmd_list() { names_in_bucket; }

cmd_send() {
  local name="${1:-}"
  check_name "$name"
  if [[ -f "$BACKUP_LOCAL_DIR/$name" ]]; then
    cat -- "$BACKUP_LOCAL_DIR/$name"
  else
    rclone cat "$(remote "$name")" || fail "No backup called $name."
  fi
}

main() {
  local command="${1:-}"
  (($# > 0)) && shift
  case "$command" in
    run | check | list | send | prune) ;;
    *)
      sed -n '4,8p' "$0" | sed 's/^# \{0,1\}//' >&2
      exit 2
      ;;
  esac
  load_settings
  case "$command" in
    run) cmd_run "$@" ;;
    check) cmd_check ;;
    list) cmd_list ;;
    send) cmd_send "$@" ;;
    prune) cmd_prune ;;
  esac
}

main "$@"
