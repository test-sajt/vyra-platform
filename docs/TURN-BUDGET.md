# VYRA TURN usage protection

This is an application safety guard, NOT a Cloudflare hard spending cap. Cloudflare TURN analytics are sampled/estimated and delayed, and the 1,000 GB free allowance is shared with other Realtime services. The guard measures account-wide TURN egress only. Do not run SFU or other billable Realtime workloads on the same account if relying on this estimate. Review Billing separately. A zero balance or spending alert does not cap liability. If no further charges can be tolerated, cancel the paid-by-usage subscription, not merely remove a card. Any already incurred charges remain payable.

## Setup (before deploying)
1. With a parent/guardian/account payer, verify Realtime renewal date in Billing. This build assumes renewal on the 27th (as seen in the provided dashboard). If different, change the day below, supported 1–28. Confirm that free allowance follows that period; if uncertain keep calls disabled.
2. Cloudflare dashboard > user profile > API Tokens > Create Token > custom token. Give Account > Account Analytics > Read (the exact dashboard wording may be Analytics Read). Scope account resources to the VYRA Cloudflare account only. Do not grant edit or global access. Use a user API token or supported account token with the same permission.
3. Copy the Account ID from Cloudflare account home. In Render > vyra-platform > Environment add `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ANALYTICS_API_TOKEN`, `TURN_BILLING_DAY=27`. Do not replace existing TURN/VAPID/Supabase secrets. Never commit tokens or `.env`.
4. Upload patch preserving paths, commit, deploy latest commit. Migration 009 runs at startup; no manual SQL is needed. Ensure existing Cloudflare TURN key variables remain configured. If analytics are missing, invalid or unavailable, new Cloudflare calls are blocked, not bypassed.
5. As owner open Control Center > TURN usage protection. Compare displayed period and egress with Cloudflare Analytics. Status should be Normal operation (or warning). Make a short test call between known accounts. Check status and Render logs. Real API responses and physical devices must be tested on the actual deployed account.

## Behavior
- Polls every 15 seconds while the Render process is running, refreshes cached analytics at least every 45 seconds when healthy; check also runs when starting a call. Render free can sleep. An API error blocks new issuance until a successful refresh.
- Owner in-app notice at 700 GB, persistent stop at 900 GB, using the highest observed aggregate. DB lock serializes issuance and threshold checks. No changes to existing user/global credential limits. Owner panel reports estimates, not actual billed amounts.
- Stops new rings and credentials. Existing updated clients check every 30 seconds and close calls when blocked; network timeouts/background tabs can delay this. Worker attempts Cloudflare credential revocation for usernames issued by this update and retries failures while credentials are valid. Previously issued credentials are not tracked. For emergency shutdown set `VYRA_CALLS_ENABLED=false` and disable/delete the TURN key or cancel Realtime in Cloudflare after reviewing provider behavior. Do not rely only on client UI.
- The period remains locked through renewal day UTC, next day it checks a new period; analytics include a one-day overlap to avoid an early reset. A high overlap may conservatively stop the new cycle. Verify actual billing dates. Automatic reset is based on configured date, not a billing API confirmation.
- An unavailable statistics API, revocation failures, downtime, concurrent calls, old clients/credentials, sampled analytics and other Realtime usage mean this cannot guarantee $0. 100 GB margin is precautionary, not mathematically guaranteed. Keep Cloudflare budget alerts and review actual usage; for a true zero additional-cost requirement deactivate the usage-based service.

Official docs:
- https://developers.cloudflare.com/realtime/turn/analytics/
- https://developers.cloudflare.com/realtime/turn/faq/
- https://developers.cloudflare.com/realtime/turn/generate-credentials/
- https://developers.cloudflare.com/realtime/sfu/pricing/
