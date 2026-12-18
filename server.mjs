import {sendInstant, openInstant, sweepInstants, instantMaxBytes} from './instant.mjs';
import {publicSeason, seasonState} from './season.mjs';
import {registrationAllowed} from './release.mjs';
import {safety} from './safety.mjs';
import {featureEnabled,requireFeature} from './control.mjs';
import {creator} from './creator.mjs';
import {discovery} from './discovery.mjs';
import {exclusive} from './exclusive.mjs';
import {pioneerStatus, ownPioneer, pioneerVisibility} from './pioneer.mjs';
import { qr, transcode, deliveryWebhook, pushReady, pushJobs, subscribe, testPush } from './integrations.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import {serveMedia,storeVariant} from './media-delivery.mjs';
import {assetCatalog} from './asset-catalog.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, extname, resolve, sep } from 'node:path';
import { database, one, rows, fail, rate, roles, config, choice, str, identifier, hash, matches, notify } from './core.mjs';
import { auth, identity, setCookie, origin, hosted, requireStaffAssurance } from './auth.mjs';
import { staff, apply, jobs } from './staff.mjs';
import { gifs } from './gifs.mjs';
import { community } from './community.mjs';
import { social } from './social.mjs';
import { callsEnabled, credentialLimits } from './turn.mjs';
import { createTurnBudget } from './turn-budget.mjs';
import { chat, streams, emit, callAccess, incomingCall } from './chat.mjs';
import { createMediaStorage, readMedia, usage as mediaUsage } from './storage.mjs';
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
const authActions = ['signup', 'signin', 'confirm', 'reset', 'recover', 'resend', 'exchange', 'logout', 'suspensionAppeal', 'suspensionAppealHistory'];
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
        const options = { theme: ['dark', 'light', 'system'], language: ['en', 'sr'], messages: ['followers', 'requests', 'anyone'], motion: ['system', 'reduce'], autoplay: ['on', 'off'], data: ['normal', 'low'], recommendations: ['on', 'off'], emailNotices: ['on', 'off'], notices: ['on', 'off'], activity: ['on', 'off'], streaks:['on','off'], readReceipts: ['on','off'], tags: ['following', 'everyone', 'off'], mentions: ['following', 'everyone', 'off'], comments: ['audience', 'following', 'off'], sensitive: ['limit', 'show'], storyAudience: ['followers', 'close'] };
        for (const [k, v] of Object.entries(b)) {
            if (k === 'breakMinutes') {
                if (!Number.isInteger(v) || v < 0 || v > 180)
                    fail(400, 'Choose 0–180 minutes.');
                next[k] = v;
                continue;
            }
            if (!Object.hasOwn(options,k))
                fail(400, 'Unknown setting.');
            next[k] = choice(v, options[k]);
        }
        if (me.teen) {
            next.messages = 'followers';
            next.sensitive = 'limit';
        }
        ;
        return (await one(d, `UPDATE profiles SET settings=($2::jsonb - 'creatorProgram') || CASE WHEN settings ? 'creatorProgram' THEN jsonb_build_object('creatorProgram',settings->'creatorProgram') ELSE '{}'::jsonb END WHERE id=$1 RETURNING settings`, [id, next])).settings;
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
        if (typeof b.old !== 'string' || b.old.length > 128 || !await matches(b.old, a.hash))
            fail(403, 'Current password is incorrect.');
        if (typeof b.password !== 'string' || b.password.length < 12 || b.password.length > 128)
            fail(400, 'Use 12–128 characters.');
        await d.query('UPDATE credentials SET hash=$2 WHERE id=$1', [id, await hash(b.password)]);
        await d.query('DELETE FROM sessions WHERE uid=$1 AND digest<>$2', [id, session]);
        return { ok: true };
    }
    if (action === 'export') {
        return { reports: await rows(d,'SELECT id,target,reason,category,status,created,resolution,reviewed_at FROM reports WHERE actor=$1',[id]), identity: await one(d,'SELECT * FROM profile_identity WHERE uid=$1',[id]), connections: await rows(d,'SELECT * FROM profile_connections WHERE requester=$1 OR recipient=$1',[id]), circles: await rows(d,'SELECT * FROM private_circles WHERE owner=$1',[id]), circleMemberships: await rows(d,'SELECT * FROM circle_members WHERE uid=$1',[id]), circleEntries: await rows(d,'SELECT * FROM circle_entries WHERE author=$1',[id]), profile: me, posts: await rows(d, 'SELECT * FROM posts WHERE author=$1', [id]), comments: await rows(d, 'SELECT * FROM comments WHERE author=$1', [id]), messages: await rows(d, 'SELECT * FROM messages WHERE sender=$1', [id]), bookmarks: await rows(d, "SELECT post,collection FROM reactions WHERE actor=$1 AND kind='save'", [id]), follows: await rows(d, 'SELECT * FROM follows WHERE actor=$1', [id]) };
    }
    if (action === 'accountState') {
        if (me.role === 'owner')
            fail(403, 'Transfer ownership before closing this account.');
        if (b.confirm !== me.username)
            fail(400, 'Type your username to confirm.');
        if (!['delete','deactivate'].includes(b.kind)) fail(400, 'Choose an account action.');
        if (b.kind === 'delete') {
            if (hosted) {
                if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
                    fail(503, 'Provider deletion requires server configuration.');
                const r = await fetch(process.env.SUPABASE_URL + '/auth/v1/admin/users/' + id, { method: 'DELETE', headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + process.env.SUPABASE_SERVICE_ROLE_KEY }, signal: AbortSignal.timeout(8000) });
                if (!r.ok)
                    fail(502, 'Identity provider did not confirm deletion.');
            }
            await d.query("DELETE FROM reports WHERE actor=$1 AND (target='support' OR target LIKE 'appeal:%')",[id]);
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
        return one(d, "SELECT (SELECT count(*) FROM notices WHERE recipient=$1 AND NOT seen AND NOT blocked($1,actor)) unread,(SELECT count(*) FROM messages m JOIN members s ON s.room=m.room WHERE s.uid=$1 AND m.id>s.seen AND m.created>=s.joined AND m.sender<>$1 AND NOT blocked($1,m.sender) AND NOT EXISTS(SELECT FROM members others WHERE others.room=s.room AND blocked($1,others.uid))) messages", [id]);
    }
}
export async function createApp({ dir = process.env.DATA_DIR || './data', worker = true, turnFetch = globalThis.fetch, analyticsFetch = globalThis.fetch, storageFetch = globalThis.fetch, storageEnv = process.env } = {}) {
    if (process.env.NODE_ENV === 'production' && (!hosted || !origin.startsWith('https://') || !process.env.DATABASE_URL))
        throw Error('Production requires Supabase Auth, DATABASE_URL and an HTTPS APP_ORIGIN.');

    const storage = createMediaStorage({env:storageEnv,request:storageFetch});
    const db = await database(dir);
    const buildAssets=async()=>assetCatalog(root,await rows(db,'SELECT name,mime,bytes FROM brand_assets'));
    let serveStatic=await buildAssets();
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
    let sweeping=false;
    const sweep=async()=>{
        if (sweeping) return;
        sweeping=true;
        try { await sweepInstants(db,storage); }
        catch(e) { console.warn('Temporary photo maintenance:',e.code||e.name); }
        finally { sweeping=false; }
    };
    const photoInterval=worker ? setInterval(sweep,30000) : null;
    photoInterval?.unref();
    if(worker) void sweep();
    const interval = worker ? setInterval(async () => {
        if (mailBusy) return;
        mailBusy = true;
        try { await jobs(db); }
        catch (e) { console.error('Mail/maintenance worker:',e.code||e.name); }
        finally { mailBusy = false; }
    }, 15000) : null;
    const pushInterval = worker ? setInterval(runPush, 3000) : null;
    interval?.unref(); pushInterval?.unref();
    const startedAt=Date.now();
    let requests=0, errors=0;
    const runtime=()=>({version:'4.2.0',uptime_seconds:Math.floor((Date.now()-startedAt)/1000),requests,errors,rss_bytes:process.memoryUsage().rss,heap_used_bytes:process.memoryUsage().heapUsed,calls_environment_enabled:callsEnabled(),worker_enabled:worker});
    const server = http.createServer(async (req, res) => {
        requests++;
        try {
            const path = decodeURIComponent(new URL(req.url, 'http://local').pathname), method = req.method;
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('X-Frame-Options', 'DENY');
            if (origin.startsWith('https://')) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
            res.setHeader('Referrer-Policy', 'no-referrer');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
            res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; img-src 'self' data: blob: https://*.giphy.com; media-src 'self' blob:; connect-src 'self' " + (hosted ? new URL(process.env.SUPABASE_URL).origin : '') + "; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
            if (method === 'POST') {
                const actual = req.headers.origin;
                if ((actual && actual !== origin) || req.headers['sec-fetch-site'] === 'cross-site')
                    fail(403, 'Request origin is not allowed.');
            }
            if (method === 'GET' && (path === '/api/season' || path === '/api/winter-weather')) {
                const season = publicSeason(await seasonState(db));
                if (path === '/api/winter-weather') {
                    const snow = {low:'light', normal:'medium', high:'heavy'};
                    return json(res, {intensity: season.effective === 'winter' ? snow[season.intensity] : 'off', expiresAt: Date.now() + 60000});
                }
                const tag = '"season-' + season.v + '-' + (season.effective || 'off') + '-' + season.intensity + '"';
                res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
                res.setHeader('ETag', tag);
                const tags = String(req.headers['if-none-match'] || '').split(',').map(x => x.trim().replace(/^W\//, ''));
                if (tags.includes(tag) || tags.includes('*')) {
                    res.writeHead(304);
                    return res.end();
                }
                return json(res, season);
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
                return await serveMedia(db,storage,req,res,me.id,path);
            }
            if (path.startsWith('/api/')) {
                const action = path.substring(5);
                const ctx = await identity(db, req);
                if (action === 'incomingCall' && method === 'GET') {
                    if (!ctx.me) fail(401, 'Sign in to continue.');
                    const result = await db.transaction(d => incomingCall(d,ctx.me.id));
                    return json(res, { call: result });
                }
                if (action === 'health' && method === 'GET') {
                    await db.query('SELECT 1');
                    return json(res, {ok:true});
                }
                if (action === 'bootstrap' && method === 'GET') {
                    const [configRows,pioneer,myPioneer,registrationEnabled,canCall] = await Promise.all([
                        rows(db, "SELECT key,value FROM config WHERE key IN ('positions','about','maintenance')"),
                        pioneerStatus(db), ctx.me ? ownPioneer(db,ctx.me.id) : null,
                        registrationAllowed() && featureEnabled(db,'registration'), callsEnabled() && featureEnabled(db,'calls')
                    ]);
                    const values=Object.fromEntries(configRows.map(r=>[r.key,r.value]));
                    return json(res, { pioneer, myPioneer, me: ctx.me, gifs: Boolean(process.env.GIPHY_API_KEY), vapid: pushReady() ? process.env.VAPID_PUBLIC_KEY : null, positions: values.positions ?? roles, allPositions: roles, about: values.about ?? {}, hosted: hosted ? { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY } : null, registrationEnabled, callsEnabled: canCall, maintenance: values.maintenance ?? false });
                }
                if (method==='GET' && ['feed','profile'].includes(action)) {
                    if(!ctx.me)fail(401,'Sign in to continue.');
                    if(!['owner','administrator'].includes(ctx.me.role) && await config(db,'maintenance',false))fail(503,'Maintenance.');
                    const b=Object.fromEntries(new URL(req.url,'http://local').searchParams);
                    const value=await db.transaction(d=>social(action,{...ctx,b,d}));
                    return json(res,value);
                }
                if (method !== 'POST')
                    fail(405, 'Use POST.');
                const ip = req.socket.remoteAddress || 'local', type = (req.headers['content-type'] || '').split(';')[0];
                const device = (req.headers['user-agent'] || 'Unknown device').slice(0, 240);
                const publicAction = authActions.includes(action) || action === 'apply';
                if (!publicAction && !ctx.me)
                    fail(401, 'Sign in to continue.');
                if (action === 'staff/season' && ctx.me.role !== 'owner')
                    fail(403, 'Only the platform owner can make this change.');
                if (ctx.me && !['owner', 'administrator'].includes(ctx.me.role) && await config(db, 'maintenance', false) && !['logout','supportRequest','myReports','appeal','report','staff/supportQueue','staff/supportResolve'].includes(action))
                    fail(503, 'VYRA is undergoing maintenance.');
                if (['signin', 'signup', 'resend', 'recover', 'apply', 'exchange', 'reset', 'confirm', 'suspensionAppeal', 'suspensionAppealHistory'].includes(action))
                    await rate(db, ip + action, action === 'apply' ? 8 : 25, 15);
                else if (['supportRequest','appeal'].includes(action))
                    await rate(db, ctx.me.id + action, 5, 60);
                else if (['publish', 'message', 'comment', 'upload', 'report', 'openRoom', 'messageSearch'].includes(action))
                    await rate(db, ctx.me.id + action, 60, 10);
                if (action === 'sendInstant') {
                    await requireFeature(db,'messages');
                    await requireFeature(db,'uploads');
                    await rate(db,ctx.me.id+'message',60,10);
                    await rate(db,ctx.me.id+'upload',60,10);
                    await storage.assertUploadsAvailable(db);
                    const query=new URL(req.url,'http://local').searchParams;
                    return json(res,await sendInstant(db,storage,req,ctx.me.id,query,type,await bytes(req,instantMaxBytes)));
                }
                if (action === 'variant') {
                    await requireFeature(db,'uploads');
                    await storage.assertUploadsAvailable(db);
                    await rate(db,'variant:'+ctx.me.id,300,10);
                    const query=new URL(req.url,'http://local').searchParams;
                    return json(res,await storeVariant(db,storage,ctx.me.id,query.get('id'),Number(query.get('w')),type,await bytes(req,1024*1024),query));
                }
                if (action === 'upload') {
                    await requireFeature(db,'uploads');
                    await storage.assertUploadsAvailable(db);
                    const raw = await bytes(req, 24 * 1024 * 1024);
                    if (raw.length < 24)
                        fail(415, 'Invalid media.');
                    validateMedia(raw, type);
                    const { buf, mime, thumb, trimmed } = await transcode(raw, type, Number(req.headers['x-vyra-start'] || 0), Number(req.headers['x-vyra-end'] || 0));
                    return json(res, { ...await upload(db, storage, ctx.me.id, buf, mime, thumb), trimmed: !!trimmed });
                }
                if (action.startsWith('brand/')) {
                    if (ctx.me.role !== 'owner')
                        fail(403, 'Owner required.');
                    requireStaffAssurance(ctx);
                    const name = choice(action.slice(6), brandNames), buf = await bytes(req, 10 * 1024 * 1024);
                    if (type !== 'image/png' || buf.length < 24)
                        fail(415, 'Choose a PNG image.');
                    validateMedia(buf, type);
                    await db.transaction(async (d) => {
                        await d.query('INSERT INTO brand_assets VALUES($1,$2,$3) ON CONFLICT(name) DO UPDATE SET bytes=excluded.bytes', [name, type, buf]);
                        await d.query('INSERT INTO admin_audit(actor,action,target) VALUES($1,$2,$3)', [ctx.me.id, 'replace artwork', name]);
                    });
                    serveStatic=await buildAssets();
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
                if (action === 'openInstant') {
                    await rate(db,ctx.me.id+'openInstant',180,10);
                    const view=await openInstant(db,storage,req,ctx.me.id,b);
                    res.writeHead(200,{'Content-Type':view.mime,'Content-Length':view.photo.length,
                        'Cache-Control':'private, no-store','Vary':'Cookie','Cross-Origin-Resource-Policy':'same-origin',
                        'X-Vyra-Remaining':String(view.remaining),'X-Vyra-Duration':String(view.duration)});
                    return res.end(view.photo);
                }
                if (action === 'staff/mediaStorage') {
                    if(ctx.me.role !== 'owner') fail(403,'Owner access required.');
                    requireStaffAssurance(ctx);
                    return json(res,{...await mediaUsage(db),mode:storage.mode,limits:storage.limits,providers:await storage.providerStatus(db)});
                }
                if (action === 'staff/turnBudget') {
                    if(ctx.me.role !== 'owner') fail(403,'Owner access required.');
                    requireStaffAssurance(ctx);
                    return json(res,await budget.status());
                }
                if (action === 'callBudgetStatus') {
                    await db.transaction(d => callAccess(d,ctx.me.id,b.room));
                    return json(res,{allowed:callsEnabled() && await featureEnabled(db,'calls') && (await budget.status()).allowed});
                }
                if (action === 'callIce') {
                    await requireFeature(db,'calls');
                    if (!callsEnabled()) fail(503, 'Private calls are temporarily disabled.');
                    await db.transaction(d => callAccess(d, ctx.me.id, b.room));
                    const limits = credentialLimits();
                    await rate(db, 'turn:user:' + ctx.me.id, limits.user, 1440);
                    await rate(db, 'turn:global', limits.global, 1440);
                    return json(res, await budget.issue(ctx.me.id));
                }
                if (action === 'signal' && b.type === 'ring') {
                    await requireFeature(db,'calls');
                    await rate(db, 'call:ring:' + ctx.me.id, 10, 10);
                    await db.transaction(d => callAccess(d,ctx.me.id,b.room));
                    await budget.requireAllowed();
                }
                const after = [];
                const val = await db.transaction(async (d) => {
                    const c = { ...ctx, d, b, res, ip, device, after };
                    if (publicAction)
                        return action === 'apply' ? apply(d, b) : auth(action, c);
                    if (action.startsWith('staff/')) {
                        // Serialize staff operations with role changes; re-read identity under lock.
                        await d.query("SELECT uid FROM user_roles WHERE role='owner' FOR UPDATE");
                        const current = await identity(d, req);
                        if (!current.me) fail(401, 'Sign in to continue.');
                        requireStaffAssurance(current);
                        return staff(action.slice(6), { ...c, ...current, runtime:runtime() });
                    }
                    if(action==='pioneerVisibility') return pioneerVisibility(d,ctx.me.id,b.visible);
                    for (const fn of [safety, social, chat, community, exclusive, discovery, creator, extras]) {
                        const value = await fn(action, c);
                        if (value !== undefined)
                            return value;
                    }
                    fail(404, 'Unknown action.');
                });
                json(res, val);
                for (const fn of after)
                    fn();
                if (['staff/suspend','staff/temporarySuspend'].includes(action) && val.ok && (action==='staff/temporarySuspend' || b.state)) {
                    for (const stream of streams.get(b.target)||[]) stream.end();
                }
                if (['staff/verify','staff/role'].includes(action) && val.changed) {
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
            if (serveStatic(req,res,path)) return;
            fail(404,'File unavailable.');
        }
        catch (e) {
            if (res.headersSent) {
                res.end();
                return;
            }
            const code = e.status || (e.code === 'ENOENT' ? 404 : e.code === '23505' ? 409 : ['22P02', '23503', '23514', '22001'].includes(e.code) ? 400 : 500);
            if (code === 500) { errors++;
                console.error('Request failed:', e.code || e.name || 'Error'); }
            json(res, { error: e.status ? e.message : code === 409 ? 'This account, application or item already exists.' : code === 400 ? 'Check your input.' : code === 404 ? 'File unavailable.' : 'Unable to complete this request.' }, code);
        }
    });
    return { server, db, close: async () => {
            clearInterval(photoInterval); clearInterval(interval); clearInterval(pushInterval); clearInterval(budgetInterval);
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
    app.server.listen(Number(process.env.PORT || 4173), process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'), () => console.log('VYRA running at ' + origin));
    for (const sig of ['SIGINT', 'SIGTERM'])
        process.on(sig, async () => {
            await app.close();
            process.exit();
        });
}
