#!/usr/bin/env bash
set -euo pipefail
branch="${PLAYBOOK_INPUT_BRANCH:?}"
[[ "$branch" =~ ^(feature|bugfix|chore)/[a-z0-9]+(-[a-z0-9]+)*$ ]] || { echo 'Expected type/<area>-<description> in lowercase hyphens' >&2; exit 1; }
[[ "$(git branch --show-current)" == "$branch" ]] || { echo 'Current branch does not match requested branch' >&2; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo 'Uncommitted changes; commit before opening PR' >&2; exit 1; }
sha="$(git rev-parse HEAD)"
git push origin "HEAD:refs/heads/$branch" >&2
url="$(gh pr list --head "$branch" --base main --state open --json url --jq '.[0].url // empty')"
[[ -n "$url" ]] || url="$(gh pr create --base main --head "$branch" --title "${PLAYBOOK_INPUT_PR_TITLE:?}" --body "${PLAYBOOK_INPUT_PR_BODY:?}")"
jq -cn --arg sha "$sha" --arg url "$url" '{summary: ("PR ready: " + $url), outputs: {sha: $sha, pr_url: $url}}'
