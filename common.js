import {changeCacheUser,readRequest} from './session-cache.js';
function initialLanguage(){
    try {return localStorage.getItem('vyra-lang')==='sr'?'sr':'en';} catch {return 'en';}
}
export const root = document.querySelector('#root'), dlg = document.querySelector('#dialog'), state = { me: null, lang: initialLanguage(), page: '', version: 0 }, actions = {}, forms = {};
export const t = (en, sr) => state.lang === 'sr' ? sr : en;
export const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iconNames = new Set(["home", "explore", "search", "create", "reels", "profile", "heart", "messages", "notifications", "settings", "about", "staff", "more", "save", "share", "comment", "close", "arrow", "up", "team", "globe", "photo", "lock", "check", "book", "phone", "camera", "back", "logout", "creator", "connections", "circles", "circle", "emoji", "upload", "clock", "grid", "mic", "pin", "play", "pause", "stop"]);
export const ico = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="/ui/icons.svg#'+(iconNames.has(key)?key:'about')+'"></use></svg>';
export const button = (name, label, attr = '', cls = '') => '<button type="button" class="' + cls + '" data-do="' + name + '" ' + attr + '>' + label + '</button>';
export const ib = (name, icon, label, attr = '') => button(name, ico(icon), 'aria-label="' + e(label) + '" title="' + e(label) + '" ' + attr, 'iconbtn');
export const brand = () => '<a class="brand" href="#' + (state.me ? 'home' : 'welcome') + '"><img src="/brand/vyra-icon.webp" alt="">VYRA</a>';
export function VerifiedBadge(a) {
    return a?.verified ? button('badge', '<img src="/brand/vyra-verified.png" srcset="/brand/vyra-verified.webp 128w" sizes="24px" alt="">', 'aria-label="' + t('Verified by VYRA', 'Verifikovano od strane VYRA') + '"', 'verifybadge') : '';
}
export const roleNames = () => ({owner:t('CEO / OWNER','CEO / VLASNIK'),administrator:t('ADMINISTRATOR','ADMINISTRATOR'),moderator:t('MODERATOR','MODERATOR'),development:t('DEVELOPER','DEVELOPER'),head_development:t('HEAD OF DEVELOPMENT','ŠEF RAZVOJNOG TIMA'),deputy_development:t('DEPUTY HEAD OF DEVELOPMENT','ZAMENIK ŠEFA RAZVOJA'),senior_developer:'SENIOR DEVELOPER',junior_developer:'JUNIOR DEVELOPER',support:t('SUPPORT TEAM','TIM PODRŠKE'),qa_tester:'QA TESTER'});
export function roleTitle(role) {
    const label=Object.hasOwn(roleNames(),role)?roleNames()[role]:null;
    return label ? '<span class="staff-title staff-title-'+e(role)+'">'+ico(role==='administrator'||role==='moderator'||role==='owner'?'staff':'team')+'<span>'+e(label)+'</span></span>' : '';
}
export function accountName(a) {
    return a ? '<span class="identity" data-account="' + e(a.id) + '"><a href="#profile/' + e(a.id) + '">' + e(a.name || a.username) + '</a>' + VerifiedBadge(a) + '</span>' : '';
}
export function avatar(a) {
    return '<span class="avatar">' + (a?.avatar ? '<img width="48" height="48" decoding="async" src="/media/' + e(a.avatar) + '?w=64" srcset="/media/'+e(a.avatar)+'?w=64 64w, /media/'+e(a.avatar)+'?w=128 128w, /media/'+e(a.avatar)+'?w=256 256w" sizes="48px" alt="">' : e(Array.from(a?.name || a?.username || 'V')[0].toUpperCase())) + '</span>';
}
export function person(a, tail = '') {
    return '<div class="person">' + avatar(a) + '<div class="grow">' + accountName(a) + '<small>@' + e(a.username) + '</small></div>' + tail + '</div>';
}
export async function api(path, body) {
    const requestingAccount=state.me?.id;
    const init = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    if (['summary','incomingCall','bootstrap','signin','exchange','callBudgetStatus','staff/turnBudget','staff/mediaStorage','callIce'].includes(path) && typeof AbortSignal.timeout==='function') init.signal=AbortSignal.timeout(30000);
    const read=body && readRequest(path,body);
    let r; try {r=await fetch(read?read.url:'/api/'+path,read?read.init:init);} catch(err){if(err.name==='TimeoutError')throw Error(t('Connection is taking too long. Try again.','Veza predugo traje. Pokušaj ponovo.'));throw err;}
    let data;
    try {
        data = await r.json();
    }
    catch {
        throw Error(t('Unable to reach VYRA.', 'Veza sa VYRA nije dostupna.'));
    }
    if (!r.ok) {
        const translations={
            'Email or password is incorrect.':'Imejl ili lozinka nisu ispravni.',
            'Confirm your email before signing in.':'Potvrdi imejl pre prijave.',
            'Please try again later.':'Pokušaj ponovo kasnije.',
            'This account, application or item already exists.':'Nalog, prijava ili stavka već postoji.',
            'Content unavailable.':'Sadržaj nije dostupan.',
            'Account unavailable.':'Nalog nije dostupan.',
            'Sign in to continue.':'Prijavi se za nastavak.',
            'Link has expired or was already used.':'Link je istekao ili je već iskorišćen.'
        };
        if (r.status===401 && state.me && state.me.id===requestingAccount && path==='summary') {
            state.events?.close();
            state.events=null;
            applyBootstrap({me:null,profile:null});
            location.reload();
        }
        throw Error(state.lang==='sr'&&Object.hasOwn(translations,data.error)?translations[data.error]:data.error);
    }
    return data;
}
export async function upload(file, progress = () => {
}, trim = {}, signal, options = {}) {
    if(!options.prepared && !signal?.aborted){
        const {optimizeUploadPhoto,photoMime,photoTypes}=await import('./image-optimize.js');
        if(photoTypes.includes(photoMime(file)))file=await optimizeUploadPhoto(file,options);
    }
    return new Promise((ok, no) => {
        const r = new XMLHttpRequest();
        if(signal?.aborted){no(Error(t('Upload cancelled.','Slanje otkazano.')));return;}
        r.open('POST', '/api/upload');
        r.timeout=180000;
        const abort=()=>r.abort();
        signal?.addEventListener('abort',abort,{once:true});
        r.onloadend=()=>signal?.removeEventListener('abort',abort);
        r.onabort=()=>no(Error(t('Upload cancelled.','Slanje otkazano.')));
        r.ontimeout=()=>no(Error(t('Upload timed out. Try again.','Slanje predugo traje. Pokušaj ponovo.')));
        r.setRequestHeader('Content-Type', file.type.split(';')[0]);
        if (trim.start)
            r.setRequestHeader('X-Vyra-Start', String(trim.start));
        if (trim.end)
            r.setRequestHeader('X-Vyra-End', String(trim.end));
        r.upload.onprogress = x => {
            if (x.lengthComputable)
                progress(x.loaded / x.total);
        };
        r.onload = () => {
            try {
                const d = JSON.parse(r.responseText);
                r.status < 300 ? ok(d) : no(Error(r.status===507?t('Media uploads paused: storage limit reached.','Slanje medija je pauzirano: dostignut je limit skladišta.'):d.error));
            }
            catch {
                no(Error('Upload failed.'));
            }
        };
        r.onerror = () => no(Error(t('Upload interrupted. Try again.', 'Slanje je prekinuto. Pokušaj ponovo.')));
        r.send(file);
    });
}
export function field(key, label, type = 'text', opt = {}) {
    const { value = '', required = true, options, attrs = '' } = opt;
    const common = ' name="' + key + '" ' + (required ? 'required ' : '') + attrs;
    const input = options ? '<select' + common + '>' + options.map(o => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return '<option value="' + e(v) + '" ' + (v === value ? 'selected' : '') + '>' + e(l) + '</option>';
    }).join('') + '</select>' : type === 'textarea' ? '<textarea' + common + '>' + e(value) + '</textarea>' : '<input type="' + type + '"' + common + ' value="' + e(value) + '">';
    return '<label>' + e(label) + input + '</label>';
}
export const check = (k, l, v = false, req = false) => '<label class="check"><input type="checkbox" name="' + k + '" ' + (v ? 'checked ' : '') + (req ? 'required' : '') + '>' + e(l) + '</label>';
export const form = (id, html, submit) => '<form class="form" data-form="' + id + '">' + html + '<p role="alert" class="error"></p><button class="primary" type="submit">' + submit + '</button></form>';
export function modal(title, html) {
    dlg.innerHTML = '<div class="modalhead"><h2>' + e(title) + '</h2>' + ib('close', 'close', t('Close', 'Zatvori')) + '</div><div class="modalbody">' + html + '</div>';
    if (!dlg.open)
        dlg.showModal();
    dlg.scrollTop = 0;
}
export const close = () => dlg.close();
let tm;
export function toast(s) {
    const el = document.querySelector('#toast');
    el.textContent = s;
    clearTimeout(tm);
    tm = setTimeout(() => el.textContent = '', 3800);
}
export const empty = (icon, title, detail = '', extra = '') => '<div class="empty"><i aria-hidden="true" class="empty-art"></i><h3>' + e(title) + '</h3>' + (detail ? '<p>' + e(detail) + '</p>' : '') + extra + '</div>';
export function settings() {
    document.documentElement.dataset.theme = state.me?.settings?.theme || 'dark';
    document.documentElement.dataset.motion = state.me?.settings?.motion || 'system';
    document.documentElement.lang = state.lang;
    document.documentElement.dataset.data = globalThis.navigator?.connection?.saveData?'low':state.me?.settings?.data||'normal';
}
export function applyBootstrap(data) {
    Object.assign(state, data);
    changeCacheUser(state.me?.id);
    if (state.me?.settings?.language)
        state.lang = state.me.settings.language;
    settings();
}
export async function refresh() { applyBootstrap(await api('bootstrap')); }
export async function go(hash) {
    if (location.hash === '#' + hash)
        await state.render();
    else
        location.hash = hash;
}
actions.close = close;
actions.badge = () => modal(t('Verified by VYRA', 'Verifikovano od strane VYRA'), '<img class="badge-preview" src="/brand/vyra-verified.png" alt=""><p>' + t('VYRA approved the identity of this account. Its posts reflect the views of its author.', 'VYRA je odobrila identitet ovog naloga. Objave predstavljaju stavove autora.') + '</p>');
actions.lang = async () => {
    state.lang = state.lang === 'en' ? 'sr' : 'en';
    try {localStorage.setItem('vyra-lang', state.lang);}catch{}
    if (state.me)
        await api('settings', { language: state.lang });
    settings();
    await state.render();
};
document.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-do]');
    if (!el || el.disabled)
        return;
    const fn = actions[el.dataset.do];
    if (!fn)
        return;
    ev.preventDefault();
    try {
        await fn(el, ev);
    }
    catch (ex) {
        toast(ex.message);
    }
});
dlg.addEventListener('click', ev => {
    if (ev.target === dlg) {
        const b = dlg.getBoundingClientRect();
        if (ev.clientX < b.left || ev.clientX > b.right || ev.clientY < b.top || ev.clientY > b.bottom)
            dlg.close();
    }
});
document.addEventListener('submit', async (ev) => {
    const f = ev.target;
    if (!f.dataset.form)
        return;
    ev.preventDefault();
    const btn = f.querySelector('button[type=submit]'), err = f.querySelector('.error');
    if (btn.disabled)
        return;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    const label = btn.innerHTML;
    btn.textContent = t('Please wait…', 'Sačekaj…');
    err.textContent = '';
    try {
        await forms[f.dataset.form](Object.fromEntries(new FormData(f)), f);
    }
    catch (ex) {
        err.textContent = ex.message;
    }
    finally {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.innerHTML = label;
    }
});
export async function copy(s) {
    await navigator.clipboard.writeText(s);
    toast(t('Link copied.', 'Link je kopiran.'));
}
