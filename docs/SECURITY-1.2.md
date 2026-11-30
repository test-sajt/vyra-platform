# VYRA 1.2 — Security & Privacy (release candidate)

Source: VYRA-1.1-Foundation.zip. This is a cumulative update, not a production deployment.

## Implemented
- Hosted staff API, owner brand replacement and owner TURN budget dashboard require a session with verified TOTP assurance (AAL2). Normal sign-in and Settings remain available to enable MFA. Local development without Supabase continues to allow local test staff accounts.
- Staff operations re-read identity within the transaction. Non-owner staff cannot warn or remove reported content belonging to owner or other official staff; escalate these cases to owner. Staff actions remain audited. This is not a full redesign of roles (planned for 1.4).
- Migration 010 forces existing teen profiles private and adds a database constraint preventing public teen profiles. Sensitive-marked posts are hidden across the shared visibility policy, including direct access and attached post media, unless an adult explicitly enables sensitive content; authors retain access to their own posts. It does not detect unmarked harmful content.
- Reject unknown settings keys, reject invalid account closure actions, preserve whitespace in local passwords, handle malformed password hashes, reduce internal exception logging, deny framing, add HSTS on HTTPS, require a database URL in production, and reject redirects when validating Supabase identity tokens.

## Tests
`npm ci --offline --no-audit --no-fund`, `npm run check`, `npm test`.
37 syntax checks and 27 passing tests with Node 22.16.0, using PGlite and a synthetic hosted identity provider; no real Supabase Auth, PostgreSQL or Render changes. Test cases cover weak vs strong staff sessions, owner-only assignment, role removal, staff discipline, teen privacy, direct sensitive-post and media restrictions, unknown settings and closure action validation. Previous regression tests retained (including calls, notifications and TURN protection).

## Mandatory deployment gate
1. First complete Foundation 1.1 gates (`docs/FOUNDATION-1.1.md`), including private production backup and isolated restore; do not upload database dumps or keys to chat.
2. On the existing live site, enroll and confirm an authenticator on the owner account using Settings (and on any current administrators/moderators). Verify access and sign-in before changing production. Store recovery options securely. Do not share codes or QR secrets. Staff without AAL2 will not have panel access after upgrade; ordinary account functions remain available for enrollment.
3. Test this package in a separate local folder and then an isolated hosted staging environment with real Supabase MFA, PostgreSQL and test-only accounts. Verify Google sign-in, authenticator challenge, panel access, staff role removal and private media. Existing app sessions marked AAL2 remain valid until expiry/revocation; this release does not continually verify provider MFA factors. Revoke old staff sessions when appropriate.
4. Review migration 010 and confirm the teen privacy change is intended. It runs automatically on startup. Preserve existing production credentials and TURN limits; no new paid services. Keep automatic deployment off until reviewed. Existing Render build command remains `npm ci && npm install --no-save pg@8`; start `npm start`. pg is still not pinned in lockfile.
5. Deploy only after successful staging, monitor error logs and confirm MFA access, messaging, media and TURN monitoring.

## Rollback
Rolling back code does not undo migration 010. Keep the stricter teen privacy and visibility rules; do not restore formerly public teen settings or overwrite a live DB with an old dump. If a database change is required, use a separately reviewed forward migration. If staff access fails, use the supported authenticator/recovery process; do not bypass MFA or change ownership to regain access. Stop rollout and revert code to the last validated commit if needed.

## Still open
Independent security review, real hosted MFA and provider-session revocation tests, full threat model, multi-instance race/concurrency testing, comprehensive authorization/RLS audit, actual backup/restore, browser/mobile testing, reliable rate-limiting behind proxy, abuse detection, data deletion consistency and age assurance, escalation/appeals workflow, policy/legal review and owner recovery plan. Do not open public registration solely on the basis of these local tests. Later phases: 1.3 Storage, 1.4 Staff Management, then remaining roadmap.
