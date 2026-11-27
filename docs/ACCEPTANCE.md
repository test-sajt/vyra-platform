# VYRA development acceptance

## Build decisions

The previous project provided a PGlite package, Supabase browser client and PWA icon sizes. The implementation reuses them. The application uses Node.js, PostgreSQL SQL migrations and native browser modules. This keeps a complete offline install possible. The official mobile, desktop, logo and verification PNGs came from the supplied asset archive. Original PNGs are retained. Local WebP derivatives reduce landing-image transfer from about 2.9/3.0 MB to about 232/258 kB.

The code is organized by account identity, social content, communication, media access, administration, background integrations and interface screens. The production gateway is the authority for session, account, content and media access. Verification lives in its own protected table keyed by immutable account ID. One database transaction updates state, writes the audit event and records the notification.

## Executed locally

| Check | Evidence |
| --- | --- |
| Persistent database and account lifecycle | Register separate accounts, confirm single-use email tokens, sign in, recover a password, invalidate earlier sessions, delete an account and reopen the database after process restart |
| Verification authorization | Ordinary users, moderators, administrators and anonymous sessions denied. Profile edits reject verification fields. Direct table reads/writes by a restricted SQL role denied. Owner grant is idempotent, revoke is audited, changing username preserves the badge, blocked and private profiles enforce viewer access |
| Social publishing | Authenticated media upload, private file protection, follow requests, acceptance, followers-only feed, likes, bookmarks and collections, comments/replies, replay-safe publishing, video ranges and FFmpeg thumbnail extraction |
| Stories and communication | Expiration after 24 hours, highlight access, poll answers, story viewers, real chat and activity events, private recipient authorization, blocked access, teen contact restrictions, group member removal and message-request acceptance |
| Recruitment | Storage before email, duplicate rejection, authorized application review, status updates, retry after a simulated provider failure, separately tracked provider acceptance and signed delivery callback |
| Chromium responsiveness | 320, 360, 375, 390, 414, 430, 768, 1024, 1366 and 1920 CSS pixels. Correct portrait/landscape artwork, contained overlay and no horizontal page overflow at the checked sizes |
| Chromium interactions | Submit a recruitment application through the form, register and sign in, grant and revoke verification through the owner dashboard, publish a story, open the story viewer and navigate the main mobile screens. Check light theme and reduced motion. Decode an actual MP4 reel |
| Badge rendering | Check the supplied verification image on profile, post author, comments, stories, reel creator, discovery, chat list, chat sender, activity, follower lists, tag and conversation pickers and share-recipient rows in narrow and desktop Chromium viewports. Inspect the accessibility tree for the verification control's accessible name |

The HTTP suite runs against a real Node HTTP server and PostgreSQL engine. Its test transport uses a local OS pipe. Chromium renders the application modules and CSS and sends its HTTP requests through a test adapter to an isolated instance of the same application. The adapter terminates the long-lived events request for the UI suite. The HTTP suite tests actual event streams separately. No sign-in, engagement or email success is synthesized in the shipped app.

## Release work and external validation

- Live Supabase OAuth, hosted recovery, provider TOTP and provider account deletion require the target project's credentials and redirect settings. The local confirmation and recovery flows were exercised. Production PostgreSQL connectivity, TLS and restore procedures need a staging instance.
- Resend delivery to the requested Gmail inbox and its real webhook, production Web Push receipt, approved GIF delivery and TURN-relayed audio/video calls require configured services and real devices. Local tests used an isolated email transport and a signed test event.
- Test Safari on iOS and Chrome on physical Android, mobile keyboards, VoiceOver/TalkBack, home-screen installation and poor-network call behavior. Automated Chromium checks do not establish these outcomes. Microsoft Edge automation did not establish a debugging session in the build environment.
- Test production load, real-user Core Web Vitals, backup restoration, alerting, media moderation staffing and a security review before a public launch. Review support ownership, community guidelines, privacy disclosures and recruitment safeguards for the launch locations.
- The present media store uses protected PostgreSQL binary objects. Multi-bitrate HLS, a private media CDN, distributed transcoding and multi-instance chat/call fan-out remain engineering work for a larger deployment.
- Advanced editor capabilities are limited to the implemented crop presets, rotation, color adjustments, text/sticker overlays, polls and questions. Freehand sticker placement, multi-track editing and licensed music catalogs remain outside this build. Story highlights are individual titled stories with optional covers.
- Recommendations use recency, follow relationships, favorites, explicit hiding and privacy choices. Broader interest/category models and native iOS/Android applications remain future work. Accessibility review, localization of provider-generated errors and complete surface-by-surface verification acceptance remain open.
- Staff can review reports, warn or suspend accounts, remove reported posts/comments, control recruitment and verify accounts. A complete independent appeals case-management workflow, around-the-clock moderation operations and long-term retention automation across backups remain open.
