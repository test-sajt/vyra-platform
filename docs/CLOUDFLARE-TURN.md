# VYRA – Cloudflare TURN

## Render / GitHub

1. Replace the changed files at the root of the existing repository; do not replace your live database, Render settings or secrets. Commit the changes and deploy. The full archive also includes the unchanged project files and brand assets.
2. In Render > vyra-platform > Environment, set `CLOUDFLARE_TURN_KEY_ID` to your Cloudflare TURN Token ID and `CLOUDFLARE_TURN_API_TOKEN` to your secret token. Never commit or expose the token. Keep your existing Supabase, DATABASE_URL, VAPID and APP_ORIGIN settings. Keep your existing build command `npm ci && npm install --no-save pg@8` and start command `npm start`.
3. Optional environment settings: `VYRA_CALLS_ENABLED=true`, `TURN_USER_DAILY_LIMIT=12`, `TURN_GLOBAL_DAILY_LIMIT=100`. These are defaults; the two limits count credential requests, not call minutes or data volume. To disable new calls, set `VYRA_CALLS_ENABLED=false` and redeploy; previously issued provider credentials can remain valid until expiration or provider revocation. Rotate any previously exposed tokens.
4. Once deployed, test privately with two known accounts in an accepted private chat, with the app open on both devices. Use Wi-Fi on one and mobile data on the other. Test audio, video, accept, decline, hangup, denied camera/mic permission, and check Cloudflare TURN Analytics. Refresh both browsers after deploying. The browser requests credentials after microphone/camera permission. Incoming calls currently require the app to be open; background call ringing is not implemented.

## What changed

- Cloudflare generates ICE credentials using the documented `/v1/turn/keys/{id}/credentials/generate-ice-servers` API. The API token never goes to the browser. Credentials expire after 30 minutes; port 53 is filtered. Provider errors return a generic 503.
- The new authenticated `/api/callIce` checks room membership, one-to-one status, accepted message requests and existing contact/block rules. No credentials in bootstrap. Existing coturn remains supported.
- Database-backed issuance limits: 12 requests per user and 100 global per 24-hour window by default. Ring signaling is limited to 10 requests per 10 minutes per user. Failed provider requests count against issuance limits. Standard UI calls end after 25 minutes and request up to 720p video; no server-enforced media bitrate cap.
- No migration or new dependency required. All existing brand files are unchanged.

## Important limitations

These controls are NOT a hard financial cap: clients can reuse temporary credentials before expiry, multiple relays can exist and malicious clients can bypass browser-side media/duration limits. Do not rely on card balance as a spending cap. Review actual provider billing/usage, revoke credentials or disable the TURN key if needed, and implement provider-side spending controls and monitoring before public launch. Test with a small trusted group first. Do not publish your API token.

Automated HTTP and database suite passed with a simulated Cloudflare API (11 tests). Actual Cloudflare authorization, production PostgreSQL deployment and real browser media connections between different networks still need verification. No actual Cloudflare or Render account access was used. No background calling changes or recruitment changes are included.

Official API reference: https://developers.cloudflare.com/realtime/turn/generate-credentials/
