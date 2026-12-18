import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createApp} from '../src/server.mjs';
import {one} from '../src/core.mjs';
import {listenLocal,localFetch} from './transport.mjs';

test('4.2 runtime dependencies and public resources load with versioned URLs',async()=>{
    const {default:pg}=await import('pg');
    assert.equal(typeof pg.Pool,'function');
    const html=await readFile('public/index.html','utf8');
    assert.match(html,/name="author" content="Srecko Prodanovic"/);
    const lock=JSON.parse(await readFile('package-lock.json','utf8'));
    for(const [name,pkg] of Object.entries(lock.packages)){
        if(name)assert.match(pkg.resolved,/^file:vendor\//);
    }
});

test('Library, account isolation, search, post visibility and public assets',async t=>{
    const app=await createApp({dir:'memory://',worker:false});
    t.after(()=>app.close());
    await listenLocal(app.server);
    const base='http://localhost';
    const get=url=>localFetch(base+url);
    const page=await (await get('/')).text();
    const font=page.match(/href="(\/ui\/jakarta-latin.woff2\?v=[^"]+)"/)?.[1];
    assert.ok(font);
    const resource=await get(font);
    assert.match(resource.headers.get('content-type'),/font\/woff2/);
    assert.match(resource.headers.get('cache-control'),/immutable/);
    assert.equal(Buffer.from(await resource.arrayBuffer()).subarray(0,4).toString(),'wOF2');
    for(const url of ['/ui/explore.js','/ui/saved.js','/ui/guest.css','/brand/rooftop.webp']){
        const r=await get(url);assert.equal(r.status,200);await r.arrayBuffer();
    }
    async function api(cookie,action,body={},status=200) {
        const r=await localFetch(base+'/api/'+action,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
        const result=await r.json();
        assert.equal(r.status,status,action+' '+JSON.stringify(result));
        if(action==='signin')return {cookie:r.headers.get('set-cookie').split(';')[0],id:result.me.id};
        return result;
    }
    async function member(username){
        const email=username+'@example.test',password='local-test-passphrase';
        await api('','signup',{username,email,password,age:'18+'});
        const mail=await one(app.db,"SELECT html FROM delivery WHERE recipient=$1 ORDER BY created DESC LIMIT 1",[email]);
        await api('','confirm',{token:mail.html.match(/#confirm=([^"]+)/)[1]});
        return api('','signin',{email,password});
    }
    const creator=await member('creator_42'),a=await member('reader_42'),b=await member('other_42');
    await api(creator.cookie,'edit',{private:false});
    const img=await readFile('public/brand/icon-192.png');
    const add=async caption=>{
        const upload=await localFetch(base+'/api/upload',{method:'POST',headers:{Cookie:creator.cookie,'Content-Type':'image/png'},body:img});
        assert.equal(upload.status,200);
        const asset=(await upload.json()).id;
        return (await api(creator.cookie,'publish',{kind:'post',media:[asset],caption,location:'Kragujevac'})).id;
    };
    const post=await add('Winter #Art #ART #Život @reader_42'),other=await add('Gallery #artist');
    const feed=async (u,mode,params={})=>(await api(u.cookie,'feed',{mode,...params})).map(x=>x.id);
    assert.deepEqual(await feed(a,'explore',{q:'#art'}),[post]);
    assert.deepEqual(await feed(a,'explore',{q:'#artist'}),[other]);
    assert.deepEqual(await feed(a,'explore',{q:'#život'}),[post]);
    assert.deepEqual(await feed(a,'explore',{q:'%'}),[]);
    assert.equal((await api(a.cookie,'people',{q:'@Creator_42'}))[0].account.id,creator.id);
    assert.equal(Number((await api(a.cookie,'trends')).find(x=>x.tag==='art').count),1);
    const folder='Private <1> & "City"';
    await api(a.cookie,'reaction',{post,kind:'save',collection:folder});
    await api(a.cookie,'reaction',{post,kind:'like'});
    assert.deepEqual(await feed(a,'saved',{q:folder}),[post]);
    for(const needle of ['winter','creator_42','KRAGUJEVAC'])assert.deepEqual(await feed(a,'saved',{needle}),[post]);
    assert.deepEqual(await feed(a,'liked'),[post]);
    assert.deepEqual(await feed(b,'liked',{target:a.id}),[]);
    assert.deepEqual(await feed(b,'saved',{target:a.id}),[]);
    assert.deepEqual(await api(b.cookie,'collections'),[]);
    assert.equal((await api(a.cookie,'item',{post})).save_collection,folder);
    assert.equal((await api(b.cookie,'item',{post})).save_collection,null);
    await api(a.cookie,'reaction',{post,kind:'save',collection:'Moved'});
    assert.deepEqual(await feed(a,'saved',{q:folder}),[]);
    assert.deepEqual(await feed(a,'saved',{q:'Moved'}),[post]);
    await api(a.cookie,'reaction',{post,kind:'save',collection:'x'.repeat(81)},400);
    await api(a.cookie,'history',{term:'@creator_42'});
    await api(b.cookie,'history',{term:'@creator_42'});
    assert.equal((await api(a.cookie,'history',{remove:'@creator_42'})).length,0);
    assert.equal((await api(b.cookie,'history')).length,1);
    await api(creator.cookie,'edit',{private:true});
    assert.deepEqual(await feed(a,'saved'),[]);
    assert.deepEqual(await feed(a,'liked'),[]);
    assert.deepEqual(await api(a.cookie,'collections'),[]);
    await api(creator.cookie,'edit',{private:false});
    await api(a.cookie,'relation',{kind:'block',target:creator.id,state:true});
    assert.deepEqual(await feed(a,'saved'),[]);
    assert.deepEqual(await feed(a,'liked'),[]);
});
