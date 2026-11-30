# P12 final release checklist
Source changes: private media filesystem (PDF/PNG/JPEG/MP4/MP3), ClamAV fail-closed scanning, transcript snapshot/approval/revocation, academic history and API regression tests.
## Hostinger staging
Configure LMS_PRIVATE_MEDIA_DIR as an absolute persistent directory outside application root, owned by the app user, mode 0700. Install clamd and clamdscan, update signature database, ensure socket access and scanner limits exceed 20 MiB. Mount storage and scanner socket if containerized. Configure reverse-proxy upload limit to 21 MiB and request timeout to allow scanning. Test with benign sample and approved EICAR test file in staging; confirm scanner unavailable rejects upload. Back up storage alongside PostgreSQL and test restore. Do not expose the directory via web server.
## Still required
Production storage/scanner validation; storage quota and versioning; streaming/range delivery; official print-ready PDF/QR; audit events for media and transcript; browser E2E and complete UAT. CI success alone is insufficient for final completion. Keep external integrations OFF and PR draft until verified.
