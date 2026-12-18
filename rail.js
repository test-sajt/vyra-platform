import {state,t,e,api,person,ico} from './common.js';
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
    // Only request trends for the desktop home screen. Other routes keep their season cover.
    const [creators,streaks,trends] = await Promise.all([
        !user.teen && user.settings?.recommendations==='on'?api('discoveryCreators',{}).catch(()=>[]):[],
        user.settings?.streaks==='off'?[]:api('myStreaks',{}).catch(()=>[]),
        showSeason?[]:api('trends',{}).catch(()=>[])
    ]);
    if (!rail.isConnected || state.me?.id !== user.id) return;
    const people=creators.map(x=>x.account||x).filter(x=>x.id&&x.id!==user.id).slice(0,3);
    const shortcuts=`<section class="rail-card create-shortcuts">
        <h2>${t('Create','Kreiraj')}</h2>
        <div>${[['post','photo',t('Post','Objava')],['story','camera',t('Story','Priča')],['reel','reels','Reel']].map(([path,icon,label])=>`<a href="#create/${path}">${ico(icon)}${label}</a>`).join('')}</div>
    </section>`;
    const trending=trends.length?`<section class="rail-card weekly">
        <h2>${t('This week','Ove nedelje')}</h2>
        ${trends.slice(0,5).map(x=>`<a href="#search/${encodeURIComponent('#'+x.tag)}"><span>#${e(x.tag)}</span><small>${e(x.count)}</small></a>`).join('')}
    </section>`:'';
    const connections=people.length || !trending ? `<section class="rail-card">
        <h2>${t('Discover people','Otkrij ljude')}</h2>${people.map(x=>person(x)).join('')}
        <a href="#explore">${t('Explore accounts','Istraži naloge')} →</a></section>`:'';
    rail.innerHTML=(showSeason?seasonCover():shortcuts)+trending+connections+
      (streaks.length?'<section class="rail-card"><h2>'+t('Your streaks','Tvoje vatrice')+'</h2>'+streaks.map(x=>'<p><a href="#room/'+e(x.id)+'">'+e(x.name)+' <span class="streak">🔥 '+e(x.count)+'</span></a></p>').join('')+'</section>':'') +
      '<footer class="rail-footer"><a href="#about">'+t('About VYRA','O platformi')+'</a><a href="#help">'+t('Help center','Pomoć')+'</a></footer>';
}
