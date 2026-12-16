#!/usr/bin/env bash
set -euo pipefail
url="${PLAYBOOK_INPUT_PR_URL:?}"
sha="${PLAYBOOK_INPUT_SHA:?}"
[[ "$(gh pr view "$url" --json headRefOid --jq .headRefOid)" == "$sha" ]] || { echo 'PR head changed since CI passed' >&2; exit 1; }
# Reached only after GitHub CI passed on this exact sha.
gh pr ready "$url" >/dev/null 2>&1 || :
gh pr merge "$url" --merge --match-head-commit "$sha" >&2
jq -cn --arg url "$url" '{summary: ("Merged " + $url)}'
