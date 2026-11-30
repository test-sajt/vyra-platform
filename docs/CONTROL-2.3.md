# Control Center PRO — 2.3.0 release candidate

## Scope

Settings → VYRA Control Center now includes an owner-only PRO overview, in addition to the existing staff directory, Pioneer directory, verification, reports, recruitment, Storage and TURN dashboards. The overview uses aggregate database counts and current Node process metrics. It does not read user messages or expose secrets. The existing owner and staff assurance checks remain in force, including hosted MFA.

Metrics include enabled/suspended accounts, distinct eligible accounts with unexpired sessions seen in the last 24 hours, eligible opted-in creators, issued Pioneer badges (including retired numbers), pending incoming calls (not connected calls), open reports/appeals and queued/failed email deliveries. Runtime counters count HTTP requests and caught HTTP 500 responses in the current server instance; they reset on restart. They are not an uptime SLA, host-wide monitoring or provider billing. The latest 20 administrative event summaries omit private details; existing administration history remains owner-only.

## Feature controls

Migration 016 adds five initially enabled flags. Changes are validated and saved as one transaction by the owner, and each changed flag is audited with previous and next values. Existing posts/reels/stories/messages controls are retained. Only the owner can change flags. Use the Feature availability section of the owner panel.

- Registration: blocks new local signups and hosted VYRA profile creation; existing account login and confirmation remain possible. The external Supabase provider can still create an Auth identity, so this is not a provider-wide signup switch.
- Uploads: rejects new user media upload requests; existing media are preserved. An already-running upload can finish. Official brand asset replacement is separate.
- Calls: blocks incoming call lookup, new signaling except decline/hangup, and TURN credential requests; clears pending rings. Existing TURN budget and environment-level controls remain authoritative. Established peer-to-peer calls and already-issued TURN credentials cannot be guaranteed to terminate immediately.
- Recruitment: blocks new applications, not review of existing applications.
- Creator program: blocks new enrollment and hides Spotlight; leaving the program and accessing private Creator Studio remain possible. Existing participant state is preserved.

The flags do not delete data and are not a hard billing limit. Requests already in flight may finish. Keep moderation, account recovery and safety controls available. No new dependency or paid service was added.

## Testing and deployment

Run `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm run check`, and `npm test` in an isolated local environment. Verify the PRO panel on mobile and desktop, then use a separate staging PostgreSQL/Supabase project to test migration 016, hosted MFA, hosted onboarding, real call controls and Storage. Before production deploy, take and restore-test a backup, verify existing migrations, check provider limits, and confirm rollback. Do not activate Founding 1000 in production until its candidate list is verified.

Still outstanding: real provider billing, historical monitoring/availability, active-call telemetry, end-to-end browser and production testing, backup management UI and expanded moderation/appeals. Existing backup scripts and release history are not replaced by this update.
