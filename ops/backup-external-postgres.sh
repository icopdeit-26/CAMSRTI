#!/usr/bin/env bash
# Approved external DBA runner only. Do not place backups under public_html.
set -euo pipefail
umask 077
: "${BACKUP_DIR:?Protected off-host backup directory required}"
: "${CAMS_BACKUP_SERVICE:?Protected libpq service name required}"
: "${CAMS_BACKUP_AGE_RECIPIENT:?Approved age public encryption recipient required}"
[[ "$CAMS_BACKUP_SERVICE" =~ ^[a-zA-Z0-9_-]+$ ]] || exit 2
[[ -d "$BACKUP_DIR" ]] || exit 2
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp "$BACKUP_DIR/.cams-$stamp.XXXXXX")
trap 'rm -f "$tmp"' EXIT
# Service configuration must set sslmode=verify-full, with passwords in a protected passfile.
[[ "$(psql "service=$CAMS_BACKUP_SERVICE" -XAtc 'SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()')" == t ]] || exit 3
pg_dump --dbname="service=$CAMS_BACKUP_SERVICE" --format=custom --no-owner --no-privileges | age -r "$CAMS_BACKUP_AGE_RECIPIENT" -o "$tmp"
test -s "$tmp"
final="$BACKUP_DIR/cams-$stamp.dump.age"
test ! -e "$final"
mv "$tmp" "$final"
sha256sum "$final" > "$final.sha256"
echo "Encrypted external database backup created; independent restore validation required."
