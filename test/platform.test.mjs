import { socketPath, localFetch as fetch } from './transport.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.mjs';
import { one, uuid } from '../src/core.mjs';
import { jobs } from '../src/staff.mjs';
import { pushJobs } from '../src/integrations.mjs';
import { createECDH, randomBytes, hkdfSync, createDecipheriv } from 'node:crypto';
test('VYRA multi-account HTTP and database acceptance', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'vyra-test-'));
    let issued = 0, providerError = false;
    const turnFetch = async (url, init) => {
        issued++;
        assert.equal(url, 'https://rtc.live.cloudflare.com/v1/turn/keys/' + 'a'.repeat(32) + '/credentials/generate-ice-servers');
        assert.equal(init.headers.Authorization, 'Bearer mock-server-secret');
        assert.equal(JSON.parse(init.body).ttl, 1800);
        return providerError ? new Response('', { status: 502 }) : Response.json({ iceServers: [
            { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
            { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'temporary-user', credential: 'temporary-credential' }
        ] }, { status: 201 });
    };
    const analyticsFetch=async()=>Response.json({data:{viewer:{accounts:[{callsTurnUsageAdaptiveGroups:[]}]}}});
    let app = await createApp({ dir, worker: false, turnFetch, analyticsFetch });
    await new Promise(r => app.server.listen(socketPath, r));
    let base = 'http://localhost';
    t.after(() => app.close());
    const api = async (act, b, cookie = '', status = 200) => {
        const r = await fetch(base + '/api/' + act, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(b) });
        const data = await r.json();
        assert.equal(r.status, status, act + ' ' + JSON.stringify(data));
        return { data, cookie: r.headers.get('set-cookie')?.split(';')[0] };
    };
    const pass = 'a-real-test-passphrase';
    const user = async (name, age = '18+') => {
        const email = name + '@example.test';
        await api('signup', { username: name, email, password: pass, age });
        const row = await one(app.db, 'SELECT html FROM delivery WHERE recipient=$1', [email]);
        const raw = row.html.match(/#confirm=([^"]+)/)[1];
        await api('signin', { email, password: pass }, '', 403);
        await api('confirm', { token: raw });
        const { cookie, data: login } = await api('signin', { email, password: pass });
        const { data } = await api('profile', {}, cookie);
        assert.equal(login.me.id,data.account.id);
        assert.ok(!('hash' in login.me));
        return { id: data.account.id, cookie, email, name };
    };
    const users = [];
    for (const x of ['owner_test', 'creator_test', 'reader_test', 'admin_test', 'mod_test'])
        users.push(await user(x, x === 'reader_test' ? '13-17' : '18+'));
    const [owner, a, b, admin, mod] = users;
    await app.db.query("INSERT INTO user_roles VALUES($1,'owner'),($2,'administrator'),($3,'moderator')", [owner.id, admin.id, mod.id]);
    await t.test('owner grant is atomic, role restricted, idempotent and separate from profile edits', async () => {
        for (const u of [a, b])
            assert.equal((await api('profile', {}, u.cookie)).data.account.verified, false);
        for (const u of [a, admin, mod])
            await api('staff/verify', { target: a.id, state: true }, u.cookie, 403);
        await api('staff/verify', { target: a.id, state: true }, '', 401);
        await api('edit', { verified: true }, a.cookie, 400);
        assert.equal((await api('staff/verify', { target: a.id, state: true, reason: 'Reviewed personally' }, owner.cookie)).data.changed, true);
        assert.equal((await api('staff/verify', { target: a.id, state: true }, owner.cookie)).data.changed, false);
        assert.equal((await one(app.db, 'SELECT count(*) qty FROM verification_audit')).qty, 1);
        assert.equal((await api('profile', {}, a.cookie)).data.account.verified, true);
        assert.equal((await api('profile', { target: a.id }, b.cookie)).data.account.verified, false);
        await api('staff/dashboard', {}, a.cookie, 403);
        await api('edit', { username: 'renamed_creator' }, a.cookie);
        const second = await api('signin', { email: a.email, password: pass });
        assert.equal((await api('profile', {}, second.cookie)).data.account.verified, true);
        await app.db.exec('CREATE ROLE policy_test');
        await app.db.transaction(async (d) => {
            await d.exec('SET LOCAL ROLE policy_test');
            await assert.rejects(d.exec('SELECT * FROM verification_audit'), /permission denied/);
        });
        await app.db.transaction(async (d) => {
            await d.exec('SET LOCAL ROLE policy_test');
            await assert.rejects(d.exec('UPDATE account_verifications SET verified=false'), /permission denied/);
        });
    });
    let post, media;
    await t.test('private upload, publishing, follow requests, protected bytes, comment and bookmark persistence', async () => {
        const bytes = await readFile(new URL('../public/brand/icon-192.png', import.meta.url));
        const r = await fetch(base + '/api/upload', { method: 'POST', headers: { Cookie: a.cookie, 'Content-Type': 'image/png' }, body: bytes });
        assert.equal(r.status, 200);
        media = (await r.json()).id;
        post = (await api('publish', { kind: 'post', media: [media], caption: 'First light #vyra' }, a.cookie)).data.id;
        await api('item', { post }, b.cookie, 404);
        assert.equal((await fetch(base + '/media/' + media, { headers: { Cookie: b.cookie } })).status, 404);
        await api('follow', { target: a.id, state: true }, b.cookie);
        await api('relation', { target: b.id, kind: 'accept' }, a.cookie);
        const p = (await api('item', { post }, b.cookie)).data;
        assert.equal(p.account.verified, true);
        assert.equal((await fetch(base + '/media/' + media, { headers: { Cookie: b.cookie } })).status, 200);
        await api('reaction', { post, kind: 'like' }, b.cookie);
        await api('reaction', { post, kind: 'save', collection: 'Ideas' }, b.cookie);
        assert.equal((await api('feed', { mode: 'saved', q: 'Ideas' }, b.cookie)).data.length, 1);
        const comment = (await api('comment', { post, body: 'Good morning' }, b.cookie)).data.id;
        await api('comment', { post, parent: comment, body: 'Hello' }, a.cookie);
        assert.equal((await api('comments', { post }, b.cookie)).data.length, 2);
        assert.equal((await api('feed', { mode: 'following' }, b.cookie)).data[0].likes, 1);
        await api('postEdit', { post, caption: 'Unauthorized' }, b.cookie, 403);
    });
    await t.test('follow request resolution persists, stale history repaired, re-request is actionable', async () => {
        const incoming = async () => (await api('notices',{},a.cookie)).data.filter(n=>n.account?.id===admin.id);
        await api('follow',{target:a.id,state:true},admin.cookie);
        assert.equal((await incoming()).filter(n=>n.kind==='follow_request').length,1);
        await api('relation',{target:admin.id,kind:'accept'},a.cookie);
        await api('relation',{target:admin.id,kind:'accept'},a.cookie);
        assert.equal((await incoming()).filter(n=>n.kind==='follow_request').length,0);
        assert.ok((await incoming()).some(n=>n.kind==='follow_request_accepted' && n.seen));
        assert.equal((await api('people',{group:'requests'},a.cookie)).data.filter(n=>n.account.id===admin.id).length,0);
        assert.equal((await api('notices',{},admin.cookie)).data.filter(n=>n.kind==='accepted' && n.account?.id===a.id).length,1);
        // An old notice from before this release cannot become a pending request again.
        await app.db.query("INSERT INTO notices(recipient,actor,kind) VALUES($1,$2,'follow_request')",[a.id,admin.id]);
        assert.equal((await incoming()).filter(n=>n.kind==='follow_request').length,0);
        await app.db.exec(await readFile(new URL('../migrations/008_follow_request_activity.sql',import.meta.url),'utf8'));
        assert.equal((await one(app.db,"SELECT count(*) qty FROM notices WHERE recipient=$1 AND actor=$2 AND kind='follow_request'",[a.id,admin.id])).qty,0);
        await api('follow',{target:a.id,state:false},admin.cookie);
        await api('follow',{target:a.id,state:true},admin.cookie);
        assert.equal((await incoming()).filter(n=>n.kind==='follow_request').length,1);
        await api('relation',{target:admin.id,kind:'remove'},a.cookie);
        assert.equal((await incoming()).filter(n=>n.kind==='follow_request').length,0);
        await api('follow',{target:a.id,state:true},admin.cookie);
        await api('follow',{target:a.id,state:false},admin.cookie);
        assert.equal((await incoming()).filter(n=>n.kind==='follow_request').length,0);
    });
    await t.test('stories expire and highlights preserve authorized access', async () => {
        const s = (await api('publish', { kind: 'story', caption: 'Choose a color', prompt: 'Color?', options: ['Blue', 'Pink'] }, a.cookie)).data.id;
        await api('reaction', { post: s, kind: 'view' }, b.cookie);
        await api('answer', { post: s, answer: 'Blue' }, b.cookie);
        assert.equal((await api('viewers', { post: s }, a.cookie)).data[0].answer, 'Blue');
        await app.db.query("UPDATE posts SET published=now()-interval '25 hours' WHERE id=$1", [s]);
        assert.equal((await api('feed', { mode: 'stories' }, b.cookie)).data.length, 0);
        await api('item', { post: s }, b.cookie, 404);
        await api('reaction', { post: s, kind: 'highlight' }, a.cookie);
        assert.equal((await api('feed', { mode: 'highlights', target: a.id }, b.cookie)).data.length, 1);
    });
    await t.test('realtime conversation membership, teen contact and block enforcement', async () => {
        await api('openRoom', { members: [b.id] }, admin.cookie, 403);
        await api('follow', { target: b.id, state: true }, a.cookie);
        await api('relation', { target: a.id, kind: 'accept' }, b.cookie);
        const room = (await api('openRoom', { members: [b.id] }, a.cookie)).data.id;
        const stream = await fetch(base + '/api/events', { headers: { Cookie: b.cookie } });
        const reader = stream.body.getReader();
        await reader.read();
        await api('message', { room, body: 'Private message' }, a.cookie);
        let received = '';
        while (!received.includes('event: chat') || !received.includes('event: activity')) {
            const event = await Promise.race([reader.read(), new Promise((_, reject) => {
                    const timer = setTimeout(() => reject(Error('Missing realtime chat or activity event')), 3000);
                    timer.unref();
                })]);
            assert.equal(event.done, false);
            received += new TextDecoder().decode(event.value);
        }
        await reader.cancel();
        assert.equal((await api('messages', { room }, b.cookie)).data.messages[0].body, 'Private message');
        await api('messages', { room }, admin.cookie, 403);
        await api('relation', { kind: 'block', target: a.id, state: true }, b.cookie);
        await api('messages', { room }, a.cookie, 403);
        await api('profile', { target: a.id }, b.cookie, 404);
        assert.equal((await fetch(base + '/media/' + media, { headers: { Cookie: b.cookie } })).status, 404);
    });
    await t.test('group membership, mediated requests, privacy-protective profile QR and independent staff roles', async (tt) => {
        await api('settings', { messages: 'anyone' }, admin.cookie);
        await api('settings', { messages: 'anyone' }, mod.cookie);
        const room = (await api('openRoom', { members: [admin.id, mod.id], title: 'QA team' }, owner.cookie)).data.id;
        await api('message', { room, body: 'Group update' }, owner.cookie);
        assert.equal((await api('messages', { room }, admin.cookie)).data.people.length, 3);
        await api('groupMember', { room, target: mod.id, remove: true }, admin.cookie, 403);
        await api('groupMember', { room, target: mod.id, remove: true }, owner.cookie);
        await api('messages', { room }, mod.cookie, 403);
        await api('settings', { messages: 'requests' }, mod.cookie);
        const pending = (await api('openRoom', { members: [mod.id] }, admin.cookie)).data.id;
        await api('message', { room: pending, body: 'Hello' }, admin.cookie, 403);
        await tt.test('Cloudflare TURN credentials are scoped to accepted private conversations', async (turnTest) => {
            const env = { CLOUDFLARE_ACCOUNT_ID:'b'.repeat(32), CLOUDFLARE_ANALYTICS_API_TOKEN:'mock-analytics', TURN_BILLING_DAY:'27', CLOUDFLARE_TURN_KEY_ID: 'a'.repeat(32), CLOUDFLARE_TURN_API_TOKEN: 'mock-server-secret', TURN_USER_DAILY_LIMIT: '2', TURN_GLOBAL_DAILY_LIMIT: '3', VYRA_CALLS_ENABLED: 'true' };
            const prev = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
            Object.assign(process.env, env);
            try {
                await api('callIce', { room: pending }, '', 401);
                await api('callIce', { room: pending }, owner.cookie, 403);
                await api('callIce', { room: pending }, admin.cookie, 403);
                await api('callIce', { room }, owner.cookie, 403);
                assert.equal(issued, 0);
                const boot = await (await fetch(base + '/api/bootstrap', { headers: { Cookie: admin.cookie } })).text();
                assert.ok(!boot.includes('mock-server-secret') && !boot.includes('temporary-credential'));
                await api('roomRequest', { room: pending, accept: true }, mod.cookie);
                await api('staff/turnBudget', {}, admin.cookie, 403);
                assert.equal((await api('staff/turnBudget', {}, owner.cookie)).data.status, 'ok');
                assert.equal((await api('callBudgetStatus', { room: pending }, admin.cookie)).data.allowed, true);
                await api('callBudgetStatus', { room: pending }, owner.cookie, 403);
                await turnTest.test('incoming call recovery, notification, mute, expiry and authorization', async () => {
                    const getCall = async (cookie, status = 200) => {
                        const response = await fetch(base + '/api/incomingCall', { headers: { Cookie: cookie } });
                        assert.equal(response.status, status);
                        return (await response.json()).call;
                    };
                    await getCall('', 401);
                    await api('signal', { room: pending, type: 'ring', data: { video: true } }, admin.cookie);
                    const incoming = await getCall(mod.cookie);
                    assert.equal(incoming.room, pending);
                    assert.equal(incoming.data.video, true);
                    assert.equal(incoming.notify, true);
                    assert.equal(await getCall(owner.cookie), null);
                    assert.equal(await getCall(admin.cookie), null);
                    assert.equal((await one(app.db, "SELECT count(*) qty FROM notices WHERE kind='call_ring' AND recipient=$1 AND ref=$2", [mod.id,pending])).qty, 1);
                    const vapid = createECDH('prime256v1'); vapid.generateKeys();
                    const vars = { VAPID_PUBLIC_KEY: vapid.getPublicKey().toString('base64url'), VAPID_PRIVATE_KEY: vapid.getPrivateKey().toString('base64url'), VAPID_SUBJECT: 'mailto:qa@example.test' };
                    const old = Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));
                    const oldFetch = globalThis.fetch;
                    const endpoint = 'https://fcm.googleapis.com/fcm/send/vyra-test';
                    const receiver=createECDH('prime256v1'); const receiverPublic=receiver.generateKeys(); const authSecret=randomBytes(16);
                    const keys={p256dh:receiverPublic.toString('base64url'),auth:authSecret.toString('base64url')};
                    function decrypt(body) {
                        const salt=body.subarray(0,16), serverPublic=body.subarray(21,21+body[20]), encrypted=body.subarray(21+body[20]);
                        const hk=(ikm,salt,info,len)=>Buffer.from(hkdfSync('sha256',ikm,salt,info,len));
                        const ikm=hk(receiver.computeSecret(serverPublic),authSecret,Buffer.concat([Buffer.from('WebPush: info\0'),receiverPublic,serverPublic]),32);
                        const decipher=createDecipheriv('aes-128-gcm',hk(ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),hk(ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12));
                        decipher.setAuthTag(encrypted.subarray(-16));const plaintext=Buffer.concat([decipher.update(encrypted.subarray(0,-16)),decipher.final()]);assert.equal(plaintext.at(-1),2);return JSON.parse(plaintext.subarray(0,-1));
                    }
                    try {
                        Object.assign(process.env, vars);
                        await app.db.query('INSERT INTO push_subscriptions(actor,endpoint,subscription,last_notice) VALUES($1,$2,$3,0)', [mod.id,endpoint, { endpoint, keys }]);
                        let deliveries = 0;
                        const types=[];
                        globalThis.fetch = async (url,init) => { assert.equal(String(url),endpoint); assert.equal(init.headers['Content-Encoding'],'aes128gcm'); const msg=decrypt(init.body);types.push(msg.type); if(msg.type==='call') {assert.equal(init.headers.Urgency,'high');assert.ok(Number(init.headers.TTL)<=45);} deliveries++; return new Response(null,{status:201}); };
                        await pushJobs(app.db);
                        assert.equal(deliveries,1);assert.deepEqual(types,['call']);
                        await api('testPush',{endpoint},owner.cookie,409);
                        const result=await api('testPush',{endpoint},mod.cookie);assert.equal(result.data.providerStatus,201);assert.equal(result.data.ok,true);
                        await app.db.query("INSERT INTO notices(recipient,actor,kind,ref) VALUES($1,$2,'message',$3)",[mod.id,admin.id,pending]);
                        await pushJobs(app.db); assert.deepEqual(types,['call','test','activity']);
                    } finally {
                        globalThis.fetch=oldFetch;
                        for (const [k,v] of Object.entries(old)) { if(v===undefined) delete process.env[k]; else process.env[k]=v; }
                        await app.db.query('DELETE FROM push_subscriptions WHERE endpoint=$1',[endpoint]);
                    }
                    await api('signal', { room: pending, type: 'accept' }, admin.cookie, 409);
                    await api('signal', { room: pending, type: 'accept' }, mod.cookie);
                    assert.equal(await getCall(mod.cookie), null);
                    await api('signal', { room: pending, type: 'accept' }, mod.cookie, 409);
                    await api('roomEdit', { room: pending, muted: true }, mod.cookie);
                    await api('signal', { room: pending, type: 'ring' }, admin.cookie);
                    assert.equal((await getCall(mod.cookie)).notify, false);
                    await api('signal', { room: pending, type: 'hangup' }, admin.cookie);
                    assert.equal(await getCall(mod.cookie), null);
                    await api('roomEdit', { room: pending, muted: false }, mod.cookie);
                    await api('signal', { room: pending, type: 'ring' }, admin.cookie);
                    await app.db.query("UPDATE incoming_calls SET expires=now()-interval '1 second' WHERE room=$1", [pending]);
                    assert.equal(await getCall(mod.cookie), null);
                    await api('signal', { room: pending, type: 'accept' }, mod.cookie, 409);
                });
                const good = (await api('callIce', { room: pending }, admin.cookie)).data;
                assert.equal(good.maxSeconds, 1500);
                assert.deepEqual(good.iceServers[0].urls, ['stun:stun.cloudflare.com:3478']);
                assert.equal(good.iceServers[1].credential, 'temporary-credential');
                assert.ok(!JSON.stringify(good).includes('mock-server-secret'));
                providerError = true;
                await api('callIce', { room: pending }, admin.cookie, 503);
                providerError = false;
                await api('callIce', { room: pending }, admin.cookie, 429);
                await api('callIce', { room: pending }, mod.cookie);
                await api('callIce', { room: pending }, mod.cookie, 429);
                assert.equal(issued, 3);
                process.env.VYRA_CALLS_ENABLED = 'false';
                await api('callIce', { room: pending }, mod.cookie, 503);
                await api('signal', { room: pending, type: 'ring' }, mod.cookie, 503);
            } finally {
                for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
                providerError = false;
            }
        });
        await api('message', { room: pending, body: 'Hello' }, admin.cookie);
        assert.equal((await api('messages', { room: pending }, mod.cookie)).data.messages[0].body, 'Hello');
        const qr = await fetch(base + '/qr/' + owner.id, { headers: { Cookie: owner.cookie } });
        assert.equal(qr.status, 200);
        assert.match(await qr.text(), /<svg/);
        await api('staff/feature', { key: 'stories', state: false }, admin.cookie, 403);
        await api('staff/feature', { key: 'stories', state: false }, owner.cookie);
        await api('publish', { kind: 'story', caption: 'Paused' }, owner.cookie, 503);
        await api('staff/feature', { key: 'stories', state: true }, owner.cookie);
    });
    await t.test('reel media, replay-safe publication and protected HTTP byte ranges', async () => {
        const clip = await readFile(new URL('./clip.mp4', import.meta.url));
        const u = await fetch(base + '/api/upload', { method: 'POST', headers: { Cookie: owner.cookie, 'Content-Type': 'video/mp4' }, body: clip });
        assert.equal(u.status, 200);
        const m = await u.json();
        const body = { kind: 'reel', caption: 'Video acceptance', media: [m.id], requestId: uuid() };
        const first = await api('publish', body, owner.cookie);
        assert.equal((await api('publish', body, owner.cookie)).data.id, first.data.id);
        const partial = await fetch(base + '/media/' + m.id, { headers: { Cookie: owner.cookie, Range: 'bytes=0-31' } });
        assert.equal(partial.status, 206);
        assert.equal((await partial.arrayBuffer()).byteLength, 32);
        if (process.env.FFMPEG_PATH) {
            const thumb = await fetch(base + '/thumb/' + m.id, { headers: { Cookie: owner.cookie } });
            assert.equal(thumb.status, 200);
            assert.equal(thumb.headers.get('Content-Type'), 'image/jpeg');
        }
    });
    await t.test('recruitment is persisted, private, deduplicated and recoverable on provider failure', async () => {
        process.env.RECRUITMENT_EMAIL = 'recruitment@example.test';
        const fields = { name: 'QA applicant', position: 'QA Tester', email: 'applicant@example.test', experience: 'Testing', technologies: 'Browser', availability: 'Weekends', motivation: 'Quality', consent: true };
        const r = await api('apply', fields);
        assert.ok(r.data.id);
        await api('apply', fields, '', 409);
        const d = (await api('staff/dashboard', {}, owner.cookie)).data;
        assert.equal(d.applications[0].delivery, 'queued');
        assert.equal((await api('staff/dashboard', {}, mod.cookie)).data.applications.length, 0);
        await api('staff/application', { target: r.data.id, status: 'Interview' }, admin.cookie);
        process.env.RESEND_API_KEY = 'test-only';
        process.env.EMAIL_FROM = 'no-reply@example.test';
        await jobs(app.db, async () => new Response('{}', { status: 503 }));
        assert.equal((await one(app.db, 'SELECT status FROM delivery WHERE application=$1', [r.data.id])).status, 'retry');
        await app.db.query("UPDATE delivery SET next_try=now() WHERE application=$1", [r.data.id]);
        await jobs(app.db, async () => new Response(JSON.stringify({ id: 'test-provider-id' }), { status: 200 }));
        assert.equal((await one(app.db, 'SELECT status FROM delivery WHERE application=$1', [r.data.id])).status, 'provider_accepted');
        const { createHmac, randomBytes } = await import('node:crypto');
        const secret = randomBytes(32);
        process.env.RESEND_WEBHOOK_SECRET = 'whsec_' + secret.toString('base64');
        const stamp = String(Math.floor(Date.now() / 1000)), event = JSON.stringify({ type: 'email.delivered', data: { email_id: 'test-provider-id' } }), sig = createHmac('sha256', secret).update('test-event.' + stamp + '.' + event).digest('base64');
        const hook = await fetch(base + '/api/delivery-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'svix-id': 'test-event', 'svix-timestamp': stamp, 'svix-signature': 'v1,' + sig }, body: event });
        assert.equal(hook.status, 200);
        assert.equal((await one(app.db, 'SELECT status FROM delivery WHERE application=$1', [r.data.id])).status, 'delivered');
        delete process.env.RESEND_WEBHOOK_SECRET;
        delete process.env.RESEND_API_KEY;
        delete process.env.EMAIL_FROM;
        delete process.env.RECRUITMENT_EMAIL;
    });
    await t.test('revocation, recovery, session invalidation and account deletion', async () => {
        await api('staff/verify', { target: a.id, state: false }, owner.cookie);
        assert.equal((await api('profile', {}, a.cookie)).data.account.verified, false);
        assert.equal((await one(app.db, 'SELECT count(*) n FROM verification_audit')).n, 2);
        await api('recover', { email: a.email });
        const r = await one(app.db, "SELECT html FROM delivery WHERE recipient=$1 AND subject LIKE '%Reset%'", [a.email]);
        await api('reset', { token: r.html.match(/#reset=([^"]+)/)[1], password: 'new-password-after-reset' });
        await api('profile', {}, a.cookie, 401);
        await api('signin', { email: a.email, password: pass }, '', 401);
        const u = await api('signin', { email: a.email, password: 'new-password-after-reset' });
        await api('accountState', { kind: 'delete', confirm: 'renamed_creator' }, u.cookie);
        assert.equal(await one(app.db, 'SELECT FROM account_verifications WHERE uid=$1', [a.id]), undefined);
    });
    await t.test('database survives server restart', async () => {
        await app.close();
        app = await createApp({ dir, worker: false });
        await new Promise(r => app.server.listen(socketPath, r));
        base = 'http://localhost';
        assert.equal((await api('staff/dashboard', {}, owner.cookie)).data.applications[0].status, 'Interview');
    });
});
