import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveSeason} from '../src/season.mjs';
import {createApp} from '../src/server.mjs';
import {uuid, digest, one} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {socketPath, localFetch} from './transport.mjs';

test('Belgrade calendar boundaries, leap year, DST and overrides', () => {
    for (const [instant, expected] of [
        ['2026-11-30T22:59:59Z','autumn'], ['2026-11-30T23:00:00Z','winter'],
        ['2027-02-28T22:59:59Z','winter'], ['2027-02-28T23:00:00Z','spring'],
        ['2028-02-29T22:59:59Z','winter'], ['2028-02-29T23:00:00Z','spring'],
        ['2027-05-31T21:59:59Z','spring'], ['2027-05-31T22:00:00Z','summer'],
        ['2027-08-31T21:59:59Z','summer'], ['2027-08-31T22:00:00Z','autumn'],
        ['2026-03-29T00:59:59Z','spring'], ['2026-03-29T01:00:00Z','spring'],
        ['2026-10-25T00:59:59Z','autumn'], ['2026-10-25T01:00:00Z','autumn']
    ]) assert.equal(resolveSeason(new Date(instant)).effective, expected, instant);
    for (const mode of ['winter','spring','summer','autumn','off']) {
        const result = resolveSeason(new Date('2026-12-01T12:00Z'), {mode,intensity:'high'});
        assert.equal(result.effective, mode === 'off' ? null : mode);
        assert.equal(result.date, '2026-12-01');
    }
});

test('HTTP permissions, atomic audit, public cache, legacy alias and Control Center HTML', async t => {
    const app = await createApp({dir:'memory://',worker:false});
    t.after(() => app.close());
    await new Promise(resolve => app.server.listen(socketPath, resolve));
    const get = (path, headers = {}) => localFetch('http://localhost/api/' + path, {headers});
    const post = (path, cookie, body) => localFetch('http://localhost/api/' + path, {
        method:'POST', headers:{Cookie:cookie, 'Content-Type':'application/json'},
        body:typeof body === 'string' ? body : JSON.stringify(body)
    });
    async function user(role) {
        const id = uuid(), token = uuid(), username = 'season_' + role;
        await app.db.query("INSERT INTO profiles(id,username,name,teen,private,kind) VALUES($1,$2,$2,false,false,'creator')", [id,username]);
        if (role !== 'user') await app.db.query('INSERT INTO user_roles(uid,role) VALUES($1,$2)', [id,role]);
        await app.db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')", [digest(token),id]);
        return cookieName + '=' + token;
    }
    const roles = ['owner','administrator','moderator','support','development','head_development','deputy_development',
        'senior_developer','junior_developer','qa_tester','verified_creator','user'];
    const cookies = {};
    for (const role of roles) cookies[role] = await user(role);
    const next = {mode:'winter',intensity:'high'}, defaults = {mode:'auto', intensity:'normal'};
    const save = (body, cookie = cookies.owner) => post('staff/season', cookie, body);
    const changes = async () => (await app.db.query("SELECT target,details FROM admin_audit WHERE action='season' ORDER BY id")).rows;
    assert.equal((await save(next,'')).status,401);
    for (const role of roles.slice(1)) assert.equal((await save(next,cookies[role])).status,403,role);
    assert.equal((await save('{',cookies.moderator)).status,403);
    for (const invalid of [{}, {...next,mode:'automatic'}, {...next,intensity:'extreme'}, {...next,extra:true}])
        assert.equal((await save(invalid)).status,400);
    assert.equal((await save(defaults)).status,200);
    assert.deepEqual(await changes(), []);
    assert.equal(await one(app.db,"SELECT value FROM config WHERE key='season'"),undefined);
    const both = await Promise.all([save(next),save(next)]);
    assert.deepEqual(both.map(r=>r.status),[200,200]);
    assert.deepEqual(await changes(),[{target:'winter/high',details:{previous:defaults,next}}]);
    const pub = await get('season');
    assert.equal(pub.status,200);
    assert.deepEqual(await pub.json(),{effective:'winter',intensity:'high',v:1});
    assert.equal(pub.headers.get('set-cookie'),null);
    assert.equal(pub.headers.get('cache-control'),'public, max-age=60, stale-while-revalidate=300');
    const tag = pub.headers.get('etag');
    assert.ok(tag);
    assert.equal((await get('season',{'If-None-Match':'W/' + tag})).status,304);
    for (const [level, label] of [['high','heavy'],['normal','medium'],['low','light']]) {
        assert.equal((await save({mode:'winter',intensity:level})).status,200);
        const legacy = await (await get('winter-weather')).json();
        assert.equal(legacy.intensity,label);
        assert.ok(legacy.expiresAt > Date.now());
    }
    await save({mode:'off',intensity:'low'});
    assert.equal((await get('season',{'If-None-Match':tag})).status,200);
    assert.equal((await (await get('winter-weather')).json()).intensity,'off');
    const stub = {addEventListener() {}};
    for (const [key,value] of Object.entries({
        document:{...stub,documentElement:{dataset:{}},querySelector:()=>stub},window:stub,localStorage:{getItem:()=>null},
        requestAnimationFrame:()=>0,HTMLElement:class {},customElements:{define() {}}
    })) {
        const before = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, {value, configurable:true});
        t.after(() => {
            if (before) Object.defineProperty(globalThis, key, before);
            else delete globalThis[key];
        });
    }
    const {state} = await import('../public/ui/common.js');
    const {staff} = await import('../public/ui/settings.js');
    state.allPositions = [];
    for (const role of ['administrator','moderator','owner']) {
        const dashboard = await (await post('staff/dashboard',cookies[role],{})).json();
        assert.equal(Object.hasOwn(dashboard,'season'),role === 'owner');
        if (role === 'owner') assert.equal(dashboard.season.lastChange.actor,'season_owner');
        state.me = {role};
        t.mock.method(globalThis,'fetch',(url, init) => post(url.slice(5),cookies[role],init.body));
        const html = await staff();
        assert.equal(html.includes('<vyra-season-control'),role === 'owner',role);
        t.mock.restoreAll();
    }
});

test('particle depth budgets, bounded sampling, static motion, economy density and teardown', async t => {
    const children = new Set();
    function node() {
        return {style:{setProperty(){}}, items:[], setAttribute(){},
            append(item){this.items.push(item);}, remove(){children.delete(this);}};
    }
    const motion = Object.assign(new EventTarget(), {matches:false});
    const mobile = Object.assign(new EventTarget(), {matches:true});
    const connection = Object.assign(new EventTarget(), {saveData:false});
    const battery = Object.assign(new EventTarget(), {level:1});
    const document = Object.assign(new EventTarget(), {
        documentElement:{dataset:{}}, head:{append:x=>children.add(x)}, body:{prepend:x=>children.add(x)},
        createElement:node, querySelector:()=>null
    });
    let nextFrame, observed, viewer = false;
    document.querySelector = selector => selector.startsWith('dialog[') && viewer;
    const globals = {document,window:Object.assign(new EventTarget(),{innerWidth:390,innerHeight:844}),navigator:{connection,getBattery:async()=>battery},
        matchMedia:query=>query.includes('width') ? mobile : motion,
        requestAnimationFrame:fn=>{nextFrame=fn;return 1;}, cancelAnimationFrame:()=>{nextFrame=null;},
        MutationObserver:class {constructor(fn){observed=fn;} observe(){} disconnect(){}}
    };
    for (const [key,value] of Object.entries(globals)) {
        const prior = Object.getOwnPropertyDescriptor(globalThis,key);
        Object.defineProperty(globalThis,key,{value,configurable:true});
        t.after(()=>{if (prior) Object.defineProperty(globalThis,key,prior); else delete globalThis[key];});
    }
    const pack = await import('../public/ui/season-pack.js');
    const layer = () => [...children].find(el=>el.className === 'season-particles');
    for (const [intensity,count] of [['low',22],['normal',25],['high',30]]) {
        pack.show({effective:'winter',intensity});
        assert.equal(layer().items.length,count);
        assert.ok(layer().inert);
    }
    await Promise.resolve();
    window.innerWidth=1440; window.innerHeight=900;
    mobile.matches=false; mobile.dispatchEvent(new Event('change'));
    assert.equal(layer().items.length,78);
    for (const [obj,prop,value,event] of [[battery,'level',.1,'levelchange'],[connection,'saveData',true,'change']]) {
        const old=obj[prop]; obj[prop]=value; obj.dispatchEvent(new Event(event));
        assert.equal(layer().items.length,51);
        obj[prop]=old; obj.dispatchEvent(new Event(event));
        assert.equal(layer().items.length,78);
    }
    // A throttled 30 Hz display retains full density and the sampler stops.
    for(let time=0;time<2000 && nextFrame;time+=33) {
        const step=nextFrame; nextFrame=null; step(time);
    }
    assert.equal(nextFrame,null);
    assert.equal(layer().items.length,78);
    pack.stop();
    pack.show({effective:'winter',intensity:'high'});
    for(let time=0;time<2000 && nextFrame;time+=65) {
        const step=nextFrame; nextFrame=null; step(time);
    }
    assert.equal(nextFrame,null);
    assert.equal(layer().items.length,51);
    motion.matches=true; motion.dispatchEvent(new Event('change')); assert.ok(layer().hidden); motion.matches=false;
    viewer=true; observed(); await Promise.resolve(); assert.ok(layer().hidden);
    viewer=false; document.documentElement.dataset.motion='reduce'; observed(); await Promise.resolve(); assert.ok(layer().hidden);
    document.documentElement.dataset.motion='system'; document.documentElement.dataset.snow='off'; observed(); await Promise.resolve(); assert.ok(layer().hidden);
    document.documentElement.dataset.snow='on'; observed(); await Promise.resolve(); assert.ok(!layer().hidden);
    document.hidden=true; document.dispatchEvent(new Event('visibilitychange')); assert.ok(layer().hidden);
    document.hidden=false; document.dispatchEvent(new Event('visibilitychange')); assert.ok(!layer().hidden);
    pack.stop(); assert.equal(children.size,0); assert.equal(nextFrame,null);
});
