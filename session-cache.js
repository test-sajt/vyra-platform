// The account scope lives only in this page. A fresh load must bootstrap with the server.
let user,token;
function post(message){globalThis.navigator?.serviceWorker?.controller?.postMessage(message);}
export function changeCacheUser(id) {
    if(id===user)return;
    if(token)post({type:'vyra-forget',token});
    user=id; token=id && crypto.randomUUID();
    if(token)post({type:'vyra-scope',token});
}
export function readRequest(path,body){
    // Keep search text and private collection names out of request URLs and proxy logs.
    if(body?.q || body?.needle || ['saved','liked','archive','scheduled'].includes(body?.mode))return null;
    if(!globalThis.navigator?.serviceWorker?.controller || !token || !['feed','profile'].includes(path))return null;
    const q=new URLSearchParams();
    for(const [k,v] of Object.entries(body||{})){if(v!==null && v!==undefined)q.set(k,String(v));}
    return {url:'/api/'+path+'?'+q,init:{headers:{'X-Vyra-Read-Scope':token}}};
}

if(typeof window!=='undefined')globalThis.navigator?.serviceWorker?.addEventListener?.('controllerchange',()=>{if(token)post({type:'vyra-scope',token});});
