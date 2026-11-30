# Safe release evidence register
Baseline 7ec6a388: push run 45855045359 and PR run 45855055958 completed successfully. This evidence does not carry forward to subsequent SHAs without rerun.
- RG01: partial; P13 real lab provider and P19 integration adapters outstanding.
- RG02–RG07: existing automated evidence; rerun for release candidate and validate new workflows.
- RG08: local control-plane only; real lab isolation and quotas not signed off.
- RG09: independent security test pending.
- RG10: performance test pending.
- RG11: coordinated database and media restore drill pending.
- RG12: full UAT and browser E2E pending.
- RG13: staging runtime checks prepared in ops/p12-staging-acceptance.sh; actual execution pending.
- RG14: monitoring/alerting and operational readiness pending.
- RG15: actual Hostinger validation blocked by lack of authorized server access.
Run staging acceptance only on an authorized nonproduction deployment. Record exact SHA, timestamps, exit codes and sanitized logs. Additional checks: QR decode and public validity, scanner rejection and fail-closed behavior, media volume persistence across restart, consistent database and media restore, independent DAST, load and stakeholder UAT.
Keep PR draft and external flags OFF. Never treat a script or this register as executed evidence.
