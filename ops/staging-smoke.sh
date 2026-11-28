#!/usr/bin/env bash
set -euo pipefail
: "${STAGING_BASE_URL:?Set HTTPS staging URL}"
case "$STAGING_BASE_URL" in https://*) ;; *) echo 'HTTPS required' >&2; exit 1;; esac
curl --fail --silent --show-error --max-time 15 "$STAGING_BASE_URL/api/health" >/dev/null
curl --fail --silent --show-error --max-time 15 "$STAGING_BASE_URL/api/ready" >/dev/null
code=$(curl --silent --show-error --max-time 15 --output /dev/null --write-out '%{http_code}' "$STAGING_BASE_URL/api/v1/learning")
test "$code" = 401
echo 'Basic staging smoke checks passed; not a production sign-off.'
