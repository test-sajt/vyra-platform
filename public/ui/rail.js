import {state,t,e,api,person} from './common.js';
export function seasonCover() {
    const names = {winter:t('Winter','Zima'), spring:t('Spring','Proleće'), summer:t('Summer','Leto'), autumn:t('Autumn','Jesen')};
    const date = new Intl.DateTimeFormat(state.lang === 'sr' ? 'sr-Latn' : 'en-GB', {month:'long',day:'numeric', timeZone:'Europe/Belgrade'}).format(new Date());
    return '<div class="season-cover"><small>'+e(date)+'</small>'+Object.entries(names).map(([key,label])=>'<strong class="edition-season" data-label="'+key+'">'+e(label)+'</strong>').join('')+'</div>';
}
export async function fillRail(rail,{showSeason=true}={}) {
    const user=state.me;
    if(!rail||!user)return;
    if(window.innerWidth<1024){
        const query=matchMedia('(min-width:1024px)');
        const listener=()=>{query.removeEventListener('change',listener);if(rail.isConnected)void fillRail(rail,{showSeason});};
        const abort=new AbortController();window.addEventListener('hashchange',()=>{abort.abort();},{once:true,signal:abort.signal});
        query.addEventListener('change',listener,{once:true,signal:abort.signal});return;
    }
    const [creators,streaks] = await Promise.all([api('discoveryCreators',{}).catch(()=>[]),api('myStreaks',{}).catch(()=>[])]);
    if (!rail.isConnected || state.me?.id !== user.id) return;
    const people=(Array.isArray(creators)?creators:[]).map(x=>x.account||x).filter(x=>x.id&&x.id!==user.id).slice(0,3);
    rail.innerHTML=(showSeason?seasonCover():'')+'<section class="rail-card"><h2>'+t('Discover people','Otkrij ljude')+'</h2>'+people.map(x=>person(x)).join('')+'<a href="#explore">'+t('Explore accounts','Istraži naloge')+' →</a></section>'+
      (streaks.length?'<section class="rail-card"><h2>'+t('Your streaks','Tvoje vatrice')+'</h2>'+streaks.map(x=>'<p><a href="#room/'+e(x.id)+'">'+e(x.name)+' <span class="streak">🔥 '+e(x.count)+'</span></a></p>').join('')+'</section>':'') + '<footer class="rail-footer"><a href="#about">'+t('About VYRA','O platformi')+'</a><a href="#help">'+t('Help center','Pomoć')+'</a></footer>';
}
