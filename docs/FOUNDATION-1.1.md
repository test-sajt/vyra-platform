# VYRA 1.1 — Foundation & Stability

Status: release candidate, not deployed. Source: supplied GitHub export `vyra-platform-main(5).zip`, commit `5d69a84a03d0c212aa7b1da05d7d1f5fbdbb52aa`.

## Canonical structure

- `src/`: server, authentication, database, chat, staff and TURN budget.
- `public/`: browser UI, service worker and assets. This is the only served directory.
- `migrations/`: immutable SQL migrations 001–009.
- `scripts/`: local launcher, owner provisioning and tests.
- `test/`: integration, startup, TURN, restore and browser tests.
- `docs/`: operational documentation.

The original root copies of server/core/start/social/messages/settings lacked one or more later fixes (TURN budget, startup/follow flow). The actual `npm start` entry point is `src/server.mjs`, and the HTML loads `/ui/start.js`. The canonical versions are preserved byte-for-byte. Removed copies are recoverable from the original ZIP or Git history.

## Local testing (Windows PowerShell, from the new extracted folder)

```powershell
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run check
npm test
npm run dev
```

Open http://127.0.0.1:4174. `START-VYRA.cmd` is an alternative that creates `.env` only if missing. The new template disables calls in a fresh local installation; enable them only for an isolated test when appropriate. Never copy hosted secrets into the local test environment. The test launcher refuses production or DATABASE_URL and removes app configuration from child test processes. Browser tests: `npm run test:browser` with Python and Chromium installed.

## Before applying this update to GitHub / Render

1. Keep the original ZIP in a private location. In GitHub preserve the current deployed commit; create a backup branch/tag if you have permission.
2. Disable auto-deploy temporarily in Render. Record the currently deployed commit and current settings without copying secrets into chat or Git.
3. Make a private backup of the production database, including the private `vyra` schema and its media, and use the provider's supported backup/export process for Auth and any Storage data. A schema-only backup is insufficient. A production restore must be tested in an isolated database, never overwrite production to test. If the free plan cannot provide a safe complete backup or isolated restore, postpone production deployment. Do not send backups containing private user data to this chat.
4. Check private Git history for exposed credentials. The supplied `.env` was identical to `.env.example` and contained no populated provider secrets; this says nothing about earlier commits. Rotate any actually exposed keys in the provider dashboard and update private Render environment configuration. Do not remove working keys arbitrarily.
5. Create a `develop` branch (or a release branch) from the exact source commit. Apply the supplied patch only after `git apply --check` succeeds, or replace the source tree with the clean full package while retaining `.git` and local private files. An overlay upload will not remove stale root files. Review `git status` and `git diff --stat`, including the removal of tracked `.env` (keep a private local copy if it contains real settings). Never stage an actual `.env` or database backup.
6. Push the development branch and wait for both CI checks to pass. Keep main protected from unreviewed changes when repository settings permit. Do not merge until the backup and restore gate is satisfied.
7. Render: existing build command `npm ci && npm install --no-save pg@8`, start command `npm start`. Do not change the database connection, auth or TURN configuration. The `.node-version` selects 24.22.1; a dashboard `NODE_VERSION` setting overrides it, so remove a conflicting override or set the same version. Verify CI on Node 24 before changing production. This release does not lock pg because npm registry resolution was unavailable in the preparation environment. Complete that separately with a verified lockfile and a managed PostgreSQL integration test.
8. Deploy only after successful staging checks. Verify guest landing, Google login and local account flows as appropriate, private profiles, follow requests, messages, notifications, call controls and owner TURN status with non-sensitive test accounts. Monitor logs without exposing tokens or personal data.

## Rollback

If smoke tests fail, stop promotion and use Render's deployment rollback to the last known-good commit, or revert the release commit in GitHub and redeploy. Keep the current database intact. No new migrations were introduced in 1.1, so no database rollback is planned. Do not restore an old database over live data unless an authorized incident recovery plan explicitly requires it. Verify login, messages and call protection again after rollback.

## Release gates

- [x] Original ZIP preserved; canonical files selected and verified against the archive.
- [x] Local dependency install, syntax and integration tests, isolated local restore probe.
- [ ] Existing Git history secret review and rotation where required.
- [ ] Managed PostgreSQL dependency lock and hosted integration verification.
- [ ] Production database backup and isolated restore.
- [ ] GitHub development branch and CI results on both runtime versions.
- [ ] Staging and real device smoke tests, owner approval before production.

No paid service was added. No production connection was opened and no database contents were modified by this package.

## Executed checks in the preparation environment

- Node v22.16.0 / npm 10.9.2: baseline 23/23; release candidate 25/25 tests passed.
- Static syntax: 36 first-party modules (including the service worker); bundled third-party SDK excluded. Package/lock metadata verified.
- Production test guard: verified refusal (exit 1).
- Chromium 144 launched, but local navigation was blocked by environment policy (`127.0.0.1 is blocked`). Browser suite is **not passed** and must be repeated on a permitted local machine.
- npm registry DNS lookup failed; managed PostgreSQL package resolution and remote integration are **not verified**.
- Node 24.22.1 CI is configured, not executed here.
