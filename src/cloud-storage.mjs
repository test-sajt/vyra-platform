import {createHash,createHmac} from 'node:crypto';
import {fail,identifier,one} from './core.mjs';
export const CLOUD_MAX_BYTES=800000000;
const hash=x=>createHash('sha256').update(x).digest('hex');
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
const enc=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export function signS3({endpoint,bucket,region,access,secret},method,id,body,headers={},date=new Date()) {
    const path='/'+enc(bucket)+'/'+enc(identifier(id));
    const u=new URL(endpoint); const timestamp=date.toISOString().replace(/[:-]|\.\d{3}/g,''); const day=timestamp.slice(0,8);
    const signed={host:u.host,'x-amz-content-sha256':hash(body??''),'x-amz-date':timestamp,...headers};
    const names=Object.keys(signed).sort(); const canonical=names.map(k=>k+':'+String(signed[k]).trim().replace(/\s+/g,' ')+'\n').join('');
    const scope=day+'/'+region+'/s3/aws4_request';
    const canonicalRequest=[method,path,'',canonical,names.join(';'),signed['x-amz-content-sha256']].join('\n');
    const key=hmac(hmac(hmac(hmac('AWS4'+secret,day),region),'s3'),'aws4_request');
    const signature=hmac(key,['AWS4-HMAC-SHA256',timestamp,scope,hash(canonicalRequest)].join('\n')).toString('hex');
    return {url:u.origin+path,headers:{...signed,authorization:'AWS4-HMAC-SHA256 Credential='+access+'/'+scope+', SignedHeaders='+names.join(';')+', Signature='+signature}};
}
export function cloudConfig(env,name){
    const p=name.toUpperCase()+'_'; const enabled=env[p+'ENABLED']==='true';
    const raw=env[p+'MAX_BYTES']??String(CLOUD_MAX_BYTES);
    if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)<1) throw Error('Invalid '+p+'MAX_BYTES');
    const limit=Math.min(Number(raw),CLOUD_MAX_BYTES);
    const values=['ENDPOINT','BUCKET','REGION','ACCESS_KEY_ID','SECRET_ACCESS_KEY'].map(k=>env[p+k]?.trim());
    if(values.every(v=>!v)&&!enabled)return {enabled,limit,configured:false};
    if(values.some(v=>!v)){if(enabled)throw Error('Incomplete '+name+' storage configuration');return {enabled,limit,configured:false};}
    const [endpoint,bucket,region,access,secret]=values;const u=new URL(endpoint);
    if(!/^[A-Za-z0-9_-]+$/.test(access)||!/^[A-Za-z0-9_+\/=.-]+$/.test(secret))throw Error('Invalid '+name+' storage credential format; check for pasted labels, spaces or line breaks.');
    const hostOk=name==='r2'?/^[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(u.hostname):u.hostname==='s3.'+region+'.backblazeb2.com'&&/^[a-z0-9-]+$/.test(region);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||!hostOk||! /^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket)|| (name==='r2'&&region!=='auto'))throw Error('Invalid '+name+' storage endpoint or bucket');
    return {enabled,limit,configured:true,endpoint:u.origin,bucket,region,access,secret};
}
export async function cloudUsed(d,name){return Number((await one(d,"SELECT bytes FROM media_cloud_quota WHERE provider=$1 AND period='lifetime'",[name]))?.bytes??0);}
// Called inside a DB transaction. Do not refund ambiguous writes, even after deletion.
export async function reserveCloud(d,name,bytes,limit){
    const r=await one(d,`INSERT INTO media_cloud_quota(provider,period,bytes) SELECT $1,'lifetime',$2::bigint WHERE $2::bigint<=$3::bigint
      ON CONFLICT(provider,period) DO UPDATE SET bytes=media_cloud_quota.bytes+excluded.bytes WHERE media_cloud_quota.bytes+excluded.bytes<=$3::bigint RETURNING bytes`,[name,bytes,limit]);
    return Boolean(r);
}
export function periodFor(name,date=new Date()) {return name==='r2'?'month:'+date.toISOString().slice(0,7):'day:'+date.toISOString().slice(0,10);}
export async function chargeOperation(db,name,bytes=0,date=new Date()){
    if(!db)fail(503,'Cloud quota database unavailable.');
    const maxOps=name==='r2'?850000:2000, maxBytes=name==='r2'?Number.MAX_SAFE_INTEGER:800000000;
    const r=await db.transaction(d=>one(d,`INSERT INTO media_cloud_quota(provider,period,bytes,ops) SELECT $1,$2,$3::bigint,1 WHERE $3::bigint<=$5::bigint
       ON CONFLICT(provider,period) DO UPDATE SET ops=media_cloud_quota.ops+1,bytes=media_cloud_quota.bytes+excluded.bytes
       WHERE media_cloud_quota.ops<$4::bigint AND media_cloud_quota.bytes+excluded.bytes<=$5::bigint RETURNING ops`,[name,periodFor(name,date),bytes,maxOps,maxBytes]));
    if(!r)fail(507,'Cloud media operation or bandwidth limit reached.');
}
// Never log signed headers, URLs, credentials, request bodies or raw error messages.
const networkCodes=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_SOCKET','UND_ERR_INVALID_ARG','UND_ERR_INVALID_RETURN_VALUE','UND_ERR_REQ_CONTENT_LENGTH_MISMATCH','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','ERR_TLS_CERT_ALTNAME_INVALID','ERR_INVALID_CHAR','ERR_INVALID_ARG_VALUE','ERR_INVALID_URL']);
function networkReason(e){const code=e?.cause?.code??e?.code;return networkCodes.has(code)?code:e?.name==='TimeoutError'||e?.name==='AbortError'?'TIMEOUT_OR_ABORT':e?.name==='TypeError'?'FETCH_TYPE_ERROR':'UNKNOWN_NETWORK_ERROR';}
async function reportHttp(name,method,r){
    if(r.ok)return;
    // Status alone is sufficient to distinguish auth, endpoint, rate and server errors.
    console.warn(`[VYRA cloud] provider=${name} method=${method} http_status=${r.status}`);
}
export function cloudClient(name,c,request){
    async function call(db,method,id,{body,headers={},download=0}={}){
        if(!c.configured||!c.enabled)fail(503,'Cloud media provider disabled.');
        await chargeOperation(db,name,download);
        const signed=signS3(c,method,id,body,headers);
        let response;
        try{response=await request(signed.url,{method,headers:signed.headers,body,redirect:'error',signal:AbortSignal.timeout(20000)});}catch(e){
            console.warn(`[VYRA cloud] provider=${name} method=${method} network=${networkReason(e)}`);
            fail(503,'Cloud media request failed.');
        }
        await reportHttp(name,method,response);
        return response;
    }
    async function read(db,id,expected,start,end,total){
        if(!Number.isSafeInteger(expected)||expected<1||expected>25165824)fail(503,'Invalid stored media size.');
        const ranged=start!==undefined;
        // Budget the full object in case the provider ignores Range.
        const r=await call(db,'GET',id,{headers:ranged?{range:'bytes='+start+'-'+end}:{},download:ranged?total:expected});
        if(!r.body||r.status!==(ranged?206:200)||(ranged&&r.headers.get('content-range')!=='bytes '+start+'-'+end+'/'+total)){await r.body?.cancel().catch(()=>{});fail(503,'Cloud media read failed.');}
        const reader=r.body.getReader(),chunks=[];let n=0;
        try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>expected)fail(503,'Cloud media size mismatch.');chunks.push(Buffer.from(value));}}catch{await reader.cancel().catch(()=>{});fail(503,'Cloud media read failed.');}
        if(n!==expected)fail(503,'Cloud media size mismatch.');return Buffer.concat(chunks,n);
    }
    return {async put(db,id,buf,mime){const r=await call(db,'PUT',id,{body:buf,headers:{'content-type':mime,...(name==='r2'?{'if-none-match':'*'}:{})}});await r.body?.cancel().catch(()=>{});if(!r.ok)fail(503,'Cloud media upload failed.');},
        get:(db,id,size)=>read(db,id,size),range:(db,id,start,end,total)=>read(db,id,end-start+1,start,end,total),
        async remove(db,id){const r=await call(db,'DELETE',id);await r.body?.cancel().catch(()=>{});if(!r.ok&&r.status!==404)fail(503,'Cloud media cleanup failed.');}};
}
