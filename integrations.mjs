import { createPrivateKey, createHmac, createSign, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import QRCode from '../vendor/QRCode/index.js';
import { fail, one, rows, identifier } from './core.mjs';
import { origin } from './auth.mjs';
const execute = promisify(execFile);
export function qr(id) {
    const qr = new QRCode(-1, 1);
    qr.addData(origin + '/#profile/' + identifier(id));
    qr.make();
    const size = qr.getModuleCount(), dots = [];
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++)
            if (qr.isDark(y, x))
                dots.push('M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z');
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (size + 8) + ' ' + (size + 8) + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="' + dots.join('') + '"/></svg>';
}
let activeVideos = 0;
export async function transcode(buf, mime, start = 0, end = 0) {
    if (!process.env.FFMPEG_PATH || !mime.startsWith('video/'))
        return { buf, mime };
    if (activeVideos >= 2)
        fail(429, 'Video processing is busy. Try again shortly.');
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < 0 || (end && end <= start))
        fail(400, 'Invalid video trim range.');
    const dir = await mkdtemp(join(tmpdir(), 'vyra-video-'));
    try {
        activeVideos++;
        const input = join(dir, 'input'), output = join(dir, 'output.mp4'), still = join(dir, 'poster.jpg');
        await writeFile(input, buf);
        const args = ['-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', mime === 'video/mp4' ? 'mov' : 'matroska', '-i', input];
        const probe = await execute(process.env.FFMPEG_PATH, [...args.slice(0, 2), 'info', ...args.slice(3), '-frames:v', '1', '-f', 'null', '-'], { timeout: 12000, windowsHide: true });
        const match = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(probe.stderr);
        const duration = match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : 0;
        if ((duration && start >= duration) || (end && duration && end > duration + .25) || ((end || duration) - start > 180.25))
            fail(422, 'Choose a clip of up to 180 seconds.');
        const trim = ['-ss', String(start), '-t', String(Math.min(180, (end || duration || 180) - start))];
        await execute(process.env.FFMPEG_PATH, [...args, ...trim, '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-vf', "scale='min(1280,iw)':-2:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2", '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '25', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', output], { timeout: 120000, windowsHide: true });
        await execute(process.env.FFMPEG_PATH, ['-nostdin', '-v', 'error', '-i', output, '-frames:v', '1', '-vf', 'scale=360:-2', still], { timeout: 12000, windowsHide: true });
        const encoded = await readFile(output);
        if (encoded.length > 24 * 1024 * 1024)
            fail(413, 'Encoded video is too large. Choose a shorter clip.');
        return { buf: encoded, mime: 'video/mp4', thumb: await readFile(still), trimmed: Boolean(start || end) };
    }
    catch (error) {
        if (error.status)
            throw error;
        fail(422, 'Video processing failed. Try a shorter MP4 or WebM file.');
    }
    finally {
        activeVideos--;
        await rm(dir, { recursive: true, force: true });
    }
}
export async function deliveryWebhook(db, buf, h) {
    const secret = process.env.RESEND_WEBHOOK_SECRET;
    if (!secret)
        fail(503, 'Delivery webhook is not configured.');
    const id = h['svix-id'], ts = h['svix-timestamp'];
    if (!id || !ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300 || !Number.isFinite(Number(ts)))
        fail(401, 'Invalid webhook timestamp.');
    const expected = createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64')).update(id + '.' + ts + '.').update(buf).digest();
    const valid = String(h['svix-signature'] || '').split(' ').some(s => {
        const [v, x] = s.split(',');
        const sig = Buffer.from(x || '', 'base64');
        return v === 'v1' && expected.length === sig.length && timingSafeEqual(expected, sig);
    });
    if (!valid)
        fail(401, 'Invalid delivery signature.');
    const event = JSON.parse(buf);
    const status = { 'email.delivered': 'delivered', 'email.bounced': 'bounced', 'email.failed': 'failed', 'email.complained': 'complained' }[event.type];
    if (status)
        await db.transaction(async (d) => {
            if (await one(d, 'INSERT INTO delivery_events(id) VALUES($1) ON CONFLICT DO NOTHING RETURNING id', [id]))
                await d.query('UPDATE delivery SET status=$2 WHERE provider_id=$1', [event.data.email_id, status]);
        });
    return { ok: true };
}
const pushHosts = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'notify.windows.com'];
function pushURL(raw) {
    let u;
    try {
        u = new URL(raw);
    }
    catch {
        fail(400, 'Invalid push endpoint.');
    }
    if (u.protocol !== 'https:' || u.username || u.password || u.port || !pushHosts.some(h => u.hostname === h || (h === 'notify.windows.com' && u.hostname.endsWith('.' + h))))
        fail(400, 'Unsupported push service.');
    return u;
}
export const pushReady = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
export async function subscribe(d, id, b) {
    if (!pushReady())
        fail(503, 'Push delivery is not configured.');
    const u = pushURL(b.endpoint);
    if (b.remove) {
        await d.query('DELETE FROM push_subscriptions WHERE actor=$1 AND endpoint=$2', [id, u.href]);
        return { ok: true };
    }
    if (!b.keys?.p256dh || !b.keys?.auth)
        fail(400, 'Invalid push subscription.');
    await d.query('INSERT INTO push_subscriptions(actor,endpoint,subscription,last_notice) VALUES($1,$2,$3,(SELECT coalesce(max(id),0) FROM notices WHERE recipient=$1)) ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription WHERE push_subscriptions.actor=excluded.actor', [id, u.href, { endpoint: u.href, keys: b.keys }]);
    return { ok: true };
}
export async function pushJobs(d) {
    if (!pushReady())
        return;
    const pending = await rows(d, `SELECT s.*,x.latest,EXISTS(SELECT FROM incoming_calls c WHERE c.recipient=s.actor AND c.expires>now()) AS ringing FROM push_subscriptions s JOIN profiles p ON p.id=s.actor CROSS JOIN LATERAL(SELECT max(id) latest FROM notices WHERE recipient=s.actor AND NOT seen AND NOT blocked(s.actor,actor) AND (kind<>'call_ring' OR EXISTS(SELECT FROM incoming_calls c WHERE c.room::text=notices.ref AND c.recipient=s.actor AND c.caller=notices.actor AND c.expires>now() AND EXISTS(SELECT FROM members m WHERE m.room=c.room AND m.uid=s.actor AND NOT m.muted)))) x WHERE x.latest>s.last_notice AND s.next_try<=now() AND p.active AND NOT p.suspended AND coalesce(p.settings->>'notices','on')='on' ORDER BY EXISTS(SELECT FROM incoming_calls c WHERE c.recipient=s.actor AND c.expires>now()) DESC LIMIT 20`);
    for (const sub of pending) {
        try {
            const u = pushURL(sub.endpoint), pub = process.env.VAPID_PUBLIC_KEY, bytes = Buffer.from(pub, 'base64url');
            const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: bytes.subarray(1, 33).toString('base64url'), y: bytes.subarray(33).toString('base64url'), d: process.env.VAPID_PRIVATE_KEY }, format: 'jwk' });
            const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url'), payload = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: process.env.VAPID_SUBJECT });
            const sig = createSign('SHA256').update(payload).sign({ key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
            const r = await fetch(u, { method: 'POST', redirect: 'error', headers: { TTL: sub.ringing ? '45' : '300', Urgency: sub.ringing ? 'high' : 'normal', Authorization: 'vapid t=' + payload + '.' + sig + ', k=' + pub }, signal: AbortSignal.timeout(5000) });
            if (r.status === 404 || r.status === 410)
                await d.query('DELETE FROM push_subscriptions WHERE endpoint=$1', [sub.endpoint]);
            else if (r.ok)
                await d.query('UPDATE push_subscriptions SET last_notice=$2 WHERE endpoint=$1', [sub.endpoint, sub.latest]);
            else
                throw Error('Push unavailable');
        }
        catch {
            await d.query("UPDATE push_subscriptions SET next_try=now()+interval '10 minutes' WHERE endpoint=$1", [sub.endpoint]);
        }
    }
}
