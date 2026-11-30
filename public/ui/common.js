export const root = document.querySelector('#root'), dlg = document.querySelector('#dialog'), state = { me: null, lang: localStorage.getItem('vyra-lang') || 'en', page: '', version: 0 }, actions = {}, forms = {};
export const t = (en, sr) => state.lang === 'sr' ? sr : en;
export const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const paths = { home: 'M3 10 12 3l9 7v10h-6v-6H9v6H3z', explore: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M16 8l-3 6-5 2 3-6z', search: 'M17 17l4 4 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0', create: 'M12 4v16 M4 12h16', reels: 'M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z M10 8l6 4-6 4z', profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 8 0 0 1 16 0', heart: 'M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-4 4 0 8 8 15 8-7 12-11 8-15z', messages: 'M3 4h18v13H9l-6 4z', notifications: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20a2 2 0 0 0 4 0', settings: 'M3 7h10m4 0h4 M3 17h3m4 0h11 M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M10 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0', about: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 10v7 M12 7v.1', staff: 'M12 2l8 3v6c0 5-4 8-8 11-4-3-8-6-8-11V5z', more: 'M5 12h.1 M12 12h.1 M19 12h.1', save: 'M5 3h14v18l-7-5-7 5z', share: 'M21 3l-7 18-4-8-8-4z M10 13 21 3', comment: 'M21 11c0 5-5 8-10 8H8l-6 3 2-6a8 8 0 1 1 17-5z', close: 'M6 6l12 12 M18 6 6 18', arrow: 'M5 12h14 M13 6l6 6-6 6', up: 'M6 18 18 6 M6 6h12v12', team: 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M4 19c0-7 16-7 16 0 M18 4c4 0 4 6 0 6 M20 13l2 3', globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M3 12h18 M12 3c-5 6-5 12 0 18 5-6 5-12 0-18z', photo: 'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.1', lock: 'M6 10h12v11H6z M8 10V7a4 4 0 1 1 8 0v3', check: 'M3 12l6 6L21 5', book: 'M3 4h7l2 2 2-2h7v14h-7l-2 2-2-2H3z', phone: 'M4 3h4l2 5-3 2c2 4 4 6 8 7l2-3 4 2v4c-9 4-21-9-17-17z', camera: 'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0', back: 'M19 12H5 M11 6l-6 6 6 6', logout: 'M11 4H4v16h7 M10 12h11 M17 8l4 4-4 4' };
// Consistent 24px outline icons; distinct symbols for each destination.
Object.assign(paths, {creator:'M3 3v18h18 M7 16v-4 M12 16V7 M17 16v-7', connections:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2 M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2', circles:'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M3 8a3 3 0 0 0 2 5 M21 8a3 3 0 0 1-2 5', circle:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M8 12h8 M12 8v8', about:'M4 3h6l2 2 2-2h6v17h-6l-2 1-2-1H4z M12 5v16', emoji:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M8 14q4 5 8 0 M9 9h.1 M15 9h.1', upload:'M12 16V3 M7 8l5-5 5 5 M4 16v5h16v-5', clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2', grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'});
export const ico = k => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + (paths[k] || paths.about) + '"/></svg>';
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
    return '<span class="avatar">' + (a?.avatar ? '<img loading="lazy" decoding="async" src="/media/' + e(a.avatar) + '" alt="">' : e(Array.from(a?.name || a?.username || 'V')[0].toUpperCase())) + '</span>';
}
export function person(a, tail = '') {
    return '<div class="person">' + avatar(a) + '<div class="grow">' + accountName(a) + '<small>@' + e(a.username) + '</small></div>' + tail + '</div>';
}
export async function api(path, body) {
    const init = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    if (['summary','incomingCall','bootstrap','signin','exchange','callBudgetStatus','staff/turnBudget','staff/mediaStorage','callIce'].includes(path) && typeof AbortSignal.timeout==='function') init.signal=AbortSignal.timeout(30000);
    let r; try {r=await fetch('/api/'+path,init);} catch(err){if(err.name==='TimeoutError')throw Error(t('Connection is taking too long. Try again.','Veza predugo traje. Pokušaj ponovo.'));throw err;}
    let data;
    try {
        data = await r.json();
    }
    catch {
        throw Error(t('Unable to reach VYRA.', 'Veza sa VYRA nije dostupna.'));
    }
    if (!r.ok)
        throw Error(data.error);
    return data;
}
export function upload(file, progress = () => {
}, trim = {}, signal) {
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
                r.status < 300 ? ok(d) : no(Error(d.error));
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
export const empty = (icon, title, detail = '', extra = '') => '<div class="empty"><span>' + ico(icon) + '</span><h3>' + e(title) + '</h3>' + (detail ? '<p>' + e(detail) + '</p>' : '') + extra + '</div>';
export function settings() {
    document.documentElement.dataset.theme = state.me?.settings?.theme || 'dark';
    document.documentElement.dataset.motion = state.me?.settings?.motion || 'system';
    document.documentElement.lang = state.lang;
}
export function applyBootstrap(data) {
    Object.assign(state, data);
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
    localStorage.setItem('vyra-lang', state.lang);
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
