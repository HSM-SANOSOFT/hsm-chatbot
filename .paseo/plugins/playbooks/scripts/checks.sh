#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
area="${1:-${PLAYBOOK_INPUT_AREA:-all}}"
case "$area" in unit|integration|all) ;; *) echo '{"summary":"Unknown check area (expected unit, integration or all)"}'; exit 2 ;; esac
export CI=true
project="hsm-check-$(printf '%s' "$PWD" | sha256sum | cut -c1-12)-$$-$RANDOM"
compose=(docker compose -p "$project" -f compose.yaml -f .paseo/plugins/playbooks/scripts/no-ports.yaml)
log="$(mktemp)"
stage=setup
finish() {
  status=$?
  trap - EXIT
  "${compose[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || { (( status != 0 )) || status=1; }
  # Compose only removes declared service volumes; a one-shot dev run creates
  # these two additional named volumes. They belong solely to this project.
  mapfile -t scratch_volumes < <(docker volume ls --filter "label=com.docker.compose.project=$project" --format '{{.Name}}' | grep -E "^${project}_(node_modules|pnpm-store)$" || :)
  if (( ${#scratch_volumes[@]} )); then
    docker volume rm "${scratch_volumes[@]}" >/dev/null 2>&1 || { (( status != 0 )) || status=1; }
  fi
  if (( status != 0 )); then
    tail -n 30 "$log" >&2 || :
    detail="$(tail -n 1 "$log" | cut -c 1-200)"
    jq -cn --arg s "$stage failed (exit $status): $detail" '{summary: $s}'
  fi
  rm -f "$log"
  exit "$status"
}
trap finish EXIT
run_stage() {
  stage="$1"; shift
  if [[ "${CHECKS_TEST_FAIL_STAGE:-}" == "$stage" ]]; then
    echo "Simulated $stage failure" >"$log"
    return 1
  fi
  timeout 30m "${compose[@]}" run --rm -T dev "$@" >"$log" 2>&1 || return $?
  cat "$log" >&2
}
stage=services
"${compose[@]}" up -d --wait postgres valkey >"$log" 2>&1
run_stage install pnpm install --frozen-lockfile
if [[ "$area" != integration ]]; then
  run_stage typecheck pnpm typecheck
  run_stage lint pnpm lint
  run_stage unit pnpm test
  run_stage build pnpm build
fi
if [[ "$area" != unit ]]; then
  run_stage integration pnpm test:integration
fi
stage=cleanup
"${compose[@]}" down --volumes --remove-orphans >"$log" 2>&1
stage=done
jq -cn --arg area "$area" '{summary: ("Checks passed: " + $area)}'
