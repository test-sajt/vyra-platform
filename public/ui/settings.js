import { testRingtone } from './ringtone.js';
import { state, t, e, field, check, form, button, ib, ico, avatar, accountName, person, empty, modal, close, toast, api, actions, forms, go, refresh } from './common.js';
const provider = () => state.provider(), logout = () => state.logout();
const detail = (title, body, open = false) => '<details class="accordion" ' + (open ? 'open' : '') + '><summary>' + e(title) + '</summary>' + body + '</details>';
const staffRole = () => ['owner', 'administrator', 'moderator'].includes(state.me.role);
const timestamp = v => new Date(v).toLocaleString(state.lang === 'sr' ? 'sr-Latn' : 'en');
export async function settings() {
    const m = state.me, s = m.settings || {}, sessions = await api('sessions', {}), analytics = await api('analytics', {});
    const sel = (k, l, options, def) => field(k, l, 'text', { value: s[k] || def, options });
    return '<div class="stack"><section class="panel stack">' + person(m, button('editProfile', t('Edit profile', 'Uredi profil'))) + (staffRole() ? '<a class="btn" href="#staff">' + ico('staff') + t('VYRA Control Center', 'VYRA kontrolni centar') + '</a>' : '') + '</section><section class="panel">' + detail(t('Appearance and preferences', 'Izgled i preference'), form('prefs', sel('language', t('Language', 'Jezik'), [['en', 'English'], ['sr', 'Srpski']], state.lang) + sel('theme', t('Theme', 'Tema'), [['dark', t('Dark', 'Tamna')], ['light', t('Light', 'Svetla')], ['system', t('System', 'Sistemska')]], 'dark') + sel('motion', t('Motion', 'Animacije'), [['system', t('System preference', 'Sistemsko podešavanje')], ['reduce', t('Reduced', 'Smanjene')]], 'system') + sel('data', t('Media data usage', 'Potrošnja podataka'), [['normal', t('Standard', 'Standardno')], ['low', t('Data saver', 'Ušteda podataka')]], 'normal') + sel('autoplay', t('Reel autoplay', 'Automatska reprodukcija'), [['on', t('On', 'Uključeno')], ['off', t('Off', 'Isključeno')]], 'on') + sel('activity', t('Show activity to people I follow', 'Prikaži aktivnost ljudima koje pratim'), [['off', t('Off', 'Isključeno')], ['on', t('On', 'Uključeno')]], 'off') + sel('recommendations', t('Recommended feed', 'Preporučene objave'), [['on', t('Show recommendations', 'Prikaži preporuke')], ['off', t('Following only', 'Samo praćeni')]], 'on'), t('Save preferences', 'Sačuvaj podešavanja')), true) + detail(t('Notifications and wellbeing', 'Obaveštenja i dobrobit'), form('notifyPrefs', sel('notices', t('Push notifications', 'Push obaveštenja'), [['on', t('On', 'Uključeno')], ['off', t('Off', 'Isključeno')]], 'on') + sel('emailNotices', t('Email activity notifications', 'Obaveštenja o aktivnosti imejlom'), [['off', t('Off', 'Isključeno')], ['on', t('On', 'Uključeno')]], 'off') + field('breakMinutes', t('Break reminder after minutes (0 to disable)', 'Podsetnik na pauzu u minutima (0 za isključivanje)'), 'number', { value: s.breakMinutes || 0, attrs: 'min="0" max="180"' }), t('Save', 'Sačuvaj')) + (state.vapid && 'PushManager' in window ? button('enablePush', t('Enable on this device', 'Uključi na ovom uređaju')) + button('testPush', t('Test push notification', 'Test push obaveštenja')) : '') + button('testRingtone', t('Test ringtone', 'Test zvonjave'))) + detail(t('Privacy and safety', 'Privatnost i bezbednost'), '<div class="stack">' + form('msgPrefs', sel('messages', t('Who can message you?', 'Ko ti može pisati?'), [['followers', t('People I follow', 'Ljudi koje pratim')], ...(m.teen ? [] : [['requests', t('Allow message requests', 'Dozvoli zahteve za poruke')], ['anyone', t('Anyone', 'Svi')]])], 'followers') + sel('comments', t('Comments on my posts', 'Komentari na mojim objavama'), [['audience', t('Post audience', 'Publika objave')], ['following', t('Approved followers', 'Odobreni pratioci')], ['off', t('Closed', 'Zatvoreni')]], 'audience') + ['tags', 'mentions'].map(k => sel(k, k === 'tags' ? t('Who may tag me', 'Ko me može označiti') : t('Who may notify me with mentions', 'Ko me može pomenuti u obaveštenju'), [['following', t('People I follow', 'Ljudi koje pratim')], ['everyone', t('Everyone', 'Svi')], ['off', t('Nobody', 'Niko')]], 'following')).join('') + sel('storyAudience', t('Default story audience', 'Podrazumevana publika priče'), [['followers', t('Profile audience', 'Publika profila')], ['close', t('Close friends', 'Bliski prijatelji')]], 'followers') + (!m.teen ? sel('sensitive', t('Sensitive recommendations', 'Osetljive preporuke'), [['limit', t('Limit', 'Ograniči')], ['show', t('Allow', 'Dozvoli')]], 'limit') : ''), t('Save', 'Sačuvaj')) + button('resetRec', t('Reset recommendations', 'Resetuj preporuke')) + '<div class="chips">' + [['blocks', t('Blocked', 'Blokirani')], ['muted', t('Muted', 'Utišani')], ['restricted', t('Restricted', 'Ograničeni')], ['close', t('Close friends', 'Bliski prijatelji')], ['requests', t('Follow requests', 'Zahtevi za praćenje')]].map(([k, l]) => button('boundaryList', l, 'data-group="' + k + '"')).join('') + '</div></div>') + detail(t('Security and sessions', 'Bezbednost i sesije'), '<div class="stack">' + sessions.sessions.map(x => '<div class="notice"><strong>' + e(x.device) + '</strong><p class="subtle">' + timestamp(x.seen) + '</p>' + (x.current ? '<span class="mark">' + t('This session', 'Ova sesija') + '</span>' : button('revokeSession', t('Sign out device', 'Odjavi uređaj'), 'data-id="' + x.id + '"')) + '</div>').join('') + detail(t('Login activity', 'Aktivnost prijava'), sessions.activity.map(x => '<p>' + e(x.device) + ' · ' + timestamp(x.created) + '</p>').join('')) + form('changePass', (!state.hosted ? field('old', t('Current password', 'Trenutna lozinka'), 'password') : '') + field('password', t('New password', 'Nova lozinka'), 'password', { attrs: 'minlength="12" autocomplete="new-password"' }), t('Change password', 'Promeni lozinku')) + (state.hosted ? button('mfa', t('Authenticator setup', 'Podešavanje autentifikatora')) + form('emailChange', field('email', t('New email address', 'Nova imejl adresa'), 'email'), t('Request email change', 'Zatraži promenu imejla')) : '') + '</div>') + detail(t('Account insights', 'Statistika naloga'), '<div class="metrics">' + Object.entries(analytics).map(([k, v]) => '<div class="metric"><strong>' + e(v) + '</strong><small>' + e(k) + '</small></div>').join('') + '</div>') + detail(t('Account management', 'Upravljanje nalogom'), '<div class="menu">' + button('dataExport', t('Export personal data', 'Izvezi lične podatke')) + button('accountState', t('Deactivate account', 'Deaktiviraj nalog'), 'data-kind="deactivate"') + button('accountState', t('Delete account', 'Obriši nalog'), 'data-kind="delete"', 'danger') + '</div>') + detail(t('Help and information', 'Pomoć i informacije'), '<div class="menu">' + [['about', t('About VYRA', 'O platformi VYRA')], ['help', t('Help and support', 'Pomoć i podrška')], ['privacy', t('Privacy notice', 'Privatnost')], ['terms', t('Terms and guidelines', 'Uslovi i smernice')]].map(([k, l]) => '<a class="btn" href="#' + k + '">' + l + '</a>').join('') + '</div>') + '</section>' + button('signout', ico('logout') + t('Sign out / switch account', 'Odjava / promena naloga')) + '</div>';
}
forms.prefs = forms.msgPrefs = async (b) => {
    await api('settings', b);
    await refresh();
    await state.render();
    toast(t('Preferences saved.', 'Podešavanja su sačuvana.'));
};
actions.signout = logout;
actions.boundaryList = async (el) => {
    const group = el.dataset.group, list = await api('people', { group });
    const kinds = { blocks: 'block', muted: 'mute', restricted: 'restrict', close: 'close', requests: 'accept' };
    modal(el.textContent, '<div class="list">' + (list.map(x => person(x.account, button('relation', group === 'requests' ? t('Accept', 'Prihvati') : t('Remove', 'Ukloni'), 'data-id="' + x.account.id + '" data-kind="' + kinds[group] + '" data-state="' + (group === 'requests') + '"'))).join('') || empty('team', t('No accounts', 'Nema naloga'))) + '</div>');
};
actions.revokeSession = async (el) => {
    await api('revokeSession', { target: el.dataset.id });
    await state.render();
};
forms.changePass = async (b) => {
    if (state.hosted) {
        const r = await (await provider()).auth.updateUser({ password: b.password });
        if (r.error)
            throw r.error;
    }
    else
        await api('password', b);
    await state.render();
    toast(t('Password changed.', 'Lozinka je promenjena.'));
};
forms.emailChange = async (b) => {
    const r = await (await provider()).auth.updateUser({ email: b.email });
    if (r.error)
        throw r.error;
    toast(t('Check your email to confirm.', 'Proveri imejl za potvrdu.'));
};
actions.mfa = async () => {
    const p = await provider(), r = await p.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'VYRA' });
    if (r.error)
        throw r.error;
    modal(t('Set up authenticator', 'Podesi autentifikator'), form('mfa', '<p>' + t('Enter this setup key in your authenticator app.', 'Unesi ovaj ključ u aplikaciju autentifikatora.') + '</p><code>' + e(r.data.totp.secret) + '</code><input type="hidden" name="factor" value="' + e(r.data.id) + '">' + field('code', t('Six-digit code', 'Šestocifreni kod'), 'text', { attrs: 'pattern="[0-9]{6}" inputmode="numeric" autocomplete="one-time-code"' }), t('Confirm', 'Potvrdi')));
};
forms.mfa = async (b) => {
    const r = await (await provider()).auth.mfa.challengeAndVerify({ factorId: b.factor, code: b.code });
    if (r.error)
        throw r.error;
    const s = await (await provider()).auth.getSession();
    await api('exchange', { access: s.data.session.access_token });
    close();
    toast(t('Authenticator confirmed.', 'Autentifikator je potvrđen.'));
};
actions.dataExport = async () => {
    const data = await api('export', {}), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'vyra-personal-data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
actions.accountState = el => modal(el.textContent, form('accountState', '<input type="hidden" name="kind" value="' + el.dataset.kind + '">' + field('confirm', t('Type your username to confirm', 'Upiši korisničko ime za potvrdu')) + (el.dataset.kind === 'delete' ? '<p class="error">' + t('Your account and its content will be permanently removed.', 'Tvoj nalog i sadržaj biće trajno obrisani.') + '</p>' : ''), t('Confirm', 'Potvrdi')));
forms.accountState = async (b) => {
    await api('accountState', b);
    close();
    await logout();
};
let dashboard, accs = [], filter = 'all', q = '', appFilter = 'all', appTerm = '';
const statuses = ['Pending', 'Under Review', 'Interview', 'Accepted', 'Rejected'];
const statNames = () => ({ accounts: t('Accounts', 'Nalozi'), active: t('Active in 24h', 'Aktivni za 24h'), new_accounts: t('New in 24h', 'Novi za 24h'), posts: t('Posts', 'Objave'), stories: t('Active stories', 'Aktivne priče'), reels: 'Reels', database_bytes: t('Database bytes', 'Bajtovi baze'), bytes: t('Media bytes', 'Bajtovi medija'), verified: t('Verified', 'Verifikovani') });
function accountRows() {
    return accs.map(x => person(x.account, button('verifyDialog', x.account.verified ? t('Revoke verification', 'Ukloni verifikaciju') : t('Verify account', 'Verifikuj nalog'), 'data-id="' + x.account.id + '"') + ib('manageUser', 'more', t('Manage account', 'Upravljanje nalogom'), 'data-id="' + x.account.id + '"'))).join('') || empty('search', t('No matching accounts', 'Nema odgovarajućih naloga'));
}
function applications() {
    const list = dashboard.applications.filter(a => (appFilter === 'all' || a.status === appFilter) && [a.email, a.position, a.details.name].join(' ').toLowerCase().includes(appTerm.toLowerCase()));
    return list.map(a => '<div class="notice"><strong>' + e(a.details.name) + '</strong><p>' + e(a.position) + ' · ' + e(a.status) + '</p><small>' + timestamp(a.created) + ' · ' + e(a.delivery) + '</small> ' + button('reviewApp', t('Review', 'Pregled'), 'data-id="' + a.id + '"') + '</div>').join('') || empty('team', t('No applications match', 'Nema prijava'));
}
function turnBudgetPanel(b) {
    const labels={ok:t('Normal operation','Normalan rad'),warning:t('Usage warning','Upozorenje potrošnje'),limit:t('Calls paused: safety limit','Pozivi pauzirani: sigurnosni limit'),unconfigured:t('Calls paused: configure analytics','Pozivi pauzirani: podesi analitiku'),unavailable:t('Calls paused: analytics unavailable','Pozivi pauzirani: analitika nedostupna'),disabled:t('Calls disabled','Pozivi isključeni'),not_cloudflare:t('Cloudflare not configured','Cloudflare nije podešen')};
    const fmt=n=>n==null?'—':(n/1e9).toLocaleString(state.lang==='sr'?'sr-Latn':'en',{maximumFractionDigits:6})+' GB';
    const pct=b.usedBytes==null?0:Math.min(100,b.usedBytes/1e10);
    return '<section class="panel stack"><h2>'+t('TURN usage protection','TURN zaštita potrošnje')+'</h2><strong>'+e(labels[b.status]||t('Unavailable','Nedostupno'))+'</strong><div class="metrics"><div class="metric"><strong>'+e(fmt(b.usedBytes))+'</strong><small>'+t('Highest observed egress','Najviši zabeleženi egress')+'</small></div><div class="metric"><strong>900 GB</strong><small>'+t('Safety stop','Sigurnosni limit')+'</small></div><div class="metric"><strong>1,000 GB</strong><small>'+t('Shared free allowance','Zajednička besplatna kvota')+'</small></div></div><progress max="100" value="'+pct+'" style="width:100%"></progress><small>'+e(b.periodStart||'—')+' – '+e(b.periodEnd||'—')+' (UTC) · '+t('Last check','Poslednja provera')+': '+e(b.checkedAt?timestamp(b.checkedAt):'—')+'</small><small>'+t('Estimated TURN-only usage. Not a hard billing cap. Warning at 700 GB.','Procenjena TURN potrošnja. Nije čvrst limit računa. Upozorenje na 700 GB.')+'</small>'+button('refreshTurnBudget',t('Refresh status','Osveži stanje'))+'</section>';
}
actions.refreshTurnBudget=()=>state.render();
export async function staff() {
    dashboard = await api('staff/dashboard', {});
    const owner = state.me.role === 'owner', recruit = state.me.role !== 'moderator';
    if (owner)
        accs = await api('staff/accounts', { q, filter });
    const d = dashboard;
    const budget = owner ? await api('staff/turnBudget',{}).catch(()=>({status:'unavailable'})) : null;
    return '<div class="stack"><div class="panel stack"><div class="sectionhead"><h2>VYRA ' + t('Control Center', 'kontrolni centar') + '</h2><span class="mark">' + e(state.me.role) + '</span></div><div class="metrics">' + Object.entries(d.stats).map(([k, v]) => '<div class="metric"><strong>' + e(v) + '</strong><small>' + statNames()[k] + '</small></div>').join('') + '</div></div>' + (owner ? turnBudgetPanel(budget) : '') + (owner ? '<section class="panel stack"><h2>' + t('Account Verification', 'Verifikacija naloga') + '</h2>' + form('accountSearch', field('q', t('Username, display name or account ID', 'Ime, korisničko ime ili ID naloga'), 'search', { value: q, required: false }) + field('filter', t('Verification status', 'Status verifikacije'), 'text', { value: filter, options: [['all', t('All accounts', 'Svi nalozi')], ['verified', t('Verified', 'Verifikovani')], ['unverified', t('Unverified', 'Neverifikovani')]] }), t('Search accounts', 'Pretraži naloge')) + '<div class="list" id="verificationList">' + accountRows() + '</div>' + detail(t('Verification history', 'Istorija verifikacije'), d.audit.map(a => '<div class="notice"><strong>' + e(a.state ? t('Granted', 'Dodeljena') : t('Revoked', 'Opozvana')) + '</strong><p>' + e(a.target) + '</p><small>' + timestamp(a.created) + ' · ' + e(a.actor) + '</small><p>' + e(a.reason) + '</p></div>').join('') || '<small>' + t('No changes yet.', 'Još nema izmena.') + '</small>') + '</section>' : '') + (recruit ? '<section class="panel">' + detail(t('Recruitment', 'Prijave za tim'), form('applicationFilter', field('q', t('Search applications', 'Pretraga prijava'), 'search', { required: false, value: appTerm }) + field('status', t('Status', 'Status'), 'text', { value: appFilter, options: [['all', t('All', 'Sve')], ...statuses] }), t('Filter', 'Filtriraj')) + '<div id="applications">' + applications() + '</div>') + '</section>' : '') + '<section class="panel">' + detail(t('Moderation reports', 'Prijave sadržaja'), d.reports.map(r => '<div class="notice"><strong>' + e(r.target) + '</strong><p>' + e(r.reason) + '</p><small>' + e(r.status) + '</small> ' + (r.status === 'open' ? button('moderate', t('Review report', 'Obradi prijavu'), 'data-id="' + r.id + '"') : '') + '</div>').join('') || empty('staff', t('No reports', 'Nema prijava'))) + '</section>' + (owner ? '<section class="panel">' + detail(t('Leadership and branding', 'Rukovodstvo i brend'), form('aboutConfig', field('intro', t('About VYRA', 'O platformi'), 'textarea', { value: d.config.intro || '', required: false }) + field('leadership', t('Leadership', 'Rukovodstvo'), 'textarea', { value: d.config.leadership || '', required: false }), t('Update presentation', 'Sačuvaj prezentaciju')) + form('brandUpload', field('asset', t('Official asset', 'Zvanična grafika'), 'text', { options: ['vyra-mobile', 'vyra-desktop', 'vyra-icon', 'vyra-verified'] }) + field('image', t('Replacement PNG', 'Nova PNG slika'), 'file', { attrs: 'accept="image/png"' }), t('Replace artwork', 'Zameni grafiku'))) + detail(t('Feature availability', 'Dostupnost funkcija'), form('featureFlags', d.features.map(x => check(x.key, x.key, x.enabled)).join(''), t('Update features', 'Sačuvaj funkcije'))) + detail(t('Administration history', 'Administrativna istorija'), d.log.map(x => '<p><strong>' + e(x.action) + '</strong> · ' + e(x.target) + '<br><small>' + timestamp(x.created) + '</small></p>').join('') || '<small>' + t('No changes yet.', 'Još nema izmena.') + '</small>') + detail(t('Open recruitment positions', 'Otvorene pozicije'), form('positions', state.allPositions.map((r, i) => check('r' + i, r, d.positions.includes(r))).join(''), t('Save positions', 'Sačuvaj pozicije'))) + detail(t('Announcements and availability', 'Obaveštenja i dostupnost'), form('announcement', field('value', t('Platform announcement', 'Obaveštenje platforme'), 'textarea'), t('Publish announcement', 'Objavi obaveštenje')) + form('maintenance', check('state', t('Enable maintenance mode', 'Uključi režim održavanja'), state.maintenance), t('Update availability', 'Sačuvaj dostupnost'))) + '</section>' : '') + '</div>';
}
forms.accountSearch = async (b) => {
    q = b.q;
    filter = b.filter;
    accs = await api('staff/accounts', b);
    document.querySelector('#verificationList').innerHTML = accountRows();
};
actions.verifyDialog = el => {
    const a = accs.find(x => x.account.id === el.dataset.id).account;
    modal(a.verified ? t('Revoke verification?', 'Opozvati verifikaciju?') : t('Verify this account?', 'Verifikovati nalog?'), '<div class="stack"><img class="badge-preview" src="/brand/vyra-verified.png" alt="VYRA">' + person(a) + form('verification', '<input type="hidden" name="target" value="' + a.id + '"><input type="hidden" name="state" value="' + !a.verified + '">' + field('reason', t('Private administrative reason (optional)', 'Privatni razlog (opciono)'), 'textarea', { required: false }), a.verified ? t('Confirm revocation', 'Potvrdi opoziv') : t('Confirm verification', 'Potvrdi verifikaciju')) + '</div>');
};
forms.verification = async (b) => {
    await api('staff/verify', { ...b, state: b.state === 'true' });
    close();
    await refresh();
    await state.render();
    toast(t('Verification status saved.', 'Status verifikacije je sačuvan.'));
};
actions.manageUser = el => {
    const x = accs.find(x => x.account.id === el.dataset.id);
    modal(t('Manage account', 'Upravljaj nalogom'), person(x.account) + form('role', '<input type="hidden" name="target" value="' + x.account.id + '">' + field('role', t('Assigned role', 'Dodeljena uloga'), 'text', { value: x.role, options: ['user', 'verified_creator', 'development', 'moderator', 'administrator'] }), t('Set role', 'Postavi ulogu')) + form('warnUser', '<input name="target" type="hidden" value="' + x.account.id + '">' + field('reason', t('Private account warning', 'Privatno upozorenje naloga'), 'textarea'), t('Send warning', 'Pošalji upozorenje')) + form('suspend', '<input name="target" type="hidden" value="' + x.account.id + '">' + check('state', t('Suspend sign-in', 'Suspenduj prijavu'), x.suspended), t('Update account access', 'Ažuriraj pristup')));
};
for (const k of ['role', 'suspend'])
    forms[k] = async (b) => {
        await api('staff/' + k, { ...b, state: b.state === 'on' });
        close();
        await state.render();
    };
forms.applicationFilter = b => {
    appFilter = b.status;
    appTerm = b.q;
    document.querySelector('#applications').innerHTML = applications();
};
actions.reviewApp = el => {
    const a = dashboard.applications.find(x => x.id === el.dataset.id);
    modal(t('Recruitment application', 'Prijava za razvojni tim'), '<div class="stack"><small>' + a.id + '</small><strong>' + e(a.email) + '</strong>' + Object.entries(a.details).map(([k, v]) => '<p><small>' + e(k) + '</small><br>' + e(v) + '</p>').join('') + form('reviewApp', '<input name="target" type="hidden" value="' + a.id + '">' + field('status', t('Application status', 'Status prijave'), 'text', { value: a.status, options: statuses }), t('Save status', 'Sačuvaj status')) + button('deleteApp', t('Delete application', 'Obriši prijavu'), 'data-id="' + a.id + '"', 'danger') + '</div>');
};
forms.reviewApp = async (b) => {
    await api('staff/application', b);
    close();
    await state.render();
};
actions.deleteApp = el => modal(t('Delete application permanently?', 'Trajno obrisati prijavu?'), button('confirmDeleteApp', t('Confirm deletion', 'Potvrdi brisanje'), 'data-id="' + el.dataset.id + '"', 'danger'));
actions.confirmDeleteApp = el => forms.reviewApp({ target: el.dataset.id, remove: true });
actions.moderate = el => modal(t('Review report', 'Obradi prijavu'), form('moderate', '<input name="report" type="hidden" value="' + el.dataset.id + '">' + check('remove', t('Remove the reported post or comment', 'Ukloni prijavljenu objavu ili komentar')), t('Mark reviewed', 'Označi kao obrađeno')));
forms.moderate = async (b) => {
    await api('staff/moderate', { ...b, remove: b.remove === 'on' });
    close();
    await state.render();
};
async function config(key, value) {
    await api('staff/configure', { key, value });
    await refresh();
    await state.render();
    toast(t('Saved.', 'Sačuvano.'));
}
forms.positions = b => config('positions', state.allPositions.filter((_, i) => b['r' + i] === 'on'));
forms.aboutConfig = b => config('about', b);
forms.announcement = b => config('announcement', b.value);
forms.maintenance = b => config('maintenance', b.state === 'on');
forms.brandUpload = async (b) => {
    const r = await fetch('/api/brand/' + b.asset, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: b.image });
    if (!r.ok)
        throw Error((await r.json()).error);
    toast(t('Official artwork updated.', 'Zvanična grafika je ažurirana.'));
    await state.render();
};
forms.notifyPrefs = async (b) => {
    await api('settings', { emailNotices: b.emailNotices, notices: b.notices, breakMinutes: Number(b.breakMinutes) });
    await refresh();
    toast(t('Preferences saved.', 'Podešavanja su sačuvana.'));
};
actions.enablePush = async () => {
    if (await Notification.requestPermission() !== 'granted') throw Error(t('Notifications permission was not granted.', 'Dozvola za obaveštenja nije data.'));
    const sw = await navigator.serviceWorker.ready;
    await sw.update().catch(()=>{});
    const encoded=state.vapid.replace(/-/g,'+').replace(/_/g,'/');
    const key = Uint8Array.from(atob(encoded.padEnd(Math.ceil(encoded.length/4)*4,'=')), x=>x.charCodeAt(0));
    let sub=await sw.pushManager.getSubscription();
    if (sub) {
        // Explicit repair: invalidate this browser's old registration, then create a fresh one.
        await api('push',{endpoint:sub.endpoint,remove:true}).catch(()=>{});
        await sub.unsubscribe();
    }
    sub=await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    await api('push',sub.toJSON());
    toast(t('Device registered for notifications.', 'Uređaj je registrovan za obaveštenja.'));
};
actions.testPush = async () => {
    const sw=await navigator.serviceWorker.ready, sub=await sw.pushManager.getSubscription();
    if(!sub) throw Error(t('Enable notifications on this device first.', 'Prvo uključi obaveštenja na ovom uređaju.'));
    const result=await api('testPush',{endpoint:sub.endpoint});
    toast(result.ok?t('Push service accepted test (HTTP '+result.providerStatus+'). Check system notifications.','Push servis prihvatio test (HTTP '+result.providerStatus+'). Proveri sistemska obaveštenja.'):t('Push service rejected test: HTTP ','Push servis odbio test: HTTP ')+result.providerStatus);
};
actions.testRingtone = async () => { await testRingtone(); };
actions.resetRec = async () => {
    await api('resetRecommendations', {});
    toast(t('Discovery history and hidden recommendations cleared.', 'Istorija pretrage i skrivene preporuke su obrisane.'));
};
forms.featureFlags = async (b) => {
    for (const f of dashboard.features) {
        const enabled = b[f.key] === 'on';
        if (f.enabled !== enabled)
            await api('staff/feature', { key: f.key, state: enabled });
    }
    await state.render();
};
forms.warnUser = async (b) => {
    await api('staff/warn', b);
    close();
    toast(t('Warning recorded.', 'Upozorenje je zabeleženo.'));
};
