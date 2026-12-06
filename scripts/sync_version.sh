#!/usr/bin/env bash
# Sync the version into the two JSON files this project ships.
# Called by cog's pre_bump_hooks with the target version.
set -euo pipefail

version="${1:?usage: sync_version.sh <version>}"

for file in package.json src/manifest.json; do
  sed -i -E '0,/"version"[[:space:]]*:[[:space:]]*"[^"]*"/s//"version": "'"$version"'"/' "$file"
done

echo "synced version $version"
