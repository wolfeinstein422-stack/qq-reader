#!/usr/bin/env bash
# Runs one build step on GitHub. If it fails, its last lines are attached to
# the build as an error note, so the reason can be read without the Actions page.
# Usage: run-step.sh "Step name" command [args...]
set -o pipefail
name="$1"; shift
log="$(mktemp)"
"$@" 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
if [ "$status" -ne 0 ]; then
  msg="$(grep -v '^\s*$' "$log" | tail -n 60 | cut -c1-300)"
  msg="${msg//'%'/'%25'}"; msg="${msg//$'\r'/}"; msg="${msg//$'\n'/'%0A'}"
  echo "::error title=${name} failed::${msg}"
fi
exit "$status"
