#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

# The full tool list lives in `just doctor`; lefthook is checked here because
# this script installs the hooks.
if ! command -v lefthook >/dev/null 2>&1; then
  echo "warning: lefthook not found, git hooks will not be installed" >&2
fi

just doctor || true

if command -v lefthook >/dev/null 2>&1; then
  lefthook install
fi
