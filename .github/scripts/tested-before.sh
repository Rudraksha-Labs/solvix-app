#!/usr/bin/env bash
# After a merge into main: was exactly this code already tested in full on a pull request?
# (Decisions 230 and 231; called by release.yml.) Prints "tested=true" for $GITHUB_OUTPUT when both hold:
#   1. HEAD is a merge commit whose code (its tree) is the same as its second parent's, the tip of
#      the pull request that was merged;
#   2. the Checks workflow passed on that tip when it was pushed, and on a pull request for it the
#      Journeys workflow passed with all three parts (the `stack` jobs) run, or with its `changes`
#      job finding only words changed (decision 236); never a draft's run, which runs neither.
# Otherwise it prints "tested=false", and main runs every check itself. It never fails the run.
#
# Needs: a checkout with the merge's parents (fetch-depth 2), GH_TOKEN with actions: read, and
# REPOSITORY (owner/name).
set -uo pipefail

answer() {
  echo "$2" >&2
  echo "tested=$1"
  exit 0
}

[[ "$(git rev-list --parents -n 1 HEAD | wc -w)" -eq 3 ]] || answer false "Not a merge commit: every check runs."
tip="$(git rev-parse HEAD^2)"
[[ "$(git rev-parse 'HEAD^{tree}')" == "$(git rev-parse "$tip^{tree}")" ]] ||
  answer false "The merged code differs from the pull request's ${tip:0:12}: every check runs."

# The quick checks passed on that tip (they run once, when it was pushed).
checks="$(gh api "repos/$REPOSITORY/actions/workflows/checks.yml/runs?event=push&head_sha=$tip&status=success&per_page=1" \
  --jq '.total_count' 2>/dev/null)" || answer false "Could not read the pull request's runs: every check runs."
[[ "${checks:-0}" -gt 0 ]] || answer false "The checks did not pass on ${tip:0:12}: every check runs."

# And the journeys: all three parts passed, or none were needed (only words changed); a draft's
# run has neither, so it is not enough.
runs="$(gh api "repos/$REPOSITORY/actions/workflows/journeys.yml/runs?event=pull_request&head_sha=$tip&status=success&per_page=20" \
  --jq '.workflow_runs[].id' 2>/dev/null)" || answer false "Could not read the pull request's runs: every check runs."
for run in $runs; do
  passed="$(gh api "repos/$REPOSITORY/actions/runs/$run/jobs?per_page=100" \
    --jq '[.jobs[] | {name, conclusion}] as $j
      | ([$j[] | select(.name | startswith("stack")) | .conclusion]) as $stack
      | ([$j[] | select(.name == "changes" or .name == "journeys") | .conclusion]) as $ran
      | if ($stack | length >= 3 and all(. == "success")) or ($ran | length == 2 and all(. == "success"))
        then "yes" else "no" end' 2>/dev/null)"
  [[ "$passed" == yes ]] && answer true "The same code passed the checks and every journey on its pull request (journeys run $run): they are not run again."
done
answer false "No pull request run with the browser journeys passed for ${tip:0:12}: every check runs."
