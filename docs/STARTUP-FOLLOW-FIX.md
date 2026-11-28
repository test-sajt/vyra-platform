# VYRA startup, CTA and follow-request update

- The original brand images are unchanged. The real ENTER VYRA link has a repeating glow, expanding halo and animated arrow, a visible keyboard focus ring, and a bilingual instruction underneath. Reduced-motion preferences disable these effects.
- Startup displays only a neutral VYRA loader until the server has verified the session. Authenticated reloads never render the guest artwork. A slow connection shows a wake-up message; bootstrap/sign-in/exchange requests have a 30-second timeout in supporting browsers.
- Password and OAuth completion use one authenticated render, reuse the provider session, and return the verified profile from the login transaction instead of making a second bootstrap HTTP request. Bootstrap settings are fetched in one database query. Concurrent password/Google sign-in attempts are blocked. MFA and onboarding remain separate.
- Migration 008 resolves obsolete follow-request notices without deleting accounts, follow relationships, or notice history. Accepting, rejecting, withdrawing and blocking now resolve pending notices in the same transaction. Old history is no longer actionable. No manual SQL is required; startup applies the migration.
- The Android photo fix is placed at public/ui/studio.js (the previous repository archive had a newer copy at the repository root, which was not served).
- TURN, Web Push, ringtone, environment values, and brand artwork are unchanged. Do not upload a real .env or replace deployment credentials. The full ZIP excludes unreferenced root-level duplicate files and .env; upload the contents, not an extra enclosing folder.

## Verification

`npm test` runs isolated backend/database, Web Push worker and startup tests. Startup scenarios use a DOM/network stub, not a real browser or Google account. The Chromium layout suite (`npm run test:browser`) was attempted but the execution environment blocked navigation to the local test origin. Live Supabase, Render, physical Android, and real audio/video/Web Push delivery need a post-deploy smoke test. Actual sign-in speed depends on provider latency, network and Render cold starts; no fixed duration is guaranteed. Keep the last working Render deploy available for rollback; migration 008 only changes the status of obsolete notices.
