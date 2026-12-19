#!/usr/bin/env bash
# After a merge into main: was exactly this code already tested in full on a pull request?
# (Decision 230.) Prints "tested=true" for $GITHUB_OUTPUT when both hold:
#   1. HEAD is a merge commit whose code (its tree) is the same as its second parent's, the tip of
#      the pull request that was merged;
#   2. a CI run on a pull request for that tip passed, with every part of the browser journeys
#      (the `stack` jobs) passed, not skipped.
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

runs="$(gh api "repos/$REPOSITORY/actions/workflows/ci.yml/runs?event=pull_request&head_sha=$tip&status=success&per_page=20" \
  --jq '.workflow_runs[].id' 2>/dev/null)" || answer false "Could not read the pull request's runs: every check runs."
for run in $runs; do
  # Every stack part passed, and there are three of them (a draft's run has none: not enough).
  passed="$(gh api "repos/$REPOSITORY/actions/runs/$run/jobs?per_page=100" \
    --jq '[.jobs[] | select(.name | startswith("stack")) | .conclusion] | if length >= 3 and all(. == "success") then "yes" else "no" end' 2>/dev/null)"
  [[ "$passed" == yes ]] && answer true "The same code passed every check on its pull request (run $run): the checks are not run again."
done
answer false "No pull request run with the browser journeys passed for ${tip:0:12}: every check runs."
