import {one,fail} from './core.mjs';
const colors=['white','black','cyan','pink','gold','violet'];
const kinds=['text','emoji','mention','location','time','countdown','stroke'];
export async function validateLayers(d,uid,doc){
    if(!doc || doc.v!==1 || !['night','aurora','berry','sunset'].includes(doc.background) || !Array.isArray(doc.items) || doc.items.length>40 || Buffer.byteLength(JSON.stringify(doc))>32768) fail(400,'Invalid story layers.');
    const bounded=(n,min,max)=>typeof n==='number' && Number.isFinite(n) && n>=min && n<=max;
    const items=[];
    for(const item of doc.items){
        if(!item || !kinds.includes(item.type) || !bounded(item.x,0,1) || !bounded(item.y,0,1) || !bounded(item.scale,.3,4) || !bounded(item.rotation,-360,360) || !colors.includes(item.color))fail(400,'Invalid story layer.');
        const base={type:item.type,x:item.x,y:item.y,scale:item.scale,rotation:item.rotation,color:item.color};
        if(item.type==='stroke'){
            if(!['pen','highlighter','neon'].includes(item.pen)||!bounded(item.width,1,20)||!Array.isArray(item.points)||item.points.length<2||item.points.length>500||!item.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>bounded(n,0,1))))fail(400,'Invalid drawing.');
            items.push({...base,pen:item.pen,width:item.width,points:item.points});continue;
        }
        if(typeof item.text!=='string'||item.text.length>280||!item.text.trim()||!Number.isInteger(item.font)||!bounded(item.font,0,5)||!['plain','pill','outline'].includes(item.style)||!['left','center','right'].includes(item.align))fail(400,'Invalid story text.');
        if(item.type==='countdown' && !Number.isFinite(Date.parse(item.text)))fail(400,'Invalid countdown date.');
        if(item.type==='mention' && !await one(d,'SELECT id FROM profiles WHERE lower(username)=lower($2) AND active AND NOT suspended AND permitted($1,id) AND NOT blocked($1,id)',[uid,item.text.replace(/^@/,'')]))fail(400,'Mention unavailable.');
        items.push({...base,text:item.text,font:item.font,style:item.style,align:item.align});
    }
    return {v:1,background:doc.background,items};
}
