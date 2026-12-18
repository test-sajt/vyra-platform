## 4.2.0 · 2026-12-18

- Reworked the public landing page, sign-in, owner credits, layout, navigation, stories and desktop shortcuts. Added local Plus Jakarta Sans fonts and a compressed original AI-generated photograph.
- Added a private saved and liked library, collection moves, library search, linked handles, full hashtag matching, result pagination, recent-term removal and weekly tags.
- Added carousel controls, session resumption for supported internal links, confirmation resend, multi-tab logout and short-lived private read caching in worker memory.
- Bundled the PostgreSQL driver for clean installs. Added listener reconnection and hosted default interface selection. Repaired local configuration discovery, added integrity checks and expanded tests.
- Preserved migrations 001 through 022, media storage settings, role checks and the existing production launch command.

## 4.1.0-rc.1 · 2026-12-15

- Added limited-view direct photos with server-side view accounting, encrypted storage, expiry and background cleanup.
- Exposed first-day photo streaks, daily status, best score, inbox filtering and next milestones.
- Batched inbox queries, improved pending requests and composer state, and removed unused root copies.
- Added migration 022 and tests for concurrent access, restart, quotas and UI states.

## 2026-12-10 — Home discovery & adaptive post media
- Public non-personalized cold-start Home feed, preserving explicit opt-out and visibility.
- Clean adaptive post images without blurred side duplicates; original proportions retained.
- No database migration, dependency or cloud-storage changes. See `docs/HOME-FEED-AUDIT-SR.md`.

## 4.0.0-rc.1 — Media Optimization patch
- Shared browser WebP encoding for photo upload routes, adaptive quality and bounded derivative storage.
- Configurable app-level media quotas and consistent per-account accounting. Existing data and defaults retained.

## 4.0.0-rc.1 — Seasonal redesign

- Mobile navigation and three-column desktop layout, illustrated seasonal covers and empty states, branded controls and accessible selections.
- Story editor with text, stickers, drawing, gallery selection and camera capture. Normalized layers and poll votes persist through additive migrations.
- Photo/video streaks, inbox metadata, call controls, incoming notification actions and private media delivery.
- Hashed public assets, Brotli and gzip, responsive variants, bounded app caches and a transfer-budget report.
- Full scope and verification are recorded in docs/REDESIGN-4.0.md.

## 3.1.0-rc.1 — Product Experience Update

- Media-first composer, device file selection and camera, profile hierarchy, activity, inbox and shared visual layer.
- Upload cancellation and timeout, focused regression checks. See docs/PRODUCT-3.1.md for remaining work and verification boundaries.

# VYRA changelog

## 3.0.0-rc.1 — Professional Release candidate

- Explicit production opt-in for new app profiles and calls, closed-signup landing state, lightweight DB health endpoint, non-network configuration preflight and release runbook.
- No new dependencies or SQL migrations. Public release remains gated by actual production and beta acceptance.

## 2.5.0 — Quality Assurance (closed beta candidate)
- Add authenticated appeal-only access for suspended accounts without granting a normal session.
- Add synthetic upgrade, capability isolation and hosted startup regression tests.
- Document mandatory staging, physical-device, recovery, safety and beta gates in docs/QA-2.5.md. No new migrations or dependencies.

## 2.4.0 — Safety & Support (release candidate)
- Add migration 017, categorized reports, authenticated Help Center and private request history.
- Add scoped Support Team queue, separate administrator/owner appeal handling, audited staff replies, and reporting target validation.
- Add current-response status page and preserve maintenance access to support. See docs/SAFETY-2.4.md for launch blockers.

## 2.3.0 — Control Center PRO (release candidate)
- Owner-only overview with aggregate operational metrics, current process health and recent administrative events.
- Add migration 016 and server-enforced flags for new registrations, uploads, calls, recruitment and creator enrollment/Spotlight. Save feature changes atomically with audit history.
- Preserve existing role, MFA, privacy, TURN and Storage controls. See docs/CONTROL-2.3.md for limits and release gates.

## 2.2.0 — Creator Program (release candidate)
- Private Creator Studio with current content metrics, scheduled content, and links to the existing draft and publishing tools.
- Voluntary public adult creator program, symbolic Early Creator label tied to visible Pioneer membership, and daily rotating Creator Spotlight with privacy and consent safeguards.
- No migration, new provider or dependency. See docs/CREATOR-2.2.md for metric definitions and outstanding release gates.

## 2.1.0 — Discovery Engine (release candidate)
- Add explicit opt-in and 12 selectable hashtag interests, relevance tiers, chronological Following/Favorites, and timestamp-aware feed pagination.
- Discover eligible public adult creators with fewer followers; omit suggestions for teen viewers and respect visibility, blocks, mutes and content controls.
- Add bilingual Explore preferences, reset/disable, and conservative Reels playback defaults. No new services, migration or dependency. See docs/DISCOVERY-2.1.md.

## 2.0.0 — Exclusive features (release candidate)
- Add migration 015 for profile identity, mutual connections, private circles and shared post collections.
- Add profile themes, developer portfolio, explicit invitation and acceptance, and privacy-aware access.
- See docs/EXCLUSIVE-2.0.md for scope and unresolved release gates.

## 1.8.0 — Social Experience (release candidate)
- Add paginated message history, in-conversation text search, reaction removal and optional read receipts (off by default).
- Prevent pre-join group history from appearing in inbox previews, unread counts, message search, replies and message actions; validate teen group membership at creation.
- Add comment editing by author and deletion by comment/post author with confirmation.
- No new database migration or paid dependency. See docs/SOCIAL-1.8.md for remaining acceptance checks.

## 1.7.0 — Founding 1000 (release candidate)
- Migration 014 adds an owner-activated Pioneer program, permanent numbers 1–1000, exclusion review, optional visibility and deletion-safe reserved numbers.
- Confirmed local and hosted accounts receive numbers transactionally. Historical eligible accounts are backfilled. No new privileges or automatic verification.
- Landing shows real aggregate counts; owner panel lists candidates and issued numbers.
- Real PostgreSQL concurrency, Supabase onboarding and browser acceptance remain required. See docs/PIONEER-1.7.md.

## 1.6.0 — UI/UX Redesign (release candidate)
- Replace guest promotional artwork with responsive bilingual landing, real registration and sign-in links, and original brand icon. Keep legacy leadership artwork only on About.
- Present Founding 1000 as planned, with no fabricated counts or active badge claims.
- Harmonize theme tokens, navigation, feed cards, profile and staff panels; respect reduced motion.
- No database migration, auth change or added services. Full browser and physical device acceptance remains required. See docs/REDESIGN-1.6.md.

## 1.5.0 — Performance Optimization (release candidate)
- Gzip and content-based ETags for public UI JavaScript/CSS, with a bounded 2 MiB server cache. Private APIs and media retain no-store.
- Migration 013 adds seven indexes for existing queries without changing access rules or deleting data.
- Coalesce overlapping notification counts and incoming-call checks; add polling request deadlines and asynchronous image decoding.
- Production latency, real-device performance and PostgreSQL query plans remain unverified. See docs/PERFORMANCE-1.5.md.

## 1.4.0 — Owner & Staff Management (release candidate)
- Migration 012 preserves existing roles and adds development/support/QA roles, assignment metadata, suspension expiry and structured audit details.
- Owner-only staff directory with group counts, active counts, search, pagination, change and removal confirmation.
- Official role labels on profiles; separate from account verification and user-editable bios.
- Staff permission checks remain server-side; hosted staff operations require MFA. Administrators can suspend regular accounts for 1, 24 or 72 hours with a reason; moderators cannot suspend accounts. Developer titles give no moderation rights.
- Role changes broadcast identity updates, revoked roles are checked on subsequent requests. Suspensions revoke sessions. Expired temporary suspensions clear on sign-in or via maintenance worker.
- Production database migration, browser review and hosted MFA remain deployment gates. See docs/STAFF-1.4.md.

## 1.3.0 — Infrastructure & Storage (release candidate)
- Add migration 011 for private object references and durable storage reservations.
- Default database mode remains compatible; opt-in Supabase Storage, authenticated media gateway and verified two-stage migration.
- Enforce logical media limits and show owner-only storage accounting.
- Add optional FFmpeg image resize, WebP encoding and thumbnails; preserve existing video processing.
- Add offline maintenance commands and storage regression tests. Real Supabase staging, provider quotas and restore remain deployment gates.

## 1.2.0 — Security & Privacy (release candidate)
- Require hosted staff MFA assurance for privileged APIs.
- Recheck staff identity and constrain staff discipline.
- Add migration 010: teen private profiles and consistent sensitive content visibility.
- Harden settings, local password validation, account actions, headers and production configuration.
- Add synthetic hosted-mode regression tests. See `docs/SECURITY-1.2.md` for deployment gates and remaining work.

## 1.1.0 — Foundation & Stability (release candidate)
- Canonical runtime: `src/`, `public/`, `migrations/`, `scripts/`, `test/`.
- Removed inactive root-level code, documentation and SQL duplicates; retained active runtime unchanged.
- Removed tracked `.env`, consolidated `.env.example`, expanded ignore rules.
- Node 24.22.1 selected for hosted deployment; Node 22.16+ (22.x) remains supported for local use.
- Added source syntax checks, CI on Node 22 and 24, local restore and layout tests, isolated test launcher.
- Fixed local development URL in README (4174).
- Added release/rollback gates and master roadmap.
- No database schema or active UI/backend behavior changes. Fresh local configuration disables calls by default; existing hosted settings are not modified.
- Pending: production backup and restore drill; real hosted smoke test; online pg dependency lock migration; secret history verification; branch and CI configuration in GitHub.

## 3.1.1-rc.2
- Premium shared visual layer, route-specific refinements, chat emoji picker and timestamp, activity grouping, composer drop zone, profile tab icons and loading skeleton. See docs/PREMIUM-3.1.1.md.

## 3.1.2-rc.1
- Copy picked media bytes before clearing Android picker, wait for selection to complete, and fall back to data URLs for photo decoding and previews. No schema or authorization changes.

## Winter atmosphere add-on
- Automatic regional snowfall, mobile-aware density, reduced-motion support, shared weather cache and automatic removal.

### Cloud media 800 MB guard
- Private R2/B2 S3 routing, persistent per-provider reservations, operation and download guards; no automatic fallback to database when cloud mode is full.
- Additive migration 021 keeps legacy DB/Supabase objects in place. Owner Media Storage shows both provider budgets.
- See `docs/CLOUD-STORAGE-800MB-SR.md` for rollout and limitations.
