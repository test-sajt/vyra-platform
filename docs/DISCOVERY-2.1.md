# Discovery Engine 2.1 — release candidate

This update builds on 2.0 and uses the existing PostgreSQL/PGlite schema. No new API provider, billable service, migration, or package dependency. No live deployment was performed.

## Behavior

- Explore → Discovery preferences: opt in to recommendations; select any of 12 supported topics. Hashtags (e.g. #science, #gaming) match exactly, case-insensitively. Settings are stored in the viewer's existing private settings JSON and included in their existing export. No private message or browsing history profiling. Existing accounts with recommendations explicitly on retain that setting; new/unset accounts use following only at Home. Explore and Reels remain available in chronological order when personalization is off.
- With recommendations enabled, Home/Explore/Reels rank posts in tiers: topic match +2, accepted follow +1, then most recent publication timestamp and ID. Explicit search, Following and Favorites are chronological. No popularity, staff status, Pioneer status, viewing time or paid boost in ranking.
- Home uses a 20-item keyset pagination page. A cursor must still be visible and eligible; changes to follows, content or preferences between requests can alter ordering. Reload to restart. Explore and Reels currently show the first 20 items only; further navigation and a larger candidate pool remain future work.
- Discover creators: up to eight eligible active public adult creator/professional accounts with recent non-sensitive posts, ordered by fewer accepted followers then newer registration. Excludes followed/requested, blocked, muted and restricted accounts. Disabled for teen viewers and viewers who turn recommendations off. This is not a guarantee of reach.
- Existing visibility checks, hidden posts, blocks, mute, close audience, and sensitive-content filters still apply. Automatic discovery avoids unapproved private or teen accounts; explicit account search retains existing controls. Trends omit private, teen, sensitive, close-audience, muted and hidden posts.
- Reels no longer automatically repeat; autoplay is off unless explicitly enabled by an adult. No autoplay for teen accounts. Trimmed segments pause at the end.
- Reset clears chosen interests, disables personalized recommendations and clears search history and hidden recommendation entries, consistent with the previous reset behavior. Existing follows/likes/saves remain intact.

## Local acceptance

Run `npm ci --offline`, `npm run check`, `npm test` (local isolated database). New `test/discovery.test.mjs` covers opt-in, validation, rank order, chronological alternative, privacy, creator eligibility, teen viewer restrictions, mute, pagination and reset. No provider credentials needed.

## Before production

Check browser UI on SR/EN and actual mobile devices, including keyboard navigation, opt-out and Reels playback. Test PostgreSQL query plans with realistic datasets; current correlated hashtag and follower-count queries are adequate for a small beta but require measurement/indexing or precomputed candidate data for scale. Review moderation coverage: sensitive flags alone cannot classify all unsafe content. Verify existing backups/restore, MFA, Storage, TURN, and all previous release gates in isolated staging. Keep main/Render unchanged until accepted. No claims of guaranteed engagement, capacity, or revenue.
