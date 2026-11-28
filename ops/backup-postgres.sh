#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${BACKUP_DIR:?Set BACKUP_DIR to protected backup location}"
mkdir -p "$BACKUP_DIR"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp "$BACKUP_DIR/.cams-$stamp.XXXXXX")
trap 'rm -f "$tmp"' EXIT
docker compose exec -T postgres pg_dump -U rti_cams_app -d rti_cams -Fc > "$tmp"
test -s "$tmp"
docker compose exec -T postgres pg_restore --list < "$tmp" > /dev/null
mv "$tmp" "$BACKUP_DIR/cams-$stamp.dump"
sha256sum "$BACKUP_DIR/cams-$stamp.dump" > "$BACKUP_DIR/cams-$stamp.dump.sha256"
