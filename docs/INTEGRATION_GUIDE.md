# Ecosystem Integration Guide

All external integrations are disabled by default via `feature_flags` and environment variables (`.env.example`):

- **TrainLive (`FEATURE_TRAINLIVE_INTEGRATION`):** M20 interactive live class adapter.
- **RTICore Finance (`FEATURE_RTICORE_FINANCE_SYNC`):** M28 subledger journals enqueue into `integration_outbox` with idempotency keys (`OUTBOX-JRN-<id>`), external reference tracking, and reconciliation status.
- **Payment Gateway (`FEATURE_PAYMENT_GATEWAY`):** Tokenized/hosted checkout only; RTI CAMS never stores payment card data.
- **WhatsApp Business API (`FEATURE_WHATSAPP_BUSINESS_API`) & Email SMTP (`FEATURE_EMAIL_SMTP`):** M35 notification delivery channels.
- **Cyber Range Hypervisor (`FEATURE_CYBER_LAB_REMOTE_PROVISIONER`):** M21 remote VM/container control plane hook.
