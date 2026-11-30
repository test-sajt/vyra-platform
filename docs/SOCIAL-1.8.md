# VYRA 1.8 — Social Experience

Release candidate based on V1.7. No new SQL migration, no new dependency, no live database or provider changes.

## Changes
- Conversation history: load older messages in pages of up to 80. Older pages are discarded on a realtime conversation refresh to avoid displaying stale or deleted messages; they can be loaded again.
- Text search is case-insensitive and literal (including `%`), with up to 30 newest results in the UI. API also accepts a cursor. Only an eligible conversation member can search, after any message request is accepted. Search is server-side, rate limited and does not mark messages read.
- Read receipts: Settings > Privacy and safety > Share read receipts. Defaults to off unless explicitly enabled, and receipts are shown only when both reader and viewer opt in. Turning it on may expose previously read positions; turning it off hides those receipts. Unread tracking for the user's own inbox remains available.
- Remove own reactions to messages. Unsupported message actions are rejected.
- Group inbox previews, unread counts, replies, search and message actions respect join time; new group creation checks teen contact restrictions between all members.
- Edit own comments, delete own comments or comments on one's own posts. Confirmation warns that nested replies are removed as well. Unauthorized actions are rejected server-side.

## Acceptance before release
- Run `npm run check` and `npm test` in an isolated local checkout. Tests seed synthetic profiles and sessions, no live credentials.
- On desktop and Android/iOS: create a test conversation with >80 messages, load previous pages, search a message, edit and remove comments, verify read-receipt settings on two separate accounts. Check live updates, notification delivery, Stories, Reels, post uploads, follows and calls as regression checks.
- Check group invitations and re-join with three test accounts, including restricted teen contact scenarios. Verify privacy from both sides.
- Hosted Supabase MFA, real PostgreSQL concurrency, Storage, actual media/network performance, physical device tests, and full safety/moderation acceptance remain prerequisites inherited from earlier versions.
- Not implemented here: pinned individual messages, richer call history, group calls, licensed audio, end-to-end encryption, automatic subtitles, complete notification and moderation redesign. Do not advertise these as delivered by this release.
- Keep production on the current stable version; use develop and isolated staging, then verify backup/restore and migrations before merging to main.
