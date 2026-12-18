import {state,api,actions,forms,t,e,field,form,button,ico,person,check,refresh,toast,empty} from './common.js';

let timer, serial=0, searchTerm='', owner, grid, lastTag;
const attr=(key,value)=>'data-'+key+'="'+e(value)+'"';
const discoveryTopics = () => [['art',t('Art','Umetnost')],['gaming',t('Gaming','Igre')],['music',t('Music','Muzika')],['science',t('Science','Nauka')],['technology',t('Technology','Tehnologija')],['history',t('History','Istorija')],['nature',t('Nature','Priroda')],['books',t('Books','Knjige')],['sports',t('Sports','Sport')],['cooking',t('Cooking','Kuvanje')],['photography',t('Photography','Fotografija')],['education',t('Education','Obrazovanje')]];
function discoveryControls() {
    const s=state.me.settings||{}, active=s.recommendations==='on', selected=Array.isArray(s.discoveryTopics)?s.discoveryTopics:[];
    return '<details class="panel accordion"><summary>'+t('Discovery preferences','Podešavanja preporuka')+'</summary>'+form('discoveryPrefs',check('enabled',t('Enable personalized recommendations','Uključi personalizovane preporuke'),active)+'<p class="subtle">'+t('Choose topics voluntarily. New accounts see recent public posts without tracking. Save with recommendations disabled to show only followed accounts on Home. We match chosen hashtags, not private messages.','Dobrovoljno izaberi teme. Novi nalozi vide skorašnje javne objave bez praćenja aktivnosti. Sačuvaj sa isključenim preporukama za prikaz samo praćenih naloga na početnoj. Koristimo izabrane oznake, ne privatne poruke.')+'</p>'+discoveryTopics().map(([k,l])=>check('topic_'+k,l+' (#'+k+')',selected.includes(k))).join(''),t('Save preferences','Sačuvaj podešavanja'))+button('discoveryReset',t('Reset recommendations','Resetuj preporuke'))+'</details>';
}
forms.discoveryPrefs = async b => {
    await api('discoverySettings',{enabled:b.enabled==='on',topics:discoveryTopics().map(([k])=>k).filter(k=>b['topic_'+k]==='on')});
    await refresh(); await state.render();
};
actions.discoveryReset = async () => {await api('resetRecommendations',{});await refresh();await state.render();};

function nextPage(posts,term){
    return posts.length===20 ? button('moreResults',t('Load more','Učitaj još'),attr('cursor',posts.at(-1).id)+' '+attr('term',term)) : '';
}
async function results(q) {
    const term=q.trim(), tag=term.startsWith('#'), current=state.version;
    const [allPeople, posts, spotlight] = await Promise.all([
        tag?[]:term ? api('people', {q:term}) : api('discoveryCreators',{}),
        api('feed', {mode:'explore',q:term}),
        term ? [] : api('creatorSpotlight',{})
    ]);
    if(current!==state.version)return '';
    const people=allPeople.filter(x=>!spotlight.some(s=>s.account.id===x.account.id));
    const head=spotlight.length ? '<section class="panel stack"><h3>'+t('Creator Spotlight','Predstavljamo kreatore')+'</h3>'+spotlight.map(x=>person(x.account)).join('')+'</section>' : '';
    const accounts=people.length?'<h3>'+(term?t('Accounts','Nalozi'):t('Discover creators','Otkrij kreatore'))+'</h3>'+people.map(x=>person(x.account)).join(''):'';
    const tiles=posts.length?'<h3>'+(tag?e(term):term?t('Photos and videos','Fotografije i video'):t('Recent posts','Najnovije objave'))+'</h3>'+grid(posts)+nextPage(posts,term):'';
    return '<div class="stack">'+(head+accounts+tiles || empty('search', term?t('No matches','Nema rezultata'):t('Discover VYRA','Istraži VYRA'),term?t('Try another word or username.','Probaj drugu reč ili korisničko ime.'):t('Search for a friend by username.','Pronađi prijatelja po korisničkom imenu.')))+'</div>';
}
actions.moreResults=async el=>{
    const ticket=serial, term=el.dataset.term;
    el.disabled=true;
    try{
        const list=await api('feed',{mode:'explore',q:term,cursor:el.dataset.cursor});
        if(ticket!==serial || !el.isConnected)return;
        el.previousElementSibling.insertAdjacentHTML('beforeend',grid(list));
        el.outerHTML=nextPage(list,term);
    }finally{el.disabled=false;}
};
function historyList(list){
    if(!list.length)return '';
    return '<div class="row spread"><h3>'+t('Recent searches','Nedavne pretrage')+'</h3>'+button('clearHistory',t('Clear all','Obriši sve'),'','linkbtn')+'</div><div class="chips">'+
        list.map(x=>'<div class="query-chip">'+button('historyTerm',e(x.term),attr('term',x.term))+
        button('forgetTerm',ico('close'),attr('term',x.term)+' aria-label="'+e(t('Remove ','Ukloni ')+x.term)+'"')+'</div>').join('')+'</div>';
}
export async function explore(renderGrid,arg) {
    grid=renderGrid;
    clearTimeout(timer);++serial;
    if(owner!==state.me.id || lastTag!==arg){
        owner=state.me.id;
        lastTag=arg;
        searchTerm=arg?.startsWith('#')?arg.slice(0,80):'';
    }
    const [history,trends,initial]=await Promise.all([api('history',{}),api('trends',{}),results(searchTerm)]);
    return '<div class="stack explore-screen">'+form('search',field('q',t('Search people, captions, hashtags or audio','Pretraži ljude, opise, oznake ili zvuk'),'search',{value:searchTerm,required:false,attrs:'id="searchQ" placeholder="@ · # · VYRA" maxlength="80" autocomplete="off"'}),ico('search')+t('Search','Pretraži'))+
        '<div id="recent">'+historyList(history)+'</div>'+
        (trends.length?'<div class="chips">'+trends.map(x=>button('historyTerm','#'+e(x.tag)+' · '+e(x.count),attr('term','#'+x.tag))).join('')+'</div>':'')+
        discoveryControls()+'<div id="results" aria-live="polite">'+initial+'</div></div>';
}
async function change(q,record) {
    const view=document.querySelector('#results'), input=document.querySelector('#searchQ');
    if(!view||!input)return;
    clearTimeout(timer);
    const ticket=++serial;
    searchTerm=q;
    if(input.value!==q)input.value=q;
    view.setAttribute('aria-busy','true');
    try {
        const [html,history]=await Promise.all([results(q),record&&q.trim()?api('history',{term:q.trim()}):null]);
        if(ticket!==serial || !view.isConnected)return;
        view.innerHTML=html;
        if(history) document.querySelector('#recent').innerHTML=historyList(history);
    } finally { if(ticket===serial)view.removeAttribute('aria-busy'); }
}
forms.search=b=>change(b.q,true);
actions.historyTerm=el=>change(el.dataset.term,true);
actions.clearHistory=actions.forgetTerm=async el=>{
    const host=el.closest('#recent');
    const list=await api('history',el.dataset.term?{remove:el.dataset.term}:{clear:true});
    if(host?.isConnected)host.innerHTML=historyList(list);
};
document.addEventListener('input',ev=>{
    if(ev.target.id!=='searchQ')return;
    clearTimeout(timer); ++serial;
    const input=ev.target;
    timer=setTimeout(()=>{if(input.isConnected)change(input.value,false).catch(err=>toast(err.message));},260);
});
