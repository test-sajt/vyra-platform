# VYRA 2.0 — Exclusive features (release candidate)

## Scope
- Identity: six preset CSS themes, headline and optional portfolio/skills/project information. No uploaded banner, custom CSS or profile layout editor yet. Portfolio link restricted for teen accounts. No staff privileges are granted.
- Connections: existing mutual follows, same age group, four non-romantic labels, receiver acceptance, either participant may remove. Public display requires both adults to opt in and both profiles to remain public. Blocking removes connections; visibility also checks current access and mutual follows. No matchmaking. Invitations produce ordinary activity notices.
- Circles: private spaces with owner invitations to mutual contacts in the same age group, explicit acceptance, text entries, member removal, leave/delete, and reporting through existing report intake. Existing accepted members may see shared collection history. Leaving/removal deletes that member's contributions. Owner may remove entries. Blocking any active member restricts access; an affected member may still leave or owner can remove them. Limits: 20 created spaces/account, 20 memberships including invitations/space, 500 entries/space (space-level limits serialized). List displays latest 100 entries, not paginated yet.
- Memories: private shared collection of references to one's own existing published posts, not copied photos or new uploads. Each viewer's original post authorization remains mandatory; restricted or removed posts disappear. No separate media bucket or album upload/gallery editor yet.
- Developer portfolio is self-described, not a VYRA official title. Official staff rights/role colors unchanged.

## Local verification
Use `npm ci`, `npm run check`, `npm test` in an isolated checkout. Run `START-VYRA.cmd` on Windows. On your profile choose Customize profile, Connections, Circles & Memories. Test with two mutually following local accounts and a third outsider. The new migration is additive (015). No new paid dependencies.

## Release gates
Production migration and RLS/DB-role review on actual PostgreSQL, existing database backup and restore, concurrency tests for account-wide limits, visual tests on Android/iOS/desktop and language checks. Circle reports enter the existing moderation queue; direct staff content review/removal and evidence handling for circle entries still require a purpose-built moderation workflow in V2.4. Until that review is complete keep this package in restricted local testing; do not launch publicly. Pending features include standalone circle chat, polls, group media upload, rich album thumbnails, uploaded banners and deeper portfolio editing. No claims of completed public deployment.
