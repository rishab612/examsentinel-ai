#!/bin/sh
set -eu
umask 077
while true; do
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  target="/backups/sentinel-$stamp.dump"
  pg_dump --format=custom --file="$target.tmp"
  pg_restore --list "$target.tmp" >/dev/null
  mv "$target.tmp" "$target"
  echo "Snapshot completed $stamp"
  sleep 86400
done
