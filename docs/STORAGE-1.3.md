# VYRA 1.3 — Infrastructure & Storage (release candidate)

## Local test (no external services)
Extract this cumulative ZIP to a fresh directory and run START-VYRA.cmd. Use only test accounts. Database mode is the default. Migration 011 is additive, retains existing payloads and runs with the previous migrations. Use `npm run check` and `npm test`. The tests use local PGlite and a synthetic Storage REST provider, not actual Supabase credentials.

## Configuration and production gates
Do not deploy directly to main. Keep production running on its current version. First validate the previous 1.1/1.2 gates, real staff MFA, hosted PostgreSQL 17 migration and restore. In an isolated Supabase staging project, create an empty dedicated bucket `vyra-private-media`: **Private**, file limit 24 MiB, allow only image/png, image/jpeg, image/webp, video/mp4, video/webm, audio/webm, audio/ogg, audio/mp4. Do not grant anon or authenticated roles direct object access; the Node gateway is the access-control boundary. Verify RLS including other existing policies. Never expose service-role credentials to the client or commit them. Use a separate staging project/key and synthetic media. Confirm the bucket ID and URL against the intended project. Keep the bucket and project constant while any external objects are referenced.

Set server environment only:
- `MEDIA_STORAGE_MODE=supabase` after testing; default `database`.
- `MEDIA_STORAGE_BUCKET=vyra-private-media`.
- Existing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server-only).
- `MEDIA_DB_LIMIT_BYTES=400000000` and `MEDIA_STORAGE_LIMIT_BYTES=800000000` (historical defaults; see [Media Optimization](MEDIA-OPTIMIZATION-SR.md) for updated configurable limits).
- Optional: `FFMPEG_PATH` and `MEDIA_OPTIMIZE_IMAGES=true` if FFmpeg has libwebp/JPEG support. Tested locally with FFmpeg; test real mobile photos, transparency, orientation, CPU and memory before enabling. Static output only, not animated image preservation. Without it, the original media behavior remains. Studio already supports client-side re-encoding; original images from other paths may retain metadata if server optimization is disabled. Thumbnails remain in database. Existing video processing is unchanged.

Verify upload/download, denial of anonymous and unauthorized requests, private messages, follows/blocks, expired stories, reels and audio playback. Check direct anonymous Storage URLs and authenticated user credentials cannot access the bucket. Verify provider-side object size and actual quota dashboards. The private bucket must never be made public. The code uses the authenticated download endpoint documented at https://supabase.com/docs/guides/storage/serving/downloads .

## Limits / monitoring
Control Center > Media Storage (owner only) shows actual app-accounted logical payload bytes, reserved external bytes (including pending and garbage), counts and configured caps. It does **not** show actual provider-billed usage. Local and external quotas are serialized across app writers via a DB guard row. DB limit covers media payloads and thumbnails, not table overhead, WAL, nonmedia data, brand artwork or other schemas. Provider Storage limit covers ledger-reserved objects in the dedicated bucket only; other buckets, failed provider operations, storage versioning and provider billing may differ. No external writes allowed outside this system. TURN guard remains unchanged. No hard egress or billing cap: repeated video reads can generate substantial egress; this version fetches entire external objects for HTTP range requests. Further streaming/range proxy optimization and actual provider budget monitoring are needed before public scale. Use provider dashboards and hard spending limits where available. Disable paid/overage-capable features if zero charges are required. Do not open new billing commitments without appropriate adult support.

## Offline migration (staging first, not automatic)
Back up BOTH database and actual bucket contents (metadata alone is not enough); restore both into a separate environment. Stop all app instances/workers and wait for in-flight requests to finish. Use a private operator shell, explicitly select the correct DATABASE_URL/project/bucket, and use a single maintenance process. The status command may apply schema migrations; run it only against the intended DB. The following commands are for tested maintenance only, not initial local testing:

```
npm run media:maintenance -- status
npm run media:maintenance -- copy 10 --confirmed-offline-backup
```
Copy writes to a fresh UUID key, verifies SHA-256 by reading back, records the object, and leaves the original payload intact. Repeated copies skip migrated rows. Validate app access and confirm backups. Only when all gates are met and the operator explicitly approves removal of DB originals:

```
npm run media:maintenance -- release 10 --confirmed-offline-backup
```
Release re-reads and verifies exact contents before clearing the original. Repeat in bounded batches only while offline; don't release if any verification fails. Old DB space may not immediately shrink; PostgreSQL vacuum/reclamation requires separately planned maintenance. Existing media IDs and URLs remain unchanged. Rollback to V1.2 after external-only uploads or releases is **not** safe unless all media payloads are restored; keep V1.3 read support and bucket credentials if disabling new external writes. Restore consistent DB and object snapshots together, avoid overwriting newer user data.

## Cleanup and deletion
Deleting a media row queues the object for cleanup; account cascade deletion does likewise. The app no longer serves deleted media. Physical deletion is deliberately offline/manual in this candidate. Schedule operational cleanup before onboarding real users; do not claim immediate physical erasure. Never run concurrent maintenance or while the app writes. After checking retention requirements and verifying offline backup, use `npm run media:maintenance -- cleanup 10 --confirmed-offline-backup` for unreferenced pending/garbage objects older than one hour. Failed operations retain their reservation and require retry/investigation. Verify the bucket contents and provider response; never delete live objects or use SQL to delete Storage metadata. Post deletion may leave unattached media referenced elsewhere; safe general orphan-media retention needs a separate policy/test. The app never automatically deletes production data in this release.

## Remaining before production
- Real hosted Supabase Storage and PostgreSQL integration; bucket policy review; provider billing and egress monitoring.
- DB + bucket backups and restore drill; offline migration and rollback rehearsal.
- Browser/physical devices, video network/latency/CPU tests, streaming optimization, general orphan retention and production cleanup procedure.
- 1.1 PostgreSQL dependency lock and 1.2 real MFA/independent security audit are still pending.
