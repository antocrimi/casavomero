#!/usr/bin/env bash
# Converte e ridimensiona in WebP (max 1600px) tutte le foto in ./raw-images dentro ./images
# Richiede: brew install webp (oppure imagemagick)
set -e
SRC="${1:-raw-images}"
OUT="images"
mkdir -p "$OUT"

if ! command -v cwebp >/dev/null 2>&1; then
  echo "Installa webp prima: brew install webp"
  exit 1
fi

for f in "$SRC"/*.{jpg,jpeg,png,JPG,JPEG,PNG}; do
  [ -e "$f" ] || continue
  base=$(basename "$f")
  name="${base%.*}"
  cwebp -q 82 -resize 1600 0 "$f" -o "$OUT/${name}.webp"
done
echo "Ottimizzazione completata in $OUT/"
