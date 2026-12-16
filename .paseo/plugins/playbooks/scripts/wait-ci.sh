#!/usr/bin/env bash
set -euo pipefail
sha="${PLAYBOOK_INPUT_SHA:?}"
branch="${PLAYBOOK_INPUT_BRANCH:?}"
runs="$(gh run list --branch "$branch" --workflow ci.yml --event push --limit 30 --json headSha,status,conclusion,databaseId)"
match="$(jq -c --arg sha "$sha" '[.[] | select(.headSha == $sha)] | sort_by(.databaseId) | last // empty' <<<"$runs")"
if [[ -z "$match" ]]; then
  echo 'CI run not created for this head yet' >&2
  exit 75
fi
status="$(jq -r .status <<<"$match")"
if [[ "$status" != completed ]]; then
  echo "CI is $status for $sha" >&2
  exit 75
fi
if [[ "$(jq -r .conclusion <<<"$match")" != success ]]; then
  jq -cn --arg s "$(bash "$(dirname "$0")/ci-failure.sh" main "$(jq -r .databaseId <<<"$match")=ci")" '{summary: $s}'
  exit 1
fi
jq -cn --arg sha "$sha" '{summary: ("CI green for " + $sha)}'
