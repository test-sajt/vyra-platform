# VYRA 2.5 — Quality Assurance / closed beta candidate

This cumulative package is intended for isolated testing, not a public release. No production service was contacted or changed. No new SQL migrations or dependencies.

## Changes
- Suspended users who successfully prove their identity via local password sign-in or the hosted provider (including the existing MFA challenge where applicable) receive a short-lived, appeal-only capability, not an app session. The capability expires in 15 minutes; re-authentication replaces it. It is stored as a digest in the existing tokens table. No ordinary profile, staff, media or messaging permissions are conferred. A suspended user can submit an appeal and see only their own appeal history. One open appeal per suspended account; submission limits apply. Staff suspension changes revoke appeal capabilities. A staff response does not automatically lift suspension. Users who cannot prove their identity still need a real account recovery/contact channel.
- Added tests for invalid, replaced and expired capabilities, isolation between accounts, staff review and resumption after suspension is lifted. Extended simulated hosted authentication and startup checks.
- Added a synthetic persistent upgrade test from migration 009 to 017, verifying preserved owner role, verification, post, media bytes, message and report, stricter teen privacy, inactive Pioneer program, and idempotent restart. This is PGlite, not a copy of the live database.

## Local evidence
- Node 22.16.0, offline dependency installation and syntax checks. Run `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm run check`, and `npm test`.
- Chromium 144 launched, but navigation to 127.0.0.1 was blocked by environment policy. Visual/browser acceptance remains unverified. Do not bypass the restriction.
- Prior local backup/restore and synthetic provider tests are retained. They do not establish a live provider's availability, billing limits or compatibility.

## Required before promoting to production
Record results, device, date, and responsible reviewer. Keep registration closed until all critical safety and operational gates pass.

- [ ] Preserve deployed commit; disable Render automatic deploy; keep current main stable. Push only a reviewed develop/release branch.
- [ ] Privately back up live database (data, not only schema), authentication and storage via supported provider processes. Restore to isolated staging and verify data. Never upload real backups or secrets to chat.
- [ ] Verify real PostgreSQL upgrade 009–017 and restart using representative synthetic data on a separate database. Confirm the pg driver install and supported Node version; existing hosted pg installation is not lockfile-pinned.
- [ ] Test hosted Google/email login, confirmation, recovery, TOTP and owner panel access with separate test accounts. Confirm suspension appeal and recovery for accounts unable to authenticate; verify staff removal and access restrictions.
- [ ] Test private media permissions, storage migration/rollback, quotas, deletion, backup and bandwidth. Keep Storage opt-in until confirmed. Check Cloudflare TURN financial risk; disable potentially billable calls if zero spending is required.
- [ ] Test on actual Android and iOS, desktop, keyboard, screen reader, low bandwidth, reload and PWA installation. Test real push and voice/video between authorized test accounts.
- [ ] Measure safe concurrent workload on an authorized isolated instance, not the active public server. Record p95 latency, errors, RAM, DB/storage/egress use and quota headroom. Do not infer capacity from local tests.
- [ ] Provide trained support and moderation, child-safety and abuse escalation procedures, data retention/deletion process, legally reviewed policies, and a real external recovery channel. Private-circle moderation remains incomplete.
- [ ] Pilot with 5–10 trusted testers; then expand to 10–30 only if safety, stability and resources allow. Record issues and retest fixes. A real closed beta has not been conducted by this package.
- [ ] Review Pioneer eligibility/exclusions and true historical registration order before program activation. Do not activate against production during QA.
- [ ] Prepare rollback/forward migration and incident procedures. Do not restore an old dump over a live database merely to roll back application code. Approve release only after documented staging and beta acceptance.

Unfinished items across earlier roadmap versions remain documented in their respective release notes. This package is not a certification of security, legal compliance, production readiness, or complete implementation of all optional features.
