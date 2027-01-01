#!/usr/bin/env bash
# Sync the version into package.json; builds stamp it into each browser manifest.
# Called by cog's pre_bump_hooks with the target version.
set -euo pipefail

version="${1:?usage: sync_version.sh <version>}"

sed -i -E '0,/"version"[[:space:]]*:[[:space:]]*"[^"]*"/s//"version": "'"$version"'"/' package.json

echo "synced version $version"
