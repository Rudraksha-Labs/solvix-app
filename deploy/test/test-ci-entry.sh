#!/usr/bin/env bash
# Tests for ci-entry.sh (ticket 46; the CRM's tests, for Solvix's requests): what the locked deploy key may and may not run.
#
#   deploy/test/test-ci-entry.sh
#
# A copy of ci-entry.sh runs beside a stand-in deploy.sh that only prints the arguments it was
# given, one per line, so each case shows exactly what would reach the real deploy.sh.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
cp "$here/../ci-entry.sh" "$work/ci-entry.sh"
printf '#!/usr/bin/env bash\nprintf "%%s\\n" "$@"\n' >"$work/deploy.sh"
printf '#!/usr/bin/env bash\nprintf "backup.sh\\n"; printf "%%s\\n" "$@"\n' >"$work/backup.sh"
# shellcheck disable=SC2016 # the stand-in's own text
printf '#!/usr/bin/env bash\nprintf "settings.sh\\n"; printf "%%s\\n" "$@"; printf "stdin:%%s\\n" "$(cat)"\n' >"$work/settings.sh"
chmod +x "$work/ci-entry.sh" "$work/deploy.sh" "$work/backup.sh" "$work/settings.sh"
marker="$work/ran"

failures=0
B="$(printf b | sha1sum | cut -c1-40)"
F="$(printf f | sha1sum | cut -c1-40)"
WHO="github:solvix-app:1234567:aayush-a"
REASON="reason=Rml4IHRoZSBmZWVzIHRvdGFs"

run() { printf 'BUNDLE' | SSH_ORIGINAL_COMMAND="$1" "$work/ci-entry.sh" 2>"$work/err"; }

accepts() {
  # accepts <request> <expected arguments, one per line>
  local got
  if got="$(run "$1")" && [[ "$got" == "$2" ]]; then
    printf '  ok   accepts %s\n' "${1:0:60}"
  else
    printf '  FAIL accepts %s\n       got: %s\n' "$1" "$got"
    failures=$((failures + 1))
  fi
}

refuses() {
  local got status=0
  got="$(run "$1")" || status=$?
  if ((status == 2)) && [[ -z "$got" ]] && grep -q '^Refused: ' "$work/err" && [[ ! -e "$marker" ]]; then
    printf '  ok   refuses %q\n' "$1"
  else
    printf '  FAIL refuses %q (status %s, output %q)\n' "$1" "$status" "$got"
    failures=$((failures + 1))
  fi
}

echo "Accepted, with exactly these values passed on:"
accepts "deploy $B $WHO" "$(printf 'deploy\n%s\n%s' "$B" "$WHO")"
accepts "deploy $F $WHO $REASON" "$(printf 'deploy\n%s\n%s\n%s' "$F" "$WHO" "$REASON")"
accepts "rollback $WHO $REASON" "$(printf 'rollback\n%s\n%s' "$WHO" "$REASON")"
accepts "status" "status"
NAME="2026-11-21T0615Z-github.dump.age"
accepts "backup $WHO" "$(printf 'backup.sh\nrun\ngithub\n%s' "$WHO")"
accepts "backup $WHO $REASON" "$(printf 'backup.sh\nrun\ngithub\n%s\n%s' "$WHO" "$REASON")"
accepts "backup-check" "$(printf 'backup.sh\ncheck')"
accepts "fetch $NAME" "$(printf 'backup.sh\nsend\n%s' "$NAME")"
accepts "settings keep-db-password $WHO" "$(printf 'settings.sh\napply\nkeep-db-password\n%s\nstdin:BUNDLE' "$WHO")"
accepts "settings change-db-password $WHO $REASON" \
  "$(printf 'settings.sh\napply\nchange-db-password\n%s\n%s\nstdin:BUNDLE' "$WHO" "$REASON")"
accepts "settings-undo $WHO" "$(printf 'settings.sh\nundo\n%s\nstdin:BUNDLE' "$WHO")"
accepts "settings-undo $WHO $REASON" "$(printf 'settings.sh\nundo\n%s\n%s\nstdin:BUNDLE' "$WHO" "$REASON")"

echo "Refused, and deploy.sh never runs:"
# A stand-in that would leave a mark if anything ran it, for the injection cases.
printf '#!/usr/bin/env bash\ntouch "%s"\n' "$marker" >"$work/deploy.sh"
cp "$work/deploy.sh" "$work/backup.sh"
cp "$work/deploy.sh" "$work/settings.sh"
refuses ""
refuses "deploy main;touch $marker $WHO"
refuses "deploy $B $WHO; touch $marker"
refuses "deploy \$(touch $marker) $WHO"
refuses "deploy \`touch $marker\` $WHO"
refuses "deploy ${B:0:7} $WHO"
refuses "deploy ${B^^} $WHO"
refuses "deploy ${B}0 $WHO"
refuses "deploy $B  $WHO"
refuses " deploy $B $WHO"
refuses "deploy $B $WHO "
refuses "deploy	$B $WHO"
refuses "deploy $B $WHO"$'\n'"status"
refuses "deploy $B"
refuses "deploy $B $WHO $REASON extra"
refuses "deploy both $B $F $WHO"
refuses "deploy backend $B $WHO"
refuses "deploy $B $F $WHO"
refuses "deploy $B server:root"
refuses "deploy $B github:repo:abc:actor"
refuses "deploy $B github:repo:1:act;or"
refuses "deploy $B github:repo:1:actor[bot]"
refuses "deploy $B $WHO reason=has space"
refuses "deploy $B $WHO reason=a+b/c"
refuses "deploy $B $WHO notareason=abc"
refuses "rollback"
refuses "rollback $WHO $REASON $REASON"
refuses "status now"
refuses "cat /etc/passwd"
refuses "bash"
refuses "scp -t /opt/solvix/deploy"
refuses "rm -rf /"
refuses "deploy $B $WHO|id"
refuses "deploy $B $WHO&&id"
refuses "deploy $B $WHO>/tmp/x"
refuses "deploy $B $WHO 'reason=x'"
refuses "$(printf 'deploy %s %s %0700d' "$B" "$WHO" 0)"
refuses "deploy $B $WHO reason=$(printf '%0401d' 0)"
refuses "backup"
refuses "backup server:root"
refuses "backup $WHO $REASON extra"
refuses "backup $WHO;id"
refuses "backup-check now"
refuses "fetch"
refuses "fetch ../../etc/passwd"
refuses "fetch /opt/solvix/deploy/.env"
refuses "fetch 2026-11-21T0615Z-github.dump"
refuses "fetch 2026-11-21T06:15Z-github.dump.age"
refuses "fetch 2026-11-21T0615Z-GitHub.dump.age"
refuses "fetch 2026-11-21T0615Z-github.dump.age.age"
refuses "fetch $NAME $NAME"
refuses "fetch x$NAME"
refuses "settings"
refuses "settings $WHO"
refuses "settings keep $WHO"
refuses "settings KEEP-DB-PASSWORD $WHO"
refuses "settings keep-db-password"
refuses "settings keep-db-password server:root"
refuses "settings keep-db-password $WHO $REASON extra"
refuses "settings keep-db-password $WHO;id"
refuses "settings keep-db-password $WHO notareason=x"
refuses "settings-undo"
refuses "settings-undo $WHO $REASON $REASON"
refuses "settings-undo keep-db-password $WHO"

if ((failures > 0)); then
  printf '\n%s case(s) failed.\n' "$failures"
  exit 1
fi
printf '\nEvery case passed.\n'
