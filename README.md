# VYRA

**4.2.0** · Vlasnik i direktor — **Srecko Prodanovic**

[Pregled izmena, provera i uputstvo za GitHub i Render](docs/VYRA-4.2-Izmene.md)

Ako već koristiš VYRA 4.1 sa Renderom, zadrži postojeću bazu, privatna podešavanja i povezanu granu. Postavi raspakovane fajlove u koren repozitorijuma. Tu se nalazi i `package.json`. Ova verzija koristi istih 22 migracije. Za standardnu instalaciju dovoljni su `npm ci` i `npm start`. Za rad u produkciji potrebna je postojeća konfiguracija servera opisana ispod.

## Previous releases

**4.1.0-rc.1** · Vatrice i trenutne fotografije

In an accepted direct chat, choose **Instant** to send a one-view photo, a photo with two replays, or a normal photo. Temporary photos allow up to 10 seconds per view and expire 24 hours after sending. A view is consumed on server delivery. Screenshots remain possible. Chat streaks count the first day both people send an eligible photo or video, using the Europe/Belgrade calendar.

Back up the database before upgrading. Migration 022 runs at startup. Preserve private settings and existing data. If using external storage, allow private application/octet-stream objects for encrypted temporary images. Keep the maintenance worker enabled.

**4.0.0-rc.1** · [Redesign, verification and deployment notes](docs/REDESIGN-4.0.md).

**3.1.2-rc.1:** Android media-picker hotfix; see [Media hotfix](docs/MEDIA-HOTFIX-3.1.2.md).
 
**3.1.1-rc.2:** See [premium update](docs/PREMIUM-3.1.1.md) for changes, testing and outstanding acceptance checks.

**3.1.0-rc.1 product experience candidate:** read [3.1 changes and limitations](docs/PRODUCT-3.1.md). read [release runbook](docs/RELEASE-3.0.md) and [QA gates](docs/QA-2.5.md) before deployment. Public release is not approved.

A mobile-first social platform with a persistent PostgreSQL backend, four official VYRA brand assets and owner-controlled verification. This development release runs locally without external services. Hosted sign-in, outgoing email, mobile push and calls across restrictive networks require configuration.

## Start on Windows

1. Extract the entire ZIP. Open the folder containing **package.json**.
2. Install Node.js 24 LTS if needed. Double-click **START-VYRA.cmd**.
3. Open **http://127.0.0.1:4174** in your browser. Keep the terminal open. The launcher copies the example configuration on first use and installs the bundled database runtime offline.

On macOS or Linux, use Node.js 24 and run the following in the project directory.

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
cp env.example .env
npm run dev
```

### Confirm your first local account

Register through **Create your account**. In the **running VYRA terminal**, type `mail` and press Enter. Open the confirmation link for your account, then sign in. This local development mailbox contains real single-use confirmation and recovery links. Treat its contents as private. When Resend is configured, the delivery worker sends these transactional messages through the provider.

### Open your owner dashboard

In that terminal, type `accounts`. Match your confirmed username to its immutable UUID. Type `owner YOUR_ACCOUNT_UUID`. Refresh VYRA and open **Settings → VYRA Control Center → Account Verification**. Search for a second registered account, choose **Verify account**, optionally enter a private reason and confirm. The verified user gets the original badge alongside their name. Revocation uses the same dashboard. The owner role and verification status are independently stored. No default user or administrator password ships with VYRA.

In a hosted environment, use `npm run owner -- YOUR_AUTHENTICATED_UUID` from a protected host console. With embedded storage, stop the app before running the standalone owner command. A different owner cannot overwrite a provisioned owner through this command.

## What runs

| Area | Included |
| --- | --- |
| Opening and recruitment | Responsive landing page, registration and sign-in, local optimized image sources, About page, eight configurable roles, application consent, private review, status changes, retention and email delivery history |
| Accounts | Email confirmation, sign-in, password recovery, persistent HttpOnly sessions, login history, session revocation, deactivation, deletion, data export and optional Supabase Google/TOTP authentication |
| Profiles and discovery | Private defaults, follow requests, followers, favorites, close friends, block/mute/restrict, QR, identity badges, profile grid, tags, creator statistics, account/content/audio-title search, recent search history and real trending hashtags |
| Publishing | Image and video posts, carousels, captions, alt text, text mentions, optional location, drafts, image crop/rotation/filter controls, professional scheduling, pin/archive/delete and collaborative author invitations |
| Feed and stories | Following and favorites, chronological recommendations with priority for followed accounts, cursor pagination, likes, threaded comments, pinned comments, share links, DM sharing, saved collections, expiring stories, polls/questions, viewer lists, reactions, replies and highlight covers |
| Reels | Vertical snap feed, active-video playback, playback preferences, range delivery, views, sharing, bookmarks, trimming and optional FFmpeg H.264 encoding with thumbnail extraction |
| Private communication | One-to-one and group chats, membership checks, request acceptance, voice notes, media attachments, forwarding, reactions, replies, editing, unsending, read receipts, typing, conversation search/pin/mute, group administration, optional GIF search and private WebRTC call signaling |
| Administration | Live database counts, per-user roles, manual verification with private audit history, reports, warnings, suspension, post/comment removal, recruitment review, branding replacements, announcements, access switches and maintenance mode |

Public live streaming is excluded. V1.6 replaces the guest artwork with a bilingual responsive landing and harmonizes UI styling; see [Redesign 1.6](docs/REDESIGN-1.6.md). V1.5 adds public UI asset compression/revalidation and query indexes; see [Performance 1.5](docs/PERFORMANCE-1.5.md). V1.4 introduces an owner-only staff directory and profile titles; see [Staff 1.4](docs/STAFF-1.4.md). Account and content metadata live in the database. V1.3 supports optional private Supabase Storage for media originals; local mode remains database-only. See [Storage 1.3](docs/STORAGE-1.3.md) before activating hosted storage. The browser stores a language preference and, when configured, the Supabase SDK's provider session. The local development server uses PGlite, an embedded PostgreSQL engine, and persists its cluster under `DATA_DIR`. The authenticated application gateway checks content access on each media request.

## Configure external services

Copy `env.example` to `.env`. Restart the server after changing configuration. Keep this file and the database directory outside the public web root.

| Integration | Configuration and activation |
| --- | --- |
| Supabase Auth | Create an Auth project. Put its project URL in `SUPABASE_URL` and its publishable key in `SUPABASE_PUBLISHABLE_KEY`. Enable password sign-in and email confirmation. Configure the production site URL and allow the exact redirect URLs `https://YOUR_DOMAIN/?auth=return` and `https://YOUR_DOMAIN/?auth=recovery`. Configure Auth SMTP. Set the server-only `SUPABASE_SERVICE_ROLE_KEY` for hosted account deletion. Create a fresh data directory when switching a local test instance to hosted identities. |
| Google | Create a Google OAuth web client, register the Supabase project callback `https://PROJECT_REF.supabase.co/auth/v1/callback`, and enter its client ID and secret in Supabase Auth's Google provider settings. The app checks the provider-issued identity server-side. |
| Authenticator apps | Enable TOTP in Supabase Auth. Open VYRA Settings → Security and sessions → Authenticator setup. Confirm the generated key in an authenticator. Accounts with a verified factor must complete an AAL2 challenge before VYRA issues a new session. |
| Managed PostgreSQL | Use `npm ci` as the build command. The pg driver and its dependencies ship as integrity-checked files under `vendor/pg`. Set `DATABASE_URL` to a dedicated PostgreSQL 17 database connection string. Use a TLS-verified direct or session-mode connection with permission to create the private `vyra` schema. Keep this schema out of public API exposure and restrict DB credentials to the server. Migrations run automatically. Existing PGlite data requires a deliberate export/import when switching backends. |
| Recruitment email | Verify a sending domain in Resend. Set `RESEND_API_KEY`, `EMAIL_FROM` to an address on that domain, and `RECRUITMENT_EMAIL` to the configured recruitment inbox. Set the recruitment inbox in your private server environment. Applications are stored before email is attempted. The worker retries transient failures. Provider acceptance and final delivery have separate statuses. |
| Delivery receipts | In Resend, configure a webhook at `https://YOUR_DOMAIN/api/delivery-webhook` for email.delivered, email.bounced, email.failed and email.complained. Put its signing secret in `RESEND_WEBHOOK_SECRET`. The server verifies the signature and timestamp and deduplicates webhook events. |
| Private media storage | Opt-in only after staging verification. See [Storage 1.3](docs/STORAGE-1.3.md). |
| Video processing | Install FFmpeg with libx264, AAC and JPEG support and set `FFMPEG_PATH` to its executable. Video uploads are normalized to MP4, with generated thumbnails and physical trim when selected. Select a clip up to 180 seconds. Without FFmpeg, original MP4/WebM files are stored and reel trim uses playback boundaries. Each upload is limited to 24 MiB and account media storage defaults to 512 MiB (configurable with `MEDIA_ACCOUNT_LIMIT_BYTES`). |
| Private calls | Cloudflare TURN is supported: configure `CLOUDFLARE_TURN_KEY_ID` and `CLOUDFLARE_TURN_API_TOKEN` as server-only environment variables. The server issues temporary ICE credentials only to authenticated members of accepted one-to-one conversations. Optional coturn fallback: `TURN_URL` and `TURN_SECRET`. HTTPS and explicit camera/microphone permission are required. See `docs/CLOUDFLARE-TURN.md` for limits and testing. |
| Web Push | Run `node scripts/vapid.mjs` in a private terminal, copy the key pair to `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, and set `VAPID_SUBJECT` to your HTTPS support URL or administrative mailto URI. On HTTPS, an account can enable push for its device in Settings. Notifications contain a generic activity message. |
| GIF picker | Supply your approved GIPHY application key in `GIPHY_API_KEY`. The picker searches G-rated results, attributes GIPHY and validates the selected result server-side. Follow the provider's production approval and attribution requirements before launch. |

Provider references: [Supabase Auth](https://supabase.com/docs/guides/auth), [Resend](https://resend.com/docs), [coturn](https://github.com/coturn/coturn), [GIPHY Developers](https://developers.giphy.com/docs/api/).

## Deploy and operate

Use a Node-capable host with an HTTPS reverse proxy. Set `NODE_ENV=production`, `APP_ORIGIN=https://YOUR_DOMAIN`, `HOST=0.0.0.0`, `PORT` and the hosted authentication variables. Then run `npm start`. The primary runtime requires Supabase Auth, a PostgreSQL URL and an HTTPS origin in production. Use a private deployment until the release checks below are complete.

Use one application process for this release. The process handles private message and call events and runs the delivery worker. The proxy must preserve cookies, request origins, byte-range requests and long-lived `/api/events` connections with buffering disabled. Serve only the application through the gateway. Never serve the project directory as a static site. Put request size, abuse and concurrency limits at the reverse proxy. The gateway uses the immediate socket address for rate limiting, so ingress deployment should add per-client limits.

For local or single-host PGlite, mount a durable volume at `DATA_DIR`. Stop the app, copy the complete directory to a dated backup and test restore using a separate empty deployment. For managed PostgreSQL, use provider backups and separately test a restore of the entire private schema, roles and media. Backups contain private content, recruitment details and auth records. Limit access and encrypt them.

The worker applies `RETENTION_DAYS` to recruitment records (90 days by default). Deleting a recruitment record cascades to its delivery records. Delivery statuses include queued, retry, provider_accepted, delivered, bounced, complained and failed. Review failed messages in the protected dashboard. After correcting the provider configuration, a trusted database operator can reschedule a failed record with `status='retry', next_try=now(), tries=0` using its delivery ID.

Hosting costs depend on active users, video minutes, egress, storage, transactional mail and TURN relay traffic. The local build has no service subscription requirement. For sizing, 1,000 served clips averaging 4 MB generate roughly 4 GB of video transfer before repeat views. Set infrastructure budgets and measure real usage before estimating a monthly bill.

## Verification and release status

Run `npm run check` followed by `npm test`. See `docs/FOUNDATION-1.1.md` and `docs/SECURITY-1.2.md` for release gates. Run the browser suite with `npm run test:browser` using Python 3 and a local Chromium executable. Set `PYTHON` and `BROWSER_PATH` if they are outside your PATH. Browser tests use a temporary profile and an isolated database. The test fixture is the only bundled test video. It is never published to the application by default.

See **docs/ACCEPTANCE.md** for executed checks, integration boundaries and remaining release work. There is no public deployment URL or preconfigured owner account in this package.

### Founding 1000 (V1.7)
Initially inactive. Review eligibility before activation. See [Founding 1000](docs/PIONEER-1.7.md).

### Social Experience (V1.8)
Conversation history and search, opt-in read receipts, comment edit/delete and stricter group history privacy. See [Social Experience](docs/SOCIAL-1.8.md).


## Safety and support (2.4)

Open **Settings → Help and safety** for tickets, appeals and private report history. Owner and Administrator can process support and appeals; Support Team handles support only. See [Safety & Support](docs/SAFETY-2.4.md) for limitations and outstanding launch gates.

### Optional winter atmosphere
See [Seasonal atmosphere](docs/SEASONS.md) for automatic seasons and owner controls.

## Media optimization update
See [Media Optimization (SR)](docs/MEDIA-OPTIMIZATION-SR.md) for automatic browser photo compression, derivative budgets, configurable media quotas and deployment checks.
