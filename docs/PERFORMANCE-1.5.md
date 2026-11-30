# VYRA 1.5 — Performance Optimization

## Implemented
- Public `/ui/*.js` and `/ui/*.css` use gzip when accepted, representation-specific SHA-256 ETags, conditional GET/HEAD, and a 2 MiB bounded in-process cache. Resources revalidate on reuse; HTML, service worker, private API and authenticated media remain `no-store`. Dynamic brand override behavior is unchanged.
- Seven additive database indexes (migration 013) support existing unread, reactions, sessions, boundary, collaboration, draft and live-post queries. Existing SQL predicates and access checks are unchanged.
- Concurrent notification summary and incoming call polling requests are coalesced per account, with 30-second request deadlines. Polling cadence and push signaling are retained. Images decode asynchronously.

## Verification
Run `npm ci`, `npm run check`, `npm test` in an isolated local checkout. The HTTP regression checks compare raw and compressed bytes, validate 304 and HEAD handling, verify private routes remain no-store and verify index creation. Synthetic HTTP measurements are not real mobile latency results.

## Before production
1. Backup and test restore of database and media; preserve all previous version deployment gates, including MFA and opt-in Storage migration.
2. Test all migrations on an isolated PostgreSQL environment. Index creation may hold locks; schedule maintenance if necessary. Check query plans on realistic, synthetic data and monitor database usage.
3. On Android/iOS and desktop, test first and repeat visits, slow network, login/logout, account switching, notifications, call ringing/answering, Reels and upload. Measure actual page latency and server CPU/RAM under representative concurrent load. Verify compressed assets are decoded correctly through Render's proxy.
4. Do not expose new code on `main` until the release is reviewed. No new paid provider or quota change is introduced.

## Remaining performance work
No measured production latency, video streaming optimization, server capacity or cold-start improvement is claimed. Media downloads remain buffered and access-checked. Further work includes targeted profiling, range-aware storage streaming, feed pagination review, reconnect UX and real-device tests. The indexes use space and add write overhead; verify their benefit on production-like data before considering additional indexes. Rollback: previous app code remains compatible with the additive indexes; do not edit already applied migrations or remove indexes without review.
