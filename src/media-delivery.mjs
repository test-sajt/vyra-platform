import {one,fail,identifier} from './core.mjs';
import {allowedMedia,validateMedia} from './media.mjs';
import {accountMediaUsage,usage} from './storage.mjs';
export function byteRange(header,length){
    if(!header)return null;
    const m=/^bytes=(\d*)-(\d*)$/.exec(header);
    if(!m || (!m[1] && !m[2]))return false;
    const start=m[1]?Number(m[1]):Math.max(0,length-Number(m[2])),end=m[1]&&m[2]?Math.min(length-1,Number(m[2])):length-1;
    return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<=end&&start<length?{start,end}:false;
}
const lengths=[16,64,128,256,320,480,720,1080];
export async function storeVariant(db,storage,id,key,w,mime,buf,query){
    identifier(key);
    if(!lengths.includes(w)||!['image/webp','image/jpeg','image/png'].includes(mime)||buf.length>1024*1024)fail(400,'Invalid image variant.');
    validateMedia(buf,mime);
    return db.transaction(async d=>{
        await d.query('UPDATE media_storage_guard SET revision=revision+1 WHERE id=1');
        const media=await one(d,'SELECT id,mime FROM media WHERE id=$1 AND owner=$2 FOR UPDATE',[key,id]);
        if(!media || !media.mime.startsWith('image/')) fail(404,'Image unavailable.');
        const existing=await one(d,'SELECT bytes FROM media_variants WHERE media=$1 AND w=$2',[key,w]);
        if(existing)return {ok:true};
        if(storage.mode==='cloud'){const providers=await storage.providerStatus(d);if(!Object.values(providers).some(p=>!p.writeBlocked && p.operations<p.operationLimit))fail(507,'Media uploads paused: cloud storage limit reached.');}
        const used=await usage(d);
        if(used.database_media_bytes+buf.length>storage.limits.database || await accountMediaUsage(d,id)+buf.length>storage.limits.account)fail(507,'Storage limit reached.');
        await d.query('INSERT INTO media_variants VALUES($1,$2,$3,$4,$5)',[key,w,mime,buf.length,buf]);
        const width=Number(query.get('width')),height=Number(query.get('height')),color=query.get('color');
        if(Number.isInteger(width)&&Number.isInteger(height)&&width>=w&&width<=8192&&height>0&&height<=8192)
            await d.query(`UPDATE media SET width=$2,height=$3,color=coalesce($4,color),blur=CASE WHEN $5::int=16 THEN '/media/'||id::text||'?w=16' ELSE blur END WHERE id=$1`,[key,width,height,/^#[0-9a-f]{6}$/i.test(color)?color:null,w]);
        return {ok:true};
    });
}
export async function serveMedia(db,storage,req,res,user,path){
    const key=path.slice(7),thumbnail=path.startsWith('/thumb/');
    const m=await allowedMedia(db,user,key,true);
    const w=Number(new URL(req.url,'http://local').searchParams.get('w'));
    const variant=!thumbnail && lengths.includes(w)?await one(db,'SELECT w,bytes,mime FROM media_variants WHERE media=$1 AND w=$2',[key,w]):null;
    if(thumbnail&&!m.thumb_size)fail(404,'Thumbnail unavailable.');
    const size=Number(variant?.bytes ?? (thumbnail?m.thumb_size:m.bytes));
    const tag='"'+key+'-'+(variant?'w'+variant.w:thumbnail?'thumb':'full')+'-'+size+'"';
    const header=Buffer.from(m.thumb_header||[]);const thumbMime=header[0]===137?'image/png':header.toString('ascii',0,4)==='RIFF'?'image/webp':'image/jpeg';
    res.setHeader('Content-Type',variant?.mime||(thumbnail?thumbMime:m.mime));
    res.setHeader('ETag',tag);res.setHeader('Vary','Cookie');res.setHeader('Cache-Control','private, no-cache');res.setHeader('Accept-Ranges','bytes');
    if(String(req.headers['if-none-match']||'').split(',').some(x=>x.trim()==='*'||x.trim().replace(/^W\//,'')===tag)){res.statusCode=304;res.end();return;}
    const range=byteRange(req.headers.range,size);
    if(range===false){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return;}
    const start=range?.start??0,end=range?.end??size-1;
    let body;
    if(variant)body=(await one(db,'SELECT substring(payload FROM $3 FOR $4) AS chunk FROM media_variants WHERE media=$1 AND w=$2',[key,w,start+1,end-start+1]))?.chunk;
    else if(m.storage_key&&!thumbnail&&storage.configured){
        try{body=range?await storage.range(m.storage_key,start,end,size,m.storage_provider||'supabase',db):await storage.get(m.storage_key,size,m.storage_provider||'supabase',db);}
        catch(err){if(!m.has_payload)throw err;}
    }
    if(body==null)body=(await one(db,'SELECT substring('+(thumbnail?'thumb':'payload')+' FROM $2 FOR $3) AS chunk FROM media WHERE id=$1',[key,start+1,end-start+1]))?.chunk;
    if(body==null||body.length!==end-start+1)fail(503,'Stored media unavailable.');
    res.setHeader('Content-Length',body.length);
    if(range){res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);}
    res.end(Buffer.from(body));
}
