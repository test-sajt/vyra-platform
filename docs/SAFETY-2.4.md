# Safety & Support — 2.4.0 release candidate

## What changed

Migration 017 extends the existing reports table (no deletion of existing reports). Settings → Help and safety opens the bilingual Help Center with categories, new support requests, moderation appeals and the signed-in user's private report history. Staff can reply and close a request. Replies are visible to the requester; reviewer identity is not returned by the user history API. Identical open submissions return the existing reference. Support requests and appeals have separate per-user rate limits. User export includes their submitted reports. Account deletion removes their support and appeal tickets; other existing moderation records may remain and require a documented retention policy.

Owner and Administrator can handle support and appeals; Support Team can handle only support tickets. Moderators retain the existing content-report queue and cannot open support or appeal tickets. All staff calls use existing server-side role and hosted MFA checks. Closing a ticket is audited and cannot be repeated or overwritten. Reviewing an appeal records the response; it does not automatically reverse a sanction. A support role cannot suspend users or use the owner dashboard. New report targets are validated against the reporting user's access where appropriate; reporting a profile or a message already received does not grant additional access to its content. Moderators see the submitted reason and target, not unrestricted private conversation histories. Staff should never request passwords or financial data. No new paid service or dependency.

The footer now links to Platform status. It displays a successful response from the server and current maintenance/call configuration, not continuous monitoring, provider uptime or a guarantee that calls work. Support/history and authorized support processing remain available during maintenance while authenticated sessions are valid.

## Local test and staging

Run `npm ci --offline --ignore-scripts --no-audit --no-fund`, `npm run check`, `npm test`. Test with separate Owner, Administrator, Moderator, Support and ordinary accounts, and with an isolated hosted database before production. Review the reporting and support interfaces on desktop and mobile. Check migration 017 and backup restoration. Existing deployment and MFA gates still apply.

## Outstanding release blockers

Suspended or locked-out accounts cannot yet file an authenticated appeal through this UI; configure a real external contact/recovery channel and test access before public launch. No email notification of ticket replies, threaded replies, assigned case owners, escalation/response-time guarantees, automatic reversal of sanctions, or direct private-message/circle-content moderation is provided by this update. Moderators may review those reports but cannot delete private messages or circle entries via the existing moderation action. A real trained moderation/support workflow, abuse escalation process, child-safety procedures, retention policy, and legally reviewed privacy/terms/community guidelines must be in place before broad public access. No independent security audit, actual provider tests or physical-device tests have been completed here. The status page is only available when the server responds; an independent external monitoring service remains optional.
