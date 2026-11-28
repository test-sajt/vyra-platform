import { qr, transcode, deliveryWebhook, pushReady, pushJobs, subscribe, testPush } from './integrations.mjs';
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, extname, resolve, sep } from 'node:path';
import { database, one, rows, fail, rate, roles, config, choice, str, identifier, hash, matches, notify } from './core.mjs';
import { auth, identity, setCookie, origin, hosted } from './auth.mjs';
import { staff, apply, jobs } from './staff.mjs';
import { gifs } from './gifs.mjs';
import { community } from './community.mjs';
import { social } from './social.mjs';
import { callsEnabled, credentialLimits } from './turn.mjs';
import { createTurnBudget } from './turn-budget.mjs';
import { chat, streams, emit, callAccess, incomingCall } from './chat.mjs';
import { upload, allowedMedia, validateMedia } from './media.mjs';
const root = fileURLToPath(new URL('../public/', import.meta.url)), brandNames = ['vyra-mobile', 'vyra-desktop', 'vyra-icon', 'vyra-verified'];
const formats = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
async function bytes(req, cap) {
    const parts = [];
    let len = 0;
    for await (const chunk of req) {
        len += chunk.length;
        if (len > cap)
            fail(413, 'File is too large.');
        parts.push(chunk);
    }
    return Buffer.concat(parts);
}
function json(res, v, code = 200) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(v));
}
const authActions = ['signup', 'signin', 'confirm', 'reset', 'recover', 'resend', 'exchange', 'logout'];
async function extras(action, c) {
    const { d, b, me, res, session } = c, id = me.id;
    if (action === 'gifs')
        return gifs(b.q);
    if (action === 'features')
        return rows(d, 'SELECT * FROM features ORDER BY key');
    if (action === 'push')
        return subscribe(d, id, b);
    if (action === 'testPush') {
        await rate(d, 'push:test:' + id, 3, 5);
        return testPush(d,id,b);
    }
    if (action === 'settings') {
        const old = me.settings || {}, next = { ...old };
        const options = { theme: ['dark', 'light', 'system'], language: ['en', 'sr'], messages: ['followers', 'requests', 'anyone'], motion: ['system', 'reduce'], autoplay: ['on', 'off'], data: ['normal', 'low'], recommendations: ['on', 'off'], emailNotices: ['on', 'off'], notices: ['on', 'off'], activity: ['on', 'off'], tags: ['following', 'everyone', 'off'], mentions: ['following', 'everyone', 'off'], comments: ['audience', 'following', 'off'], sensitive: ['limit', 'show'], storyAudience: ['followers', 'close'] };
        for (const [k, v] of Object.entries(b)) {
            if (k === 'breakMinutes') {
                if (!Number.isInteger(v) || v < 0 || v > 180)
                    fail(400, 'Choose 0–180 minutes.');
                next[k] = v;
                continue;
            }
            if (!options[k])
                fail(400, 'Unknown setting.');
            next[k] = choice(v, options[k]);
        }
        if (me.teen) {
            next.messages = 'followers';
            next.sensitive = 'limit';
        }
        ;
        await d.query('UPDATE profiles SET settings=$2 WHERE id=$1', [id, next]);
        return next;
    }
    if (action === 'sessions')
        return { sessions: await rows(d, "SELECT left(digest,16) id,digest=$2 current,device,seen,expires FROM sessions WHERE uid=$1 AND expires>now() ORDER BY seen DESC", [id, session]), activity: await rows(d, 'SELECT device,created FROM login_activity WHERE uid=$1 ORDER BY created DESC LIMIT 20', [id]) };
    if (action === 'revokeSession') {
        await d.query('DELETE FROM sessions WHERE uid=$1 AND left(digest,16)=$2', [id, str(b.target, 16, true)]);
        return { ok: true };
    }
    if (action === 'password') {
        if (hosted)
            fail(400, 'Use provider account security.');
        const a = await one(d, 'SELECT hash FROM credentials WHERE id=$1', [id]);
        if (!await matches(str(b.old, 128, true), a.hash))
            fail(403, 'Current password is incorrect.');
        if (typeof b.password !== 'string' || b.password.length < 12 || b.password.length > 128)
            fail(400, 'Use 12–128 characters.');
        await d.query('UPDATE credentials SET hash=$2 WHERE id=$1', [id, await hash(b.password)]);
        await d.query('DELETE FROM sessions WHERE uid=$1 AND digest<>$2', [id, session]);
        return { ok: true };
    }
    if (action === 'export') {
        return { profile: me, posts: await rows(d, 'SELECT * FROM posts WHERE author=$1', [id]), comments: await rows(d, 'SELECT * FROM comments WHERE author=$1', [id]), messages: await rows(d, 'SELECT * FROM messages WHERE sender=$1', [id]), bookmarks: await rows(d, "SELECT post,collection FROM reactions WHERE actor=$1 AND kind='save'", [id]), follows: await rows(d, 'SELECT * FROM follows WHERE actor=$1', [id]) };
    }
    if (action === 'accountState') {
        if (me.role === 'owner')
            fail(403, 'Transfer ownership before closing this account.');
        if (b.confirm !== me.username)
            fail(400, 'Type your username to confirm.');
        if (b.kind === 'delete') {
            if (hosted) {
                if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
                    fail(503, 'Provider deletion requires server configuration.');
                const r = await fetch(process.env.SUPABASE_URL + '/auth/v1/admin/users/' + id, { method: 'DELETE', headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + process.env.SUPABASE_SERVICE_ROLE_KEY }, signal: AbortSignal.timeout(8000) });
                if (!r.ok)
                    fail(502, 'Identity provider did not confirm deletion.');
            }
            await d.query('DELETE FROM profiles WHERE id=$1', [id]);
        }
        else {
            await d.query('UPDATE profiles SET active=false WHERE id=$1', [id]);
            await d.query('DELETE FROM sessions WHERE uid=$1', [id]);
        }
        setCookie(res, '', 0);
        c.after.push(() => {
            for (const s of streams.get(id) || [])
                s.end();
        });
        return { ok: true };
    }
    if (action === 'wellbeing') {
        return one(d, 'INSERT INTO daily_usage(actor,minutes) VALUES($1,1) ON CONFLICT(actor,day) DO UPDATE SET minutes=daily_usage.minutes+1 RETURNING minutes', [id]);
    }
    if (action === 'summary') {
        await d.query("UPDATE sessions SET seen=now() WHERE digest=$1 AND seen<now()-interval '1 minute'", [session]);
        return one(d, "SELECT (SELECT count(*) FROM notices WHERE recipient=$1 AND NOT seen AND NOT blocked($1,actor)) unread,(SELECT count(*) FROM messages m JOIN members s ON s.room=m.room WHERE s.uid=$1 AND m.id>s.seen AND m.sender<>$1 AND NOT blocked($1,m.sender) AND NOT EXISTS(SELECT FROM members others WHERE others.room=s.room AND blocked($1,others.uid))) messages", [id]);
    }
}
export async function createApp({ dir = process.env.DATA_DIR || './data', worker = true, turnFetch = globalThis.fetch, analyticsFetch = globalThis.fetch } = {}) {
    if (process.env.NODE_ENV === 'production' && (!hosted || !origin.startsWith('https://')))
        throw Error('Production requires Supabase Auth and an HTTPS APP_ORIGIN.');
    const db = await database(dir);
    const budget = createTurnBudget(db,{turnFetch,analyticsFetch});
    const pollBudget=()=>budget.poll().catch(()=>console.error('TURN budget worker failed'));
    const budgetInterval=worker?setInterval(pollBudget,15000):null;
    budgetInterval?.unref();
    if(worker) void pollBudget();
    const unlisten = await db.listen('vyra_activity', uid => emit(uid, 'activity', {}));
    let mailBusy = false, pushBusy = false;
    const runPush = async () => {
        if (pushBusy) return;
        pushBusy = true;
        try { await pushJobs(db); }
        catch(e) { console.error('Web Push worker:',e.code||e.name); }
        finally { pushBusy = false; }
    };
    const interval = worker ? setInterval(async () => {
        if (mailBusy) return;
        mailBusy = true;
        try { await jobs(db); }
        catch (e) { console.error('Mail/maintenance worker:',e.code||e.name); }
        finally { mailBusy = false; }
    }, 15000) : null;
    const pushInterval = worker ? setInterval(runPush, 3000) : null;
    interval?.unref(); pushInterval?.unref();
    const server = http.createServer(async (req, res) => {
        try {
            const path = decodeURIComponent(new URL(req.url, 'http://local').pathname), method = req.method;
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Referrer-Policy', 'no-referrer');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
            res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.giphy.com; media-src 'self' blob:; connect-src 'self' " + (hosted ? new URL(process.env.SUPABASE_URL).origin : '') + "; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
            if (method === 'POST') {
                const actual = req.headers.origin;
                if ((actual && actual !== origin) || req.headers['sec-fetch-site'] === 'cross-site')
                    fail(403, 'Request origin is not allowed.');
            }
            if (path === '/api/delivery-webhook' && method === 'POST')
                return json(res, await deliveryWebhook(db, await bytes(req, 65536), req.headers));
            if (path.startsWith('/qr/') && method === 'GET') {
                const { me } = await identity(db, req);
                if (!me)
                    fail(401, 'Sign in to continue.');
                const target = identifier(path.slice(4));
                await social('profile', { d: db, b: { target }, me });
                res.setHeader('Content-Type', 'image/svg+xml');
                res.end(qr(target));
                return;
            }
            if (path === '/api/events' && method === 'GET') {
                const { me } = await identity(db, req);
                if (!me)
                    fail(401, 'Sign in to continue.');
                res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
                res.write('retry: 4000\n\n');
                if (!streams.has(me.id))
                    streams.set(me.id, new Set());
                streams.get(me.id).add(res);
                const timer = setInterval(async () => {
                    try {
                        if (!(await identity(db, req)).me)
                            return res.end();
                        res.write(': keepalive\n\n');
                    }
                    catch {
                        res.end();
                    }
                }, 15000);
                res.on('close', () => {
                    clearInterval(timer);
                    streams.get(me.id)?.delete(res);
                    if (!streams.get(me.id)?.size)
                        streams.delete(me.id);
                });
                return;
            }
            if ((path.startsWith('/media/') || path.startsWith('/thumb/')) && method === 'GET') {
                const { me } = await identity(db, req);
                if (!me)
                    fail(401, 'Sign in to view media.');
                const m = await allowedMedia(db, me.id, path.slice(7)), thumbnail = path.startsWith('/thumb/');
                if (thumbnail && !m.thumb)
                    fail(404, 'Thumbnail unavailable.');
                const buf = Buffer.from(thumbnail ? m.thumb : m.payload);
                res.setHeader('Content-Type', thumbnail ? 'image/jpeg' : m.mime);
                res.setHeader('Accept-Ranges', 'bytes');
                const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
                if (match) {
                    const start = Number(match[1]), end = Math.min(buf.length - 1, match[2] ? Number(match[2]) : buf.length - 1);
                    if (start > end) {
                        res.writeHead(416, { 'Content-Range': 'bytes */' + buf.length });
                        res.end();
                        return;
                    }
                    res.writeHead(206, { 'Content-Range': 'bytes ' + start + '-' + end + '/' + buf.length, 'Content-Length': end - start + 1 });
                    res.end(buf.subarray(start, end + 1));
                }
                else
                    res.end(buf);
                return;
            }
            if (path.startsWith('/api/')) {
                const action = path.substring(5);
                const ctx = await identity(db, req);
                if (action === 'incomingCall' && method === 'GET') {
                    if (!ctx.me) fail(401, 'Sign in to continue.');
                    const result = await db.transaction(d => incomingCall(d,ctx.me.id));
                    return json(res, { call: result });
                }
                if (action === 'bootstrap' && method === 'GET') {
                    const values = Object.fromEntries((await rows(db, "SELECT key,value FROM config WHERE key IN ('positions','about','maintenance')")).map(r=>[r.key,r.value]));
                    return json(res, { me: ctx.me, gifs: Boolean(process.env.GIPHY_API_KEY), vapid: pushReady() ? process.env.VAPID_PUBLIC_KEY : null, positions: values.positions ?? roles, allPositions: roles, about: values.about ?? {}, hosted: hosted ? { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY } : null, callsEnabled: callsEnabled(), maintenance: values.maintenance ?? false });
                }
                if (method !== 'POST')
                    fail(405, 'Use POST.');
                const ip = req.socket.remoteAddress || 'local', type = (req.headers['content-type'] || '').split(';')[0];
                const device = (req.headers['user-agent'] || 'Unknown device').slice(0, 240);
                const publicAction = authActions.includes(action) || action === 'apply';
                if (!publicAction && !ctx.me)
                    fail(401, 'Sign in to continue.');
                if (ctx.me && !['owner', 'administrator'].includes(ctx.me.role) && await config(db, 'maintenance', false) && !['logout'].includes(action))
                    fail(503, 'VYRA is undergoing maintenance.');
                if (['signin', 'signup', 'resend', 'recover', 'apply', 'exchange', 'reset', 'confirm'].includes(action))
                    await rate(db, ip + action, action === 'apply' ? 8 : 25, 15);
                else if (['publish', 'message', 'comment', 'upload', 'report', 'openRoom'].includes(action))
                    await rate(db, ctx.me.id + action, 60, 10);
                if (action === 'upload') {
                    const raw = await bytes(req, 24 * 1024 * 1024);
                    if (raw.length < 24)
                        fail(415, 'Invalid media.');
                    validateMedia(raw, type);
                    const { buf, mime, thumb, trimmed } = await transcode(raw, type, Number(req.headers['x-vyra-start'] || 0), Number(req.headers['x-vyra-end'] || 0));
                    return json(res, { ...await db.transaction(d => upload(d, ctx.me.id, buf, mime, thumb)), trimmed: !!trimmed });
                }
                if (action.startsWith('brand/')) {
                    if (ctx.me.role !== 'owner')
                        fail(403, 'Owner required.');
                    const name = choice(action.slice(6), brandNames), buf = await bytes(req, 10 * 1024 * 1024);
                    if (type !== 'image/png' || buf.length < 24)
                        fail(415, 'Choose a PNG image.');
                    validateMedia(buf, type);
                    await db.transaction(async (d) => {
                        await d.query('INSERT INTO brand_assets VALUES($1,$2,$3) ON CONFLICT(name) DO UPDATE SET bytes=excluded.bytes', [name, type, buf]);
                        await d.query('INSERT INTO admin_audit(actor,action,target) VALUES($1,$2,$3)', [ctx.me.id, 'replace artwork', name]);
                    });
                    return json(res, { ok: true });
                }
                if (type !== 'application/json')
                    fail(415, 'JSON content required.');
                let b;
                try {
                    b = JSON.parse((await bytes(req, 65536)).toString() || '{}');
                }
                catch (e) {
                    if (e.status)
                        throw e;
                    fail(400, 'Invalid JSON.');
                }
                if (!b || Array.isArray(b) || typeof b !== 'object')
                    fail(400, 'Expected an object.');
                if (action === 'staff/turnBudget') {
                    if(ctx.me.role !== 'owner') fail(403,'Owner access required.');
                    return json(res,await budget.status());
                }
                if (action === 'callBudgetStatus') {
                    await db.transaction(d => callAccess(d,ctx.me.id,b.room));
                    return json(res,{allowed:(await budget.status()).allowed});
                }
                if (action === 'callIce') {
                    if (!callsEnabled()) fail(503, 'Private calls are temporarily disabled.');
                    await db.transaction(d => callAccess(d, ctx.me.id, b.room));
                    const limits = credentialLimits();
                    await rate(db, 'turn:user:' + ctx.me.id, limits.user, 1440);
                    await rate(db, 'turn:global', limits.global, 1440);
                    return json(res, await budget.issue(ctx.me.id));
                }
                if (action === 'signal' && b.type === 'ring') {
                    await rate(db, 'call:ring:' + ctx.me.id, 10, 10);
                    await db.transaction(d => callAccess(d,ctx.me.id,b.room));
                    await budget.requireAllowed();
                }
                const after = [];
                const val = await db.transaction(async (d) => {
                    const c = { ...ctx, d, b, res, ip, device, after };
                    if (publicAction)
                        return action === 'apply' ? apply(d, b) : auth(action, c);
                    if (action.startsWith('staff/'))
                        return staff(action.slice(6), c);
                    for (const fn of [social, chat, community, extras]) {
                        const value = await fn(action, c);
                        if (value !== undefined)
                            return value;
                    }
                    fail(404, 'Unknown action.');
                });
                json(res, val);
                for (const fn of after)
                    fn();
                if (action === 'staff/verify' && val.changed) {
                    for (const uid of streams.keys())
                        emit(uid, 'identity', {});
                }
                return;
            }
            if (method !== 'GET' && method !== 'HEAD')
                fail(405, 'Unsupported method.');
            const brand = /^\/brand\/(vyra-(?:desktop|mobile|icon|verified))\.(png|webp)$/.exec(path);
            if (brand) {
                const override = await one(db, 'SELECT mime,bytes FROM brand_assets WHERE name=$1', [brand[1]]);
                if (override) {
                    res.setHeader('Content-Type', override.mime);
                    res.end(Buffer.from(override.bytes));
                    return;
                }
            }
            const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
            if (!file.startsWith(resolve(root) + sep) || !formats[extname(file)])
                fail(404, 'File unavailable.');
            const data = await readFile(file);
            res.setHeader('Content-Type', formats[extname(file)]);
            if (path.startsWith('/brand/'))
                res.setHeader('Cache-Control', 'public,max-age=0,must-revalidate');
            res.end(method === 'HEAD' ? undefined : data);
        }
        catch (e) {
            if (res.headersSent) {
                res.end();
                return;
            }
            const code = e.status || (e.code === 'ENOENT' ? 404 : e.code === '23505' ? 409 : ['22P02', '23503', '23514', '22001'].includes(e.code) ? 400 : 500);
            if (code === 500)
                console.error(e.message);
            json(res, { error: e.status ? e.message : code === 409 ? 'This account, application or item already exists.' : code === 400 ? 'Check your input.' : code === 404 ? 'File unavailable.' : 'Unable to complete this request.' }, code);
        }
    });
    return { server, db, close: async () => {
            clearInterval(interval); clearInterval(pushInterval); clearInterval(budgetInterval);
            for (const set of streams.values())
                for (const s of set)
                    s.end();
            server.closeAllConnections();
            if (server.listening)
                await new Promise(r => server.close(r));
            await unlisten();
            await db.close();
        } };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    const app = await createApp();
    app.server.listen(Number(process.env.PORT || 4173), process.env.HOST || '127.0.0.1', () => console.log('VYRA running at ' + origin));
    for (const sig of ['SIGINT', 'SIGTERM'])
        process.on(sig, async () => {
            await app.close();
            process.exit();
        });
}
