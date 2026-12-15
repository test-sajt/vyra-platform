import {chatStyle,instantBar,instantBubble,showStreak,composeInstant,viewInstant} from './instant.js';
import {virtualize} from './long-lists.js';
import { state, t, e, ico, ib, button, actions, forms, person, accountName, avatar, field, form, empty, modal, close, toast, api, upload, go, dlg } from './common.js';
import {transition,ringView,liveView,bindCall} from './call-ui.js';
import { startRingtone, stopRingtone } from './ringtone.js';
import { media } from './social.js';
let olderMessages = [], historyMore = false, current = null, reply = null, rec = null, recorded = null, chosen = new Set(), query = '', typingTime = 0;
const other = r => r.people.filter(p => p.id !== state.me.id);
const title = r => r.title || other(r).map(p => p.account.name).join(', ');
function inboxDate(value) {
    const now=new Date(), date=new Date(value), yesterday=new Date(now);
    yesterday.setDate(now.getDate()-1);
    if(date.toDateString()===now.toDateString())return t('Today','Danas')+' · '+date.toLocaleTimeString('sr-Latn',{hour:'2-digit',minute:'2-digit'});
    if(date.toDateString()===yesterday.toDateString())return t('Yesterday','Juče');
    return date.toLocaleDateString(state.lang==='sr'?'sr-Latn':'en-GB',{day:'numeric',month:'short'});
}
const roomKindOf = r => r.pending ? 'requests' : r.pair ? 'primary' : 'groups';
function lastPreview(r) {
    if (r.pending) return e(t('Message request','Zahtev za poruke'));
    if(r.waiting) return e(t('Request sent','Zahtev je poslat'));
    const last = r.last;
    if(last?.instant_limit) return (last.expired?ico('lock'):ico('camera'))+
        (last.expired?t('Expired photo','Istekla slika'):last.instant_limit===1?t('View once','Bombica'):t('Instant photo','Trenutna slika'));
    const kind = last?.mime?.split('/')[0];
    const mediaLabels = {
        audio:['mic',t('Voice message','Glasovna poruka')],
        video:['reels',t('Video','Video')],
        image:['photo',t('Photo','Fotografija')]
    };
    const attachment = mediaLabels[kind];
    if (attachment) return ico(attachment[0]) + e(last.body || attachment[1]);
    return e(last?.body || (last?.gif_url ? 'GIF' : t('Start chatting','Započni razgovor')));
}
function roomCard(r) {
    const account = other(r)[0]?.account;
    const status = [r.online && 'peer-online',r.story && 'peer-story'].filter(Boolean).join(' ');
    const tier = [365,100,30,7,3,2,1].find(n => r.streak?.count >= n) || 0;
    return '<div class="person notice room-row '+status+'" data-room-kind="'+roomKindOf(r)+'" data-search="'+e([r.title,...other(r).flatMap(x=>[x.account.name,'@'+x.account.username])].join(' '))+'" data-flame="'+!!r.streak+'">' +
        avatar(r.avatar ? {avatar:r.avatar} : account) + '<div class="grow">' +
        (r.title ? '<strong>'+e(r.title)+'</strong>' : accountName(account)) +
        '<small class="room-preview">'+lastPreview(r)+'</small></div><span class="room-meta">' +
        (r.last?.created ? '<time>'+e(inboxDate(r.last.created))+'</time>' : '') +
        '<span class="room-signals">'+(r.pinned ? '<span title="'+t('Pinned','Zakačeno')+'">'+ico('pin')+'</span>' : '') +
        (r.streak ? '<span class="streak" data-tier="'+tier+'">🔥 '+e(r.streak.count)+(r.streak.warning?' ⚠':'')+'</span>' : '') +
        (Number(r.unread) ? '<span class="mark">'+e(r.unread)+'</span>' : '') +
        '</span></span><a class="room-open" aria-label="'+e(t('Open conversation','Otvori razgovor')+' '+title(r))+'" href="#room/'+e(r.id)+'"></a></div>';
}
export async function messages() {
    chatStyle();
    roomKind='all';
    const list = await api('rooms', {});
    const peerIds=list.flatMap(r=>r.pair?other(r).map(p=>p.id):[]).slice(0,16);
    const presence=peerIds.length?await api('presence',{ids:peerIds}).catch(()=>[]):[];
    for(const r of list)r.online=r.pair && presence.some(p=>p.online && p.id===other(r)[0]?.id);
    const categories=[['all',t('All','Sve')],['primary',t('Direct','Direktne')],['groups',t('Groups','Grupe')],['requests',t('Requests','Zahtevi')]];
    if (list.some(r=>r.streak)) categories.push(['flames',t('🔥 Streaks','🔥 Vatrice')]);
    const filters=categories.map(([k,l])=>{
        const count=list.filter(r=>k==='all' || (k==='flames' ? !!r.streak : roomKindOf(r)===k)).length;
        return button('filterRoomKind',l+'<span class="filter-count">'+count+'</span>','data-kind="'+k+'" aria-pressed="'+(k==='all')+'"',k==='all'?'selected':'');
    }).join('');
    return '<div class="stack inbox-screen"><div class="sectionhead"><h2>'+t('Inbox','Prijemno sanduče')+'</h2>'+
        button('compose',ico('create')+t('New chat','Novi razgovor'),'','primary')+'</div>'+
        '<label class="inbox-search">'+ico('search')+'<input id="filterRooms" name="filter" type="search" aria-label="'+
        t('Search conversations','Pretraži razgovore')+'" placeholder="'+t('Search conversations','Pretraži razgovore')+'"></label>'+
        '<div class="tabs">'+filters+'</div><div class="list" id="rooms">'+(list.length?list.map(roomCard).join(''):
        empty('messages',t('No conversations yet','Još nema razgovora'),t('Start a conversation with someone who allows messages from you.',
        'Pokreni razgovor sa osobom koja dozvoljava tvoje poruke.')))+'</div>'+
        '<p role="status" id="roomResults" hidden>'+t('No matching conversations.','Nema razgovora koji odgovaraju pretrazi.')+'</p></div>';
}
actions.compose = async () => {
    chosen = new Set();
    query = '';
    await picker();
};
async function picker() {
    const list = await api('people', { q: query });
    modal(t('New conversation', 'Novi razgovor'), '<div class="stack">' + form('memberSearch', field('q', t('Search accounts', 'Pretraži naloge'), 'search', { value: query, required: false }), t('Search', 'Pretraži')) + '<div class="list">' + list.map(({ account: a }) => person(a, button('selectMember', chosen.has(a.id) ? ico('check') : ico('create'), 'data-id="' + a.id + '" aria-label="' + t('Select', 'Izaberi') + ' ' + e(a.username) + '"'))).join('') + '</div>' + form('newChat', (chosen.size > 1 ? field('title', t('Group name', 'Ime grupe')) : '') + '<p>' + t('Selected members', 'Izabrani članovi') + ' · ' + chosen.size + '</p>', t('Open conversation', 'Otvori razgovor')) + '</div>');
}
forms.memberSearch = async (b) => {
    query = b.q;
    await picker();
};
actions.selectMember = async (el) => {
    chosen.has(el.dataset.id) ? chosen.delete(el.dataset.id) : chosen.add(el.dataset.id);
    await picker();
};
forms.newChat = async (b) => {
    const r = await api('openRoom', { members: [...chosen], title: b.title });
    close();
    await go('room/' + r.id);
};
function dayLabel(date) {
    const today = new Date(), yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return t('Today','Danas');
    if (date.toDateString() === yesterday.toDateString()) return t('Yesterday','Juče');
    return date.toLocaleDateString(state.lang === 'sr' ? 'sr-Latn' : 'en-GB', {dateStyle:'medium'});
}
function messageMedia(m) {
    if (m.instant_limit) return instantBubble(m);
    if (!m.media) return '';
    if (!m.mime?.startsWith('audio/')) return media({id:m.media, mime:m.mime}, '');
    const preload = document.documentElement.dataset.data === 'low' ? 'none' : 'metadata';
    return '<div class="voice-note"><audio preload="'+preload+'" src="/media/'+e(m.media)+'"></audio>' +
        ib('voicePlay','play',t('Play voice message','Pusti glasovnu poruku')) +
        '<div class="voice-track"><button type="button" class="voice-shape" data-do="voiceWave" aria-label="'+t('Show waveform','Prikaži talasni oblik')+'"></button><input type="range" min="0" max="100" value="0" disabled aria-label="'+
        t('Seek voice message','Pozicija snimka')+'"></div><small class="voice-time">–:––</small></div>';
}
const msg = (m,index,list) => {
    const mine = m.sender === state.me.id;
    const date = new Date(m.created), previous = list[index-1];
    const newDay = !previous || new Date(previous.created).toDateString() !== date.toDateString();
    const divider = newDay ? '<div class="chat-day">'+e(dayLabel(date))+'</div>' : '';
    return divider + '<article tabindex="0" data-message="'+e(m.id)+'" class="bubble ' + ((!newDay && previous.sender===m.sender && new Date(m.created)-new Date(list[index-1].created)<300000)?'grouped ':'')+(mine ? 'mine' : '') + '">' + accountName(m.account) + (m.reply ? '<small>↳ #' + m.reply + '</small>' : '') + '<p class="caption">' + e(m.body).replace(/(https?:\/\/[^\s<]+\/#item\/\d+)/g, (all) => all.startsWith(location.origin + '/#item/') ? '<a class="linkplain" href="' + all + '">' + t('Open shared post', 'Otvori deljenu objavu') + '</a>' : all) + '</p>' + (m.gif_url ? '<img loading="lazy" referrerpolicy="no-referrer" src="' + e(m.gif_url) + '" alt="GIF · GIPHY">' : '') + messageMedia(m) + '<small>' + new Date(m.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + (mine && Number(m.seen) ? ' · ' + t('Seen', 'Viđeno') : '') + ' ' + e((m.reactions || []).join(' ')) + '</small>' + ib('messageOptions', 'more', t('Message options', 'Opcije poruke'), 'data-id="' + m.id + '"') + '</article>';
};
export async function room(id) {
    chatStyle();
    sizeConversation();
    const version=++requestVersion;
    if (current?.room.id !== id) {
        reply = null;
        recorded = null;
    }
    olderMessages = [];
    const initial = await api('messages', { room: id });
    if (version!==requestVersion || state.arg!==id) return '';
    current=initial;
    scheduleRefresh();
    historyMore = current.messages.length === 80;
    const people = current.people.filter(p => p.id !== state.me.id);
    const presence = people.length ? await api('presence', { ids: people.map(p => p.id) }).catch(()=>[]) : [];
    if (version!==requestVersion || state.arg!==id) return '';
    const active = people.length === 1 ? presence[0] : null;
    return '<div class="stack chat-screen"><div class="sectionhead chat-header"><a class="iconbtn" href="#messages" aria-label="'+t('Back to messages','Nazad na poruke')+'">'+ico('back')+'</a><div class="grow">' + (current.room.title ? '<h2>' + e(current.room.title) + '</h2>' : person(people[0]?.account || state.me)) + (active ? '<small class="presence '+(active.online?'online':'')+'">' + (active.online ? t('Online', 'Na mreži') : t('Last active', 'Poslednja aktivnost') + ' ' + new Date(active.last_active).toLocaleString()) + '</small>' : '') + '</div>' + (current.room.direct && state.callsEnabled !== false ? ib('callStart', 'phone', t('Private call', 'Privatan poziv')) : '') + ib('searchMessages','search',t('Search messages','Pretraži poruke')) + ib('roomSettings', 'more', t('Conversation settings', 'Podešavanja razgovora')) + '</div>' + '<div id="instantBar">' + instantBar(current.room) + '</div>' + (current.room.pending ? '<div class="panel stack"><strong>' + t('Message request', 'Zahtev za poruke') + '</strong><div class="chips">' + button('roomRequest', t('Accept', 'Prihvati'), 'data-accept="true"') + button('roomRequest', t('Decline', 'Odbij'), 'data-accept="false"') + '</div></div>' : '') + '<div class="msgs" id="msgList">' + historyMarkup() + '</div><small id="typing" aria-live="polite"></small>' + (current.room.waiting ? (current.room.pending?'':'<p class="chat-wait">'+t('Waiting for this person to accept your request.','Čeka se da druga osoba prihvati zahtev.')+'</p>') : form('send', '<div id="replying"></div>' + '<label class="chat-input"><textarea name="body" id="messageBody" rows="1" maxlength="4000" aria-label="'+t('Message','Poruka')+'" placeholder="'+t('Write a message…','Napiši poruku…')+'"></textarea></label>' + '<div class="chips">' + ib('chatCamera','camera',current.room.direct?t('Instant photo','Trenutna slika'):t('Take a photo','Fotografiši')) + ib('attach','photo',t('Attach media','Dodaj medije')) + ib('emojiPicker','emoji',t('Emoji','Emotikoni')) + ib('voice','mic',t('Record voice','Snimi glas')) + (state.gifs ? button('gifDialog', 'GIF') : '') + '</div><input name="attachment" id="attach" type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/webm,audio/ogg" class="hidden"><small id="attachmentStatus"></small>', ico('share')+'<span>'+t('Send', 'Pošalji')+'</span>')) + '</div>';
}
function allMessages() { return [...olderMessages, ...(current?.messages || [])]; }
function historyMarkup() { return (historyMore ? button('olderMessages',t('Load older messages','Učitaj starije poruke')) : '') + allMessages().map(msg).join(''); }
actions.olderMessages = async el => {
    const roomId=state.arg, oldest=allMessages()[0];
    if (!oldest || !historyMore) return;
    el.disabled=true;
    try {
        const result=await api('messages',{room:roomId,cursor:String(oldest.id)});
        if(state.page!=='room'||state.arg!==roomId||String(allMessages()[0]?.id)!==String(oldest.id)) return;
        const list=document.querySelector('#msgList'); if(!list)return;
        const previous=list.scrollHeight, top=list.scrollTop;
        olderMessages=[...result.messages,...olderMessages]; historyMore=result.messages.length===80;
        scheduleRefresh();
        list.innerHTML=historyMarkup(); virtualize(list,'.bubble'); list.scrollTop=top+list.scrollHeight-previous;
    } finally { el.disabled=false; }
};
actions.searchMessages = () => modal(t('Search conversation','Pretraga razgovora'),form('searchRoomMessages',field('q',t('Search message text','Pretraži tekst poruke'),'search',{attrs:'maxlength="120"'}),t('Search','Pretraži'))+'<small>'+t('Up to 30 newest matching messages','Do 30 najnovijih pronađenih poruka')+'</small><div id="messageSearchResults" class="list"></div>');
forms.searchRoomMessages = async b => {
    const id=state.arg, target=document.querySelector('#messageSearchResults');
    const results=await api('messageSearch',{room:id,q:b.q});
    if(state.arg!==id||!target?.isConnected)return;
    target.innerHTML=results.length?results.map(m=>'<div class="notice">'+accountName(m.account)+'<p>'+e(m.body)+'</p><small>'+e(new Date(m.created).toLocaleString())+'</small></div>').join(''):'<p>'+t('No matching messages','Nema pronađenih poruka')+'</p>';
};
let requestVersion=0, inboxDeferred=false;
dlg.addEventListener('close',()=>{
    if(inboxDeferred && !dlg.open) {
        inboxDeferred=false;
        if(state.page==='messages') update().catch(ex=>toast(ex.message));
    }
});
async function update(forceBottom=false) {
    if (state.page === 'messages') {
        if(dlg.open) {inboxDeferred=true;return;}
        const field=document.querySelector('#filterRooms'), kind=roomKind, q=field?.value||'';
        const focus=field && field===document.activeElement;
        await state.render();
        const input=document.querySelector('#filterRooms');
        if (input) {
            input.value=q;
            const filter=document.querySelector('[data-do="filterRoomKind"][data-kind="'+kind+'"]');
            if(filter) filter.click(); else filterRoomRows();
            if(focus) input.focus();
        }
        return;
    }
    if (state.page !== 'room')
        return;
    const id = state.arg;
    if (!document.querySelector('#msgList')) return;
    const version=++requestVersion;
    const c = await api('messages', { room: id });
    if(version!==requestVersion) return;
    const el = document.querySelector('#msgList');
    if (el && state.page === 'room' && state.arg === id) {
        if(c.room.waiting!==current.room.waiting || c.room.direct!==current.room.direct) return state.render();
        document.querySelector('#instantBar').innerHTML=instantBar(c.room);
        const near = forceBottom || el.scrollHeight - el.clientHeight - el.scrollTop < 100;
        // Keep only older pages from this conversation; reload them to respect deletions and access changes.
        olderMessages = [];
        current = c;
        scheduleRefresh();
        historyMore = c.messages.length === 80;
        el.innerHTML = historyMarkup();
        if (near)
            el.scrollTop = el.scrollHeight;
    }
}
let clockTimer;
function scheduleRefresh() {
    clearTimeout(clockTimer);
    const r=current?.room;
    if(!r?.direct || state.arg!==r.id || document.hidden) return;
    const now=Date.now();
    const times=allMessages().filter(m=>m.instant_limit && m.instant_expires)
        .map(m=>Date.parse(m.instant_expires)).filter(end=>end>now);
    const change=Date.parse(r.streak?.nextChange);
    if(Number.isFinite(change)) times.push(change>now ? change : now+60000);
    if(!times.length) return;
    clockTimer=setTimeout(()=>{
        if(state.arg!==r.id || state.page!=='room') return;
        if(change<=Date.now()) {
            update().catch(ex=>toast(ex.message));return;
        }
        for (const item of allMessages()) {
            if(!item.instant_limit || Date.parse(item.instant_expires)>Date.now()) continue;
            const card=document.querySelector('[data-message="'+item.id+'"] .instant-card');
            if(card) card.outerHTML=instantBubble(item);
        }
        scheduleRefresh();
    },Math.max(250,Math.min(...times)-now+80));
}
document.addEventListener('visibilitychange',()=>{
    if(document.hidden) clearTimeout(clockTimer);
    else if(state.page==='room' && current?.room?.direct && state.arg===current.room.id)
        update().catch(ex=>toast(ex.message));
});
actions.streakDetails=()=>{
    if(current?.room.streak) showStreak(current.room.streak,title({...current.room,people:current.people}));
};
actions.openPhoto=el=>{
    const m=allMessages().find(item=>String(item.id)===el.dataset.id);
    return viewInstant(state.arg,m,item=>{
        // Only update the card. Retain older pages and the current scroll position.
        const bubble=document.querySelector('[data-message="'+item.id+'"] .instant-card');
        const latest=allMessages().find(x=>x.id===item.id);
        if (latest) latest.instant_remaining=Math.min(item.instant_remaining,latest.instant_remaining);
        if(bubble && latest) bubble.outerHTML=instantBubble(latest);
    });
};
document.addEventListener('vyra-chat', () => update().catch(ex => toast(ex.message)));
let roomKind='all';
actions.filterRoomKind=el=>{
    roomKind=el.dataset.kind;
    for(const btn of document.querySelectorAll('[data-do=filterRoomKind]')) {
        btn.classList.toggle('selected',btn===el);
        btn.setAttribute('aria-pressed',String(btn===el));
    }
    filterRoomRows();
};
function filterRoomRows(){
    const q=document.querySelector('#filterRooms')?.value.toLowerCase().trim()||'';
    const list=[...document.querySelectorAll('#rooms .room-row')];
    for (const el of list) {
        const match=roomKind==='all' || (roomKind==='flames' ? el.dataset.flame==='true' : el.dataset.roomKind===roomKind);
        el.hidden=!match || !(el.dataset.search+' '+el.textContent).toLowerCase().includes(q);
    }
    const status=document.querySelector('#roomResults');
    if(status) status.hidden=!list.length || list.some(el=>!el.hidden);
}
document.addEventListener('input', ev => {
    if (ev.target.id === 'filterRooms') {
        filterRoomRows();
    }
    if (ev.target.id === 'messageBody' && Date.now() - typingTime > 1500) {
        typingTime = Date.now();
        api('typing', { room: state.arg }).catch(() => {
        });
    }
});
function attachmentStatus(label) {
    const el=document.querySelector('#attachmentStatus');
    if (el) el.innerHTML=label?'<span>'+e(label)+'</span>'+ib('removeAttachment','close',t('Remove attachment','Ukloni prilog')):'';
}
actions.removeAttachment=()=>{
    recorded=null;
    const input=document.querySelector('#attach');
    if (input) input.value='';
    attachmentStatus('');
};
actions.cancelReply=()=>{
    reply=null;
    document.querySelector('#replying').textContent='';
};
document.addEventListener('change', ev => {
    if (ev.target.id !== 'attach') return;
    if(ev.target.files[0]) recorded=null;
    attachmentStatus(ev.target.files[0]?.name || (recorded?t('Voice note ready','Glasovna poruka je spremna'):''));
});
actions.chatCamera=()=>{
    if (rec?.state==='recording') throw Error(t('Stop recording first.','Prvo zaustavi snimanje.'));
    if (current.room.direct) {
        composeInstant(current.room.id,title({...current.room,people:current.people}),()=>update(true));
        return;
    }
    const input=document.querySelector('#attach');
    input.accept='image/*';input.setAttribute('capture','environment');input.click();
};
actions.attach=()=>{
    if (rec?.state==='recording') throw Error(t('Stop recording first.','Prvo zaustavi snimanje.'));
    const input=document.querySelector('#attach');
    input.removeAttribute('capture');input.accept='image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/webm,audio/ogg';input.click();
};
actions.voice = async (el) => {
    if (rec?.state === 'recording') {
        rec.stop();
        return;
    }
    if (rec) return;
    if (!navigator.mediaDevices || !window.MediaRecorder)
        throw Error(t('Microphone recording requires HTTPS and browser support.', 'Snimanje zahteva HTTPS i podržan pregledač.'));
    const roomId=state.arg;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if(!el.isConnected || state.arg!==roomId || rec?.state==='recording') {stream.getTracks().forEach(x=>x.stop());return;}
    const parts = [];
    try { rec = new MediaRecorder(stream); }
    catch(ex) {stream.getTracks().forEach(x=>x.stop());throw ex;}
    const recorder=rec;
    let limit;
    rec.ondataavailable = ev => {
        if (ev.data.size)
            parts.push(ev.data);
    };
    rec.onstop = () => {
        clearTimeout(limit);
        stream.getTracks().forEach(x => x.stop());
        if(rec!==recorder) return;
        rec=null;
        if(!el.isConnected || state.arg!==roomId) return;
        actions.removeAttachment();
        recorded = new Blob(parts, { type: recorder.mimeType.split(';')[0] });
        el.innerHTML = ico('mic');
        el.title = t('Record again','Snimi ponovo');
        el.setAttribute('aria-label', el.title);
        el.setAttribute('aria-pressed','false');
        attachmentStatus(t('Voice note ready', 'Glasovna poruka je spremna'));
    };
    try {rec.start();}
    catch(ex) {stream.getTracks().forEach(x=>x.stop());rec=null;throw ex;}
    el.innerHTML = ico('stop');
    el.title = t('Stop recording','Zaustavi snimanje');
    el.setAttribute('aria-label', el.title);
    el.setAttribute('aria-pressed','true');
    limit=setTimeout(()=>{if(recorder.state==='recording') recorder.stop();},120000);
};
forms.send = async (b, f) => {
    if (rec?.state === 'recording')
        throw Error(t('Stop recording before sending.', 'Zaustavi snimanje pre slanja.'));
    if (rec) throw Error(t('Finishing voice note…','Glasovna poruka se obrađuje…'));
    const room=state.arg, inReplyTo=reply;
    const file=b.attachment?.size ? b.attachment : recorded;
    const inputs=[...f.querySelectorAll('button:not([type=submit]),input,textarea')];
    inputs.forEach(el=>el.disabled=true);
    try {
        const a=file ? await upload(file) : null;
        if (!f.isConnected || state.arg!==room) return;
        await api('message',{room,body:b.body,media:a?.id,reply:inReplyTo});
        if (!f.isConnected || state.arg!==room) return;
        f.reset();
        f.elements.body.style.height='';
        actions.removeAttachment();
        actions.cancelReply();
        await update(true);
    } finally { inputs.forEach(el=>el.disabled=false); }
};
actions.messageOptions = el => {
    const m = allMessages().find(m => String(m.id) === el.dataset.id);
    if (!m) return;
    const attr = 'data-id="' + m.id + '"';
    modal(t('Message options', 'Opcije poruke'), '<div class="menu">' + button('replyMsg', t('Reply', 'Odgovori'), attr) + button('reactMsg', t('React', 'Reaguj') + ' ♡', attr) + button('unreactMsg', t('Remove my reaction', 'Ukloni moju reakciju'), attr) + (m.instant_limit?'':button('forwardMsg', t('Forward', 'Prosledi'), attr)) + (m.sender === state.me.id ? (m.instant_limit?'':button('editMsg', t('Edit', 'Uredi'), attr)) + button('unsendMsg', t('Unsend', 'Povuci poruku'), attr) : button('report', t('Report message', 'Prijavi poruku'), 'data-target="message:' + m.id + '"')) + '</div>');
};
actions.replyMsg = el => {
    reply = el.dataset.id;
    close();
    document.querySelector('#replying').innerHTML = t('Replying to', 'Odgovor na') + ' #' + e(reply) + ib('cancelReply','close',t('Cancel reply','Otkaži odgovor'));
    document.querySelector('#messageBody').focus();
};
actions.unreactMsg = async el => { await api('messageAction',{room:state.arg,message:el.dataset.id,kind:'unreact'}); close(); await update(); };
actions.reactMsg = async (el) => {
    await api('messageAction', { room: state.arg, message: el.dataset.id, kind: 'react', emoji: '♡' });
    close();
    await update();
};
actions.editMsg = el => {
    const m = allMessages().find(m => String(m.id) === el.dataset.id);
    modal(t('Edit message', 'Uredi poruku'), form('editMsg', '<input name="message" type="hidden" value="' + m.id + '">' + field('body', t('Message', 'Poruka'), 'textarea', { value: m.body }), t('Save', 'Sačuvaj')));
};
forms.editMsg = async (b) => {
    await api('messageAction', { ...b, room: state.arg, kind: 'edit' });
    close();
    await update();
};
actions.unsendMsg = el => modal(t('Unsend this message?', 'Povući ovu poruku?'), button('confirmUnsend', t('Unsend', 'Povuci'), 'data-id="' + el.dataset.id + '"', 'danger'));
actions.confirmUnsend = async (el) => {
    await api('messageAction', { room: state.arg, message: el.dataset.id, kind: 'unsend' });
    close();
    await update();
};
let forwarded = '', attachment = null, source = null;
export async function forward(body, mediaId = null, from = null) {
    forwarded = body;
    attachment = mediaId;
    source = from;
    const rooms = (await api('rooms', {})).filter(r=>!r.waiting);
    modal(t('Send to conversation', 'Pošalji u razgovor'), '<div class="menu">' + (rooms.map(r => r.title ? button('forwardTo', e(r.title), 'data-room="' + r.id + '"') : person(other(r)[0].account, button('forwardTo', t('Send', 'Pošalji'), 'data-room="' + r.id + '"'))).join('') || empty('messages', t('Start a conversation first', 'Prvo pokreni razgovor'))) + '</div>');
}
actions.forwardMsg = el => {
    const m = allMessages().find(m => String(m.id) === el.dataset.id);
    if (!m || m.instant_limit) return;
    return forward(m.body, m.media, current.room.id);
};
actions.forwardTo = async (el) => {
    await api('message', { room: el.dataset.room, body: forwarded, media: attachment, forwardFrom: source });
    close();
    await go('room/' + el.dataset.room);
};
actions.roomSettings = () => {
    const { room: r, people } = current;
    modal(t('Conversation', 'Razgovor'), '<div class="stack">' + people.map(p => person(p.account, r.creator === state.me.id && !r.pair && p.id !== state.me.id ? button('removeMember', t('Remove', 'Ukloni'), 'data-id="' + p.id + '"') : '')).join('') + (r.creator === state.me.id && !r.pair ? button('addMember', t('Add member', 'Dodaj člana')) : '') + form('roomEdit', (r.creator === state.me.id && !r.pair ? field('title', t('Group name', 'Ime grupe'), 'text', { value: r.title }) + field('photo', t('Group photo', 'Slika grupe'), 'file', { attrs: 'accept="image/png,image/jpeg,image/webp"', required: false }) : '') + '<label class="check"><input type="checkbox" name="pinned" ' + (r.pinned ? 'checked' : '') + '>' + t('Pin conversation', 'Zakači razgovor') + '</label><label class="check"><input type="checkbox" name="muted" ' + (r.muted ? 'checked' : '') + '>' + t('Mute conversation', 'Utišaj razgovor') + '</label>', t('Save', 'Sačuvaj')) + '</div>');
};
forms.roomEdit = async (b) => {
    if (b.photo?.size)
        b.avatar = (await upload(b.photo,undefined,{},undefined,{maxEdge:512,target:70*1024})).id;
    delete b.photo;
    await api('roomEdit', { ...b, room: state.arg, pinned: b.pinned === 'on', muted: b.muted === 'on' });
    close();
    await state.render();
};
let call = null;
const sendSignal = (type, data = {}) => api('signal', { room: call.room, type, data });
function clean() {
    if (!call)
        return;
    const c = call;
    call = null;
    c.stage=transition(c.stage,'ended');clearInterval(c.clock);clearInterval(c.quality);c.wake?.release().catch(()=>{});navigator.vibrate?.(0);
    clearTimeout(c.timer);
    clearInterval(c.budgetTimer);
    stopRingtone();
    c.pc?.close();
    c.stream?.getTracks().forEach(x => x.stop());
    if (dlg.open && dlg.querySelector('[data-call]'))
        close();
}
async function end() {
    if (call)
        try {
            await sendSignal('hangup');
        }
        finally {
            clean();
        }
}
actions.callStart = () => modal(t('Private call', 'Privatan poziv'), '<div class="menu">' + button('dial', t('Audio call', 'Audio poziv'), 'data-video="false"') + button('dial', t('Video call', 'Video poziv'), 'data-video="true"') + '</div>');
actions.dial = async (el) => {
    if (call)
        return;
    call = { room: state.arg, video: el.dataset.video === 'true', account:other({...current.room,people:current.people})[0]?.account, stage:transition('idle','outgoing-ringing'), candidates: [] };
    try {
        const outgoing=call;
        await sendSignal('ring', { video: call.video });
        if(call!==outgoing || call.stage!=='outgoing-ringing')return;
        modal(t('Calling…', 'Pozivanje…'), '<div data-call>' + button('hangup', t('Cancel call', 'Otkaži poziv')) + '</div>');
        startRingtone();
        call.timer = setTimeout(() => end().catch(() => {
        }), 45000);
    }
    catch (ex) {
        clean();
        throw ex;
    }
};
actions.hangup = end;
actions.pickup = async () => {
    if (call?.stage !== 'incoming-ringing')
        return;
    try {
        const c = call;
        c.stage = transition(c.stage,'connecting');
        stopRingtone();
        await connectCall();
        if (call === c) await sendSignal('accept');
    }
    catch (ex) {
        await end();
        throw ex;
    }
};
async function connectCall() {
    const c = call;
    if (!navigator.mediaDevices)
        throw Error(t('Private calls require HTTPS or localhost.', 'Privatni pozivi zahtevaju HTTPS ili localhost.'));
    if (!window.RTCPeerConnection) throw Error(t('Calls are not supported by this browser.', 'Ovaj pregledač ne podržava pozive.'));
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: c.video ? { width: { ideal: 1280, max: 1280 }, height: { ideal: 720, max: 720 }, frameRate: { ideal: 24, max: 30 } } : false });
    if (call !== c) {
        stream.getTracks().forEach(x => x.stop());
        return;
    }
    c.stream = stream;
    const { iceServers, maxSeconds } = await api('callIce', { room: c.room });
    if (call !== c) return;
    c.pc = new RTCPeerConnection({ iceServers });
    stream.getTracks().forEach(tr => c.pc.addTrack(tr, stream));

    c.budgetTimer = setInterval(async () => {
        if (call !== c) return;
        try {
            const b = await api('callBudgetStatus', {room:c.room});
            if (b.allowed === true || call !== c) return;
        } catch { if(call !== c) return; }
        toast(t('Call paused by usage protection.', 'Poziv je zaustavljen zbog zaštite potrošnje.'));
        clean();
        api('signal',{room:c.room,type:'hangup',data:{}}).catch(()=>{});
    }, 30000);
    clearTimeout(c.timer);
    c.timer = setTimeout(() => { if (call === c) end().catch(() => {}); }, maxSeconds * 1000);
    modal(t('Private call','Privatan poziv'),liveView(c.account,c.video));
    bindCall(c,()=>call===c);
    c.quality=setInterval(async()=>{
        if(call!==c||c.stage!=='connected')return;
        try{const stats=await c.pc.getStats();
            for(const row of stats.values())if(row.type==='candidate-pair' && row.state==='succeeded' && Number.isFinite(row.currentRoundTripTime)){
                const el=document.querySelector('[data-quality]');if(el)el.textContent=t('Round trip','Odziv')+' · '+Math.round(row.currentRoundTripTime*1000)+' ms';break;}
        }catch{}
    },5000);
    document.querySelector('#selfCall').srcObject = stream;
    c.pc.ontrack = ev => {
        const v = document.querySelector('#remoteCall');
        if (v)
            v.srcObject = ev.streams[0];
    };
    c.pc.onicecandidate = ev => {
        if (ev.candidate && call === c)
            sendSignal('ice', ev.candidate.toJSON()).catch(() => {
            });
    };
    c.pc.onconnectionstatechange = () => {
        if(call!==c)return;
        if(c.pc.connectionState==='connected'){c.stage=transition(c.stage,'connected');c.connectedAt??=Date.now();c.showStatus();}
        if(c.pc.connectionState==='disconnected'){c.stage=transition(c.stage,'reconnecting');c.showStatus();}
        if (call === c && c.pc.connectionState === 'failed') {
            toast(t('Call connection failed.', 'Veza za poziv nije uspela.'));
            end().catch(() => {
            });
        }
    };
}
actions.muteCall=el=>{const tr=call?.stream?.getAudioTracks()[0];if(tr){tr.enabled=!tr.enabled;el.setAttribute('aria-pressed',String(tr.enabled));}};
actions.cameraCall=el=>{const tr=call?.stream?.getVideoTracks()[0];if(tr){tr.enabled=!tr.enabled;el.setAttribute('aria-pressed',String(tr.enabled));}};
actions.soundCall=el=>{const remote=document.querySelector('#remoteCall');if(remote){remote.muted=!remote.muted;el.setAttribute('aria-pressed',String(!remote.muted));}};
actions.flipCall=async()=>{
    const c=call,old=c?.stream?.getVideoTracks()[0];if(!old)return;
    const facing=old.getSettings().facingMode==='environment'?'user':'environment';
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing}},audio:false});
    const next=stream.getVideoTracks()[0];try{if(c!==call)return;const sender=c.pc.getSenders().find(s=>s.track===old);if(!sender)return;
    await sender.replaceTrack(next);if(c!==call)return;c.stream.removeTrack(old);old.stop();c.stream.addTrack(next);document.querySelector('#selfCall').srcObject=c.stream;}
    finally{if(!c.stream.getTracks().includes(next))next.stop();}
};
let incomingPending;
export async function checkIncoming() {
    if (call || !state.me || state.callsEnabled === false) return;
    const uid = state.me.id;
    if (incomingPending?.uid === uid) return incomingPending.request;
    const pending = {uid, request: (async () => {
        const result = await api('incomingCall');
        if (result.call && !call && state.me?.id === uid) await signal(result.call);
    })()};
    incomingPending = pending;
    try { return await pending.request; }
    finally { if(incomingPending===pending) incomingPending=undefined; }
}
export async function notificationCall(intent){
    const live=(await api('incomingCall')).call;
    if(!live || new Date(live.expires).getTime()!==intent.expires || intent.expires<=Date.now())return;
    if(intent.action==='decline'){await api('signal',{room:live.room,type:'decline',data:{}});if(call?.room===live.room)clean();return;}
    await checkIncoming();
    if(intent.action==='accept' && call?.room===live.room && call.stage==='incoming-ringing')await actions.pickup();
}
export async function signal(s) {
    try {
        if (s.type === 'ring') {
            if (call)
                return;
            const rs = await api('rooms', {});
            const r = rs.find(x => x.id === s.room);
            if (!r || call || state.callsEnabled === false)
                return;
            // Revalidate after the asynchronous room lookup to avoid stale push invitations.
            const live = (await api('incomingCall')).call;
            if (call || !live || live.room !== s.room || live.from !== s.from) return;
            call = { room: s.room, video: live.data.video === true, account:other(r)[0]?.account, stage:transition('idle','incoming-ringing'), candidates: [] };
            modal(t('Incoming call', 'Dolazni poziv'), ringView(call.account,call.video,true));
            if (live.notify === true){startRingtone();navigator.vibrate?.([180,90,180]);}
            call.timer = setTimeout(clean, Math.max(0, Math.min(45000, new Date(live.expires).getTime() - Date.now())));
            return;
        }
        if (!call || s.room !== call.room)
            return;
        if (s.type === 'hangup' || s.type === 'decline') {
            clean();
            return;
        }
        if (s.type === 'accept' && call.stage === 'outgoing-ringing') {
            const c = call;
            c.stage = transition(c.stage,'connecting');
            stopRingtone();
            await connectCall();
            if (call !== c) return;
            const offer = await c.pc.createOffer();
            await c.pc.setLocalDescription(offer);
            if (call === c) await sendSignal('offer', { sdp: offer.sdp, type: 'offer' });
        }
        if (s.type === 'ice') {
            if (call.pc?.remoteDescription)
                await call.pc.addIceCandidate(s.data);
            else if (call.candidates.length < 100)
                call.candidates.push(s.data);
        }
        if ((s.type === 'offer' || s.type === 'answer') && call.pc && ['connecting','connected','reconnecting'].includes(call.stage)) {
            await call.pc.setRemoteDescription({ type: s.type, sdp: s.data.sdp });
            for (const c of call.candidates)
                await call.pc.addIceCandidate(c);
            call.candidates = [];
            if (s.type === 'offer') {
                const a = await call.pc.createAnswer();
                await call.pc.setLocalDescription(a);
                await sendSignal('answer', { sdp: a.sdp, type: 'answer' });
            }
        }
    }
    catch (ex) {
        await end().catch(() => {
        });
        toast(ex.message);
    }
}
dlg.addEventListener('close', () => {
    if (call && !dlg.open)
        end().catch(() => {
        });
});
window.addEventListener('hashchange', () => {
    clearTimeout(clockTimer);
    if (call)
        end().catch(() => {
        });
    if (rec?.state === 'recording') rec.stop();
    rec=null;recorded=null;reply=null;
});
actions.roomRequest = async (el) => {
    const accept = el.dataset.accept === 'true';
    await api('roomRequest', { room: state.arg, accept });
    await go(accept ? 'room/' + state.arg : 'messages');
};
actions.removeMember = async (el) => {
    await api('groupMember', { room: state.arg, target: el.dataset.id, remove: true });
    close();
    await state.render();
};
actions.addMember = async () => {
    const ppl = await api('people', { group: 'followers' });
    modal(t('Add a group member', 'Dodaj člana grupe'), '<div class="stack">' + (ppl.filter(x => !current.people.some(p => p.id === x.account.id)).map(x => person(x.account, button('inviteMember', t('Add', 'Dodaj'), 'data-id="' + x.account.id + '"'))).join('') || empty('team', t('No eligible followers', 'Nema dostupnih pratilaca'))) + '</div>');
};
actions.inviteMember = async (el) => {
    await api('groupMember', { room: state.arg, target: el.dataset.id });
    close();
    await state.render();
};
actions.gifDialog = () => modal(t('Find a GIF', 'Pronađi GIF'), form('gifSearch', field('q', t('Search GIPHY', 'Pretraži GIPHY'), 'search'), t('Search', 'Pretraži')) + '<div id="gifList" class="gridmedia"></div><small>Powered by GIPHY</small>');
forms.gifSearch = async (b) => {
    const list = await api('gifs', b);
    document.querySelector('#gifList').innerHTML = list.map(g => button('sendGIF', '<img loading="lazy" src="' + e(g.url) + '" alt="' + e(g.title) + '">', 'data-id="' + e(g.id) + '"')).join('') || '<small>' + t('No results', 'Nema rezultata') + '</small>';
};
actions.sendGIF = async (el) => {
    await api('message', { room: state.arg, gif: el.dataset.id });
    close();
    await update();
};

// Local emoji picker: inserts into the existing draft without sending or uploading it.
actions.emojiPicker=()=>modal(t('Choose an emoji','Izaberi emotikon'),'<div class="emoji-grid">'+['😀','😂','😊','❤️','👍','🎉','✨','🙌','👋','😎','🤔','💜'].map(v=>button('insertEmoji',v,'data-emoji="'+e(v)+'" aria-label="'+e(v)+'"')).join('')+'</div>');
actions.insertEmoji=el=>{const input=document.querySelector('#messageBody');if(!input)return;const v=el.dataset.emoji||'';const a=input.selectionStart??input.value.length,b=input.selectionEnd??a;if(input.value.length-(b-a)+v.length>4000)return;input.setRangeText(v,a,b,'end');close();input.focus();input.dispatchEvent(new Event('input',{bubbles:true}));};

let pressedBubble,holdMessage;
document.addEventListener('pointerdown',ev=>{
    const bubble=ev.target.closest?.('[data-message]');if(!bubble||ev.target.closest('button,a,input,audio,video'))return;
    pressedBubble={bubble,x:ev.clientX,y:ev.clientY};
    holdMessage=setTimeout(()=>{if(pressedBubble?.bubble===bubble){actions.messageOptions({dataset:{id:bubble.dataset.message}});pressedBubble=null;}},550);
});
document.addEventListener('pointermove',ev=>{if(pressedBubble && Math.abs(ev.clientY-pressedBubble.y)>15){clearTimeout(holdMessage);pressedBubble=null;}});
document.addEventListener('pointerup',ev=>{clearTimeout(holdMessage);if(pressedBubble && ev.clientX-pressedBubble.x>65)actions.replyMsg({dataset:{id:pressedBubble.bubble.dataset.message}});pressedBubble=null;});
document.addEventListener('pointercancel',()=>{clearTimeout(holdMessage);pressedBubble=null;});
document.addEventListener('click',ev=>{if(ev.target.matches?.('.bubble img[src^="/media/"]'))modal(t('Photo','Fotografija'),'<img class="shared-full" alt="" src="'+e(ev.target.src)+'">');});

dlg.addEventListener('close',()=>{if(call && !dlg.open && dlg.querySelector('[data-call]'))void end().catch(()=>clean());});
window.addEventListener('pagehide',()=>{if(!call)return;const room=call.room;clean();fetch('/api/signal',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({room,type:'hangup',data:{}})}).catch(()=>{});});

actions.voicePlay = async el => {
    const audio = el.closest('.voice-note').querySelector('audio');
    if (!audio.paused) { audio.pause(); return; }
    for (const other of document.querySelectorAll('.voice-note audio')) if (other !== audio) other.pause();
    await audio.play();
    const shape = el.parentElement.querySelector('.voice-shape');
    if (shape && document.documentElement.dataset.data !== 'low') actions.voiceWave(shape).catch(() => {});
};
actions.voiceWave = async el => {
    const audio = el.closest('.voice-note')?.querySelector('audio');
    if (audio) await (await import('./waveform.js')).showWave(el, audio);
};
function syncPlayer(event) {
    const audio = event.target;
    const note = audio.closest?.('.voice-note');
    if (!note || audio.tagName !== 'AUDIO') return;
    const playing = !audio.paused, seek = note.querySelector('input'), control = note.querySelector('[data-do=voicePlay]');
    const label = playing ? t('Pause','Pauza') : t('Play voice message','Pusti glasovnu poruku');
    if (control.getAttribute('aria-label') !== label) {
        control.innerHTML = ico(playing ? 'pause' : 'play');
        control.setAttribute('aria-label', label);
        control.title = label;
    }
    const duration = Number.isFinite(audio.duration) ? audio.duration : Number(audio.dataset.duration) || 0;
    seek.disabled = !duration;
    seek.value = duration ? audio.currentTime / duration * 100 : 0;
    const seconds = Math.floor(audio.currentTime || duration);
    note.querySelector('.voice-time').textContent = duration || seconds ? Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0') : '–:––';
}
for (const type of ['play','pause','ended','timeupdate','loadedmetadata','durationchange'])
    document.addEventListener(type, syncPlayer, true);
document.addEventListener('input', event => {
    const element = event.target;
    if (element.matches('.voice-track input')) {
        const audio = element.closest('.voice-note').querySelector('audio');
        const duration = Number.isFinite(audio.duration) ? audio.duration : Number(audio.dataset.duration);
        if (duration) audio.currentTime = duration * Number(element.value) / 100;
    }
    if (element.id === 'messageBody' && !CSS.supports('field-sizing:content')) {
        element.style.height = 'auto';
        element.style.height = Math.min(element.scrollHeight + 2, 112) + 'px';
    }
});
function sizeConversation() {
    const viewport = window.visualViewport;
    if (!viewport || !document.querySelector('.page-room')) return;
    const style = document.documentElement.style;
    style.setProperty('--chat-vh', viewport.height + 'px');
    style.setProperty('--chat-top', viewport.offsetTop + 'px');
}
window.visualViewport?.addEventListener('resize', sizeConversation);
window.visualViewport?.addEventListener('scroll', sizeConversation);
window.addEventListener('pageshow', sizeConversation);

