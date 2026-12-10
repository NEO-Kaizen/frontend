#!/usr/bin/env bash
# Argument-parsing tests for deploy.sh. They run with NEO_DEPLOY_DRY_RUN=1, so
# no systemd unit, release artifact or host state is required. They also cover
# the workflow invocation shape (`bash -s -- <sha>`), the BASE_PATH used in the
# smoke URL and the staging unit override.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_SCRIPT="$SCRIPT_DIR/deploy.sh"
SHA="0123456789abcdef0123456789abcdef01234567"
SHORT_SHA="0123456"
FAILURES=0

run_dry() {
  NEO_DEPLOY_DRY_RUN=1 bash "$DEPLOY_SCRIPT" "$@"
}

run_streamed() {
  NEO_DEPLOY_DRY_RUN=1 bash -s -- "$@" <"$DEPLOY_SCRIPT"
}

run_dry_staging() {
  BASE_PATH=/server03-staging UNIT_NAME=neo-frontend-staging NEO_DEPLOY_DRY_RUN=1 \
    bash "$DEPLOY_SCRIPT" "$@"
}

run_streamed_staging() {
  BASE_PATH=/server03-staging UNIT_NAME=neo-frontend-staging NEO_DEPLOY_DRY_RUN=1 \
    bash -s -- "$@" <"$DEPLOY_SCRIPT"
}

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  FAILURES=$((FAILURES + 1))
}

expect_output() {
  local expected="$1" actual
  shift
  if ! actual="$("$@" 2>&1)"; then
    fail "expected success: $* (output: $actual)"
    return
  fi
  if [ "$actual" != "$expected" ]; then
    fail "expected '$expected', got '$actual' from: $*"
  fi
}

expect_error() {
  local description="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    fail "expected failure: $description"
  fi
}

expect_output "action=deploy sha=$SHA base_path=/server03 unit=neo-frontend" run_dry "$SHA"
expect_output "action=deploy sha=$SHORT_SHA base_path=/server03 unit=neo-frontend" run_dry "$SHORT_SHA"
expect_output "action=rollback unit=neo-frontend" run_dry --rollback
expect_output "action=deploy sha=$SHA base_path=/server03 unit=neo-frontend" run_streamed "$SHA"
expect_output "action=rollback unit=neo-frontend" run_streamed --rollback

# Staging reuses the same script with UNIT_NAME=neo-frontend-staging and its own
# base path, which only changes the direct smoke URL.
expect_output "action=deploy sha=$SHA base_path=/server03-staging unit=neo-frontend-staging" \
  run_dry_staging "$SHA"
expect_output "action=rollback unit=neo-frontend-staging" run_dry_staging --rollback
expect_output "action=deploy sha=$SHA base_path=/server03-staging unit=neo-frontend-staging" \
  run_streamed_staging "$SHA"
expect_output "action=rollback unit=neo-frontend-staging" run_streamed_staging --rollback

# An empty BASE_PATH is valid (app served from the root); the smoke URL becomes
# http://127.0.0.1:<port>/.
expect_output "action=deploy sha=$SHA base_path= unit=neo-frontend" \
  env BASE_PATH= NEO_DEPLOY_DRY_RUN=1 bash "$DEPLOY_SCRIPT" "$SHA"

if ! run_dry --help | grep -q '^Usage:'; then
  fail '--help does not print the usage block'
fi
if ! run_streamed --help | grep -q '^Usage:'; then
  fail '--help does not work when the script is streamed with bash -s'
fi

expect_error "extra argument" run_dry "$SHA" extra
expect_error "invalid sha" run_dry not-a-sha
expect_error "short sha" run_dry 012345
expect_error "uppercase sha" run_dry "0123456789ABCDEF0123456789ABCDEF01234567"
expect_error "--rollback with extra arguments" run_dry --rollback extra
expect_error "missing action" run_dry

if [ "$FAILURES" -ne 0 ]; then
  printf '%s test(s) failed\n' "$FAILURES" >&2
  exit 1
fi
printf 'deploy.sh argument tests passed\n'
