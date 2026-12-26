# CAMSRTI editorial UI refresh

Goal: clearer academy discovery and accessible enterprise workspace without changing the academic, CRM, IAM, RLS or finance workflows.

- A restrained warm paper / slate navy / muted gold palette; editorial heading type; curved photo compositions; common public header, navigation and consistent focus states.
- Home, published program catalog, general inquiry, NeXT single-intake registration, public certificate verification and sign-in pages; portal sidebar, portal chooser and table presentation (including NeXT pipeline filter).
- Two original generated photographic **illustrations**, not records of actual students or campus events. Optimized local WebP assets, no external image dependency; illustrative alt text.
- No production data migration, tenant scope or permission changes. Existing published-program filters, API routes, login/MFA/role selection, audit, CRM consent and course approval remain unchanged. Generic public inquiry now acknowledges receipt without displaying lead scores or identifiers not provided by the anonymous API.
- Validate home and NeXT at 375, 768 and 1440 pixels in the existing disposable Chromium acceptance job; check loaded hero, route CTA and required consent without submitting. Existing end-to-end MFA acceptance remains required, as do clean Hostinger build and PostgreSQL/RLS certification.
- Production verification after independent review, CI and deployment: verify homepage, navigation, registration consent, login landing, program catalog, certificate-verification page, and authorized portal with an approved test session. Do not insert fake lead records in production.
