#!/usr/bin/env bash
set -euo pipefail
[[ "${CI:-}" == true ]] || { echo 'Disposable CI only' >&2; exit 1; }
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
export SESSION_SECRET="$(openssl rand -hex 32)"
echo "::add-mask::$POSTGRES_PASSWORD"
echo "::add-mask::$SESSION_SECRET"
export APP_URL=https://cams-ci.invalid APP_DOMAIN=cams-ci.invalid TRUST_PROXY_REAL_IP=false
export COMPOSE_PROJECT_NAME="cams-ci-$(openssl rand -hex 8)"
export CAMS_HTTP_PORT=0
trap 'docker compose down -v --remove-orphans' EXIT
docker compose config --quiet
docker compose build app migrate
# Actual clean database and one-shot migration; no seed or customer records.
docker compose up -d --wait postgres
docker compose run --rm migrate
docker compose run --rm migrate
# Start application without waiting on ClamAV signature downloads in ephemeral CI.
# Full scanner acceptance is intentionally a separate staging gate.
docker compose up -d --no-deps app
APP_ENDPOINT="http://$(docker compose port app 3000)"
for i in {1..60}; do
  if curl --fail --silent --max-time 5 $APP_ENDPOINT/api/ready >/dev/null; then break; fi
  sleep 2
done
curl --fail --silent --show-error --max-time 10 $APP_ENDPOINT/api/health
curl --fail --silent --show-error --max-time 10 $APP_ENDPOINT/api/ready
test "$(curl --silent --max-time 10 -o /dev/null -w '%{http_code}' $APP_ENDPOINT/api/v1/learning)" = 401
test "$(docker compose exec -T postgres psql -U rti_cams_app -d rti_cams -Atc 'SELECT count(*) FROM users')" = 0
docker compose exec -T app sh -eu -c 'test "$(id -u)" != 0; test -w "$LMS_PRIVATE_MEDIA_DIR"; /opt/lms-pdf/bin/python -c "import reportlab"; command -v clamdscan'
echo 'PASS clean runtime, repeat migration, no demo users, authenticated API denial, non-root runtime and required binaries.'
