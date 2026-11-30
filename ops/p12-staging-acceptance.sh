#!/usr/bin/env bash
set -euo pipefail
# Read-only application checks, plus temporary synthetic file and PDF.
# Run only on an authorized staging deployment, never on customer data.
: "${STAGING_BASE_URL:?Set HTTPS staging URL}"
bash ops/staging-smoke.sh
docker compose config --quiet
docker compose exec -T postgres pg_isready -U rti_cams_app -d rti_cams
docker compose exec -T app sh -eu -c '
  test -w "$LMS_PRIVATE_MEDIA_DIR"
  d=$(mktemp -d)
  trap "rm -rf \"$d\"" EXIT
  printf "RTI staging benign fixture\n" > "$d/benign.txt"
  clamdscan --config-file="$LMS_CLAMD_CONFIG" --stream --no-summary "$d/benign.txt"
  /opt/lms-pdf/bin/python -c "import json,sys; json.dump(dict(id=\"staging-fixture\",issuedAt=\"2026-01-01T00:00:00Z\",snapshot=dict(name=\"Synthetic Student\",grades=[],lmsGrades=[],competencies=[]),verificationCode=\"a\"*64,digest=\"b\"*64,verificationUrl=\"https://example.invalid/verify\"),open(sys.argv[1],\"w\"))" "$d/input.json"
  /opt/lms-pdf/bin/python ops/render-transcript.py "$d/input.json" "$d/output.pdf"
  test "$(head -c 5 "$d/output.pdf")" = "%PDF-"
  test -s "$d/output.pdf"
'
echo 'Basic staging runtime smoke passed. Full QR decoding, scanner rejection, persistence restart, restore, E2E and UAT remain separate gates.'
