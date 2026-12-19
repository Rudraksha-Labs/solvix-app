#!/usr/bin/env bash
# On your laptop (ticket 46; follows the CRM's): get one database backup and decrypt it with the private key.
#
#   deploy/fetch-backup.sh <name> [folder]           from the bucket, e.g. 2026-11-21T0615Z-timer.dump.age
#   deploy/fetch-backup.sh --file <path> [folder]    a copy you already have (the Backup workflow's artifact)
#   deploy/fetch-backup.sh --list                    the names in the bucket
#
# Writes <folder>/<name without .age> (a pg_dump custom-format file; default folder: the current
# one), checks that pg_restore can read it, and prints how many schemas and tables it holds. Then
# restore it with deploy/restore.sh. The decrypted file is the whole database: keep it on an
# encrypted disk and delete it when done.
#
# Needs Docker and `age`. Settings, from the environment or the file in SOLVIX_BACKUP_ENV
# (default ~/.config/solvix-backup.env, mode 600): BACKUP_S3_ENDPOINT, BACKUP_S3_ACCESS_KEY_ID,
# BACKUP_S3_SECRET_ACCESS_KEY (an R2 token that may only read solvix-backups), BACKUP_BUCKET
# (solvix-backups), and AGE_IDENTITY: the private key file from age-keygen (never on the server).
set -euo pipefail

readonly NAME_PATTERN='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z-[a-z]{1,12}\.dump\.age$'
RCLONE_IMAGE="${RCLONE_IMAGE:-rclone/rclone:1.69.3}"
DUMP_IMAGE="${DUMP_IMAGE:-postgres:17.11-alpine}"

fail() {
  printf 'ERROR %s\n' "$*" >&2
  exit 1
}
usage() {
  sed -n '4,6p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 2
}

env_file="${SOLVIX_BACKUP_ENV:-$HOME/.config/solvix-backup.env}"
if [[ -f "$env_file" ]]; then
  set -a
  # shellcheck source=/dev/null
  source "$env_file"
  set +a
fi
BACKUP_BUCKET="${BACKUP_BUCKET:-solvix-backups}"

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

rclone() {
  [[ -n "${BACKUP_S3_ENDPOINT:-}" && -n "${BACKUP_S3_ACCESS_KEY_ID:-}" && -n "${BACKUP_S3_SECRET_ACCESS_KEY:-}" ]] ||
    fail "Set BACKUP_S3_ENDPOINT, BACKUP_S3_ACCESS_KEY_ID and BACKUP_S3_SECRET_ACCESS_KEY (or put them in $env_file)."
  (
    umask 077
    printf 'RCLONE_CONFIG_BK_TYPE=s3\nRCLONE_CONFIG_BK_PROVIDER=%s\nRCLONE_CONFIG_BK_ENDPOINT=%s\nRCLONE_CONFIG_BK_ACCESS_KEY_ID=%s\nRCLONE_CONFIG_BK_SECRET_ACCESS_KEY=%s\nRCLONE_CONFIG_BK_REGION=auto\nRCLONE_S3_NO_CHECK_BUCKET=true\n' \
      "${BACKUP_S3_PROVIDER:-Cloudflare}" "$BACKUP_S3_ENDPOINT" "$BACKUP_S3_ACCESS_KEY_ID" "$BACKUP_S3_SECRET_ACCESS_KEY" >"$work/rclone.env"
  )
  local network=()
  [[ -n "${BACKUP_RCLONE_NETWORK:-}" ]] && network=(--network "$BACKUP_RCLONE_NETWORK")
  docker run --rm "${network[@]}" --env-file "$work/rclone.env" --user "$(id -u):$(id -g)" \
    -v "$work:/work" "$RCLONE_IMAGE" --config /dev/null --quiet "$@"
}

(($# > 0)) || usage
case "$1" in
  --list)
    rclone lsf --files-only "bk:$BACKUP_BUCKET/db/" | grep -E "$NAME_PATTERN" | sort || true
    exit 0
    ;;
  --file)
    (($# >= 2 && $# <= 3)) || usage
    source_file="$2"
    name="$(basename -- "$source_file")"
    [[ "$name" =~ $NAME_PATTERN ]] || fail "\"${name:0:80}\" is not a backup name."
    [[ -f "$source_file" ]] || fail "No file at $source_file."
    folder="${3:-.}"
    cp -- "$source_file" "$work/$name"
    ;;
  *)
    (($# <= 2)) || usage
    name="$1"
    [[ "$name" =~ $NAME_PATTERN ]] || fail "\"${name:0:80}\" is not a backup name (<YYYY-MM-DD>T<HHMM>Z-<kind>.dump.age)."
    folder="${2:-.}"
    printf 'Downloading %s...\n' "$name"
    rclone copyto "bk:$BACKUP_BUCKET/db/$name" "/work/$name" || fail "No backup called $name in $BACKUP_BUCKET."
    ;;
esac

[[ -n "${AGE_IDENTITY:-}" && -f "$AGE_IDENTITY" ]] || fail "Set AGE_IDENTITY to the private key file."
command -v age >/dev/null 2>&1 || fail "age is not installed (https://age-encryption.org)."
[[ -d "$folder" ]] || fail "No folder at $folder."
out="$folder/${name%.age}"
[[ ! -e "$out" ]] || fail "$out is already there; move it first."

(
  umask 077
  age --decrypt --identity "$AGE_IDENTITY" --output "$out" "$work/$name"
) || {
  rm -f -- "$out"
  fail "Could not decrypt $name with that key."
}

# pg_restore reads the table of contents only: proves the file is whole, prints a summary.
contents="$(docker run --rm -i "$DUMP_IMAGE" pg_restore --list <"$out")" || fail "$out is not a readable pg_dump file."
schemas="$(grep -cE '^[0-9]+; [0-9]+ [0-9]+ SCHEMA ' <<<"$contents" || true)"
tables="$(grep -E '^[0-9]+; [0-9]+ [0-9]+ TABLE ' <<<"$contents" | grep -cv ' TABLE DATA ' || true)"
printf 'Decrypted to %s (%s): %s schema(s) besides public, %s tables.\n' "$out" "$(du -h -- "$out" | cut -f1)" "$schemas" "$tables"
printf 'Restore it with: deploy/restore.sh %s <new database name>\n' "$out"
