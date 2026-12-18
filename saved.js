import {api,state,t,e,button,field,form,forms,actions,modal,toast,close,ico} from './common.js';

let owner, mode, collection, needle;
function reset(){
    owner=state.me.id;
    mode='saved';
    collection=needle='';
}
export async function library(listing) {
    if(owner!==state.me.id)reset();
    const version=state.version;
    const groups=mode==='saved' ? await api('collections',{}) : [];
    if(version!==state.version) return '';
    if(!groups.some(x=>x.collection===collection)) collection='';
    const named=groups.filter(x=>x.collection);
    const chip=(key,label,action,selected)=>button(action,label,
        'data-value="'+e(key)+'" aria-pressed="'+(key===selected)+'"',key===selected?'selected':'');
    const filters=named.length?'<div class="chips book-groups">'+chip('',t('All','Sve'),'bookGroup',collection)+
        named.map(x=>chip(x.collection,e(x.collection)+' · '+e(x.count),'bookGroup',collection)).join('')+'</div>':'';
    return `<div class="stack book-page">
        <div class="tabs">${chip('saved',ico('save')+t('Saved','Sačuvano'),'bookTab',mode)}
        ${chip('liked',ico('heart')+t('Liked','Sviđanja'),'bookTab',mode)}</div>
        ${form('bookFind',field('needle',t('Find a post','Pronađi objavu'),'search',{
           required:false,value:needle,attrs:'maxlength="80" placeholder="'+t('Caption, creator or place','Opis, autor ili mesto')+'"'
        }),ico('search')+t('Search','Pretraži'))}
        ${needle?button('bookClear',ico('close')+t('Clear search','Poništi pretragu'),'','linkbtn'):''}
        ${filters}
        ${await listing({mode,q:collection,needle},'grid')}
        </div>`;
}
actions.bookTab=el=>{mode=el.dataset.value;collection=needle='';return state.render();};
actions.bookGroup=el=>{collection=el.dataset.value;return state.render();};
actions.bookClear=()=>{needle='';return state.render();};
forms.bookFind=b=>{needle=b.needle.trim();return state.render();};

export async function saveDialog(x,updateCard) {
    const version=state.version;
    const groups=await api('collections',{}).catch(()=>[]);
    if(version!==state.version)return;
    const picks=groups.filter(c=>c.collection).map(c=>button('pickBook',e(c.collection),'data-value="'+e(c.collection)+'"')).join('');
    modal(x.saved?t('Manage saved post','Uredi sačuvanu objavu'):t('Save post','Sačuvaj objavu'),
        form('save',field('collection',t('Collection (optional)','Kolekcija (opciono)'),'text',{
            value:x.save_collection||'',required:false,attrs:'maxlength="80" autocomplete="off"'
        })+(picks?'<div class="chips book-groups">'+picks+'</div>':'')+
        '<input type="hidden" name="post" value="'+e(x.id)+'">',t('Save','Sačuvaj'))+
        (x.saved?button('unsave',t('Remove from saved','Ukloni iz sačuvanog'),'','linkbtn'):''));
    const commit=async (value,remove=false)=>{
        await api('reaction',{post:x.id,kind:'save',state:!remove,collection:value});
        if(version!==state.version)return;
        close();
        await updateCard(String(x.id));
        toast(remove?t('Removed from saved.','Uklonjeno iz sačuvanog.'):t('Saved to your library.','Objava je sačuvana.'));
    };
    forms.save=b=>commit(b.collection);
    actions.unsave=()=>commit('',true);
}
actions.pickBook=el=>{el.closest('form').elements.collection.value=el.dataset.value;};
