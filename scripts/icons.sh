#!/usr/bin/env sh
# Regenerate the manifest PNG icons and the page tab icon from the source SVG.
set -eu

cd "$(dirname "$0")/.."

for size in 16 32 48 128; do
  rsvg-convert -w "$size" -h "$size" -o "public/icons/icon-$size.png" assets/logo.svg
done
cp assets/logo.svg public/icons/icon.svg

echo "regenerated icons in public/icons"
