# VYRA V1.7 — Founding 1000

- Symbolic gold VYRA PIONEER title and number 0001–1000. No staff rights, verification, financial benefits or guaranteed reach.
- Inactive by default. Owner starts it once in Control Center → Founding 1000. Review candidates and provide UUIDs of test/fake accounts; the owner is excluded automatically.
- Existing confirmed, non-suspended accounts are ordered by stored profiles.joined then UUID. Deactivated confirmed accounts are included. Unconfirmed/suspended accounts qualify later when eligible. New local accounts qualify on email confirmation or confirmed sign-in; hosted accounts on verified provider exchange with completed onboarding (including Google OAuth). No proof-of-personhood: future duplicate/fake accounts must be addressed through normal signup abuse prevention. Keep test accounts in separate environments.
- Numbers are unique, not transferable and never reused after deletion. Deletion removes the user link, leaving the reserved number, timestamp and visibility flag. Renaming or changing staff role does not change the badge. Members may hide/show it; private profile badges are visible only to authorized viewers. No manual issuance through owner API.
- At 1000, ordinary registration continues without badges. Public count is total issued, not active users. No fabricated counts.

## Local test
1. Extract to a new folder; use START-VYRA.cmd. Register and confirm a local test owner using console mail; use accounts and owner <UUID> to provision the owner. Sign in again.
2. Register two test users, confirm them, then review candidates under Control Center → Founding 1000. Exclude one test UUID and type FOUNDING 1000 to activate locally.
3. Verify #0001, subsequent signup, privacy toggle, and denial of owner panel to ordinary users and admins. Run npm run check and npm test.

## Before production
- Do not activate or deploy yet. Back up and test restoration. Test migration 014 and concurrent awards in separate real PostgreSQL staging. PGlite tests are not a multi-instance PostgreSQL load test.
- Verify real Supabase email and Google login, owner MFA, mobile and desktop layouts, and existing functions. Confirm the owner role and review existing account eligibility. Exclude test/fake UUIDs. Preview capped at 1000: inspect further accounts separately if necessary. Activation is irreversible through the app. Do not launch marketing before readiness and capacity review.
- Keep staging and production separate. Never reset/delete production ledger for rollback: reverting app code does not undo issued numbers.
- Migration adds tables only; singleton row lock serializes launch and awards. Hosted owner endpoints use existing staff MFA. Tables enable RLS and revoke PUBLIC grants; verify real deployment database privileges.
