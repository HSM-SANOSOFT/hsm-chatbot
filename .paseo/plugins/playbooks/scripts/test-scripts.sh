#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
scripts=.paseo/plugins/playbooks/scripts
log="$(mktemp)"
trap 'rm -f "$log"' EXIT

test -x "$scripts/wait-ci.sh"
test -x "$scripts/open-pr.sh"
test -x "$scripts/merge-pr.sh"
test -x "$scripts/ci-failure.sh"

# A stale green run for another SHA cannot pass the CI check.
mock="$(mktemp -d)"
trap 'rm -f "$log"; rm -rf "$mock"' EXIT
cat >"$mock/gh" <<'EOF'
#!/usr/bin/env bash
[[ "$*" == *'run list'* && "$*" == *'--event push'* ]] || exit 1
printf '%s\n' '[{"headSha":"old","status":"completed","conclusion":"success"}]'
EOF
chmod +x "$mock/gh"
if PATH="$mock:$PATH" PLAYBOOK_INPUT_SHA=new PLAYBOOK_INPUT_BRANCH=feature/api-fix "$scripts/wait-ci.sh" >"$log" 2>&1; then
  echo 'stale green CI unexpectedly passed' >&2; exit 1
fi
echo 'script contract tests passed'
