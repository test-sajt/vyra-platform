// Execute real startup modules against controlled DOM and network stubs. No live providers.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const scenario=process.argv[2], guest=scenario==='guest', password=scenario==='password', reload=scenario==='reload', error=scenario==='error';
const me={id:'test-user',name:'Test',username:'test',role:'user',settings:{}};
const writes=[],calls=[];
let html='',contentHtml='';
const root={get innerHTML(){return html;},set innerHTML(v){html=v;writes.push(v);},querySelector(s){return s==='.boot-screen'&&html.includes('boot-screen')?{}:null;}};
const content={set innerHTML(v){contentHtml=v;}};
const dialog={open:false,close(){this.open=false;},showModal(){this.open=true;},addEventListener(){}};
const toast={textContent:''};
globalThis.document={querySelector(s){return {'#root':root,'#dialog':dialog,'#toast':toast,'#content':content}[s]||null;},querySelectorAll(){return [];},documentElement:{dataset:{}},addEventListener(){},hidden:false};
globalThis.localStorage={getItem(){return 'en';}};
globalThis.location=new URL('https://example.test/'+(password?'#auth':reload?'#profile':guest?'':'?auth=return'));
globalThis.history={replaceState(_a,_b,path){globalThis.location=new URL(path,location.href);}};
globalThis.window={addEventListener(){},supabase:{createClient(){return {auth:{getSession:async()=>({data:{session:{access_token:'mock'}}}),signInWithPassword:async()=>({data:{session:{access_token:'mock'}}})}};}}};
globalThis.EventSource=class{addEventListener(){}};
globalThis.setInterval=()=>0;
const response=v=>Response.json(v);
globalThis.fetch=async (path,init)=>{
 calls.push(path);
 switch(path){
 case '/api/bootstrap':return response({me:reload?me:null,hosted:{url:'https://mock.test',key:'mock'},positions:[],allPositions:[]});
 case '/api/exchange':assert.equal(JSON.parse(init.body).access,'mock');return error?Response.json({error:'Test failure'},{status:401}):response(scenario==='mfa'?{mfa:true,factor:'test-factor'}:scenario==='onboard'?{onboard:true}:scenario==='suspended'?{suspended:true,appealToken:'mock-appeal'}:{ok:true,me});
 case '/api/suspensionAppealHistory':assert.equal(JSON.parse(init.body).token,'mock-appeal');return response([]);
 case '/api/summary':return response({});
 case '/api/feed':return response([]);
 case '/api/profile':return response({account:me,allowed:false,following:null});
 default:throw Error('Unexpected fetch '+path);
 }
};
const original=await readFile(new URL('../public/index.html',import.meta.url),'utf8');assert.ok(!original.includes('class="art"'));
await import('../public/ui/start.js');
if(password)await (await import('../public/ui/common.js')).forms.auth({email:'test@example.test',password:'test'});
if(guest){assert.match(html,/class="welcome-hero"/);assert.match(html,/Grow with us/);assert.match(html,/href="#register"/);assert.match(html,/href="#auth"/);assert.doesNotMatch(html,/class="art"/);}
else {assert.ok(!writes.some(v=>v.includes('class="welcome-hero"') || v.includes('class="art"')),'guest poster flashed');if(error){assert.match(html,/Test failure/);assert.match(html,/Try again/);}else if(scenario==='mfa'){assert.equal(dialog.open,true);assert.match(dialog.innerHTML,/signInMFA/);}else if(scenario==='suspended'){assert.equal(dialog.open,true);assert.match(dialog.innerHTML,/suspendedAppeal/);assert.doesNotMatch(html,/class="shell(?: |")/);}else if(scenario==='onboard'){assert.match(html,/data-form="onboard"/);}else{assert.match(html,/class="shell(?: |")/);assert.equal(writes.filter(v=>v.includes('class="shell ')).length,1);assert.ok(contentHtml);if(!reload){assert.equal(location.hash,'#home');assert.match(html,/home-heading.*brand.*VYRA.*home-title.*Home/);assert.doesNotMatch(contentHtml,/home-cover|season-cover/);assert.match(contentHtml,/snow-switch/);assert.match(contentHtml,/Recommended profiles/);}}}
assert.equal(calls.filter(p=>p==='/api/bootstrap').length,1);assert.equal(calls.filter(p=>p==='/api/exchange').length,guest||reload?0:1);
console.log('PASS',scenario);
