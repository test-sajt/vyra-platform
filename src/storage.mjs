import { createHash } from 'node:crypto';
import { fail, identifier, one, rows, uuid } from './core.mjs';
import {cloudConfig,cloudClient,cloudUsed,reserveCloud,periodFor} from './cloud-storage.mjs';
export const MAX_MEDIA_BYTES = 24 * 1024 * 1024;
const ACCOUNT_LIMIT = 512 * 1024 * 1024;
const MAX_THUMB = 512 * 1024;
const sha = b => createHash('sha256').update(b).digest('hex');
function cap(env, key, fallback, maximum) {
    const raw = env[key] || String(fallback), n = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n < 1 || n > maximum) throw Error(`Invalid ${key}; maximum ${maximum} bytes.`);
    return n;
}
export function mediaLimits(env=process.env) {
    return { database: cap(env, 'MEDIA_DB_LIMIT_BYTES', 400000000, 10000000000), storage: cap(env, 'MEDIA_STORAGE_LIMIT_BYTES', 800000000, 1000000000000), account: cap(env, 'MEDIA_ACCOUNT_LIMIT_BYTES', ACCOUNT_LIMIT, 100000000000) };
}
export function createMediaStorage({env=process.env, request=globalThis.fetch}={}) {
    const legacyMode=env.MEDIA_STORAGE_MODE || 'database';
    const cloud=Object.fromEntries(['r2','b2'].map(n=>[n,cloudConfig(env,n)]));
    const mode=Object.values(cloud).some(c=>c.enabled)||legacyMode==='cloud'?'cloud':legacyMode;
    const clients=Object.fromEntries(Object.entries(cloud).map(([n,c])=>[n,cloudClient(n,c,request)]));
    if (!['database','supabase','cloud'].includes(legacyMode)) throw Error('Invalid MEDIA_STORAGE_MODE.');
    const limits=mediaLimits(env);
    const key=env.SUPABASE_SERVICE_ROLE_KEY, bucket=env.MEDIA_STORAGE_BUCKET || 'vyra-private-media';
    if (!/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket)) throw Error('Invalid media bucket.');
    let base;
    if (env.SUPABASE_URL && key) {
        const u=new URL(env.SUPABASE_URL);
        if (u.protocol !== 'https:' || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw Error('Invalid Supabase Storage URL.');
        base=u.origin+'/storage/v1';
    }
    if (legacyMode==='supabase' && !base) throw Error('Supabase Storage requires server URL and service role key.');
    async function call(path, options={}) {
        if (!base) fail(503,'Media storage unavailable.');
        try {
            return await request(base+path,{...options,redirect:'error',signal:AbortSignal.timeout(20000),headers:{apikey:key,Authorization:'Bearer '+key,...options.headers}});
        } catch { fail(503,'Media storage unavailable.'); }
    }
    async function privateBucket() {
        const r=await call('/bucket/'+bucket);
        if (!r.ok) fail(503,'Media bucket unavailable.');
        let b; try { b=await r.json(); } catch { fail(503,'Media bucket unavailable.'); }
        if (b.public !== false || b.id !== bucket) fail(503,'Media bucket must be private.');
    }
    const objectPath=id=>'/object/'+bucket+'/'+identifier(id);
    return {mode,limits,cloud,configured:Boolean(base)||Object.values(cloud).some(c=>c.configured),privateBucket,
        async assertUploadsAvailable(db){if(mode==='cloud'&&!Object.values(await this.providerStatus(db)).some(p=>!p.writeBlocked))fail(507,'Media uploads paused: cloud storage limit reached or providers disabled.');},
        async providerStatus(db){return Object.fromEntries(await Promise.all(Object.entries(cloud).map(async ([name,c])=>{const used=await cloudUsed(db,name);const op=await one(db,'SELECT bytes,ops FROM media_cloud_quota WHERE provider=$1 AND period=$2',[name,periodFor(name)]);return [name,{enabled:c.enabled,configured:c.configured,limit:c.limit,reserved:used,writeBlocked:!c.enabled||used>=c.limit||Number(op?.ops??0)>=(name==='r2'?850000:2000),operations:Number(op?.ops??0),operationLimit:name==='r2'?850000:2000,downloadBytes:name==='b2'?Number(op?.bytes??0):null}];})));},
        async put(id,buf,mime,provider='supabase',db) {
            if(provider!=='supabase')return clients[provider].put(db,id,buf,mime);
            await privateBucket();
            const r=await call(objectPath(id),{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false','Cache-Control':'no-store'},body:buf});
            if (!r.ok) fail(503,'Media storage upload failed.');
            await r.body?.cancel().catch(()=>{});
        },
        async range(id,start,end,total,provider='supabase',db) {
            if(provider!=='supabase')return clients[provider].range(db,id,start,end,total);
            const r=await call('/object/authenticated/'+bucket+'/'+identifier(id),{headers:{Range:'bytes='+start+'-'+end}});
            if(r.status!==206||r.headers.get('content-range')!=='bytes '+start+'-'+end+'/'+total){await r.body?.cancel();fail(503,'Storage range unavailable.');}
            const reader=r.body.getReader(),parts=[];let length=0;
            try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>end-start+1)fail(503,'Invalid range size.');parts.push(value);}}
            catch(err){await reader.cancel().catch(()=>{});throw err;}
            return Buffer.concat(parts,length);
        },
        async get(id,expected,provider='supabase',db) {
            if(provider!=='supabase')return clients[provider].get(db,id,expected);
            if (!Number.isSafeInteger(expected) || expected < 1 || expected > MAX_MEDIA_BYTES) fail(503,'Invalid stored media size.');
            const r=await call('/object/authenticated/'+bucket+'/'+identifier(id));
            if (!r.ok || !r.body) fail(503,'Media storage read failed.');
            const reader=r.body.getReader(), chunks=[];
            let total=0;
            try {
                while (true) {
                    const {done,value}=await reader.read(); if(done) break;
                    total+=value.length;
                    if(total>expected) fail(503,'Media storage size mismatch.');
                    chunks.push(Buffer.from(value));
                }
            } catch { await reader.cancel().catch(()=>{}); fail(503,'Media storage read failed.'); }
            if(total!==expected) fail(503,'Media storage size mismatch.');
            return Buffer.concat(chunks,total);
        },
        async remove(id,provider='supabase',db) {
            if(provider!=='supabase')return clients[provider].remove(db,id);
            await privateBucket();
            const r=await call('/object/'+bucket,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:[identifier(id)]})});
            if(!r.ok) fail(503,'Media storage cleanup failed.');
            await r.body?.cancel().catch(()=>{});
        }
    };
}
async function lock(d) { await d.query('UPDATE media_storage_guard SET revision=revision+1 WHERE id=1'); }
export async function usage(d) {
    const r=await one(d, `SELECT
      (SELECT coalesce(sum(coalesce(octet_length(payload),0)::bigint+coalesce(octet_length(thumb),0)),0) FROM media)+(SELECT coalesce(sum(bytes),0) FROM media_variants)
      +(SELECT coalesce(sum(bytes),0) FROM instant_photos WHERE payload IS NOT NULL) database_media_bytes,
      (SELECT coalesce(sum(bytes),0) FROM media_storage_objects WHERE provider='supabase') storage_reserved_bytes,
      (SELECT count(*) FROM media_storage_objects WHERE state<>'live') storage_pending_cleanup,
      (SELECT count(*) FROM media WHERE storage_key IS NOT NULL) external_media_count,
      (SELECT count(*) FROM media WHERE storage_key IS NULL) legacy_media_count`);
    return Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Number(v)]));
}
export async function accountMediaUsage(d,id) {
    const a=await one(d, `SELECT (SELECT coalesce(sum(bytes::bigint+coalesce(octet_length(thumb),0)),0) FROM media WHERE owner=$1)
      +(SELECT coalesce(sum(v.bytes),0) FROM media_variants v JOIN media m ON m.id=v.media WHERE m.owner=$1)
      +(SELECT coalesce(sum(i.bytes),0) FROM instant_photos i JOIN messages m ON m.id=i.message WHERE m.sender=$1)
      +(SELECT coalesce(sum(bytes),0) FROM media_storage_objects WHERE owner=$1 AND state='pending' AND purpose='upload') AS n`,[id]);
    return Number(a.n);
}
async function enforce(d,store,id,bytes,thumbBytes,external,purpose) {
    const u=await usage(d);
    if(purpose==='upload') {
        if(await accountMediaUsage(d,id)+bytes+thumbBytes>store.limits.account) fail(413,'Account media storage limit reached.');
        if(u.database_media_bytes+thumbBytes+(external?0:bytes)>store.limits.database) fail(507,'Platform media database limit reached.');
    }
    if(external && store.mode!=='cloud' && u.storage_reserved_bytes+bytes>store.limits.storage) fail(507,'Platform media storage limit reached.');
}
async function reserve(db,store,owner,bytes,thumbBytes,purpose,instant=false) {
    const key=uuid();let provider='supabase';
    await db.transaction(async d=>{
        await lock(d); await enforce(d,store,owner,bytes,thumbBytes,true,purpose);
        if(store.mode==='cloud'){
            provider=null;
            for(const name of ['r2','b2']){const c=store.cloud[name];if(!c.enabled)continue;const op=await one(d,'SELECT ops FROM media_cloud_quota WHERE provider=$1 AND period=$2',[name,periodFor(name)]);if(Number(op?.ops??0)>=(name==='r2'?850000:2000))continue;if(await reserveCloud(d,name,bytes,c.limit)){provider=name;break;}}
            if(!provider)fail(507,'Media uploads paused: cloud storage limit reached or providers disabled.');
        }
        await d.query("INSERT INTO media_storage_objects(id,owner,bytes,state,purpose,provider,instant) VALUES($1,$2,$3,'pending',$4,$5,$6)",[key,owner,bytes,purpose,provider,instant]);
    });
    return {key,provider};
}
async function abandon(db,key) {
    // Keep capacity reserved until a maintenance cleanup confirms deletion.
    await db.query("UPDATE media_storage_objects SET state='garbage',owner=NULL WHERE id=$1 AND state='pending'",[key]);
}
// The callback commits the reference and its owning record in one transaction.
// Provider I/O always happens outside DB transactions, including quota accounting.
export async function storeContent(db,store,owner,buf,mime,thumbBytes,instant,commit) {
    if(buf.length>MAX_MEDIA_BYTES || thumbBytes>MAX_THUMB) fail(413,'Encoded media is too large.');
    if(store.mode==='database') {
        return db.transaction(async d=>{
            await lock(d);
            await enforce(d,store,owner,buf.length,thumbBytes,false,'upload');
            return commit(d,buf,null);
        });
    }
    const {key,provider}=await reserve(db,store,owner,buf.length,thumbBytes,'upload',instant);
    try {
        await store.put(key,buf,mime,provider,db);
        return await db.transaction(async d=>{
            await lock(d);
            const u=await usage(d);
            if(await accountMediaUsage(d,owner)+thumbBytes>store.limits.account) fail(413,'Account media storage limit reached.');
            if(u.database_media_bytes+thumbBytes>store.limits.database) fail(507,'Platform media database limit reached.');
            const reserved=await one(d,"UPDATE media_storage_objects SET state='live' WHERE id=$1 AND owner=$2 AND state='pending' RETURNING id",[key,owner]);
            if(!reserved) fail(409,'Upload reservation expired.');
            return commit(d,null,key);
        });
    } catch(e) { await abandon(db,key).catch(()=>{}); throw e; }
}
export async function saveMedia(db,store,owner,buf,mime,thumb=null) {
    const id=uuid();
    return storeContent(db,store,owner,buf,mime,thumb?.length||0,false,async(d,payload,key)=>{
        await d.query('INSERT INTO media(id,owner,mime,bytes,payload,thumb,storage_key) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,owner,mime,buf.length,payload,thumb,key]);
        return {id,mime};
    });
}
export async function readMedia(store,m,thumbnail=false,db) {
    if(thumbnail) { if(!m.thumb) fail(404,'Thumbnail unavailable.'); return Buffer.from(m.thumb); }
    if(m.storage_key && store.configured) {
        try { return await store.get(m.storage_key,Number(m.bytes),m.storage_provider||'supabase',db); }
        catch(e) { if(m.payload==null) throw e; }
    }
    if(m.payload!=null) return Buffer.from(m.payload);
    fail(503,'Media storage unavailable.');
}
// Run maintenance functions only while uploads and account changes are stopped.
export async function copyLegacy(db,store,id) {
    const m=await one(db,'SELECT id,owner,mime,bytes,payload,storage_key FROM media WHERE id=$1',[id]);
    if(!m || m.storage_key || !m.payload) return false;
    const buf=Buffer.from(m.payload);
    if(buf.length!==Number(m.bytes)||buf.length>MAX_MEDIA_BYTES) fail(422,'Legacy media size mismatch.');
    const {key,provider}=await reserve(db,store,m.owner,buf.length,0,'migration');
    try {
        await store.put(key,buf,m.mime,provider,db);
        if(sha(await store.get(key,buf.length,provider,db))!==sha(buf)) fail(502,'Media verification failed.');
        await db.transaction(async d=>{
            await lock(d);
            const changed=await one(d,'UPDATE media SET storage_key=$2 WHERE id=$1 AND storage_key IS NULL AND payload=$3 RETURNING id',[id,key,buf]);
            if(!changed) fail(409,'Media changed during migration.');
            await d.query("UPDATE media_storage_objects SET state='live' WHERE id=$1",[key]);
        });
        return true;
    } catch(e) { await abandon(db,key).catch(()=>{}); throw e; }
}
export async function releaseLegacy(db,store,id) {
    const m=await one(db,'SELECT bytes,payload,storage_key,(SELECT provider FROM media_storage_objects WHERE id=media.storage_key) storage_provider FROM media WHERE id=$1',[id]);
    if(!m?.storage_key||!m.payload) return false;
    const buf=Buffer.from(m.payload);
    if(sha(await store.get(m.storage_key,Number(m.bytes),m.storage_provider||'supabase',db))!==sha(buf)) fail(502,'Media verification failed.');
    return Boolean(await one(db,'UPDATE media SET payload=NULL WHERE id=$1 AND storage_key=$2 AND payload=$3 RETURNING id',[id,m.storage_key,buf]));
}
export async function cleanupObjects(db,store,limit=10) {
    const list=await rows(db,"SELECT id,provider FROM media_storage_objects o WHERE state<>'live' AND NOT instant AND NOT EXISTS(SELECT FROM media m WHERE m.storage_key=o.id) AND created<now()-interval '1 hour' ORDER BY created LIMIT $1",[limit]);
    for(const {id,provider} of list) {
        await store.remove(id,provider,db);
        await db.query("DELETE FROM media_storage_objects WHERE id=$1 AND state<>'live' AND NOT instant AND NOT EXISTS(SELECT FROM media WHERE storage_key=$1)",[id]);
    }
    return list.length;
}
