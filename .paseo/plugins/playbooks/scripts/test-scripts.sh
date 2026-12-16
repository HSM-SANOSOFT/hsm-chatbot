#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
scripts=.paseo/plugins/playbooks/scripts
log="$(mktemp)"
trap 'rm -f "$log"' EXIT

# No script or override exists yet: this test must fail before implementation.
test -x "$scripts/checks.sh"
test -x "$scripts/wait-ci.sh"
test -x "$scripts/open-pr.sh"
test -x "$scripts/merge-pr.sh"
docker compose -f compose.yaml -f "$scripts/no-ports.yaml" -p hsm-check-validation config --format json | jq -e 'all(.services[]; (.ports // []) | length == 0)' >/dev/null
if CHECKS_TEST_FAIL_STAGE=unit "$scripts/checks.sh" unit >"$log" 2>&1; then
  echo 'injected check failure unexpectedly passed' >&2; exit 1
fi
tail -n 1 "$log" | jq -e '.summary | contains("unit") and contains("failed")' >/dev/null

# A completed isolated run must leave neither containers nor named volumes.
before="$(docker volume ls --filter 'label=com.docker.compose.project' --format '{{.Name}}' | grep '^hsm-check-' || :)"
CHECKS_TEST_FAIL_STAGE=typecheck "$scripts/checks.sh" unit >"$log" 2>&1 || :
after="$(docker volume ls --filter 'label=com.docker.compose.project' --format '{{.Name}}' | grep '^hsm-check-' || :)"
[[ "$before" == "$after" ]]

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
