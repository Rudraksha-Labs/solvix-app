#!/usr/bin/env bash
# The only thing Solvix's GitHub deploy key can run on the server (ticket 46). Follows the CRM's.
#
# Solvix has its own server user, `solvix-deploy` (the CRM's `deploy` user is forced to the CRM's
# ci-entry.sh). Its ~/.ssh/authorized_keys holds Solvix's GitHub key as:
#   command="/opt/solvix/deploy/ci-entry.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding ssh-ed25519 AAAA... solvix-github-deploy
# and sshd forces this script for that user too (ForceCommand), so whatever the job asks for,
# sshd runs this script with the request in SSH_ORIGINAL_COMMAND.
# It accepts exactly:
#   deploy <sha> <who> [reason=<base64url>]
#   rollback <who> [reason=<base64url>]
#   status
#   backup <who> [reason=<base64url>]     a database backup now, run by backup.sh
#   backup-check                          fails unless the newest backup is recent
#   fetch <backup name>                   the encrypted copy, on standard output
#   settings <keep-db-password|change-db-password> <who> [reason=<base64url>]
#                                         new settings on standard input, checked and written by
#                                         settings.sh (the Settings and Database password workflows)
#   settings-undo <who> [reason=<base64url>]   back to the settings before the last change
# where <sha> is 40 lower-case hex characters, <who> is github:<repo>:<run id>:<actor> and
# <backup name> is <YYYY-MM-DD>T<HHMM>Z-<kind>.dump.age. Anything else is refused and logged
# without its text. The values are passed to deploy.sh, backup.sh or settings.sh (beside this
# script) as separate arguments; nothing is ever run through a shell.
set -euo pipefail

readonly SHA='^[0-9a-f]{40}$'
readonly WHO='^github:[A-Za-z0-9._-]{1,100}:[0-9]{1,20}:[A-Za-z0-9-]{1,39}$'
readonly REASON='^reason=[A-Za-z0-9_-]+$'
readonly BACKUP_NAME='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z-[a-z]{1,12}\.dump\.age$'
readonly MAX_REASON_LENGTH=407
# Only these characters ever reach the checks below: no quotes, $, ;, |, &, (, ), `, \, tabs or
# line breaks, so nothing in a request can mean anything to a shell. Lengths are checked apart
# from the patterns: some regex libraries (musl's) allow no more than 255 repeats.
readonly ALLOWED='^[A-Za-z0-9 :._=-]+$'
readonly MAX_REQUEST_LENGTH=700

refuse() {
  # The request's text is never logged: it came from outside.
  if command -v logger >/dev/null 2>&1; then
    logger -t solvix-deploy "refused a deploy request ($1)" || true
  fi
  printf 'Refused: %s.\n' "$1" >&2
  exit 2
}

request="${SSH_ORIGINAL_COMMAND:-}"
[[ -n "$request" ]] || refuse "empty request"
((${#request} <= MAX_REQUEST_LENGTH)) || refuse "too long"
[[ "$request" =~ $ALLOWED ]] || refuse "characters that are not allowed"
read -r -a words <<<"$request"
# One space between words, none around: the words joined again must be the request itself.
[[ "${words[*]}" == "$request" ]] || refuse "unexpected spacing"

# Each request's own shape; on success the script to run is in `script` and its arguments in `args`.
script=deploy.sh
args=()
optional_reason() {
  if (($# == 0)); then return 0; fi
  if (($# == 1)) && [[ "$1" =~ $REASON ]] && ((${#1} <= MAX_REASON_LENGTH)); then
    args+=("$1")
    return 0
  fi
  refuse "bad reason"
}

case "${words[0]}" in
  deploy)
    ((${#words[@]} >= 3 && ${#words[@]} <= 4)) || refuse "wrong number of values"
    [[ "${words[1]}" =~ $SHA ]] || refuse "bad sha"
    [[ "${words[2]}" =~ $WHO ]] || refuse "bad who"
    args=(deploy "${words[1]}" "${words[2]}")
    optional_reason "${words[@]:3}"
    ;;
  rollback)
    ((${#words[@]} >= 2 && ${#words[@]} <= 3)) || refuse "wrong number of values"
    [[ "${words[1]}" =~ $WHO ]] || refuse "bad who"
    args=(rollback "${words[1]}")
    optional_reason "${words[@]:2}"
    ;;
  status)
    ((${#words[@]} == 1)) || refuse "wrong number of values"
    args=(status)
    ;;
  backup)
    ((${#words[@]} >= 2 && ${#words[@]} <= 3)) || refuse "wrong number of values"
    [[ "${words[1]}" =~ $WHO ]] || refuse "bad who"
    script=backup.sh
    args=(run github "${words[1]}")
    optional_reason "${words[@]:2}"
    ;;
  backup-check)
    ((${#words[@]} == 1)) || refuse "wrong number of values"
    script=backup.sh
    args=(check)
    ;;
  settings)
    ((${#words[@]} >= 3 && ${#words[@]} <= 4)) || refuse "wrong number of values"
    [[ "${words[1]}" == keep-db-password || "${words[1]}" == change-db-password ]] || refuse "bad settings mode"
    [[ "${words[2]}" =~ $WHO ]] || refuse "bad who"
    script=settings.sh
    args=(apply "${words[1]}" "${words[2]}")
    optional_reason "${words[@]:3}"
    ;;
  settings-undo)
    ((${#words[@]} >= 2 && ${#words[@]} <= 3)) || refuse "wrong number of values"
    [[ "${words[1]}" =~ $WHO ]] || refuse "bad who"
    script=settings.sh
    args=(undo "${words[1]}")
    optional_reason "${words[@]:2}"
    ;;
  fetch)
    ((${#words[@]} == 2)) || refuse "wrong number of values"
    [[ "${words[1]}" =~ $BACKUP_NAME ]] || refuse "bad backup name"
    script=backup.sh
    args=(send "${words[1]}")
    ;;
  *) refuse "unknown command" ;;
esac

exec "$(dirname "$(readlink -f "$0")")/$script" "${args[@]}"
