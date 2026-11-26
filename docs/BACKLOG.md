# Enterprise Backlog & Next Priorities

1. **GitHub Remote Push:** Create `https://github.com/serayamg/RTICyberAcademy` and push `main` branch + trigger `.github/workflows/ci.yml`.
2. **Hostinger VPS Staging & Production Provisioning:** Provision VPS with PostgreSQL 16, Redis, Nginx TLS for `academy.rtiinstitute.id`, run `docker compose up -d`, and execute RG10/RG11/RG15 drills.
3. **External Ecosystem Integration Activation:** Configure endpoints/secrets for TrainLive (`M20`), RTICore Finance (`M28`), Hosted Payment Gateway (`M25`), WhatsApp Business API (`M35`), and Hypervisor Cyber Range (`M21`), then run integration tests before toggling feature flags.
4. **PDF/XLSX Document Generators:** Add formal PDF/XLSX export routes for Trainer Payment Slips, Partner Settlement Statements, Student Transcripts, and Certificates.
5. **Playwright E2E Browser Suite & Load Testing:** Execute automated headless browser E2E suite and k6/Artillery load test (target: 2,000 concurrent users, p95 <= 500 ms).
