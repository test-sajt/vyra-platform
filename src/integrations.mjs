import { createPrivateKey, createHmac, createSign, timingSafeEqual, createECDH, createCipheriv, randomBytes, hkdfSync } from 'node:crypto';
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
function animatedImage(buf,mime){
    if(mime!=='image/png'&&mime!=='image/webp')return false;
    const webp=mime==='image/webp';let offset=webp?12:8;
    while(offset+8<=buf.length){
        const type=buf.toString('ascii',offset+(webp?0:4),offset+(webp?4:8));
        const size=webp?buf.readUInt32LE(offset+4):buf.readUInt32BE(offset);
        if(type===(webp?'ANIM':'acTL')||type==='ANMF')return true;
        if(type==='IDAT'||type==='VP8 '||type==='VP8L')return false;
        offset+=webp?8+size+(size%2):12+size;
    }
    return false;
}
let activeImages = 0;
async function optimizeImage(buf,mime) {
    if(activeImages>=2) fail(429,'Image processing is busy. Try again shortly.');
    activeImages++;
    let dir;
    try {
        dir=await mkdtemp(join(tmpdir(),'vyra-image-'));
        const input=join(dir,'input'), output=join(dir,'image.webp'), still=join(dir,'thumb.jpg');
        await writeFile(input,buf);
        const codec={'image/png':'png','image/jpeg':'mjpeg','image/webp':'webp'}[mime];
        if(!codec) fail(415,'Unsupported image.');
        const args=['-nostdin','-v','error','-protocol_whitelist','file,pipe','-f','image2','-c:v',codec,'-max_pixels','40000000','-threads','1','-i',input,'-map','0:v:0','-map_metadata','-1','-frames:v','1'];
        await execute(process.env.FFMPEG_PATH,[...args,'-vf',"scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease",'-c:v','libwebp','-quality','78','-threads','1',output],{timeout:15000,windowsHide:true});
        await execute(process.env.FFMPEG_PATH,['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',output,'-frames:v','1','-vf',"scale='min(360,iw)':'min(360,ih)':force_original_aspect_ratio=decrease",'-q:v','4','-threads','1',still],{timeout:12000,windowsHide:true});
        return {buf:await readFile(output),mime:'image/webp',thumb:await readFile(still)};
    } catch(e) { if(e.status) throw e; fail(422,'Image processing failed. Choose a supported photo under 40 megapixels.'); }
    finally { activeImages--;if(dir) await rm(dir,{recursive:true,force:true}); }
}
let activeVideos = 0;
export async function transcode(buf, mime, start = 0, end = 0) {
    if (process.env.FFMPEG_PATH && process.env.MEDIA_OPTIMIZE_IMAGES==='true' && mime.startsWith('image/') && !animatedImage(buf,mime)) return optimizeImage(buf,mime);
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
// RFC 8291: one encrypted aes128gcm record; no account or message text is exposed.
export function encryptPush(keys, message) {
    const receiver = Buffer.from(keys?.p256dh || '', 'base64url'), auth = Buffer.from(keys?.auth || '', 'base64url');
    if (receiver.length !== 65 || receiver[0] !== 4 || auth.length !== 16) fail(400, 'Invalid push subscription keys. Register the device again.');
    const ecdh = createECDH('prime256v1'), sender = ecdh.generateKeys(), salt = randomBytes(16);
    const hk = (ikm, salt, info, len) => Buffer.from(hkdfSync('sha256', ikm, salt, info, len));
    const ikm = hk(ecdh.computeSecret(receiver), auth, Buffer.concat([Buffer.from('WebPush: info\0'), receiver, sender]), 32);
    const key = hk(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
    const nonce = hk(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
    const cipher = createCipheriv('aes-128-gcm', key, nonce);
    const data = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(JSON.stringify(message)), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
    const header = Buffer.alloc(21); salt.copy(header); header.writeUInt32BE(4096,16); header[20]=sender.length;
    return Buffer.concat([header,sender,data]);
}
export async function subscribe(d, id, b) {
    if (!pushReady()) fail(503, 'Push delivery is not configured.');
    const u = pushURL(b.endpoint);
    if (b.remove) {
        await d.query('DELETE FROM push_subscriptions WHERE actor=$1 AND endpoint=$2', [id, u.href]);
        return { ok: true };
    }
    try { encryptPush(b.keys, {type:'test'}); } catch { fail(400, 'Invalid push subscription. Register the device again.'); }
    const result = await one(d, 'INSERT INTO push_subscriptions(actor,endpoint,subscription,last_notice) VALUES($1,$2,$3,(SELECT coalesce(max(id),0) FROM notices WHERE recipient=$1)) ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription,next_try=now() WHERE push_subscriptions.actor=excluded.actor RETURNING actor', [id, u.href, { endpoint: u.href, keys: b.keys }]);
    if (!result) fail(409, 'This browser subscription belongs to another VYRA account. Register a new device subscription.');
    return { ok: true };
}
async function deliverPush(sub, message, ttl=300, urgency='normal') {
    const u = pushURL(sub.endpoint), pub = process.env.VAPID_PUBLIC_KEY, bytes = Buffer.from(pub, 'base64url');
    const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: bytes.subarray(1, 33).toString('base64url'), y: bytes.subarray(33).toString('base64url'), d: process.env.VAPID_PRIVATE_KEY }, format: 'jwk' });
    const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url'), payload = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: process.env.VAPID_SUBJECT });
    const sig = createSign('SHA256').update(payload).sign({ key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    const body = encryptPush(sub.subscription.keys, message);
    const r = await fetch(u, { method:'POST', redirect:'error', headers:{ TTL:String(ttl), Urgency:urgency, Authorization:'vapid t='+payload+'.'+sig+', k='+pub, 'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream' }, body, signal:AbortSignal.timeout(5000) });
    console.info('Web Push provider:', u.hostname, r.status, message.type);
    return r;
}
export async function testPush(d,id,b) {
    if (!pushReady()) fail(503,'Push delivery is not configured.');
    const endpoint=pushURL(b.endpoint).href;
    const sub=await one(d,'SELECT * FROM push_subscriptions WHERE actor=$1 AND endpoint=$2',[id,endpoint]);
    if (!sub) fail(409,'Enable notifications on this device first.');
    let r;
    try { r=await deliverPush(sub,{type:'test'},60,'high'); }
    catch { fail(502,'Push connection or subscription keys failed. Register the device again and check Render logs.'); }
    if (r.status===404 || r.status===410) await d.query('DELETE FROM push_subscriptions WHERE endpoint=$1',[endpoint]);
    if (!r.ok) return {ok:false,providerStatus:r.status};
    return {ok:true,providerStatus:r.status};
}
export async function pushJobs(d) {
    if (!pushReady()) return;
    const pending = await rows(d, `SELECT s.*,x.latest,r.expires AS ring_expires FROM push_subscriptions s JOIN profiles p ON p.id=s.actor
      CROSS JOIN LATERAL(SELECT max(n.id) latest FROM notices n WHERE n.recipient=s.actor AND NOT blocked(s.actor,n.actor) AND ((n.kind<>'call_ring' AND NOT n.seen) OR (n.kind='call_ring' AND EXISTS(SELECT FROM incoming_calls c JOIN members m ON m.room=c.room AND m.uid=s.actor WHERE c.room::text=n.ref AND c.recipient=s.actor AND c.caller=n.actor AND c.expires>now() AND NOT m.muted)))) x
      LEFT JOIN LATERAL(SELECT max(c.expires) expires FROM notices n JOIN incoming_calls c ON c.room::text=n.ref AND c.recipient=n.recipient AND c.caller=n.actor JOIN members m ON m.room=c.room AND m.uid=s.actor WHERE n.recipient=s.actor AND n.id>s.last_notice AND n.kind='call_ring' AND c.expires>now() AND NOT m.muted AND NOT blocked(s.actor,n.actor)) r ON true
      WHERE x.latest>s.last_notice AND s.next_try<=now() AND p.active AND NOT p.suspended AND coalesce(p.settings->>'notices','on')='on' ORDER BY r.expires DESC NULLS LAST LIMIT 20`);
    // Independent devices must not delay each other by sequential network timeouts.
    await Promise.allSettled(pending.map(async sub => {
        try {
            const expiry = sub.ring_expires && new Date(sub.ring_expires).getTime();
            const ringing=expiry>Date.now();
            const r=await deliverPush(sub,ringing?{type:'call',expires:expiry}:{type:'activity'},ringing?Math.max(1,Math.min(45,Math.ceil((expiry-Date.now())/1000))):300,ringing?'high':'normal');
            if (r.status===404 || r.status===410) await d.query('DELETE FROM push_subscriptions WHERE endpoint=$1',[sub.endpoint]);
            else if(r.ok) await d.query('UPDATE push_subscriptions SET last_notice=greatest(last_notice,$2),next_try=now() WHERE endpoint=$1',[sub.endpoint,sub.latest]);
            else throw Error('Push unavailable');
        } catch(e) {
            console.warn('Web Push delivery failed:',e.code||e.name);
            await d.query("UPDATE push_subscriptions SET next_try=now()+interval '1 minute' WHERE endpoint=$1",[sub.endpoint]);
        }
    }));
}
