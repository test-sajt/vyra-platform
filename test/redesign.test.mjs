import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {landingPage} from '../public/ui/landing.js';
for(const lang of ['en','sr'])test(`landing ${lang}: real navigation, no founder photo or fabricated founding count`,()=>{
 const html=landingPage((en,sr)=>lang==='en'?en:sr,()=>'<svg aria-hidden="true"></svg>',()=>'<section class="careers"></section>');
 assert.match(html,lang==='en'?/Grow with us\./:/Porasti zajedno sa nama\./);
 assert.match(html,/href="#register"/);assert.match(html,/href="#auth"/);
 assert.match(html,/The Founding 1000/);assert.match(html,lang==='en'?/IN DEVELOPMENT/:/U RAZVOJU/);
 assert.doesNotMatch(html,/vyra-(mobile|desktop)\.|class="enter"|remaining|preostalo|\d+\s*\/\s*1[.,]?000/);
 assert.match(html,/aria-labelledby="welcome-heading"/);
});
test('redesign CSS loaded last and supports reduced motion, small screens and both themes',async()=>{
 const html=await readFile('public/index.html','utf8');const css=await readFile('public/ui/redesign.css','utf8');
 assert.ok(html.includes('/ui/app.css') && html.indexOf('/ui/app.css')>html.indexOf('/ui/tokens.css'));
 for(const token of ['prefers-reduced-motion','data-motion=reduce','data-theme=light','max-width:360px','max-width:650px'])assert.ok(css.includes(token));
});
