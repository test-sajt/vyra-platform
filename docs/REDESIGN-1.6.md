# VYRA 1.6 — UI/UX redesign

## Changes
- `public/ui/landing.js`: localized guest landing with existing icon, CSS-only visual, separate registration and sign-in links, features and recruitment entry.
- Founding 1000 preview is explicitly in development; no live count, badges or eligibility assignments exist in this release.
- `public/ui/redesign.css`: final shared design layer for dark/light/system, mobile layout, profile, feed, navigation and staff directory. Existing chat/call/reel behavior is preserved; this is a visual foundation, not a rewrite of every screen.
- Previous founder artwork stays on About only. Signed-in users go to Home instead of guest welcome.
- No new database migration, provider, external font or dependency. No production data changes.

## Verification and deployment gates
Run `npm ci`, `npm run check`, `npm test`, then `npm run test:browser` in an isolated checkout without hosted credentials. Browser tests cover guest landing widths 320–1920, language toggle, registration and staff workflows; execute on a real Chromium installation. Check visually on Android and iOS, light/dark theme, reduced motion, keyboard navigation, chat and calls. A browser policy in the build environment prevents navigating to the local test origin, so live browser results are not confirmed. The release is a candidate, not production-approved.

On Windows unpack into a new directory, run `START-VYRA.cmd` and visit http://127.0.0.1:4174. Do not deploy straight to main. Keep the previous release and verify database backups and hosted MFA before final deployment.

Next phase: V1.7 — implement actual Founding 1000 assignment, transactional cap, owner exclusion, immutable numbers, migration and verified real count.
