import {readFile,readdir} from 'node:fs/promises';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {createApp} from '../src/server.mjs';
import {socketPath,localFetch} from '../test/transport.mjs';
export async function report(){
 const app=await createApp({dir:'memory://',worker:false});
 try{
  await new Promise(r=>app.server.listen(socketPath,r));
  const get=p=>localFetch('http://localhost'+p);
  const html=await (await get('/')).text(),boot=new Set(),files=[];
  async function visit(url){
    if(boot.has(url))return;boot.add(url);
    const js=await (await get(url)).text();
    for(const match of js.matchAll(/(?:^|\n)import\s+(?:[^;\n]+?\s+from\s+)?['"]([^'"]+)['"]/g))await visit(new URL(match[1],'http://localhost'+url).pathname+new URL(match[1],'http://localhost'+url).search);
  }
  for(const [,url] of html.matchAll(/src="(\/ui\/[^"]+\.js[^"]*)"/g))await visit(url);
  for(const [,url] of html.matchAll(/rel="modulepreload" href="([^"]+)"/g))await visit(url);
  const styles=[...html.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);
  let jsGzip=0,cssGzip=0;
  const index=new Map([...boot,...styles].map(url=>[url.split('?')[0],url]));
  for(const dir of ['ui','brand']){
    const names=await readdir(new URL('../public/'+dir+'/',import.meta.url));if(dir==='ui')names.push('app.css');
    for(const name of names.sort()){
      const path='/'+dir+'/'+name,url=index.get(path)||path,r=await get(url);if(!r.ok)continue;
      const raw=Buffer.from(await r.arrayBuffer()),gzip=gzipSync(raw).length,brotli=brotliCompressSync(raw).length;
      files.push({path,raw:raw.length,gzip,brotli,cache:r.headers.get('cache-control'),etag:!!r.headers.get('etag')});
      if(boot.has(url))jsGzip+=gzip;if(styles.includes(url))cssGzip+=gzip;
    }
  }
  return {bootRequests:1+boot.size+styles.length,bootModules:[...boot],jsGzip,cssGzip,files};
 }finally{await app.close();}
}
if(process.argv[1] && new URL(import.meta.url).pathname.endsWith('/'+process.argv[1].split(/[\\/]/).pop())){
 const r=await report();console.table(r.files);console.log(JSON.stringify({bootRequests:r.bootRequests,jsGzip:r.jsGzip,cssGzip:r.cssGzip}));
}
