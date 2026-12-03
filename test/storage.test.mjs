import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createApp } from '../src/server.mjs';
import { one, uuid } from '../src/core.mjs';
import { createMediaStorage, copyLegacy, releaseLegacy, cleanupObjects, usage, saveMedia, readMedia } from '../src/storage.mjs';
import { allowedMedia } from '../src/media.mjs';
import { socketPath, localFetch } from './transport.mjs';
const buf=await readFile(new URL('../public/brand/icon-192.png',import.meta.url));
const env={MEDIA_STORAGE_MODE:'supabase',SUPABASE_URL:'https://storage.example.test',SUPABASE_SERVICE_ROLE_KEY:'fake-server-key',MEDIA_STORAGE_BUCKET:'vyra-private-media',MEDIA_STORAGE_LIMIT_BYTES:String(buf.length*3)};
function mock(){
    const objects=new Map(), calls=[]; let isPublic=false, failPut=false, corrupt=false;
    const request=async(url,init)=>{
        assert.equal(init.headers.Authorization,'Bearer fake-server-key'); assert.equal(init.redirect,'error');
        calls.push({url,method:init.method||'GET'});
        if(url.endsWith('/bucket/vyra-private-media')) return Response.json({id:'vyra-private-media',public:isPublic});
        const id=url.split('/').pop();
        if(init.method==='POST') { if(failPut) return new Response('',{status:503}); assert.equal(init.headers['x-upsert'],'false'); objects.set(id,Buffer.from(init.body)); return Response.json({Key:id}); }
        if(init.method==='DELETE') { for(const key of JSON.parse(init.body).prefixes) objects.delete(key);return Response.json([]); }
        if(!objects.has(id)) return new Response('',{status:404});
        const b=Buffer.from(objects.get(id));if(corrupt)b[0]^=1;
        if(init.headers.Range){const [,start,end]=/^bytes=(\d+)-(\d+)$/.exec(init.headers.Range);return new Response(b.subarray(+start,+end+1),{status:206,headers:{'Content-Range':'bytes '+start+'-'+end+'/'+b.length}});}
        return new Response(b);
    };
    return {objects,calls,request,public:v=>isPublic=v,failPut:v=>failPut=v,corrupt:v=>corrupt=v};
}
async function profile(db,name){const id=uuid();await db.query('INSERT INTO profiles(id,username,name,teen,private) VALUES($1,$2,$2,false,true)',[id,name]);return id;}
test('storage migration verifies bytes, retains backup, supports safe cleanup and fail-closed quotas',async t=>{
    const m=mock(), app=await createApp({dir:'memory://',worker:false}), db=app.db; t.after(()=>app.close());
    const storage=createMediaStorage({env,request:m.request}); const local=createMediaStorage({env:{}});
    const a=await profile(db,'storage_a'), b=await profile(db,'storage_b');
    const legacy=await saveMedia(db,local,a,buf,'image/png');
    assert.equal(await copyLegacy(db,storage,legacy.id),true);
    assert.deepEqual(Buffer.from((await one(db,'SELECT payload FROM media WHERE id=$1',[legacy.id])).payload),buf);
    assert.equal(await copyLegacy(db,storage,legacy.id),false);
    m.corrupt(true); await assert.rejects(releaseLegacy(db,storage,legacy.id),{status:502}); m.corrupt(false);
    assert.equal(await releaseLegacy(db,storage,legacy.id),true);
    const old=await allowedMedia(db,a,legacy.id);assert.equal(old.payload,null);assert.deepEqual(await readMedia(storage,old),buf);
    const count=m.calls.length;await assert.rejects(allowedMedia(db,b,legacy.id),{status:404});assert.equal(m.calls.length,count);
    const next=await saveMedia(db,storage,a,buf,'image/png');
    assert.equal((await one(db,'SELECT payload FROM media WHERE id=$1',[next.id])).payload,null);
    assert.deepEqual(await readMedia(storage,await allowedMedia(db,a,next.id)),buf);
    m.public(true);await assert.rejects(saveMedia(db,storage,a,buf,'image/png'),{status:503});m.public(false);
    assert.equal((await usage(db)).storage_reserved_bytes,buf.length*3);
    await assert.rejects(saveMedia(db,storage,a,buf,'image/png'),{status:507});
    await db.query('DELETE FROM media WHERE id=$1',[next.id]);
    await db.query("UPDATE media_storage_objects SET created=now()-interval '2 hours' WHERE state='garbage'");
    assert.equal(await cleanupObjects(db,storage,10),2);assert.equal((await usage(db)).storage_reserved_bytes,buf.length);assert.equal(m.objects.size,1);
    await db.query('DELETE FROM profiles WHERE id=$1',[a]);
    assert.equal((await usage(db)).storage_pending_cleanup,1);
});
test('concurrent media writes cannot exceed local logical payload cap',async t=>{
    const app=await createApp({dir:'memory://',worker:false}); t.after(()=>app.close());
    const a=await profile(app.db,'limit_a');const s=createMediaStorage({env:{MEDIA_DB_LIMIT_BYTES:String(buf.length)}});
    const results=await Promise.allSettled([saveMedia(app.db,s,a,buf,'image/png'),saveMedia(app.db,s,a,buf,'image/png')]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.status,507);
    assert.equal((await usage(app.db)).database_media_bytes,buf.length);
});
test('external storage HTTP reads enforce private visibility and preserve range requests',async t=>{
    const m=mock(), app=await createApp({dir:'memory://',worker:false,storageEnv:env,storageFetch:m.request}); t.after(()=>app.close());
    await new Promise(r=>app.server.listen(socketPath,r));
    const base='http://localhost';
    async function api(path,body,cookie='',status=200){const r=await localFetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(d));return {d,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
    async function user(name){const email=name+'@example.test',password='test-passphrase-secure';await api('signup',{email,password,username:name,age:'18+'});const row=await one(app.db,'SELECT html FROM delivery WHERE recipient=$1',[email]);await api('confirm',{token:row.html.match(/#confirm=([^\"]+)/)[1]});return api('signin',{email,password});}
    const a=await user('external_owner'), b=await user('external_reader');
    await app.db.query("INSERT INTO user_roles VALUES($1,'owner')",[a.d.me.id]);
    const r=await localFetch(base+'/api/upload',{method:'POST',headers:{Cookie:a.cookie,'Content-Type':'image/png'},body:buf});assert.equal(r.status,200);const {id}=await r.json();
    const n=m.calls.length;
    assert.equal((await localFetch(base+'/media/'+id,{headers:{Cookie:b.cookie}})).status,404);assert.equal(m.calls.length,n);
    assert.equal((await localFetch(base+'/media/'+id)).status,401);
    const range=await localFetch(base+'/media/'+id,{headers:{Cookie:a.cookie,Range:'bytes=0-9'}});assert.equal(range.status,206);assert.deepEqual(Buffer.from(await range.arrayBuffer()),buf.subarray(0,10));
    await api('staff/mediaStorage',{},b.cookie,403);const u=await api('staff/mediaStorage',{},a.cookie);assert.equal(u.d.external_media_count,1);
    m.failPut(true);const failure=await localFetch(base+'/api/upload',{method:'POST',headers:{Cookie:a.cookie,'Content-Type':'image/png'},body:buf});assert.equal(failure.status,503);assert.equal((await usage(app.db)).storage_pending_cleanup,1);
});
test('optional FFmpeg image processing produces valid WebP and JPEG thumbnail',async t=>{
    const {spawnSync}=await import('node:child_process');
    const ffmpeg=spawnSync('ffmpeg',['-version'],{stdio:'ignore'});
    if(ffmpeg.status!==0) return t.skip('FFmpeg not installed');
    const {transcode}=await import('../src/integrations.mjs');
    const before=process.env.FFMPEG_PATH, opt=process.env.MEDIA_OPTIMIZE_IMAGES;
    process.env.FFMPEG_PATH='ffmpeg';process.env.MEDIA_OPTIMIZE_IMAGES='true';
    try{
        const r=await transcode(buf,'image/png');assert.equal(r.mime,'image/webp');
        assert.equal(r.buf.subarray(8,12).toString(),'WEBP');assert.equal(r.thumb[0],255);assert.equal(r.thumb[1],216);
        await assert.rejects(transcode(Buffer.alloc(64),'image/png'),{status:422});
    }finally{if(before===undefined)delete process.env.FFMPEG_PATH;else process.env.FFMPEG_PATH=before;if(opt===undefined)delete process.env.MEDIA_OPTIMIZE_IMAGES;else process.env.MEDIA_OPTIMIZE_IMAGES=opt;}
});
