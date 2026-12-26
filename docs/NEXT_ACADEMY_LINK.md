# NeXT Academy – single intake in CAMSRTI

- RTI Institute promotional page: https://rtiinstitute.id/next-academy
- CAMSRTI registration: https://cams.rtiinstitute.id/next-academy/register
- Planned official registration February 2027, Basic 1 planned 3–25 April 2027, Yogyakarta hybrid, 40 hours, pending organizer confirmation.
- The public endpoint records interest in the active HQ CRM, program `NEXT-BASIC-1-2027`, source `next_academy_jogja_2027`, stage `new`. No academic cohort, invoice, or confirmed admission is created. The existing CRM API and RLS remain unchanged.
- Repeated submissions for the same normalized email and campaign receive the same generic acknowledgement without overwriting existing data. A distinct existing generic CRM lead does not suppress NeXT interest. Consent version, timestamp, and adult confirmation are retained; the audit payload avoids contact details.
- The dedicated form uses same-origin JSON requests, capped body, existing rate limiting, input validation, an atomic transaction and audit event. No new production migration or secrets.
- Deploy CAMSRTI first and verify the route and CRM acceptance using an approved disposable fixture environment. Only then deploy RTI CTA changes; keep historical RTI inquiries unchanged and review any reconciliation separately. No historical data transfer or partner sharing is automatic.
- Before formal admission/fees go live, the academy administrator must approve the canonical academic program and cohort, pricing, privacy notice and operational acceptance.

- Sales & Marketing portal: use the **Filter program → NeXT Academy Basic 1 · Jogja 2027** option to view the dedicated pipeline under existing CRM permissions and tenant scopes.
