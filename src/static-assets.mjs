import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
const compress=promisify(gzip), maxBytes=2*1024*1024;
export function acceptsGzip(value='') {
 const weights=new Map();
 for(const part of String(value).split(',')) {
  const [coding,...params]=part.trim().toLowerCase().split(';');
  const q=params.find(x=>/^\s*q\s*=/.test(x));
  const weight=q?Number(q.split('=')[1]):1;
  weights.set(coding.trim(),Number.isFinite(weight)&&weight>=0&&weight<=1?weight:0);
 }
 return (weights.get('gzip')??weights.get('*')??0)>0;
}
// Only public, disk-backed JS and CSS are passed to this helper.
export function createStaticAssets() {
 const cache=new Map(); let size=0;
 return async function serve(req,res,file,mime) {
  const s=await stat(file), key=`${s.size}:${s.mtimeMs}:${s.ctimeMs}`;
  let item=cache.get(file);
  if(!item||item.key!==key) {
   const raw=await readFile(file), gz=raw.length>=1024?await compress(raw):null;
   const tag=b=>'"'+createHash('sha256').update(b).digest('base64url')+'"';
   item={key,raw,gz,rawTag:tag(raw),gzTag:gz&&tag(gz),bytes:raw.length+(gz?.length||0)};
   const old=cache.get(file);
   if(old){size-=old.bytes;cache.delete(file);}
   if(item.bytes<=maxBytes){
    while(size+item.bytes>maxBytes&&cache.size){const first=cache.keys().next().value;size-=cache.get(first).bytes;cache.delete(first);}
    cache.set(file,item);size+=item.bytes;
   }
  } else {cache.delete(file);cache.set(file,item);}
  const zipped=item.gz&&acceptsGzip(req.headers['accept-encoding']);
  const data=zipped?item.gz:item.raw, etag=zipped?item.gzTag:item.rawTag;
  res.setHeader('Content-Type',mime);res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
  res.setHeader('Vary','Accept-Encoding');res.setHeader('ETag',etag);
  if(zipped)res.setHeader('Content-Encoding','gzip');
  if(String(req.headers['if-none-match']||'').split(',').some(t=>t.trim()==='*'||t.trim().replace(/^W\//,'')===etag)){res.statusCode=304;res.end();return;}
  res.setHeader('Content-Length',data.length);res.end(req.method==='HEAD'?undefined:data);
 };
}
