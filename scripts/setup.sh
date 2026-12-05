#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

for tool in lefthook cog actionlint zizmor; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "warning: $tool not found, some checks and hooks will not work" >&2
  fi
done

if command -v lefthook >/dev/null 2>&1; then
  lefthook install
fi
