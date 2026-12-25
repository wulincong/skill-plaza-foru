#!/bin/sh
set -eu
cd "$(dirname "$0")"
for name in reader latex; do
  docker build --target "$name" -t "plaza-doc-$name:1" .
done
docker image inspect --format '{{.Id}}' plaza-doc-reader:1 plaza-doc-latex:1 > images.lock.tmp
mv images.lock.tmp images.lock
