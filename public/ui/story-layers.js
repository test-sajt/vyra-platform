import {t,e} from './common.js';
const colors={white:'#fff',black:'#161322',cyan:'#80f4ff',pink:'#ff95d4',gold:'#ffdd85',violet:'#c3a7ff'};
const fonts=['system-ui','Georgia','monospace','cursive','Impact','Trebuchet MS'];
const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
export function paintLayers(doc){
    if(!doc?.items)return '';
    return doc.items.map((item,i)=>{
        const color=colors[item.color]||colors.white;
        if(item.type==='stroke')return '<svg class="story-ink '+e(item.pen)+'" data-layer="'+i+'" viewBox="0 0 1000 1000" preserveAspectRatio="none"><polyline fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-linecap="round" stroke-width="'+e(item.width*2)+'" points="'+e(item.points.map(([x,y])=>[x*1000,y*1000].join(',')).join(' '))+'"/></svg>';
        const label=item.type==='countdown'?t('Days left','Preostalo dana')+' · '+Math.max(0,Math.ceil((Date.parse(item.text)-Date.now())/86400000)):item.text;
        return '<span data-layer="'+i+'" class="story-layer '+e(item.style)+'" style="left:'+e(item.x*100)+'%;top:'+e(item.y*100)+'%;color:'+color+';font-family:'+e(fonts[item.font]||fonts[0])+';text-align:'+e(item.align)+';transform:translate(-50%,-50%) rotate('+e(item.rotation)+'deg) scale('+e(item.scale)+')">'+e(label)+'</span>';
    }).join('');
}
export const blankLayers=()=>({v:1,background:'night',items:[]});
export function layerTools(){
    const select=(id,label,opts)=>'<label>'+e(label)+'<select data-tool="'+id+'">'+opts.map(([k,v])=>'<option value="'+e(k)+'">'+e(v)+'</option>').join('')+'</select></label>';
    return '<details class="layer-tools accordion"><summary>'+t('Story editor','Uredi priču')+'</summary><div class="stack">'+
        '<label>'+t('Text or sticker','Tekst ili nalepnica')+'<input maxlength="280" data-tool="text"></label><div class="layer-options">'+
        select('type',t('Layer','Sloj'),[['text',t('Text','Tekst')],['emoji','Emoji'],['mention','@'],['location',t('Location','Mesto')],['time',t('Time','Vreme')],['countdown',t('Countdown date','Datum odbrojavanja')]])+
        select('font',t('Font','Font'),fonts.map((v,i)=>[i,v]))+select('color',t('Color','Boja'),Object.keys(colors).map((v,i)=>[v,[t('White','Bela'),t('Black','Crna'),t('Cyan','Tirkizna'),t('Pink','Roze'),t('Gold','Zlatna'),t('Violet','Ljubičasta')][i]]))+
        select('style',t('Style','Stil'),[['plain',t('Plain','Običan')],['pill',t('Pill','Pozadina')],['outline',t('Outline','Kontura')]])+
        select('align',t('Alignment','Poravnanje'),[['center',t('Center','Centar')],['left',t('Left','Levo')],['right',t('Right','Desno')]])+
        select('background',t('Background','Pozadina'),[['night',t('Night','Noć')],['aurora',t('Aurora','Polarna svetlost')],['berry',t('Berry','Bobice')],['sunset',t('Sunset','Zalazak')]])+
        select('pen',t('Brush','Četkica'),[['off',t('Move','Pomeri')],['pen',t('Pen','Olovka')],['highlighter',t('Highlighter','Marker')],['neon',t('Neon','Neon')],['erase',t('Eraser','Gumica')]])+'</div>'+
        '<label>'+t('Size','Veličina')+'<input data-tool="size" type="range" min="0.3" max="4" step=".1" value="1"></label><label>'+t('Rotation','Rotacija')+'<input data-tool="rotation" type="range" min="-180" max="180" value="0"></label>'+
        '<div class="chips">'+[['add',t('Add layer','Dodaj sloj')],['undo',t('Undo','Poništi')],['redo',t('Redo','Ponovi')],['remove',t('Delete layer','Obriši sloj')]].map(([a,l])=>'<button type="button" data-edit="'+a+'">'+e(l)+'</button>').join('')+'</div></div></details>';
}
export function mountLayers(zone,tools,doc,onChange){
    const canvas=document.createElement('div');canvas.className='layer-canvas';zone.append(canvas);
    const trash=document.createElement('span');trash.className='layer-trash';trash.hidden=true;trash.textContent=t('Drop to delete','Pusti za brisanje');zone.append(trash);
    let selected=-1,history=[],future=[],gesture,second;
    const field=k=>tools.querySelector('[data-tool="'+k+'"]');
    const val=k=>field(k).value;
    const save=()=>{history.push(JSON.stringify(doc));if(history.length>40)history.shift();future=[];};
    function render(){canvas.innerHTML=paintLayers(doc);zone.dataset.background=doc.background;onChange(doc);}
    function xy(ev){const b=canvas.getBoundingClientRect();return [limit((ev.clientX-b.left)/b.width,0,1),limit((ev.clientY-b.top)/b.height,0,1)];}
    function setSelected(index){
        selected=index;const i=doc.items[index];if(!i||i.type==='stroke')return;
        for(const key of ['color','font','align','style','rotation'])field(key).value=i[key];
        field('size').value=i.scale;field('text').value=i.text;field('type').value=i.type;
    }
    tools.addEventListener('click',ev=>{
        const a=ev.target.closest('[data-edit]')?.dataset.edit;if(!a)return;
        if(a==='undo'||a==='redo'){
            const from=a==='undo'?history:future,to=a==='undo'?future:history;if(!from.length)return;
            to.push(JSON.stringify(doc));Object.assign(doc,JSON.parse(from.pop()));selected=-1;
        }else if(a==='remove' && selected>=0){save();doc.items.splice(selected,1);selected=-1;}
        else if(a==='add' && doc.items.length<40){
            const type=val('type');let text=val('text').trim();
            if(type==='time')text=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
            if(type==='countdown'){const end=Date.parse(text);if(!Number.isFinite(end))return;text=new Date(end).toISOString();}
            if(!text)return;save();doc.items.push({type,text,x:.5,y:.5,scale:+val('size'),rotation:+val('rotation'),font:+val('font'),color:val('color'),align:val('align'),style:val('style')});selected=doc.items.length-1;
        }
        render();
    });
    tools.addEventListener('change',ev=>{
        const k=ev.target.dataset.tool;if(!k)return;
        if(k==='background'){save();doc.background=val(k);}
        else if(doc.items[selected]&&['size','rotation','color','font','style','align'].includes(k)){save();doc.items[selected][k==='size'?'scale':k]=['size','rotation','font'].includes(k)?+val(k):val(k);}
        render();
    });
    canvas.onpointerdown=ev=>{
        const [x,y]=xy(ev),id=Number(ev.target.closest('[data-layer]')?.dataset.layer ?? -1);
        if(gesture && selected>=0 && gesture.id!==ev.pointerId && !gesture.pen){
            const item=doc.items[selected],dx=x-gesture.x,dy=y-gesture.y;second={id:ev.pointerId,angle:Math.atan2(dy,dx),dist:Math.max(.01,Math.hypot(dx,dy)),scale:item.scale,rotation:item.rotation};
            canvas.setPointerCapture(ev.pointerId);return;
        }
        if(val('pen')==='erase'){if(id>=0){save();doc.items.splice(id,1);selected=-1;render();}return;}
        const pen=val('pen')!=='off';if(!pen && id<0)return;
        if(pen && doc.items.length>=40)return;save();
        if(pen){doc.items.push({type:'stroke',x:0,y:0,scale:1,rotation:0,color:val('color'),pen:val('pen'),width:Math.ceil(+val('size')*3),points:[[x,y],[x,y]]});selected=doc.items.length-1;}
        else{setSelected(id);if(doc.items[id].type==='stroke')return;}
        trash.hidden=pen;gesture={id:ev.pointerId,x,y,pen};canvas.setPointerCapture(ev.pointerId);
    };
    canvas.onpointermove=ev=>{
        if(!gesture)return;const item=doc.items[selected];if(!item)return;
        const [x,y]=xy(ev);
        if(second?.id===ev.pointerId){
            const dx=x-gesture.x,dy=y-gesture.y;item.scale=limit(second.scale*Math.hypot(dx,dy)/second.dist,.3,4);
            item.rotation=limit(second.rotation+(Math.atan2(dy,dx)-second.angle)*180/Math.PI,-360,360);
        }else if(gesture.id===ev.pointerId){
            if(gesture.pen){if(item.points.length<500)item.points.push([x,y]);}
            else{item.x=limit(item.x+x-gesture.x,0,1);item.y=limit(item.y+y-gesture.y,0,1);}
            Object.assign(gesture,{x,y});
        }
        render();
    };
    canvas.onpointerup=canvas.onpointercancel=ev=>{if(second?.id===ev.pointerId){second=null;return;}if(ev.type==='pointerup' && gesture && !gesture.pen && !trash.hidden){const r=trash.getBoundingClientRect();if(ev.clientX>=r.left&&ev.clientX<=r.right&&ev.clientY>=r.top&&ev.clientY<=r.bottom){doc.items.splice(selected,1);selected=-1;render();}}trash.hidden=true;gesture=null;second=null;};
    canvas.innerHTML=paintLayers(doc);zone.dataset.background=doc.background;
}
