# VYRA 1.4 — Owner & Staff Management

Release candidate; cumulative from 1.3. No production changes or provider calls required for local tests.

Validation in build environment (Node 22.16.0): `npm run check` passed 40 modules; `npm test` passed 31/31 tests (including expanded security assertions). Chromium 144 launched, but navigation was blocked by the environment at 127.0.0.1; browser test did not reach the staff UI. The browser suite includes a new staff assignment/count/revocation scenario to run locally.

## Local acceptance (Windows)
1. Extract into a new folder. Keep the previous ZIP and local database backup. Run START-VYRA.cmd; never copy production credentials into local testing.
2. Open the address printed by the launcher. Register and confirm test accounts using the local terminal mailbox, and use the existing local `owner <uuid>` command to provision a **test** owner if needed (see README).
3. Sign in as owner, open Control Center → Staff Management. Group buttons show all assignments and active counts; search and page through results.
4. In Account Verification → Manage account, assign Administrator, Moderator or a development/support/QA role. Use separate browser profiles to sign into each test account. Confirm profile title, counts and restrictions. Remove a role in Staff Management; confirm the account remains and staff APIs no longer allow the old role.
5. Admin can find a regular account by exact username/ID and temporarily suspend it for 1, 24 or 72 hours with a reason. Moderators cannot do this. Permanent suspension/unsuspension is owner-only. Never test with real user accounts.

## Permission boundaries
- Owner exclusively assigns and revokes staff roles, grants verification, manages global settings and infrastructure, and sees the staff directory. Owner cannot remove their own role through the UI/API.
- Admin handles warnings, reports, recruitment, appeals and temporary suspensions of regular accounts. Moderator handles warnings and reports, not suspensions or appeals. Staff discipline is reserved for owner. Global announcements remain owner-only.
- Development, head/deputy, senior/junior, support and QA titles alone do not grant staff API or database access. `development` is preserved as the legacy Developer title; `verified_creator` remains a legacy role distinct from verification. One role per account; owner is excluded from staff counts. Existing assignment dates/granters are unknown and displayed as such.
- Staff role and verification data come from the database, not a bio. Profile title updates on subsequent requests and current-instance identity events; network interruptions may delay UI refresh. Authorization is checked server-side. No unrestricted DM, password, camera or microphone access.
- Staff assignments on inactive or suspended accounts count as assigned but not active; new assignments require an active account. Role removal preserves account and verification. Suspension expires on maintenance tick or next successful sign-in. Suspension revokes local application sessions; an existing peer-to-peer call cannot be guaranteed to end immediately.
- Structured role history records previous and next role, actor and time. Keep administrator/moderator access restricted to trusted people, with adult oversight for sensitive moderation.

## Deployment gates
Migration 012 is additive except for expanding the role CHECK constraint. Backup and test restore of the actual production database, verify migration on isolated PostgreSQL staging, confirm real Supabase MFA and owner access before merging to main. No automatic migration rollback on downgrade: new role values are incompatible with the older constraint/application; use a tested recovery plan. Follow previous storage and security gates. Existing Render and billing limitations remain.

## Remaining roadmap
Custom per-person permissions, dedicated appeals workflow including access for suspended users, moderator time-limited comment restrictions and advanced Control Center UI are later work; do not advertise them as ready. Founding 1000 is scheduled for 1.7, not yet active.
