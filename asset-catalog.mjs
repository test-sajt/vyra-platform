import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {brotliCompressSync,gzipSync,constants} from 'node:zlib';
const digest=b=>createHash('sha256').update(b).digest('hex').slice(0,16);
const mime={woff2:'font/woff2',txt:'text/plain; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',png:'image/png',webp:'image/webp',html:'text/html; charset=utf-8',webmanifest:'application/manifest+json'};
const legacy=['social','style','redesign','product','premium'];
export async function assetCatalog(root,overrides=[]){
    const files=new Map();
    for(const dir of ['ui','brand'])for(const n of (await readdir(join(root,dir))).sort()){
        if(mime[n.split('.').pop()])files.set('/'+dir+'/'+n,await readFile(join(root,dir,n)));
    }
    const customTypes=new Map();
    for(const item of overrides)for(const ext of ['webp','png']){
        const path='/brand/'+item.name+'.'+ext;
        if(files.has(path)){files.set(path,Buffer.from(item.bytes));customTypes.set(path,item.mime);}
    }
    const css=legacy.map((name,i)=>'@layer '+(i<2?'base':'components')+'{\n'+files.get('/ui/'+name+'.css').toString().replace(/@import[^;]+;/g,'')+'\n}').join('\n');
    files.set('/ui/app.css',Buffer.from(css+'\n@layer screens{\n'+files.get('/ui/edition.css')+'\n}'));
    for(const n of ['index.html','sw.js','manifest.webmanifest','offline.html'])files.set('/'+n,await readFile(join(root,n)));
    const graph=digest([...files].map(([p,b])=>p+digest(b)).join('|'));
    const versioned=p=>p+'?v='+digest(graph+p);
    // Every module in a release points to the same dependency graph (including cycles).
    const rewrite=(s)=>s.replace(/(["'(])((?:\/ui\/|\/brand\/|\.\/)[\w.-]+\.(?:js|css|svg|png|webp|woff2))(?:\?v=[\w.-]+)?/g,(full,prefix,path)=>{
        const abs=path.startsWith('./')?'/ui/'+path.slice(2):path;
        return files.has(abs)?prefix+versioned(abs):full;
    });
    const catalog=new Map();
    for(const [p,original] of files){
        const ext=p.split('.').pop(),text=['html','css','js','webmanifest','svg'].includes(ext);
        const raw=text && !p.endsWith('supabase.js')?Buffer.from(rewrite(original.toString())):original;
        const variants={identity:raw};
        if(text && raw.length>=512){variants.gzip=gzipSync(raw);variants.br=brotliCompressSync(raw,{params:{[constants.BROTLI_PARAM_QUALITY]:4}});}
        catalog.set(p,{type:customTypes.get(p)||mime[ext],variants,tags:Object.fromEntries(Object.entries(variants).map(([k,b])=>[k,'"'+digest(b)+'"']))});
    }
    return (req,res,path)=>{
        const p=path==='/'?'/index.html':path,item=catalog.get(p);if(!item)return false;
        const immutable=/^\/(ui|brand)\//.test(p) && new URL(req.url,'http://local').searchParams.get('v')===versioned(p).split('=')[1];
        const weights=new Map(String(req.headers['accept-encoding']||'').split(',').map(v=>{const [name,q]=v.trim().split(/;\s*q=/);return [name,Number(q??1)];}));
        const codec=['br','gzip'].filter(k=>item.variants[k]&&(weights.get(k)??weights.get('*')??0)>0).sort((a,b)=>(weights.get(b)??weights.get('*')??0)-(weights.get(a)??weights.get('*')??0))[0]||'identity';
        const tag=item.tags[codec],buf=item.variants[codec];
        res.setHeader('Content-Type',item.type);res.setHeader('Vary','Accept-Encoding');res.setHeader('ETag',tag);
        res.setHeader('Cache-Control',immutable?'public, max-age=31536000, immutable':/^\/(ui|brand)\//.test(p)?'public, max-age=0, must-revalidate':'no-cache');
        if(codec!=='identity')res.setHeader('Content-Encoding',codec);
        if(String(req.headers['if-none-match']||'').split(',').some(t=>t.trim()==='*'||t.trim().replace(/^W\//,'')===tag)){res.statusCode=304;res.end();return true;}
        res.setHeader('Content-Length',buf.length);res.end(req.method==='HEAD'?undefined:buf);return true;
    };
}
