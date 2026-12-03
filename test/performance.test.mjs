import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createApp } from '../src/server.mjs';
import { acceptsGzip } from '../src/static-assets.mjs';
import { socketPath, localFetch as fetch } from './transport.mjs';
import { rows } from '../src/core.mjs';
test('gzip negotiation respects explicit refusal and wildcard',()=>{
 assert.equal(acceptsGzip('br, gzip;q=0.5'),true);
 assert.equal(acceptsGzip('gzip;q=0, *;q=1'),false);
 assert.equal(acceptsGzip('*;q=0.5'),true);
 assert.equal(acceptsGzip('br'),false);
});
test('public assets compress and revalidate without caching private responses',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'vyra-perf-'));let app;
 try{
  app=await createApp({dir,worker:false}); await new Promise(r=>app.server.listen(socketPath,r));
  const get=(path,headers={},method='GET')=>fetch('http://localhost'+path,{headers,method});
  const source=await readFile(new URL('../public/ui/supabase.js',import.meta.url));
  const plain=await get('/ui/supabase.js'); assert.equal(plain.status,200); assert.deepEqual(Buffer.from(await plain.arrayBuffer()),source);
  const gz=await get('/ui/supabase.js',{'Accept-Encoding':'gzip'});assert.equal(gz.headers.get('content-encoding'),'gzip');assert.match(gz.headers.get('vary'),/Accept-Encoding/i);assert.match(gz.headers.get('cache-control'),/must-revalidate/);
  const compressed=Buffer.from(await gz.arrayBuffer());assert.deepEqual(gunzipSync(compressed),source);assert.ok(compressed.length<source.length);console.log(`Static JS: ${source.length} bytes plain, ${compressed.length} bytes gzip`);
  const tag=gz.headers.get('etag');assert.notEqual(tag,plain.headers.get('etag'));
  const cached=await get('/ui/supabase.js',{'Accept-Encoding':'gzip','If-None-Match':'W/'+tag});assert.equal(cached.status,304);assert.equal((await cached.arrayBuffer()).byteLength,0);
  const variant=await get('/ui/supabase.js',{'Accept-Encoding':'gzip;q=0','If-None-Match':tag});assert.equal(variant.status,200);assert.equal(variant.headers.get('content-encoding'),null);await variant.arrayBuffer();
  const head=await get('/ui/supabase.js',{'Accept-Encoding':'gzip'},'HEAD');assert.equal(Number(head.headers.get('content-length')),compressed.length);assert.equal((await head.arrayBuffer()).byteLength,0);
  for(const path of ['/','/sw.js','/manifest.webmanifest']){const r=await get(path);assert.equal(r.headers.get('cache-control'),'no-cache');assert.ok(r.headers.get('etag'));assert.equal((await get(path,{'If-None-Match':r.headers.get('etag')})).status,304);}
  for(const path of ['/api/bootstrap','/media/invalid','/thumb/invalid']){const r=await get(path,{'If-None-Match':'*','Accept-Encoding':'gzip'});assert.notEqual(r.status,304);assert.equal(r.headers.get('cache-control'),'no-store');await r.arrayBuffer();}
  const indexes=await rows(app.db,"SELECT indexname FROM pg_indexes WHERE indexname IN ('notices_unread_recipient','reactions_actor_kind_post','sessions_uid_expires','boundaries_reverse','collaborations_member_accepted','drafts_actor_id','posts_live_kind_id')");assert.equal(indexes.length,7);
 }finally{if(app)await app.close();await rm(dir,{recursive:true,force:true});}
});
