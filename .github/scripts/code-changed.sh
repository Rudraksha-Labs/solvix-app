#!/usr/bin/env bash
# Did the code change between two commits, or only words? Prints "code=true" or "code=false"
# for $GITHUB_OUTPUT (decision 236). Only words: Markdown files anywhere and everything under
# docs/. Anything else, the workflows and scripts included, is code. When the base cannot be read
# (a first push, history rewritten), it answers true, so every check runs.
#   code-changed.sh <base commit> <head commit>
set -uo pipefail

base="${1:-}"
head="${2:-HEAD}"
answer() {
  echo "$2" >&2
  echo "code=$1"
  exit 0
}

[[ -n "$base" && ! "$base" =~ ^0+$ ]] || answer true "No base to compare with: every check runs."
git cat-file -e "$base^{commit}" 2>/dev/null || answer true "The base $base is not here: every check runs."
changed="$(git diff --name-only "$base" "$head")" || answer true "Could not compare: every check runs."
[[ -n "$changed" ]] || answer false "Nothing changed between ${base:0:12} and ${head:0:12}."
code="$(grep -vE '(\.md$|^docs/)' <<<"$changed" || true)"
[[ -z "$code" ]] && answer false "Only words changed (Markdown and docs/): the tests, the build and the journeys are not needed."
answer true "Code changed: every check runs. For example: $(head -n 3 <<<"$code" | paste -sd ' ')"
