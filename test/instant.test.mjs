import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../src/server.mjs';
import {one,uuid,digest} from '../src/core.mjs';
import {cookieName} from '../src/auth.mjs';
import {createMediaStorage,usage,accountMediaUsage} from '../src/storage.mjs';
import {sweepInstants} from '../src/instant.mjs';
import {listenLocal,localFetch} from './transport.mjs';

const image=await readFile(new URL('../public/brand/icon-192.png',import.meta.url));
async function setup(t,storageEnv={},storageFetch,persistent=false) {
    const dir=persistent?await mkdtemp(join(tmpdir(),'vyra-instant-')):'memory://';
    const start=()=>createApp({dir,worker:false,storageEnv,storageFetch});
    let app=await start();
    t.after(async()=>{
        await app.close();
        if(persistent) await rm(dir,{recursive:true,force:true});
    });
    async function restart() {
        await app.close();
        app=await start();
        await listenLocal(app.server);
    }
    await listenLocal(app.server);
    const db=app.db;
    const users=[];
    for (let i=0;i<3;i++) {
        const id=uuid(), key=uuid();
        await db.query("INSERT INTO profiles(id,username,name,teen,settings) VALUES($1,$2,$2,false,$3)",[id,'viewer'+i,{messages:'anyone'}]);
        await db.query("INSERT INTO sessions(digest,uid,expires) VALUES($1,$2,now()+interval '1 day')",[digest(key),id]);
        users.push({id,cookie:cookieName+'='+key});
    }
    const [a,b,c]=users;
    const post=(user,action,body,type='application/json')=>localFetch('http://localhost/api/'+action,{
        method:'POST',headers:{'Content-Type':type,Cookie:user?.cookie||''},
        body:type==='application/json'?JSON.stringify(body):body
    });
    const api=async (user,action,body={},expected=200)=>{
        const res=await post(user,action,body), value=await res.json();
        assert.equal(res.status,expected,action+' '+JSON.stringify(value));return value;
    };
    const {id:room}=await api(a,'openRoom',{members:[b.id]});
    const send=(user,mode='once',target=room,blob=image,type='image/png')=>
        post(user,'sendInstant?room='+target+'&mode='+mode,blob,type);
    const photo=async(user,mode)=>{
        const response=await send(user,mode), data=await response.json();
        assert.equal(response.status,200,JSON.stringify(data));return data.id;
    };
    const open=(user,message,target=room)=>post(user,'openInstant',{message,room:target});
    const history=user=>api(user,'messages',{room});
    return {db,a,b,c,post,api,room,send,photo,open,history,restart};
}
test('once and replay use server-side limits across concurrent requests, with no public media or export',async t=>{
    const {db,a,b,c,api,room,photo,open,history}=await setup(t);
    for(const [mode,n] of [['once',1],['replay',3]]) {
        const message=await photo(a,mode);
        assert.equal((await open(null,message)).status,401);
        assert.equal((await open(a,message)).status,410);
        assert.equal((await open(c,message)).status,403);
        assert.equal((await open(b,message,uuid())).status,403);
        const sent=(await history(a)).messages.at(-1);
        const received=(await history(b)).messages.at(-1);
        assert.equal(sent.instant_remaining,null);
        assert.equal(received.instant_remaining,n);
        assert.equal(received.media,null);
        assert.equal((await api(b,'rooms'))[0].last.instant_limit,n);
        assert.equal((await one(db,'SELECT count(*)::int n FROM media')).n,0);
        assert.equal(await accountMediaUsage(db,a.id),image.length+28);
        assert.equal((await usage(db)).database_media_bytes,image.length+28);
        assert.doesNotMatch(JSON.stringify([await api(a,'export'),received]),/secret|payload|storage_key/);
        await api(a,'messageAction',{room,message,kind:'edit',body:'no'},400);
        const replies=await Promise.all(Array.from({length:n+3},()=>open(b,message)));
        assert.equal(replies.filter(x=>x.status===410).length,3);
        const ok=replies.filter(x=>x.ok);assert.equal(ok.length,n);
        assert.deepEqual(ok.map(x=>Number(x.headers.get('x-vyra-remaining'))).sort(),Array.from({length:n},(_,i)=>i));
        for (const res of ok) {
            assert.match(res.headers.get('cache-control'),/no-store/);
            assert.equal(res.headers.get('content-type'),'image/png');
            assert.equal(Number(res.headers.get('x-vyra-duration')),10000);
            assert.deepEqual(Buffer.from(await res.arrayBuffer()),image);
        }
        assert.equal((await history(b)).messages.at(-1).instant_remaining,0);
        assert.equal((await api(b,'rooms'))[0].last.expired,true);
        assert.equal((await open(b,message)).status,410);
        assert.equal(await one(db,'SELECT * FROM instant_photos WHERE message=$1',[message]),undefined);
        assert.equal((await usage(db)).database_media_bytes,0);
        await api(b,'report',{target:'message:'+message,reason:'Test',category:'privacy'});
    }
});
test('mutual daily progress, first flame, best, settings, duplicate prevention and reset',async t=>{
    const {db,a,b,api,room,photo,history}=await setup(t);
    await api(a,'message',{room,body:'hello'});
    assert.equal((await history(a)).room.streak.mine,false);
    await photo(a,'once');
    const waiting=(await history(b)).room.streak;
    assert.equal(waiting.theirs,true);assert.equal(waiting.mine,false);assert.equal(waiting.count,0);
    await photo(b,'replay');await photo(a,'once');
    const s=(await history(a)).room.streak;
    assert.equal(s.count,1);assert.equal(s.best,1);assert.ok(s.mine && s.theirs);
    assert.equal((await api(b,'myStreaks'))[0].count,1);
    assert.equal((await api(b,'rooms'))[0].streak.count,1);
    await api(b,'settings',{streaks:'off'});
    assert.equal((await history(b)).room.streak,null);
    assert.deepEqual(await api(b,'myStreaks'),[]);
    assert.equal((await api(b,'rooms'))[0].streak,null);
    await db.query("UPDATE chat_streaks SET count=6,best=8,last_completed_day=$1::date-2,last_day_a=NULL,last_day_b=NULL",[s.day]);
    assert.equal((await history(a)).room.streak.count,0);
    await photo(a);await photo(b);
    const fresh=(await history(a)).room.streak;
    assert.equal(fresh.count,1);assert.equal(fresh.best,8);
});
test('contacts, pending requests, groups, expiry, revocation, input validation, upload and message gates',async t=>{
    const {db,a,b,c,api,room,send,photo,open,history}=await setup(t);
    const group=(await api(a,'openRoom',{members:[b.id,c.id],title:'Group'})).id;
    assert.equal((await send(a,'once',group)).status,403);
    assert.equal((await send(c)).status,403);
    assert.equal((await send(a,'unlimited')).status,400);
    assert.equal((await send(a,'once',room,image,'video/mp4')).status,415);
    assert.equal((await send(a,'once',room,Buffer.alloc(64))).status,415);
    assert.equal((await send(a,'once',room,Buffer.alloc(2097153))).status,413);
    await api(c,'settings',{messages:'requests'});
    const waiting=(await api(a,'openRoom',{members:[c.id]})).id;
    assert.equal((await send(a,'once',waiting)).status,403);
    assert.equal((await api(a,'messages',{room:waiting})).room.waiting,true);
    await api(c,'roomRequest',{room:waiting,accept:true});
    assert.equal((await send(a,'once',waiting)).status,200);
    const first=await photo(a);
    await db.query("INSERT INTO boundaries VALUES($1,$2,'block')",[b.id,a.id]);
    assert.equal((await open(b,first)).status,403);
    assert.equal((await send(a)).status,403);
    assert.deepEqual(await api(b,'rooms'),[]);
    await db.query("DELETE FROM boundaries WHERE actor=$1",[b.id]);
    await api(a,'messageAction',{room,message:first,kind:'unsend'});
    assert.equal((await open(b,first)).status,410);
    const second=await photo(a,'replay');
    await db.query("UPDATE instant_photos SET expires=now()-interval '1 second' WHERE message=$1",[second]);
    assert.equal((await open(b,second)).status,410);
    assert.equal((await history(b)).messages.at(-1).instant_remaining,0);
    await sweepInstants(db,createMediaStorage({env:{}}));
    assert.equal(await one(db,'SELECT message FROM instant_photos WHERE message=$1',[second]),undefined);
    for(const key of ['messages','uploads']){
        await db.query('UPDATE features SET enabled=false WHERE key=$1',[key]);
        assert.equal((await send(a)).status,503);
        await db.query('UPDATE features SET enabled=true WHERE key=$1',[key]);
    }
});
test('cloud ciphertext, integrity, recipient deletion, cleanup and quota remain separate from permanent uploads',async t=>{
    const objects=new Map();
    const cap=String((image.length+28)*2);
    const env={MEDIA_STORAGE_MODE:'cloud',R2_ENABLED:'true',R2_ENDPOINT:'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com',R2_REGION:'auto',R2_BUCKET:'test-r2',R2_ACCESS_KEY_ID:'test',R2_SECRET_ACCESS_KEY:'test',R2_MAX_BYTES:cap};
    let corrupt=false;
    const request=async(url,init)=>{
        if(init.method==='PUT'){objects.set(url,Buffer.from(init.body));return new Response();}
        if(init.method==='DELETE'){objects.delete(url);return new Response(null,{status:204});}
        const data=Buffer.from(objects.get(url));if(corrupt)data[15]^=1;return new Response(data);
    };
    const {db,a,b,photo,open,send}=await setup(t,env,request);
    const store=createMediaStorage({env,request});
    const id=await photo(a);
    assert.equal(objects.size,1);
    assert.equal([...objects.values()][0].includes(image.subarray(0,32)),false);
    assert.equal((await one(db,"SELECT payload FROM instant_photos")).payload,null);
    corrupt=true;assert.equal((await open(b,id)).status,503);
    corrupt=false;assert.deepEqual(Buffer.from(await (await open(b,id)).arrayBuffer()),image);
    assert.equal((await open(b,id)).status,410);
    await sweepInstants(db,store);
    assert.equal(objects.size,0);
    await photo(a,'replay');
    assert.equal((await send(a)).status,507);
    await db.query('DELETE FROM profiles WHERE id=$1',[b.id]);
    await sweepInstants(db,store);
    assert.equal(objects.size,0);assert.equal((await store.providerStatus(db)).r2.reserved,Number(cap));
});

test('consumed views stay consumed across server restarts and ordinary messages remain available',async t=>{
    const {a,b,photo,open,history,restart,api,room}=await setup(t,{},undefined,true);
    await api(a,'message',{room,body:'Before the restart'});
    const bomb=await photo(a,'once'), replay=await photo(a,'replay');
    assert.equal((await open(b,bomb)).status,200);
    assert.equal((await open(b,replay)).status,200);
    await restart();
    const ms=(await history(b)).messages;
    assert.equal(ms[0].body,'Before the restart');
    assert.equal(ms[1].instant_remaining,0);
    assert.equal(ms[2].instant_remaining,2);
    assert.equal((await open(b,bomb)).status,410);
    for(let n=1;n>=0;n--){
        const response=await open(b,replay);
        assert.equal(response.status,200);
        assert.equal(response.headers.get('x-vyra-remaining'),String(n));
    }
    await restart();
    assert.equal((await open(b,replay)).status,410);
});

test('production asset catalog links the versioned chat, photo module, and scoped styles',async t=>{
    await setup(t);
    const get=async path=>{
        const r=await localFetch('http://localhost'+path);
        assert.equal(r.status,200);
        if(path.includes('?v=')) assert.match(r.headers.get('cache-control'),/immutable/);
        return r.text();
    };
    const chat=await get('/ui/messages.js');
    const mod=await get(chat.match(/\/ui\/instant\.js\?v=[0-9a-f]+/)[0]);
    const css=await get(mod.match(/\/ui\/instant\.css\?v=[0-9a-f]+/)[0]);
    assert.match(css,/#instantViewer/);assert.match(css,/#instantCompose/);assert.match(css,/\.spark-bar/);
    assert.doesNotMatch(css,/export (async |const |function )/);
    assert.equal(css.split('{').length,css.split('}').length);
});
