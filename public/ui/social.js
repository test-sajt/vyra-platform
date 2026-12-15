import {virtualize} from './long-lists.js';
import {paintLayers} from './story-layers.js';
import {seasonCover,fillRail} from './rail.js';
import {snowEnabled,setSnowEnabled} from './season.js';
import {groupNotices} from './activity-utils.js';
import {profileExtras,connectionsPage,circlesPage,circlePage} from './exclusive.js';
import { state, root, t, e, ico, brand, button, ib, person, avatar, accountName, roleTitle, VerifiedBadge, actions, forms, field, check, form, modal, close, empty, toast, api, refresh, go, copy, dlg } from './common.js';
const labels = () => ({ creator: t('Creator Studio','Studio za kreatore'), connections: t('Connections','Veze'), circles: t('Circles & Memories','Krugovi i uspomene'), circle: t('Circle','Krug'), home: t('Home', 'Početna'), explore: t('Explore', 'Istraži'), search: t('Search', 'Pretraga'), create: t('Create', 'Kreiraj'), reels: t('Reels', 'Reels'), profile: t('Profile', 'Profil'), messages: t('Messages', 'Poruke'), notifications: t('Activity', 'Aktivnost'), settings: t('Settings', 'Podešavanja'), about: t('About us', 'O nama'), staff: t('Control Center', 'Kontrolni centar'), item: t('Post', 'Objava'), room: t('Conversation', 'Razgovor') });
export const main = () => document.querySelector('#content');
const link = (k, p) => '<a class="navlink ' + (k === p ? 'active' : '') + '" aria-label="'+e(labels()[k])+'" href="#' + k + '" ' + (k === p ? 'aria-current="page"' : '') + '>' + ico(k) + '<span>' + labels()[k] + '</span>'+(['messages','notifications'].includes(k)?'<span class="counter" data-count="'+(k==='messages'?'messages':'unread')+'"></span>':'')+'</a>';
const headIcon = (k, c) => '<a class="iconbtn" aria-label="' + labels()[k] + '" href="#' + k + '">' + ico(k) + '<span class="counter" data-count="' + c + '"></span></a>';
let compactSidebar = false;
function shell(page) {
    return '<div class="shell page-' + e(page) + (compactSidebar ? ' rail-compact' : '') + '"><aside class="side">' + brand() + '<nav>' + ['home', 'explore', 'reels', 'messages', 'notifications', 'create', 'profile'].map(k => link(k, page)).join('') + button('moreNavigation',ico('more')+'<span>'+t('More','Više')+'</span>','aria-label="'+t('More','Više')+'"','navlink more-nav') + '</nav>'+'<div class="me">' + person(state.me) + button('toggleRail',ico('back'),'aria-expanded="'+!compactSidebar+'" aria-label="'+e(t('Toggle sidebar','Promeni širinu menija'))+'"','rail-toggle iconbtn') + '</div></aside><main class="appmain"><header class="apphead">' + (page === 'home' ? '<div class="home-heading">'+brand()+'<h1 class="home-title">'+e(labels()[page])+'</h1></div>' : '<h1>'+e(labels()[page] || 'VYRA')+'</h1>') + '<nav>' + headIcon('notifications', 'unread') + headIcon('messages', 'messages') + ib('moreNavigation','more',t('More','Više')) + '</nav></header><div class="content" id="content"><div class="page-skeleton" role="status" aria-label="' + t('Loading', 'Učitavanje') + '"><div class="sk-head"><i></i><span></span></div><div class="sk-media"></div><div class="sk-line"></div><div class="sk-line short"></div></div></div></main><aside class="edition-rail" aria-label="'+e(t('Discover','Otkrij'))+'">'+(page==='home'?'':seasonCover())+'</aside><nav class="bottom">' + ['home', 'explore', 'create', 'reels', 'profile'].map(k => link(k, page)).join('') + '</nav></div>';
}
actions.toggleRail = el => {
    compactSidebar = document.querySelector('.shell').classList.toggle('rail-compact');
    el.setAttribute('aria-expanded', String(!compactSidebar));
};
actions.moreNavigation=()=>{const role=state.me.role;modal(t('More','Više'),'<div class="menu nav-menu">'+['search','creator','connections','circles','settings','about',...(['owner','administrator','moderator'].includes(role)?['staff']:[])].map(k=>link(k,state.page)).join('')+(['owner','administrator','support'].includes(role)?'<a class="navlink" href="#supportdesk">'+ico('book')+t('Support desk','Podrška')+'</a>':'')+'<a class="navlink" href="#help">'+ico('about')+t('Help center','Centar za pomoć')+'</a></div>');};
let countsPending, typingClear;
export async function counts() {
    if (!state.me)
        return;
    const uid = state.me.id;
    if (countsPending?.uid !== uid) {
        const pending = {uid, request: api('summary', {})};
        countsPending = pending;
        pending.request.then(() => {if(countsPending===pending) countsPending=undefined;}, () => {if(countsPending===pending) countsPending=undefined;});
    }
    const v = await countsPending.request;
    if (state.me?.id !== uid) return;
    document.querySelectorAll('[data-count]').forEach(el => {
        const n = Number(v[el.dataset.count] || 0);
        el.textContent = n > 0 ? (n > 99 ? '99+' : n) : '';
    });
}
const time = v => new Date(v).toLocaleDateString(state.lang === 'sr' ? 'sr-Latn' : 'en', { month: 'short', day: 'numeric' });
export const media = (m, alt = '', play = false, clean = false) => m.mime.startsWith('video/') ? '<video ' + (m.thumbnail ? 'poster="/thumb/' + e(m.id) + '" ' : '') + (play ? 'muted ' : '') + 'controls playsinline preload="' + (state.me?.settings?.data === 'low' ? 'none' : 'metadata') + '" src="/media/' + e(m.id) + '"></video>' : m.mime.startsWith('audio/') ? '<audio controls preload="none" src="/media/' + e(m.id) + '"></audio>' : '<img loading="'+(play?'eager':'lazy')+'" '+(play?'fetchpriority="high" ':'')+'decoding="async" '+(!clean&&m.color&&/^#[0-9a-f]{6}$/i.test(m.color)?'style="background-color:'+e(m.color)+(m.blur&&m.widths?.includes(16)?';background-image:url(/media/'+e(m.id)+'?w=16);background-size:cover':'')+'" ':'')+(m.width&&m.height?'width="'+e(m.width)+'" height="'+e(m.height)+'" ':'')+(m.widths?.some(w=>w>=320)?'srcset="'+m.widths.filter(w=>w>=320 && w!==m.width).map(w=>'/media/'+e(m.id)+'?w='+e(w)+' '+e(w)+'w').concat('/media/'+e(m.id)+' '+e(m.width)+'w').join(', ')+'" sizes="(max-width: 680px) 100vw, 630px" ':'')+'src="/media/' + e(m.id) + '" alt="' + e(alt) + '">';
const attr = (k, v) => 'data-' + k + '="' + e(v) + '"';
const cards = new Map(), remember = x => (cards.set(String(x.id), x), x);
function controls(x) {
    const p = attr('post', x.id);
    return '<div class="actions">' + ib('like', 'heart', t('Like', 'Sviđa mi se'), p + ' aria-pressed="' + x.liked + '" classfix=""').replace('class="iconbtn"', 'class="iconbtn ' + (x.liked ? 'liked' : '') + '"') + ib('comments', 'comment', t('Comments', 'Komentari'), p) + ib('share', 'share', t('Share', 'Podeli'), p) + '<span class="last">' + ib('save', 'save', t('Save', 'Sačuvaj'), p + ' aria-pressed="' + x.saved + '"').replace('class="iconbtn"', 'class="iconbtn ' + (x.saved ? 'saved' : '') + '"') + '</span></div>';
}
export function card(x,index=1) {
    remember(x);
    return '<article class="post" data-card="' + e(x.id) + '"><header class="posthead">' + '<div class="grow">' + person(x.account) + (x.collaborators?.length ? '<small>' + t('With', 'Sa') + ' ' + x.collaborators.map(accountName).join(', ') + '</small>' : '') + (state.page==='home' && x.recommended ? '<small class="recommended-post">'+t('Suggested post','Preporučena objava')+'</small>' : '') + '</div>' + ib('postmenu', 'more', t('Post options', 'Opcije objave'), attr('post', x.id)) + '</header><div class="carousel" data-double="' + x.id + '">' + x.media.map(m => '<div class="slide">' + media(m, x.alt, index===0 && m===x.media[0] && m.mime.startsWith('image/'), true) + '</div>').join('') + '</div><div class="postfoot">' + controls(x) + (x.likes !== null ? '<strong class="liketotal">' + x.likes + ' ' + t('likes', 'sviđanja') + '</strong>' : '') + '<p class="caption">' + e(x.caption) + '</p>' + (x.location ? '<small>' + e(x.location) + '</small>' : '') + '<div class="row spread"><small>' + time(x.published) + '</small>' + button('comments', x.comments + ' ' + t('comments', 'komentara'), attr('post', x.id), 'linkbtn') + '</div></div></article>';
}
function grid(list) {
    return '<div class="gridmedia">' + list.map(x => {
        remember(x);
        return '<a class="tile" href="#item/' + x.id + '" aria-label="' + e(x.alt || x.caption || x.kind) + '">' + (x.highlight_cover ? '<img loading="lazy" decoding="async" src="/media/' + e(x.highlight_cover) + '" alt="' + e(x.highlight_title) + '">' : x.media[0] ? x.media[0].mime.startsWith('video') ? '<video muted playsinline preload="metadata" src="/media/' + x.media[0].id + '#t=0.1"></video>' : media(x.media[0], x.alt) : '<span>' + e(x.caption) + '</span>') + (x.highlight_title ? '<span>' + e(x.highlight_title) + '</span>' : '') + (x.kind === 'reel' ? '<span>' + ico('reels') + '</span>' : '') + '<span class="tile-counts" aria-hidden="true">' + (x.likes == null ? '' : ico('heart') + e(x.likes)) + ico('comment') + e(x.comments ?? 0) + '</span>' + '</a>';
    }).join('') + '</div>';
}
let mode = 'home', homeUser, profileMode = 'profile', lastQuery = {}, storyList = [], timer, observer, poll;
export const tabs = (entries, selected, action) => '<div class="tabs">' + entries.map(([k, l]) => button(action, l, attr('mode', k), k === selected ? 'selected' : '')).join('') + '</div>';
function snowSwitch() {
    return '<button type="button" class="snow-switch" role="switch" aria-checked="'+snowEnabled()+'" data-do="toggleSnow" '+(document.documentElement.dataset.season==='winter'?'':'hidden')+'><span aria-hidden="true">❄</span><span>'+t('Snow','Sneg')+'</span><span class="snow-track" aria-hidden="true"></span></button>';
}
function syncSnowSwitch() {
    const el=document.querySelector('.snow-switch');
    if (!el) return;
    el.hidden=document.documentElement.dataset.season!=='winter';
    el.setAttribute('aria-checked',String(snowEnabled()));
}
actions.toggleSnow=()=>{setSnowEnabled(!snowEnabled());syncSnowSwitch();};
document.addEventListener('vyra-snow-change',syncSnowSwitch);
async function fillHomeSuggestions(version) {
    const host=document.querySelector('#home-suggestions'), user=state.me;
    if (!host || !user || user.teen || user.settings?.recommendations!=='on') return;
    const list=await api('discoveryCreators',{}).catch(()=>[]);
    if (!host.isConnected || version!==state.version || state.me?.id!==user.id) return;
    const people=(Array.isArray(list)?list:[]).map(x=>x.account||x).filter(x=>x.id && x.id!==user.id).slice(0,4);
    if (!people.length) { host.innerHTML='<h3>'+t('Recommended profiles','Preporučeni profili')+'</h3><p class="subtle">'+t('No eligible creators yet. Explore accounts by name.','Još nema dostupnih kreatora. Istraži naloge po imenu.')+'</p>'; host.hidden=false; return; }
    host.innerHTML='<h3>'+t('Recommended profiles','Preporučeni profili')+'</h3>'+people.map(x=>person(x,button('follow',t('Follow','Zaprati'),attr('id',x.id)+' data-state="true"','btn'))).join('');
    host.hidden=false;
}
function noPosts() {
    if (state.page === 'home') return empty('photo', t('Your feed starts here','Ovde počinje tvoj feed'), mode==='home'?t('No eligible public posts yet. Explore VYRA or share your first post.','Još nema dostupnih javnih objava. Istraži VYRA ili podeli prvu objavu.'):t('Discover people to follow and catch their next post here.','Pronađi ljude koje želiš da pratiš. Njihove nove objave videćeš ovde.'), '<a class="btn primary" href="#explore">'+t('Discover people','Otkrij ljude')+'</a>')+(state.me?.teen?'':state.me?.settings?.recommendations==='on'?'<section class="home-suggestions" id="home-suggestions" hidden></section>':'<section class="home-suggestions"><h3>'+t('Recommended profiles','Preporučeni profili')+'</h3><p class="subtle">'+t('Enable recommendations in Explore to see suggested creators.','Uključi preporuke u sekciji Istraži da vidiš predložene kreatore.')+'</p><a class="btn" href="#explore">'+t('Discovery preferences','Podešavanja preporuka')+'</a></section>');
    return empty('photo', t('No posts here yet', 'Još nema objava'), t('Published posts that you can see will appear here.', 'Ovde ćeš videti objave kojima imaš pristup.'), '<a class="btn primary" href="#explore">'+t('Explore VYRA','Istraži VYRA')+'</a>');
}
async function listing(q, layout = 'cards') {
    lastQuery = { q, layout };
    const list = await api('feed', q);
    return '<div class="list" id="listing">' + (list.length ? (layout === 'grid' ? grid(list) : list.map(card).join('')) : noPosts()) + '</div>' + more(list);
}
function more(list) {
    return list.length === 20 ? button('moreFeed', t('Load more', 'Učitaj još'), attr('cursor', list.at(-1).id)) : '';
}
actions.moreFeed = async (el) => {
    el.disabled = true;
    try {
        const { q, layout } = lastQuery;
        const list = await api('feed', { ...q, cursor: el.dataset.cursor });
        document.querySelector('#listing').insertAdjacentHTML('beforeend', layout === 'grid' ? grid(list) : list.map(card).join(''));
        virtualize(document.querySelector('#listing'),'.post');
        el.outerHTML = more(list);
    }
    finally {
        el.disabled = false;
    }
};
function storyRow(list) {
    storyList = list;
    return '<div class="stories"><button class="storybtn" data-do="newStory"><span class="ring">' + avatar(state.me) + ico('create') + '</span><span>' + t('Your story', 'Tvoja priča') + '</span></button>' + list.map((x, i) => '<div class="storybtn"><button class="ring ' + (x.seen ? 'seen' : x.audience === 'close' ? 'close-friends' : '') + '" data-do="story" data-index="' + i + '" aria-label="' + e(x.account.username) + '">' + avatar(x.account) + '</button>' + accountName({ ...x.account, name: x.account.username }) + '</div>').join('') + '</div>';
}
actions.newStory = () => go('create/story');
actions.feedMode = el => {
    mode = el.dataset.mode;
    return state.render();
};
actions.profileMode = el => {
    profileMode = el.dataset.mode;
    return state.render();
};
function connect() {
    if (state.events)
        return;
    const ev = state.events = new EventSource('/api/events');
    ev.addEventListener('activity', async () => {
        await counts();
        if (state.page === 'notifications' && !dlg.open)
            await state.render();
    });
    ev.addEventListener('chat', async (event) => {
        await counts();
        if (state.page === 'messages' || (state.page === 'room' && state.arg === JSON.parse(event.data).room))
            document.dispatchEvent(new Event('vyra-chat'));
    });
    ev.addEventListener('identity', async () => {
        const nodes = [...document.querySelectorAll('.identity[data-account]')];
        const list = await api('identityList', { ids: [...new Set(nodes.map(n => n.dataset.account))] });
        const verified = new Set(list.filter(a => a.verified).map(a => a.id));
        for (const n of nodes) {
            n.querySelector('.verifybadge')?.remove();
            if (verified.has(n.dataset.account))
                n.insertAdjacentHTML('beforeend', VerifiedBadge({ verified: true }));
        }
        const previousRole=state.me?.role;
        await refresh();
        if (previousRole!==state.me?.role && state.page==='staff' && !['owner','administrator','moderator'].includes(state.me?.role)) { go('home'); return; }
        if ((previousRole!==state.me?.role || ['staff','profile'].includes(state.page)) && !dlg.open) await state.render();
    });
    ev.addEventListener('typing', event => {
        const v = JSON.parse(event.data);
        const el = document.querySelector('#typing');
        if (el && state.arg === v.room) {
            el.textContent = t('Typing…', 'Kuca…');
            clearTimeout(typingClear);
            typingClear=setTimeout(() => { el.textContent = ''; }, 1800);
        }
    });
    const checkIncoming = () => state.callsEnabled === false ? Promise.resolve() : import('./messages.js').then(m => m.checkIncoming()).catch(() => {});
    ev.addEventListener('open', checkIncoming);
    document.onvisibilitychange = () => { if (!document.hidden && state.me) checkIncoming(); };
    if (navigator.serviceWorker) navigator.serviceWorker.onmessage = ev => {
        if(ev.data?.type==='vyra-call')import('./messages.js').then(m=>m.notificationCall(ev.data)).catch(()=>{});
    };
    const pendingURL=new URL(location.href);
    if(pendingURL.searchParams.has('callAction')){
        const intent={action:pendingURL.searchParams.get('callAction'),expires:Number(pendingURL.searchParams.get('callExpiry'))};
        pendingURL.searchParams.delete('callAction');pendingURL.searchParams.delete('callExpiry');history.replaceState(null,'',pendingURL);
        import('./messages.js').then(m=>m.notificationCall(intent)).catch(()=>{});
    }
    ev.addEventListener('signal', async (event) => {
        const m = await import('./messages.js');
        await m.signal(JSON.parse(event.data));
    });
    clearInterval(poll);
    poll = setInterval(() => {
        if (!document.hidden && state.me)
            { counts().catch(() => {}); checkIncoming(); }
    }, 5000);
}
export async function display(page, arg, version) {
    clearTimeout(timer);
    observer?.disconnect();
    root.innerHTML = shell(page);
    // Fetch the requested content before secondary discovery/count requests.
    // Keep the existing event stream on subsequent routes.
    if (page!=='home') connect();
    let html;
    if (page === 'home') {
        if (homeUser!==state.me.id) { homeUser=state.me.id; mode='home'; }
        if (state.me.settings?.recommendations === 'off' && mode === 'home')
            mode = 'following';
        const contentReady=Promise.all([api('feed', { mode: 'stories' }), listing({ mode })]);
        connect();
        const [s, feed] = await contentReady;
        html = '<div class="stack"><div class="feed-welcome"><h2>'+t('Stories','Priče')+'</h2>'+snowSwitch()+'</div>' + storyRow(s) + tabs([...(state.me.settings?.recommendations !== 'off' ? [['home', t('For you', 'Za tebe')]] : []), ['following', t('Following', 'Pratim')], ['favorites', t('Favorites', 'Omiljeni')]], mode, 'feedMode') + feed + '</div>';
    }
    else if (page === 'connections') html = await connectionsPage();
    else if (page === 'circles') html = await circlesPage();
    else if (page === 'circle') html = await circlePage(arg);
    else if (page === 'profile')
        html = await profile(arg);
    else if (page === 'item')
        html = card(await api('item', { post: arg }));
    else if (page === 'explore' || page === 'search')
        html = await explore();
    else if (page === 'notifications')
        html = await notifications();
    else if (page === 'reels')
        html = await reels();
    else if (page === 'creator') html = await (await import('./creator.js')).creatorPage();
    else if (page === 'create')
        html = await (await import('./studio.js?v=3.1.2')).studio(arg);
    else if (page === 'settings' || page === 'staff')
        html = await (await import('./settings.js'))[page]();
    else if (page === 'messages' || page === 'room')
        html = await (await import('./messages.js'))[page](arg);
    else
        html = empty('about', t('Page unavailable', 'Stranica nije dostupna'));
    if (version !== state.version)
        return;
    main().innerHTML = html;
    // Schedule non-critical work after the first content paint; do not block the feed.
    const rail=root.querySelector('.edition-rail');
    (globalThis.requestAnimationFrame || (callback=>setTimeout(callback,0)))(()=>setTimeout(()=>{
        if(version!==state.version || !rail?.isConnected) return;
        void fillRail(rail,{showSeason:page!=='home'}).catch(()=>{});
        counts().catch(()=>{});
        if(page==='home') void fillHomeSuggestions(version);
    },0));
    if(globalThis.IntersectionObserver && !navigator.connection?.saveData && state.me?.settings?.data!=='low' && page==='home'){
        const nodes=[...main().querySelectorAll('.post .slide img')];
        const upcoming=new IntersectionObserver(entries=>{for(const row of entries)if(row.isIntersecting){row.target.loading='eager';upcoming.unobserve(row.target);}},{rootMargin:'200px'});
        nodes.forEach(node=>upcoming.observe(node));window.addEventListener('hashchange',()=>upcoming.disconnect(),{once:true});
    }
    if(page==='notifications')applyNoticeFilter();
    if (page === 'reels')
        watchVideos();
    if (page === 'room') {
        const box = document.querySelector('.msgs');
        if (box)
            box.scrollTop = box.scrollHeight;
    }
    if (page === 'create')
        (await import('./studio.js?v=3.1.2')).mount();
}
let savedCollection = '';
async function profile(arg) {
    const r = await api('profile', { target: arg || state.me.id }), a = r.account, own = a.id === state.me.id;
    const opts = [['profile', t('Posts', 'Objave')], ['reels', 'Reels'], ['tagged', t('Tagged', 'Označeno')], ['highlights', t('Highlights', 'Istaknuto')], ...(own ? [['saved', t('Saved', 'Sačuvano')], ['archive', t('Archive', 'Arhiva')], ['scheduled', t('Scheduled', 'Zakazano')]] : [])];
    if (!opts.some(([k]) => k === profileMode))
        profileMode = 'profile';
    state.profile = r;
    const pioneer = Number.isInteger(r.pioneer_number) && r.pioneer_number>=1 && r.pioneer_number<=1000 ? '<div class="pioneer-profile"><span class="pioneer-title"><span aria-hidden="true">✦</span> VYRA PIONEER</span><small>'+t('Founding Member','Član prve generacije')+' #'+String(r.pioneer_number).padStart(4,'0')+'</small>'+(own ? button('togglePioneer',r.pioneer_visible?t('Hide badge','Sakrij oznaku'):t('Show badge','Prikaži oznaku'),'data-visible="'+String(!r.pioneer_visible)+'"')+(r.pioneer_visible?'':'<small>'+t('Only visible to you','Vidljivo samo tebi')+'</small>'):'')+'</div>':'';
    const collections = own && profileMode === 'saved' ? await api('collections', {}) : [];
    const collectionBar = collections.some(c => c.collection) ? '<div class="chips">' + button('collectionFilter', t('All collections', 'Sve kolekcije'), 'data-collection=""') + collections.filter(c => c.collection).map(c => button('collectionFilter', e(c.collection) + ' · ' + c.count, attr('collection', c.collection))).join('') + '</div>' : '';
    const stats=r.details?'<div class="stats"><span><strong>'+r.details.posts+'</strong><small>'+t('Posts','Objave')+'</small></span>'+['followers','following'].map((k,i)=>button('people','<strong>'+r.details[k]+'</strong><small>'+[t('Followers','Pratioci'),t('Following','Prati')][i]+'</small>',attr('mode',k))).join('')+'</div>':'';
    const highlights=r.allowed?await api('feed',{mode:'highlights',target:a.id}):[];
    const highlightBar=highlights.length||own?'<div class="profile-highlights">'+(own?'<a class="highlight-circle" href="#create/story"><span>'+ico('create')+'</span><small>'+t('Story','Priča')+'</small></a>':'')+highlights.map(x=>'<a class="highlight-circle" href="#item/'+e(x.id)+'"><span>'+(x.highlight_cover?'<img src="/media/'+e(x.highlight_cover)+'" alt="">':x.media?.[0]&&!x.media[0].mime.startsWith('video/')?'<img src="/media/'+e(x.media[0].id)+'" alt="">':ico('photo'))+'</span><small>'+e(x.highlight_title||t('Highlight','Istaknuto'))+'</small></a>').join('')+'</div>':'';
    const primary=own?button('editProfile',t('Edit profile','Uredi profil')):button('follow',r.following==null?t('Follow','Zaprati'):r.following?t('Following','Pratiš'):t('Requested','Zahtev poslat'),attr('id',a.id)+' data-state="'+(r.following==null)+'"','primary')+button('startDM',t('Message','Poruka'),attr('id',a.id));
    const primaryTabs=opts.filter(([k])=>['profile','reels','tagged','saved'].includes(k));
    return '<div class="stack profile-screen"><section class="profilehead"><div class="profile-name row"><div class="grow"><h2>'+accountName(a)+'</h2><small>@'+e(a.username)+'</small></div>'+ib('profilemenu','more',t('Account options','Opcije naloga'))+'</div><div class="profile-overview">'+avatar(a)+stats+'</div><div class="profile-bio"><div class="profile-role">'+roleTitle(a.role)+'</div>'+pioneer+(r.early_creator?'<span class="pioneer-title">✦ EARLY CREATOR</span>':'')+(r.details?'<p class="caption">'+e(r.details.bio)+'</p>'+(r.details.link?'<a class="linkplain" rel="ugc noopener noreferrer" target="_blank" href="'+e(r.details.link)+'">'+e(r.details.link)+'</a>':''):'')+'</div><div class="profile-actions">'+primary+button('copyProfile',t('Share profile','Podeli profil'))+'</div>'+profileExtras(r,own)+highlightBar+'</section>'+(r.allowed?'<div class="profile-tabs">'+tabs(primaryTabs.map(([k,l])=>[k,ico(({profile:'grid',reels:'reels',tagged:'profile',saved:'save'})[k])+ '<span>'+l+'</span>']),profileMode,'profileMode')+(primaryTabs.some(([k])=>k===profileMode)?'':'<span class="mark">'+e(opts.find(([k])=>k===profileMode)?.[1])+'</span>')+'</div>'+collectionBar+await listing({mode:profileMode,target:['saved','tagged'].includes(profileMode)?undefined:a.id,q:profileMode==='tagged'?a.username:profileMode==='saved'?savedCollection:''},'grid'):empty('lock',t('This account is private','Ovaj nalog je privatan'),t('Send a follow request to see their posts.','Pošalji zahtev za praćenje da vidiš objave.')))+'</div>';

}
actions.togglePioneer = async el => { await api('pioneerVisibility',{visible:el.dataset.visible==='true'}); await state.render(); };
actions.follow = async (el) => {
    await api('follow', { target: el.dataset.id, state: el.dataset.state === 'true' });
    await state.render();
};
actions.profileQR = () => modal(t('Profile QR code', 'QR kod profila'), '<img width="256" height="256" style="margin:auto" alt="QR" src="/qr/' + e(state.profile.account.id) + '">');
actions.copyProfile = () => copy(location.origin + '/#profile/' + state.profile.account.id);
actions.profilemenu = () => {
    const a = state.profile.account;
    modal(t('Profile options', 'Opcije profila'), '<div class="menu">'+button('profileModeMenu',t('Highlights','Istaknuto'),'data-mode="highlights"') + (a.id === state.me.id ? button('identityEdit',t('Customize profile','Personalizuj profil'))+button('profileQR',t('QR code','QR kod'))+'<a class="btn" href="#creator">'+labels().creator+'</a><a class="btn" href="#connections">'+labels().connections+'</a><a class="btn" href="#circles">'+labels().circles+'</a>'+button('profileModeMenu',t('Archive','Arhiva'),'data-mode="archive"')+button('profileModeMenu',t('Scheduled','Zakazano'),'data-mode="scheduled"')+'<a class="btn" href="#settings">' + labels().settings + '</a>' : button('profileQR',t('QR code','QR kod'))+button('connectionRequest',t('Request connection','Predloži vezu'),attr('target',a.id))+[['mute', t('Mute', 'Utišaj')], ['restrict', t('Restrict comments', 'Ograniči komentare')], ['close', t('Add to close friends', 'Dodaj u bliske prijatelje')], ['favorite', t('Add to favorites', 'Dodaj u omiljene')], ['block', t('Block account', 'Blokiraj nalog')]].map(([k, l]) => button('relation', l, attr('kind', k) + ' ' + attr('id', a.id))).join('') + button('report', t('Report account', 'Prijavi nalog'), attr('target', 'profile:' + a.id))) + '</div>');
};
actions.profileModeMenu=el=>{close();profileMode=el.dataset.mode;return state.render();};
actions.relation = async (el) => {
    await api('relation', { target: el.dataset.id, kind: el.dataset.kind, state: el.dataset.state !== 'false' });
    close();
    await go(el.dataset.kind === 'block' ? 'home' : location.hash.slice(1));
    toast(t('Updated.', 'Izmenjeno.'));
};
actions.people = async (el) => {
    const g = el.dataset.mode, list = await api('people', { group: g, target: state.profile?.account.id });
    modal(labels().profile, '<div class="list">' + (list.map(({ account: a }) => person(a, g === 'followers' && state.profile?.account.id === state.me.id ? button('relation', t('Remove', 'Ukloni'), attr('id', a.id) + ' data-kind="remove"') : '')).join('') || empty('team', t('No accounts yet', 'Još nema naloga'))) + '</div>');
};
actions.editProfile = async () => {
    const m = state.me;
    modal(t('Edit profile', 'Uredi profil'), form('editProfile', field('username', t('Username', 'Korisničko ime'), 'text', { value: m.username }) + field('name', t('Display name', 'Ime na profilu'), 'text', { value: m.name }) + field('bio', t('Biography', 'Biografija'), 'textarea', { value: m.bio, required: false }) + field('link', t('External link', 'Spoljni link'), 'url', { value: m.link, required: false }) + field('avatar', t('Profile photo', 'Profilna slika'), 'file', { required: false, attrs: 'accept="image/png,image/jpeg,image/webp"' }) + field('kind', t('Account type', 'Vrsta naloga'), 'text', { value: m.kind, options: ['personal', 'creator', 'professional'] }) + check('private', t('Private profile', 'Privatan profil'), m.private), t('Save profile', 'Sačuvaj profil')));
};
forms.editProfile = async (b) => {
    const { upload } = await import('./common.js');
    if (b.avatar.size)
        b.avatar = await (await import('./variants.js')).uploadAvatar(b.avatar, upload);
    else
        delete b.avatar;
    b.private = b.private === 'on';
    await api('edit', b);
    await refresh();
    close();
    await state.render();
};
actions.startDM = async (el) => {
    const r = await api('openRoom', { members: [el.dataset.id] });
    await go('room/' + r.id);
};
async function updateCard(id) {
    const x = await api('item', { post: id });
    remember(x);
    const el = document.querySelector('[data-card="' + id + '"]');
    if(el){const old=el.querySelector('.postfoot .actions');if(old)old.outerHTML=controls(x);const likes=el.querySelector('.liketotal');if(likes)likes.textContent=x.likes+' '+t('likes','sviđanja');const cm=el.querySelector('.postfoot .linkbtn');if(cm)cm.textContent=x.comments+' '+t('comments','komentara');}
    else if (state.page === 'reels') {
        const bar = document.querySelector('[data-reelbar="' + id + '"]');
        if (bar)
            bar.innerHTML = controls(x);
    }
    return x;
}
actions.like = async (el) => {
    const x = cards.get(el.dataset.post);
    await api('reaction', { post: x.id, kind: 'like', state: !x.liked });
    await updateCard(x.id);
};
actions.save = async (el) => {
    const x = cards.get(el.dataset.post);
    if (x.saved) {
        await api('reaction', { post: x.id, kind: 'save', state: false });
        await updateCard(x.id);
        return;
    }
    modal(t('Save post', 'Sačuvaj objavu'), form('save', field('collection', t('Collection (optional)', 'Kolekcija (opciono)'), 'text', { required: false }) + '<input type="hidden" name="post" value="' + x.id + '">', t('Save', 'Sačuvaj')));
};
forms.save = async (b) => {
    await api('reaction', { ...b, kind: 'save' });
    close();
    await updateCard(b.post);
};
document.addEventListener('dblclick', async (ev) => {
    const el = ev.target.closest('[data-double]');
    if (!el)
        return;
    const heart=document.createElement('span');heart.className='heart-burst';heart.textContent='♥';el.append(heart);setTimeout(()=>heart.remove(),680);
    const x = cards.get(el.dataset.double);
    if (!x.liked) {
        try {
            await api('reaction', { kind: 'like', post: x.id });
            await updateCard(x.id);
            document.querySelector('[data-card="' + x.id + '"] .liked')?.classList.add('heartburst');
        }
        catch (ex) {
            toast(ex.message);
        }
    }
});
actions.share = el => {
    const x = cards.get(el.dataset.post);
    modal(t('Share', 'Podeli'), '<div class="menu">' + button('copyPost', t('Copy post link', 'Kopiraj link objave'), attr('post', x.id)) + button('sendPost', t('Send in a message', 'Pošalji u poruci'), attr('post', x.id)) + '</div>');
};
actions.copyPost = el => copy(location.origin + '/#item/' + el.dataset.post);
actions.sendPost = async (el) => {
    const m = await import('./messages.js');
    await m.forward(location.origin + '/#item/' + el.dataset.post);
};
actions.report = el => modal(t('Report', 'Prijavi'), form('report', '<input type="hidden" name="target" value="' + e(el.dataset.target) + '">' + field('category',t('Reason category','Kategorija razloga'),'text',{options:[['other',t('Other','Ostalo')],['harassment',t('Harassment','Uznemiravanje')],['spam','Spam'],['safety',t('Safety','Bezbednost')],['privacy',t('Privacy','Privatnost')],['copyright',t('Copyright','Autorska prava')]]})+field('reason', t('What happened?', 'Šta se dogodilo?'), 'textarea',{attrs:'maxlength="1000"'}), t('Submit report', 'Pošalji prijavu')));
forms.report = async (b) => {
    await api('report', b);
    close();
    toast(t('Report received.', 'Prijava je primljena.'));
};
actions.postmenu = el => {
    const x = cards.get(el.dataset.post), p = attr('post', x.id);
    modal(t('Post options', 'Opcije objave'), '<div class="menu">' + (x.author === state.me.id ? button('editPost', t('Edit post', 'Uredi objavu'), p) + (x.kind !== 'story' ? button('inviteCollab', t('Invite collaborator', 'Pozovi saradnika'), p) : '') + (x.kind === 'story' ? button('highlight', x.highlighted ? t('Remove highlight', 'Ukloni iz istaknutih') : t('Add to highlights', 'Dodaj u istaknuto'), p) : '') + button('archivePost', x.archived ? t('Restore', 'Vrati') : t('Archive', 'Arhiviraj'), p) + button('deletePost', t('Delete post', 'Obriši objavu'), p, 'danger') : button('hidePost', t('Not interested', 'Ne zanima me'), p) + button('report', t('Report post', 'Prijavi objavu'), attr('target', 'post:' + x.id))) + '</div>');
};
actions.editPost = el => {
    const x = cards.get(el.dataset.post);
    modal(t('Edit post', 'Uredi objavu'), form('editPost', '<input type="hidden" name="post" value="' + x.id + '">' + field('caption', t('Caption', 'Opis'), 'textarea', { value: x.caption, required: false }) + check('pinned', t('Pin to profile', 'Zakači na profil'), x.pinned) + check('comments_on', t('Allow comments', 'Dozvoli komentare'), x.comments_on) + check('hide_likes', t('Hide like counts', 'Sakrij broj sviđanja'), x.hide_likes), t('Save', 'Sačuvaj')));
};
forms.editPost = async (b) => {
    for (const k of ['pinned', 'comments_on', 'hide_likes'])
        b[k] = b[k] === 'on';
    await api('postEdit', b);
    close();
    await state.render();
};
actions.archivePost = async (el) => {
    const x = cards.get(el.dataset.post);
    await api('postEdit', { post: x.id, archived: !x.archived });
    close();
    await state.render();
};
actions.deletePost = el => modal(t('Delete this post?', 'Obrisati ovu objavu?'), button('reallyDelete', t('Delete permanently', 'Trajno obriši'), attr('post', el.dataset.post), 'danger'));
actions.reallyDelete = async (el) => {
    await api('postEdit', { post: el.dataset.post, remove: true });
    close();
    await go('home');
};
actions.hidePost = async (el) => {
    await api('reaction', { post: el.dataset.post, kind: 'hide' });
    close();
    await go('home');
};
actions.comments = el => showComments(el.dataset.post);
async function showComments(id, parent) {
    const x = cards.get(String(id)) || await api('item', { post: id });
    const list = await api('comments', { post: id });
    modal(t('Comments', 'Komentari'), '<div class="list">' + list.map(c => '<div class="notice">' + accountName(c.account) + (c.parent ? ' <small>↳ #' + e(c.parent) + '</small>' : '') + (c.pinned ? ' · ' + t('Pinned', 'Zakačeno') : '') + '<p>' + e(c.body) + '</p><div class="chips">' + button('commentLike', ico('heart') + ' ' + c.likes, 'data-id="' + c.id + '" data-post="' + id + '" data-state="' + !c.liked + '"') + button('replyComment', t('Reply', 'Odgovori'), 'data-id="' + c.id + '" data-post="' + id + '"') + (x.author === state.me.id ? button('pinComment', c.pinned ? t('Unpin', 'Otkači') : t('Pin', 'Zakači'), 'data-id="' + c.id + '" data-post="' + id + '" data-state="' + !c.pinned + '"') : '') + (c.author===state.me.id ? button('editComment',t('Edit','Uredi'),'data-id="'+c.id+'" data-post="'+id+'" data-body="'+e(c.body)+'"') : '') + (c.author===state.me.id || x.author===state.me.id ? button('removeComment',t('Delete','Obriši'),'data-id="'+c.id+'" data-post="'+id+'"') : '') + button('report', t('Report', 'Prijavi'), attr('target', 'comment:' + c.id)) + '</div></div>').join('') + (x.comments_on ? form('comment', '<input type="hidden" name="post" value="' + id + '"><input type="hidden" name="parent" value="' + (parent || '') + '">' + field('body', parent ? t('Write a reply', 'Napiši odgovor') : t('Add a comment', 'Dodaj komentar'), 'textarea'), t('Send', 'Pošalji')) : '<p>' + t('Comments are closed.', 'Komentari su zatvoreni.') + '</p>') + '</div>');
}
;
forms.comment = async (b) => {
    await api('comment', b);
    await updateCard(b.post);
    await showComments(b.post);
};
actions.editComment = el => modal(t('Edit comment','Uredi komentar'),form('editComment', '<input type="hidden" name="post" value="'+e(el.dataset.post)+'"><input type="hidden" name="comment" value="'+e(el.dataset.id)+'">'+field('body',t('Comment','Komentar'),'textarea',{value:el.dataset.body,attrs:'maxlength="1500"'}),t('Save','Sačuvaj')));
forms.editComment=async b=>{await api('commentAction',{...b,kind:'edit'});await showComments(b.post);};
actions.removeComment=el=>modal(t('Delete comment?','Obrisati komentar?'),'<p>'+t('Replies to this comment will also be removed.','Odgovori na ovaj komentar biće takođe obrisani.')+'</p>'+button('confirmRemoveComment',t('Delete','Obriši'),'data-id="'+e(el.dataset.id)+'" data-post="'+e(el.dataset.post)+'"','danger'));
actions.confirmRemoveComment=async el=>{await api('commentAction',{post:el.dataset.post,comment:el.dataset.id,kind:'remove'});await updateCard(el.dataset.post);await showComments(el.dataset.post);};
actions.replyComment = el => showComments(el.dataset.post, el.dataset.id);
for (const [a, k] of [['commentLike', 'like'], ['pinComment', 'pin']])
    actions[a] = async (el) => {
        await api('commentAction', { post: el.dataset.post, comment: el.dataset.id, kind: k, state: el.dataset.state === 'true' });
        await showComments(el.dataset.post);
    };
let storyIndex = 0, paused = false, elapsed = 0, searchTerm = '', searchSerial = 0;
async function showStory(i) {
    clearInterval(timer);
    if (i < 0 || i >= storyList.length) {
        close();
        return;
    }
    storyIndex = i;
    const x = storyList[i];
    await api('reaction', { post: x.id, kind: 'view' });
    x.seen = true;
    document.querySelector('[data-do=story][data-index="'+i+'"]')?.classList.add('seen');
    remember(x);
    paused = false;
    elapsed = 0;
    modal(t('Story', 'Priča'), '<div class="stack"><div class="storyprogress">'+storyList.map((_,n)=>'<span class="'+(n<i?'complete':'')+'">'+(n===i?'<i id="progress"></i>':'')+'</span>').join('')+'</div>' + person(x.account) + '<div class="storyview" id="storyStage" data-background="'+e(x.layers?.background||'night')+'">' + (x.media[0] ? media(x.media[0], x.alt) : '<div class="textstory">' + e(x.caption) + '</div>') + (x.layers?'<div class="viewer-layers">'+paintLayers(x.layers)+'</div>':'') + (x.extras.overlay ? '<div class="overlaytext">' + e(x.extras.overlay) + '</div>' : '') + '</div>' + (x.media.length && x.caption ? '<p>' + e(x.caption) + '</p>' : '') + (x.extras.prompt ? form('storyAnswer', '<input type="hidden" name="post" value="' + x.id + '">' + field('answer', x.extras.prompt, 'text', x.extras.options.length ? { options: x.extras.options } : {}), t('Answer', 'Odgovori')) : '') + '<div class="chips">' + ib('prevStory', 'back', t('Previous', 'Prethodna')) + button('pauseStory', t('Pause', 'Pauza')) + ib('nextStory', 'arrow', t('Next', 'Sledeća')) + button('storyLike', ico('heart'), attr('post', x.id) + ' aria-label="' + t('Like story', 'Sviđa mi se priča') + '"') + (x.author === state.me.id ? button('viewers', t('Viewers', 'Gledaoci'), attr('post', x.id)) + button('highlight', x.highlighted ? t('Remove highlight', 'Ukloni iz istaknutih') : t('Highlight', 'Istakni'), attr('post', x.id)) + button('deletePost', t('Delete', 'Obriši'), attr('post', x.id)) : button('storyReply', t('Reply', 'Odgovori'), attr('post', x.id)) + button('report', t('Report', 'Prijavi'), attr('target', 'post:' + x.id))) + '</div></div>');
    const stage = document.querySelector('#storyStage'), vid = stage.querySelector('video');
    if(x.author!==state.me.id)stage.insertAdjacentHTML('afterend','<div class="quick-reactions">'+['❤️','🔥','👏','✨'].map(emoji=>button('storyEmoji',emoji,'data-id="'+e(x.id)+'" data-emoji="'+emoji+'" aria-label="'+e(t('React','Reaguj')+' '+emoji)+'"')).join('')+'</div>');
    if (vid && state.me.settings?.autoplay !== 'off')
        vid.play().catch(() => {
        });
    let down;
    stage.onpointerdown = ev => {
        down = {x:ev.clientX,y:ev.clientY,time:Date.now()};paused=true;vid?.pause();
    };
    stage.onpointerup = ev => {
        if(ev.target.tagName==='VIDEO' && !down)return;
        if(!down)return;paused=false;if(Date.now()-down.time>350){vid?.play().catch(()=>{});return;}const dy=ev.clientY-down.y;if(dy>65){close();return;}if(dy< -65 && x.author!==state.me.id){actions.storyReply({dataset:{post:x.id}});return;}
        const dx = ev.clientX - down.x;
        const dir = Math.abs(dx) > 30 ? (dx < 0 ? 1 : -1) : (ev.clientX-stage.getBoundingClientRect().left > stage.clientWidth / 2 ? 1 : -1);
        showStory(i + dir).catch(ex => toast(ex.message));
    };
    const p = document.querySelector('#progress');
    timer = setInterval(() => {
        if (!dlg.open || !p.isConnected) {
            clearInterval(timer);
            return;
        }
        if (!paused && !document.hidden && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) && (!vid || !vid.paused)) {
            elapsed += 125;
            const progress = vid ? (vid.currentTime / (vid.duration || 20)) : elapsed / 8000;
            p.style.transform = 'scaleX(' + Math.min(1, progress) + ')';
            if (progress >= 1)
                showStory(i + 1).catch(ex => toast(ex.message));
        }
    }, 125);
    const next=storyList[i+1]?.media?.[0];if(next?.mime?.startsWith('image/') && !navigator.connection?.saveData && state.me.settings?.data!=='low'){const img=new Image();img.src='/media/'+encodeURIComponent(next.id);}
    if (vid)
        vid.onended = () => showStory(i + 1);
}
actions.story = el => showStory(Number(el.dataset.index));
actions.nextStory = () => showStory(storyIndex + 1);
actions.prevStory = () => showStory(storyIndex - 1);
actions.pauseStory = el => {
    paused = !paused;
    const v = document.querySelector('#storyStage video');
    if (v) {
        if (paused)
            v.pause();
        else
            v.play().catch(() => {
            });
    }
    el.textContent = paused ? t('Resume', 'Nastavi') : t('Pause', 'Pauza');
};
actions.storyEmoji=async el=>{const x=cards.get(String(el.dataset.id));if(!x)return;const room=await api('openRoom',{members:[x.author]});await api('message',{room:room.id,body:el.dataset.emoji+' '+location.origin+'/#item/'+x.id});toast(t('Reaction sent','Reakcija poslata'));};
actions.storyLike = async (el) => {
    const x = cards.get(el.dataset.post);
    await api('reaction', { post: x.id, kind: 'like', state: !x.liked });
    x.liked = !x.liked;
    el.classList.toggle('liked', x.liked);
};
actions.highlight = async (el) => {
    const x = cards.get(el.dataset.post);
    if (x.highlighted) {
        await api('reaction', { post: x.id, kind: 'highlight', state: false });
        x.highlighted = false;
        close();
        return;
    }
    modal(t('Save highlight', 'Sačuvaj istaknutu priču'), form('highlight', '<input type="hidden" name="post" value="' + x.id + '">' + field('title', t('Highlight name', 'Naziv istaknute priče'), 'text', { required: false }) + field('cover', t('Custom cover (optional)', 'Naslovna slika (opciono)'), 'file', { required: false, attrs: 'accept="image/png,image/jpeg,image/webp"' }), t('Save', 'Sačuvaj')));
};
forms.highlight = async (b) => {
    const { upload } = await import('./common.js');
    const cover = b.cover?.size ? (await upload(b.cover,undefined,{},undefined,{maxEdge:720,target:100*1024})).id : null;
    await api('highlightEdit', { post: b.post, title: b.title, cover });
    close();
    await state.render();
};
actions.viewers = async (el) => {
    const v = await api('viewers', { post: el.dataset.post });
    modal(t('Story viewers', 'Gledaoci priče'), v.map(x => person(x.account, '<small>' + e(x.answer || '') + '</small>')).join('') || empty('team', t('No viewers yet', 'Još nema gledalaca')));
};
forms.storyAnswer = async (b) => {
    await api('answer', b);
    toast(t('Answer saved.', 'Odgovor je sačuvan.'));
};
actions.storyReply = el => {
    paused = true;
    modal(t('Story reply', 'Odgovor na priču'), form('storyReply', '<input type="hidden" name="post" value="' + el.dataset.post + '">' + field('body', t('Message', 'Poruka'), 'textarea'), t('Send', 'Pošalji')));
};
forms.storyReply = async (b) => {
    const x = cards.get(b.post);
    const r = await api('openRoom', { members: [x.author] });
    await api('message', { room: r.id, body: b.body + '\n' + location.origin + '/#item/' + x.id });
    close();
    await go('room/' + r.id);
};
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
async function results(q) {
    const term=q.trim();
    const [allPeople, posts, spotlight] = await Promise.all([term ? api('people', { q:term }) : api('discoveryCreators',{}), api('feed', { mode: 'explore', q:term }), term ? [] : api('creatorSpotlight',{})]);
    const people=allPeople.filter(x=>!spotlight.some(s=>s.account.id===x.account.id));
    return '<div class="stack">'+(spotlight.length ? '<section class="panel stack"><h3>'+t('Creator Spotlight','Predstavljamo kreatore')+'</h3><p class="subtle">'+t('A rotating selection of participating creators.','Promenljiv izbor kreatora koji učestvuju u programu.')+'</p>'+spotlight.map(x=>person(x.account)).join('')+'</section>' : '')+(term||people.length?'<h3>'+(term?t('Accounts','Nalozi'):t('Discover creators','Otkrij kreatore'))+'</h3>'+people.map(x=>person(x.account)).join('')+(!people.length?'<p class="subtle">'+t('No matching accounts.','Nema odgovarajućih naloga.')+'</p>':''):'')+'<h3>'+(term?t('Photos and videos','Fotografije i video'):t('Explore recent posts','Istraži objave'))+'</h3>'+(posts.length?grid(posts):noPosts())+'</div>';
}
async function explore() {
    const [h,trends]=await Promise.all([api('history',{}),api('trends',{})]);
    return '<div class="stack explore-screen">'+form('search',field('q',t('Search people, captions, hashtags or audio','Pretraži ljude, opise, oznake ili zvuk'),'search',{value:searchTerm,required:false,attrs:'id="searchQ" placeholder="# · @ · VYRA" maxlength="80" autocomplete="off"'}),t('Search','Pretraži'))+discoveryControls()+(h.length?'<div class="chips">'+h.map(x=>button('historyTerm',e(x.term),attr('term',x.term))).join('')+button('clearHistory',t('Clear history','Obriši istoriju'))+'</div>':'')+(trends.length?'<div class="chips">'+trends.map(x=>button('historyTerm','#'+e(x.tag)+' · '+x.count,attr('term','#'+x.tag))).join('')+'</div>':'')+'<div id="results">'+await results(searchTerm)+'</div></div>';
}
forms.search = async (b) => {
    searchTerm = b.q;
    await api('history', { term: b.q });
    await state.render();
};
actions.clearHistory = async () => {
    await api('history', { clear: true });
    await state.render();
};
actions.historyTerm = el => forms.search({ q: el.dataset.term });
let delay;
document.addEventListener('input', ev => {
    if (ev.target.id !== 'searchQ')
        return;
    clearTimeout(delay);
    const serial = ++searchSerial;
    const q = ev.target.value;
    delay = setTimeout(async () => {
        try {
            const html = await results(q);
            if (serial === searchSerial && document.querySelector('#results'))
                document.querySelector('#results').innerHTML = html;
        }
        catch (ex) {
            toast(ex.message);
        }
    }, 260);
});
const noticeLabels = () => ({ streak:t('Your photo streak ends tonight','Vatrica ističe večeras'),connection_request:t('sent a connection request','šalje zahtev za povezivanje'),circle_invite:t('invited you to a private space','poziva te u privatni prostor'), login: t('New sign-in', 'Nova prijava'), verified: t('Your account has been verified by VYRA.', 'VYRA je verifikovala tvoj nalog.'), like: t('liked your post', 'se sviđa tvoja objava'), comment: t('commented on your post', 'komentariše tvoju objavu'), reply: t('replied to your comment', 'odgovara na tvoj komentar'), comment_like: t('liked your comment', 'se sviđa tvoj komentar'), follow: t('followed you', 'te prati'), follow_request: t('requested to follow you', 'želi da te prati'), follow_request_accepted:t('· Follow request accepted','· Zahtev za praćenje prihvaćen'), follow_request_closed:t('· Follow request closed','· Zahtev za praćenje zatvoren'), accepted: t('accepted your follow request', 'prihvata tvoj zahtev'), message_request: t('sent a message request', 'šalje zahtev za poruke'), message: t('sent a message', 'šalje poruku'), call_ring: t('called you', 'te je pozvao/la'), tag: t('tagged you', 'te označava'), mention: t('mentioned you', 'te pominje'), story_like: t('liked your story', 'se sviđa tvoja priča'), collaboration: t('invited you to collaborate', 'poziva te na saradnju'), warning: t('Account warning', 'Upozorenje naloga'), announcement: t('VYRA announcement', 'VYRA obaveštenje') });
let noticeFilter='all';
actions.noticeFilter=el=>{noticeFilter=el.dataset.mode;applyNoticeFilter();};
function applyNoticeFilter(){document.querySelectorAll('.activity-row').forEach(el=>el.hidden=noticeFilter!=='all'&&el.dataset.category!==noticeFilter);document.querySelectorAll('.activity-group').forEach(el=>el.hidden=![...el.querySelectorAll('.activity-row')].some(x=>!x.hidden));document.querySelectorAll('[data-do=noticeFilter]').forEach(el=>el.classList.toggle('selected',el.dataset.mode===noticeFilter));}
async function notifications() {
    const data = await api('notices', {});
    const list = groupNotices(data);
    const categories=[['all',t('All','Sve')],['social',t('Social','Društveno')],['messages',t('Messages','Poruke')],['security',t('Account & security','Nalog i bezbednost')]];
    const category=n=>['login','verified','warning','announcement'].includes(n.kind)?'security':['message','message_request','call_ring','streak'].includes(n.kind)?'messages':'social';
    const yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);const week=new Date();week.setDate(week.getDate()-7);const groups=new Map();for(const n of list){const key=category(n)==='security'?t('Account & security','Nalog i bezbednost'):new Date(n.created).toDateString()===new Date().toDateString()?t('Today','Danas'):new Date(n.created).toDateString()===yesterday.toDateString()?t('Yesterday','Juče'):new Date(n.created)>=week?t('This week','Ove nedelje'):t('Earlier','Ranije');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(n);}
    const renderNotice=n=>'<article class="notice activity-row '+(n.seen?'':'unread')+'" data-category="'+category(n)+'">'+(n.account?avatar(n.account):'<span class="activity-icon">'+ico(({login:'lock',warning:'staff',announcement:'notifications',call_ring:'phone'})[n.kind]||'notifications')+'</span>')+'<div class="activity-copy">'+(n.account ? accountName(n.account) + ' ' : '') + e(noticeLabels()[n.kind] || n.kind) + (n.total > 1 ? ' ×' + n.total : '') + (['announcement', 'warning'].includes(n.kind) ? '<p>' + e(n.ref) + '</p>' : '') + ' <small>' + time(n.created) + '</small>' + (n.kind === 'follow_request' && n.account ? '<div class="chips">' + button('requestAction', t('Accept', 'Prihvati'), attr('id', n.account.id) + ' data-kind="accept"') + button('requestAction', t('Remove', 'Ukloni'), attr('id', n.account.id) + ' data-kind="remove"') + '</div>' : '') + (['connection_request','circle_invite'].includes(n.kind) ? '<a class="btn" href="#'+(n.kind==='connection_request'?'connections':'circles')+'">'+t('Open','Otvori')+'</a>' : '') + (n.kind === 'collaboration' ? button('acceptCollab', t('Accept collaboration', 'Prihvati saradnju'), attr('post', n.ref)) : '') + (n.ref && ['like','comment','reply','comment_like','tag','mention','story_like','collaboration','message','message_request','call_ring','streak'].includes(n.kind) ? '<a class="linkbtn btn" href="#' + (['message', 'message_request', 'call_ring', 'streak'].includes(n.kind) ? 'room/' : 'item/') + e(n.ref) + '">' + t('Open', 'Otvori') + '</a>' : '')+'</div>'+(n.seen?'':'<span class="unread-dot" aria-label="'+t('Unread','Nepročitano')+'"></span>')+'</article>';
    return '<section class="activity-screen stack"><div class="sectionhead"><h2>'+t('Notifications','Obaveštenja')+'</h2>'+button('markRead',ico('check')+t('Mark all read','Označi pročitano'))+'</div>'+tabs(categories,noticeFilter,'noticeFilter')+[...groups].map(([key,entries])=>'<section class="activity-group"><h3>'+e(key)+'</h3>'+entries.map(renderNotice).join('')+'</section>').join('')+(!list.length?empty('notifications',t('No activity yet','Još nema aktivnosti')):'')+'</section>';

}
actions.markRead = async () => {
    await api('readNotices', {});
    await counts();
    await state.render();
    toast(t('All activity marked as read.', 'Sve aktivnosti označene su kao pročitane.'));
};
actions.requestAction = async (el) => {
    const controls=el.parentElement,buttons=[...controls.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
    try{await api('relation',{target:el.dataset.id,kind:el.dataset.kind});if(controls.isConnected)controls.textContent=el.dataset.kind==='accept'?t('Request accepted.','Zahtev prihvaćen.'):t('Request removed.','Zahtev uklonjen.');counts().catch(()=>{});if(state.page==='notifications')await state.render();}catch(err){buttons.forEach(b=>b.disabled=false);throw err;}
};
async function reels() {
    const list = (await api('feed', { mode: 'reels' })).filter(x=>x.media?.[0]);
    if (!list.length)
        return empty('reels', t('No reels yet', 'Još nema reels snimaka'), '', '<a class="btn primary" href="#create/reel">' + t('Create a reel', 'Napravi reel') + '</a>');
    return '<div class="reelstream">' + list.map(x => {
        remember(x);
        return '<section class="reel" data-reel="' + x.id + '"><video muted playsinline preload="none" controls '+(x.media[0].thumbnail?'poster="/thumb/'+e(x.media[0].id)+'" ':'')+'data-src="/media/' + x.media[0].id + '"></video><i class="reel-meter" style="transform:scaleX(0)" aria-hidden="true"></i><div class="reelinfo">' + person(x.account, x.author !== state.me.id ? button('reelFollow', t('Follow', 'Zaprati'), attr('id', x.author)) : '') + '<p>' + e(x.caption) + '</p><small>' + x.views + ' ' + t('views', 'pregleda') + '</small><div data-reelbar="' + x.id + '">' + controls(x) + '</div>' + button('postmenu', t('Options', 'Opcije'), attr('post', x.id)) + '</div></section>';
    }).join('') + '</div>';
}
actions.reelFollow = async (el) => {
    await api('follow', { target: el.dataset.id, state: true });
    el.textContent = t('Requested / following', 'Zahtev poslat / pratiš');
    el.disabled = true;
};
function watchVideos() {
    observer = new IntersectionObserver(list => list.forEach(({ target, isIntersecting, intersectionRatio }) => {
        const v = target.querySelector('video'), x = cards.get(target.dataset.reel);
        if (isIntersecting && intersectionRatio > .65) {
            if(!v.getAttribute('src')){v.preload=state.me.settings?.data==='low'?'none':'metadata';v.src=v.dataset.src;}
            const nextVideo=target.nextElementSibling?.querySelector('video');
            if(nextVideo && !nextVideo.getAttribute('src') && !navigator.connection?.saveData && state.me.settings?.data!=='low' && ['4g',undefined].includes(navigator.connection?.effectiveType)){
                nextVideo.preload='metadata';nextVideo.src=nextVideo.dataset.src;
            }
            v.onloadedmetadata = () => {
                if (x.extras.trimStart)
                    v.currentTime = Math.min(x.extras.trimStart, v.duration);
            };
            v.ontimeupdate = () => {
                    const meter=target.querySelector(".reel-meter");if(meter && v.duration)meter.style.transform="scaleX("+v.currentTime/v.duration+")";
                if (x.extras.trimEnd && v.currentTime > x.extras.trimEnd) {
                    v.pause();
                    v.currentTime = x.extras.trimStart || 0;
                }
            };
            v.onplaying = () => {
                if (!v.dataset.counted) {
                    v.dataset.counted = '1';
                    api('reaction', { post: x.id, kind: 'view' }).catch(() => {
                    });
                }
            };
            if (!state.me.teen && state.me.settings?.autoplay === 'on')
                v.play().catch(() => {
                });
        }
        else
            v.pause();
    }), { root:document.querySelector('.reelstream'),threshold: [0, .66, 1] });
    document.querySelectorAll('.reel').forEach(r => observer.observe(r));
}
setInterval(async () => {
    const gap = state.me?.settings?.breakMinutes;
    if (document.hidden || !gap)
        return;
    try {
        const r = await api('wellbeing', {});
        if (Number(r.minutes) % gap === 0)
            toast(t('Time for your scheduled break.', 'Vreme je za tvoju planiranu pauzu.'));
    }
    catch {
    }
}, 60000);
actions.inviteCollab = async (el) => {
    const list = await api('people', { group: 'followers' });
    modal(t('Invite a collaborator', 'Pozovi saradnika'), '<div class="list">' + (list.map(x => person(x.account, button('sendCollab', t('Invite', 'Pozovi'), attr('post', el.dataset.post) + ' ' + attr('id', x.account.id)))).join('') || empty('team', t('No followers available', 'Nema dostupnih pratilaca'))) + '</div>');
};
actions.sendCollab = async (el) => {
    await api('collab', { kind: 'invite', post: el.dataset.post, target: el.dataset.id });
    close();
    toast(t('Invitation saved.', 'Poziv je sačuvan.'));
};
actions.acceptCollab = async (el) => {
    await api('collab', { post: el.dataset.post, accept: true });
    await go('item/' + el.dataset.post);
};
actions.collectionFilter = async (el) => {
    savedCollection = el.dataset.collection;
    await state.render();
};

document.addEventListener('keydown',ev=>{
 if(!state.me || ev.altKey||ev.ctrlKey||ev.metaKey||dlg.open||ev.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
 if(ev.key==='/'){ev.preventDefault();go('search');return;}
 if(!['j','k','l'].includes(ev.key.toLowerCase())||state.page!=='home')return;
 const feed=[...document.querySelectorAll('[data-card]')];if(!feed.length)return;
 const index=feed.findIndex(x=>x.getBoundingClientRect().bottom>innerHeight*.4),pos=Math.max(0,index);
 if(ev.key.toLowerCase()==='l')feed[pos].querySelector('[data-do=like]')?.click();
 else feed[Math.max(0,Math.min(feed.length-1,pos+(ev.key.toLowerCase()==='j'?1:-1)))].scrollIntoView({block:'start',behavior:'instant'});
});
let pull;
document.addEventListener('touchstart',ev=>{pull=state.page==='home' && !dlg.open && scrollY<=0 && ev.touches.length===1?{x:ev.touches[0].clientX,y:ev.touches[0].clientY}:null;},{passive:true});
document.addEventListener('touchend',ev=>{if(pull && ev.changedTouches.length && ev.changedTouches[0].clientY-pull.y>115 && Math.abs(ev.changedTouches[0].clientX-pull.x)<45 && scrollY<=0){navigator.vibrate?.(12);state.render();}pull=null;},{passive:true});
