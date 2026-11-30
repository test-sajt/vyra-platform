# VYRA 3.0.0-rc.1 — Release runbook

**Status: release candidate, not approved for public release.** Cumulative source from V2.5. Existing migrations 001–017 remain unchanged. Local checks are not evidence of production safety or capacity. This document supplements QA-2.5.md; earlier unfinished features are not declared complete.

## New release controls
- Production app-profile creation is closed unless `VYRA_PUBLIC_SIGNUP=true` AND the database Registration switch is enabled. The guest landing and signup form respect the app switch. Existing accounts can still sign in. Supabase can still create an Auth identity independently; for closed registration configure the provider's own signup settings, disable public signup there as appropriate, and confirm Google OAuth behavior in staging. The app gate is not an invite-only authorization system.
- Production calls are disabled unless `VYRA_CALLS_ENABLED=true` and the relevant platform feature is on. Existing direct connections may not terminate instantly. No guaranteed zero-cost provider billing; keep calls off if no expenditure is acceptable.
- `GET /api/health` checks the running gateway and database query; returns only `{ok:true}` on success. It is not a complete provider/uptime check.
- `npm run release:check` checks configuration shape and pg import, prints no secret values and makes no network requests. It does not validate connectivity, credentials, MFA, TLS or actual quotas. Run in the intended isolated hosted environment. No credentials in Git, screenshots or chat.

## 1. Local Windows acceptance
Extract into a new folder. Run START-VYRA.cmd; use a fresh local database, test-only accounts and no live credentials. Open http://127.0.0.1:4174. Alternatively run `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm run check`, `npm test`, `npm run dev`. Use the `mail`, `accounts`, `owner <UUID>` console commands only for your isolated test accounts. Check both languages, landing, sign-in, profile, messaging, staff titles, privacy, Pioneer, Creator Studio and support. Keep all prior ZIPs privately.

## 2. GitHub — release branch, not main
- Preserve the deployed commit and turn off auto-deploy in Render before changing the repository. Keep a private backup of existing source and settings.
- Create `release/v3.0-rc1` from the existing deployed commit, preferably via GitHub Desktop or Git. Replace the tracked source tree with the contents of the extracted VYRA-3.0 folder, not the outer folder itself. Preserve `.git`, private local settings and backups separately. Review deletions: an overlay alone leaves old root duplicates. Never commit `.env`, data, node_modules, backups or keys.
- Review the diff and commit, push the release branch, run GitHub Actions, leave main unchanged. CI syntax/tests are not a deployment approval.

## 3. Supabase — backup and isolated restore first
Make a complete private provider-supported data backup, including private `vyra` schema, Auth and Storage if used. Restore/test in separate infrastructure. Schema-only export is not a data backup. Keep production database untouched while testing. Do not send a live backup, connection string or keys to chat. Verify the deployed schema version and rehearse the upgrade to 017 on real PostgreSQL with synthetic/authorized data; ensure correct ownership, RLS/access and TLS. If your plan cannot support an isolated restore or a complete backup, postpone the migration. Never overwrite live data to test a restore.

## 4. Render — isolated staging
Use a separate staging service and separate Supabase project/database with test-only users. No assumption that additional resources are free. Verify quotas and obtain appropriate adult assistance before any financial commitment. Keep production unchanged.

- Branch: `release/v3.0-rc1`
- Root directory: repository root containing package.json
- Build: existing `npm ci && npm install --no-save pg@8` (pg is still not lockfile-pinned; verify actual resolved version and compatibility before promotion)
- Start: `npm start`
- Node: use supported Node 22.16+ or 24 LTS; verify selected version in logs and CI. The existing .node-version pin is retained; validate availability before deploying.
- Health check path: `/api/health`
- Environment: `NODE_ENV=production`, `HOST=0.0.0.0`, `APP_ORIGIN` = exact staging HTTPS origin; use the staging DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY. Do not set PORT manually if the service supplies it. Keep provider secrets server-only.
- `VYRA_PUBLIC_SIGNUP=false`, `VYRA_CALLS_ENABLED=false`, `MEDIA_STORAGE_MODE=database` for initial checks. If using previously migrated external media in an upgrade, preserve bucket configuration and read access; don't delete originals or remove required keys. Only switch after Storage-1.3 acceptance.
- In isolated staging only, enable registration temporarily for controlled test-account creation; also check provider settings. Reclose after testing. Validate sign-in, owner MFA, roles, appeal flow, privacy, migration, backup, media and PWA. Do not run `npm test` against live/staging provider credentials.

## 5. Promotion decision
Use RELEASE-CHECKLIST-SR.md and QA-2.5.md. No public launch while any critical gate is open. Establish real support/recovery channels, moderation staffing, legally reviewed terms/privacy and youth safeguards. Test physical Android/iOS and desktop; run a small supervised beta with 5–10 authorized testers, then expand only if measured safe. Keep registration and Pioneer inactive before approval. Real PostgreSQL, Storage, Auth, push, call billing and backup tests must pass. Optional roadmap gaps remain; do not promise them in marketing.

After staging passes, record an approved commit, reviewed migration plan and backup. In a controlled maintenance window promote the approved release branch to main, manually deploy with signup closed, and test existing-account login, owner MFA and critical flows. Only then review controlled beta/public registration settings, Pioneer candidate exclusions and historical registration order. Open provider and app registration together only when capacity and moderation allow. Do not automatically activate Founding 1000 or paid features.

## 6. Rollback and incident response
Close registration and optional billable features; stop rollout; keep logs free of secrets. Revert application commit only if compatible with the migrated schema and media state. Existing 001–017 migrations are forward-only; reverting code does not undo them. Never overwrite newer user data with an old dump just to roll back code. Use an approved forward fix or coordinated recovery with verified database and media backups. If owner MFA fails use supported recovery; never bypass it. Preserve user privacy and notify affected users as appropriate under reviewed procedures.
