import {helpDesk,supportDesk} from './safety.js';
import './ringtone.js';
import { landingPage } from './landing.js';
import { root, state, t, e, ico, brand, actions, forms, field, check, form, button, modal, close, toast, api, refresh, applyBootstrap, go } from './common.js';
const nav = () => '<header class="mast">' + brand() + '<nav><a href="#about">' + t('About us', 'O nama') + '</a>' + button('lang', ico('globe') + (state.lang === 'en' ? 'EN' : 'SR'), '', 'lang') + '</nav></header>';
const foot = () => '<footer class="foot"><span>VYRA</span><nav><a href="#privacy">' + t('Privacy', 'Privatnost') + '</a><a href="#terms">' + t('Terms', 'Uslovi') + '</a><a href="#help">' + t('Help', 'Pomoć') + '</a><a href="#status">'+t('Status','Status')+'</a></nav></footer>';
const art = () => '<div class="art"><picture><source media="(orientation: portrait) and (max-width: 1100px)" srcset="/brand/vyra-mobile.webp"><img src="/brand/vyra-desktop.webp" loading="lazy" alt="' + t('VYRA leadership and open development team positions', 'VYRA rukovodstvo i otvorene pozicije u razvojnom timu') + '"></picture></div>';
const careers = () => '<section class="careers"><span class="crest">' + ico('team') + '</span><div><div class="small">' + t('Careers at VYRA', 'Karijera u VYRA') + '</div><strong>' + t('Join the VYRA Development Team.', 'Pridruži se razvojnom timu VYRA.') + '</strong></div>' + button('apply', t('APPLY NOW', 'PRIJAVI SE') + ' ' + ico('up')) + '</section>';
actions.apply = () => {
    if (!state.positions?.length)
        return modal(t('Careers', 'Karijera'), '<p>' + t('Applications are currently closed.', 'Prijave su trenutno zatvorene.') + '</p>');
    modal(t('Join the development team', 'Pridruži se razvojnom timu'), form('apply', field('name', t('Preferred name', 'Ime za oslovljavanje')) + field('email', t('Contact email', 'Kontakt imejl'), 'email') + field('position', t('Position', 'Pozicija'), 'text', { options: state.positions }) + field('experience', t('Programming or design experience', 'Iskustvo u programiranju ili dizajnu'), 'textarea') + field('technologies', t('Technologies and languages', 'Tehnologije i jezici')) + field('portfolio', t('Portfolio or GitHub (optional)', 'Portfolio ili GitHub (opciono)'), 'url', { required: false }) + field('availability', t('General availability', 'Dostupnost')) + field('motivation', t('Why VYRA?', 'Zašto VYRA?'), 'textarea') + field('additional', t('Additional information (optional)', 'Dodatne informacije (opciono)'), 'textarea', { required: false }) + '<input class="hidden" name="website" tabindex="-1" autocomplete="off"><p class="subtle">' + t('Authorized reviewers use these details to evaluate your application. If you are under 18, involve a parent or guardian where required.', 'Ovlašćeni članovi tima koriste podatke za procenu prijave. Ako imaš manje od 18 godina, uključi roditelja ili staratelja kada je potrebno.') + '</p>' + check('consent', t('I agree to the processing of my application for recruitment.', 'Saglasan/saglasna sam sa obradom prijave za potrebe zapošljavanja.'), false, true), t('Submit application', 'Pošalji prijavu')));
};
forms.apply = async (b) => {
    const r = await api('apply', { ...b, consent: b.consent === 'on' });
    modal(t('Application received', 'Prijava je primljena'), '<div class="stack"><p>' + t('Your application is saved for the recruitment team.', 'Tvoja prijava je sačuvana za tim za zapošljavanje.') + '</p><small>ID · ' + e(r.id) + '</small>' + button('close', t('Done', 'Gotovo'), '', 'primary') + '</div>');
};
const uname = () => field('username', t('Username', 'Korisničko ime'), 'text', { attrs: 'pattern="[a-zA-Z0-9_]{3,30}" maxlength="30" autocomplete="username"' });
const age = () => field('age', t('Age group', 'Starosna grupa'), 'text', { options: [['', t('Select age group', 'Izaberi starosnu grupu')], ['13-17', '13–17'], ['18+', '18+']] });
let client, providerPending, authBusy=false;
export async function provider() {
    if (!state.hosted) return null;
    if (client) return client;
    if (!providerPending) providerPending=(async()=>{
        if (!window.supabase) await new Promise((ok,no)=>{const s=document.createElement('script');s.src='/ui/supabase.js';s.onload=ok;s.onerror=()=>no(Error(t('Unable to load sign-in.','Prijava nije dostupna.')));document.head.append(s);});
        client=window.supabase.createClient(state.hosted.url,state.hosted.key,{auth:{flowType:'pkce'}});return client;
    })().finally(()=>{providerPending=null;});
    return providerPending;
}
const checkResult = r => {
    if (r.error)
        throw r.error;
    return r.data;
};
function bootMessage(title,detail='',retry=false) {
    root.innerHTML='<main class="boot-screen" role="status" aria-live="polite"><img src="/brand/vyra-icon.webp" alt="VYRA"><strong>VYRA</strong>'+(retry?'':'<span class="boot-loader" aria-hidden="true"></span>')+'<p>'+e(title)+'</p>'+(detail?'<p>'+e(detail)+'</p>':'')+(retry?button('reconnect',t('Try again','Pokušaj ponovo'),'','primary')+'<a class="btn" href="/#auth">'+t('Sign in','Prijava')+'</a>':'')+'</main>';
}
let appealCapability=null;
async function suspendedPage(r) {
    appealCapability=r.appealToken;
    applyBootstrap({me:null});
    history.replaceState(null,'','/#auth');root.innerHTML=authPage('auth');
    const historyItems=await api('suspensionAppealHistory',{token:appealCapability});
    const list=historyItems.map(x=>'<div class="panel stack"><strong>#'+e(x.id)+' · '+e(x.status)+'</strong><p>'+e(x.reason)+'</p>'+(x.resolution?'<p>'+e(x.resolution)+'</p>':'')+'</div>').join('');
    modal(t('Account suspended','Nalog je suspendovan'),'<p>'+t('You can request a review. This does not restore normal access. Never include passwords or payment details.','Možeš zatražiti preispitivanje odluke. Ovo ne vraća redovan pristup. Ne unosi lozinke ni podatke za plaćanje.')+'</p>'+list+form('suspendedAppeal',field('reason',t('Reason for appeal','Razlog žalbe'),'textarea',{attrs:'maxlength="1600"'}),t('Submit appeal','Pošalji žalbu')));
}
forms.suspendedAppeal=async b=>{
    if(!appealCapability) throw Error(t('Sign in again.','Prijavi se ponovo.'));
    const r=await api('suspensionAppeal',{token:appealCapability,reason:b.reason});
    appealCapability=null;
    modal(t('Appeal received','Žalba je primljena'),'<p>'+t('Reference','Broj žalbe')+' #'+e(r.id)+'. '+t('Sign in again to check the decision.','Prijavi se ponovo da proveriš odluku.')+'</p>'+button('close',t('Done','Gotovo')));
};
async function finishLogin(r) {
    if(r.suspended) return suspendedPage(r);
    if (r.me) applyBootstrap({me:r.me}); else await refresh();
    if (!state.me) throw Error(t('Sign-in session could not be established. Try again.','Sesija nije uspostavljena. Pokušaj ponovo.'));
    history.replaceState(null,'','/#home'); await safeRender();
}
async function exchange(b={},knownSession=null) {
    const s=await provider();
    const session=knownSession || checkResult(await s.auth.getSession()).session;
    if (!session) throw Error(t('Sign-in session expired. Sign in again.','Sesija prijave je istekla. Prijavi se ponovo.'));
    const r=await api('exchange',{access:session.access_token,...b});
    if(r.mfa){
        history.replaceState(null,'','/#auth');root.innerHTML=authPage('auth');
        modal(t('Two-factor sign-in','Dvofaktorska prijava'),form('signInMFA',field('code',t('Authenticator code','Kod autentifikatora'),'text',{attrs:'pattern="[0-9]{6}" inputmode="numeric"'})+'<input type="hidden" name="factor" value="'+e(r.factor)+'">',t('Confirm','Potvrdi')));return;
    }
    if(r.onboard){history.replaceState(null,'','/#onboard');await safeRender();return;}
    await finishLogin(r);
}
function authPage(mode) {
    if (['register','onboard'].includes(mode) && state.registrationEnabled === false) return nav() + '<main class="auth panel stack"><h1>'+t('Registration is temporarily closed','Registracija je privremeno zatvorena')+'</h1><a class="btn" href="#auth">'+t('Sign in','Prijavi se')+'</a></main>'+foot();
    const signup = mode === 'register', recover = mode === 'recover', onboard = mode === 'onboard', reset = mode === 'reset';
    const title = signup ? t('Create your account', 'Otvori nalog') : recover ? t('Recover your account', 'Oporavak naloga') : onboard ? t('Choose your profile', 'Napravi svoj profil') : reset ? t('Set a new password', 'Nova lozinka') : t('Welcome back.', 'Dobro došao/la.');
    return nav() + '<main class="auth panel stack"><img class="brand-icon" src="/brand/vyra-icon.webp" alt="VYRA"><div class="stack"><h1>' + title + '</h1><p class="muted">' + t('Your world. Your moments.', 'Tvoj svet. Tvoji trenuci.') + '</p></div>' + (!recover && !onboard && !reset ? '<div class="seg"><a class="btn ' + (!signup ? 'selected' : '') + '" href="#auth">' + t('Sign in', 'Prijava') + '</a><a class="btn ' + (signup ? 'selected' : '') + '" href="#register">' + t('Register', 'Registracija') + '</a></div>' : '') + form(mode, (signup || onboard ? uname() + age() : '') + (!onboard && !reset ? field('email', t('Email address', 'Imejl adresa'), 'email', { attrs: 'autocomplete="email"' }) : '') + (!onboard && !recover ? field('password', t('Password', 'Lozinka'), 'password', { attrs: 'minlength="' + (signup || reset ? '12' : '1') + '" maxlength="128" autocomplete="' + (signup || reset ? 'new-password' : 'current-password') + '"' }) : '') + (signup ? check('terms', t('I am at least 13 and agree to the community guidelines and terms.', 'Imam najmanje 13 godina i prihvatam smernice i uslove korišćenja.'), false, true) : ''), recover ? t('Send recovery link', 'Pošalji link za oporavak') : signup ? t('Create account', 'Otvori nalog') : reset ? t('Save password', 'Sačuvaj lozinku') : onboard ? t('Continue', 'Nastavi') : t('Sign in', 'Prijavi se')) + (!signup && !recover && !onboard && !reset ? '<a class="subtle" href="#recover">' + t('Forgot password?', 'Zaboravljena lozinka?') + '</a>' : '') + (state.hosted && !recover && !onboard && !reset ? button('google', t('Continue with Google', 'Nastavi preko Google naloga')) : '') + '<a class="subtle" href="#welcome">← ' + t('Back to VYRA', 'Nazad na VYRA') + '</a></main>' + foot();
}
actions.google = async (el) => {
    if(authBusy)throw Error(t('Sign-in is already in progress.','Prijava je već u toku.'));
    authBusy=true;
    const label=el.textContent;el.disabled=true;el.setAttribute('aria-busy','true');el.textContent=t('Connecting to Google…','Povezivanje sa Google nalogom…');
    try {checkResult(await (await provider()).auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/?auth=return'}}));}
    catch(err){authBusy=false;el.disabled=false;el.removeAttribute('aria-busy');el.textContent=label;throw err;}
};
forms.signInMFA = async (b) => {
    const r = await (await provider()).auth.mfa.challengeAndVerify({ factorId: b.factor, code: b.code });
    if (r.error)
        throw r.error;
    close();
    await exchange();
};
forms.onboard = b => exchange(b);
forms.auth = async (b) => {
    if(authBusy)throw Error(t('Sign-in is already in progress.','Prijava je već u toku.'));
    authBusy=true;
    try {
        if(state.hosted){const r=checkResult(await (await provider()).auth.signInWithPassword(b));await exchange({},r.session);}
        else await finishLogin(await api('signin',b));
    } finally {authBusy=false;}
};
forms.register = async (b) => {
    if (state.registrationEnabled === false) throw Error(t('Registration is temporarily closed.','Registracija je privremeno zatvorena.'));
    if (state.hosted) {
        const r = checkResult(await (await provider()).auth.signUp({ email: b.email, password: b.password, options: { emailRedirectTo: location.origin + '/?auth=return' } }));
        if (r.session)
            return exchange(b,r.session);
    }
    else
        await api('signup', b);
    modal(t('Confirm your email', 'Potvrdi imejl'), '<p>' + t('Open the confirmation link to activate your account.', 'Otvori link za potvrdu da aktiviraš nalog.') + '</p>' + button('signinPage', t('Back to sign in', 'Nazad na prijavu')));
};
actions.signinPage = () => {
    close();
    go('auth');
};
forms.recover = async (b) => {
    if (state.hosted)
        checkResult(await (await provider()).auth.resetPasswordForEmail(b.email, { redirectTo: location.origin + '/?auth=recovery' }));
    else
        await api('recover', b);
    modal(t('Recovery requested', 'Oporavak je zatražen'), '<p>' + t('If an account exists, use its recovery email to continue.', 'Ako nalog postoji, nastavi putem imejla za oporavak.') + '</p>');
};
forms.reset = async (b) => {
    if (state.hosted)
        checkResult(await (await provider()).auth.updateUser({ password: b.password }));
    else
        await api('reset', { password: b.password, token: state.resetToken });
    await go('auth');
    toast(t('Password updated.', 'Lozinka je promenjena.'));
};
export async function logout() {
    await api('logout', {});
    navigator.serviceWorker?.controller?.postMessage({type:'vyra-logout'});
    if (state.hosted)
        await (await provider()).auth.signOut({ scope: 'local' });
    state.events?.close();
    state.events = null;
    await refresh();
    await go('auth');
}
state.provider = provider;
state.logout = logout;
const policies = { privacy: () => [t('Privacy', 'Privatnost'), t('VYRA stores the profile, media and messages you submit, account sessions and the interactions needed to run the service. Private posts are limited to approved followers. Direct messages are available to conversation members. Instant photos expire after the allowed openings or 24 hours. A record of the message remains. Recipients can capture the screen. In Settings you can export your data, block people or delete your account. Authorized recruitment reviewers can access submitted applications.', 'VYRA čuva profil, medije i poruke koje pošalješ, sesije i interakcije potrebne za rad. Privatne objave vide odobreni pratioci. Privatne poruke dostupne su članovima razgovora. Trenutne slike ističu posle dozvoljenog broja otvaranja ili 24 sata. Zapis o poruci ostaje. Primalac može da snimi ekran. U podešavanjima možeš izvesti podatke, blokirati naloge ili obrisati nalog. Prijave za posao dostupne su ovlašćenom timu.')], terms: () => [t('Terms and community guidelines', 'Uslovi i smernice zajednice'), t('VYRA is for people aged 13 and older. Share media you own or have permission to use. Respect others. Harassment, exploitation, impersonation, threats and sharing private material without consent are prohibited. Use Report on a post or profile to request review.', 'VYRA je namenjena osobama od 13 godina naviše. Objavljuj medije za koje imaš prava. Zabranjeni su uznemiravanje, iskorišćavanje, lažno predstavljanje, pretnje i deljenje privatnog sadržaja bez pristanka. Prijavu možeš podneti na objavi ili profilu.')], help: () => [t('Help center', 'Centar za pomoć'), t('Use account recovery on the sign-in page for a lost password. Open Settings to manage sessions and privacy. For account support or partnership inquiries, sign in and submit a request below.', 'Za izgubljenu lozinku koristi oporavak naloga. U podešavanjima upravljaj sesijama i privatnošću. Za podršku ili partnerstvo prijavi se i pošalji zahtev ispod.')] };

function about() {
    return nav() + '<main class="prose stack"><h1>' + t('About VYRA', 'O platformi VYRA') + '</h1>' + art() + '<section><h2>' + t('A new era of connection.', 'Nova era povezivanja.') + '</h2><p>' + e(state.about?.intro || t('VYRA is an independent social technology platform created to connect people through creativity, communication, and meaningful digital experiences. We believe social media should combine exceptional design, modern technology, privacy, innovation, and authentic human connection. Our ambition is to create a new generation of digital experiences built around people, creativity, and community.', 'VYRA je nezavisna društvena platforma u razvoju koja povezuje ljude kroz kreativnost, komunikaciju i smislena digitalna iskustva. Verujemo u spoj izuzetnog dizajna, savremene tehnologije, privatnosti, inovacija i autentičnih veza među ljudima.')) + '</p></section><section><h2>' + t('Our mission', 'Naša misija') + '</h2><p>' + t('To create a premium social experience where creativity, communication, and community come together.', 'Da stvorimo društveno iskustvo koje spaja kreativnost, komunikaciju i zajednicu.') + '</p></section><section><h2>' + t('Our vision', 'Naša vizija') + '</h2><p>' + t('To build a globally accessible social platform recognized for exceptional design, innovation, security, and meaningful connections.', 'Da izgradimo globalno dostupnu društvenu platformu prepoznatljivu po dizajnu, inovacijama, bezbednosti i smislenim vezama.') + '</p></section><section><h2>' + t('Leadership', 'Rukovodstvo') + '</h2><p>' + e(state.about?.leadership || t('CEO — Platform Developer #1. Head of Development Team and Deputy Head of Development — positions open.', 'CEO — Platform Developer #1. Pozicije šefa razvojnog tima i zamenika su otvorene.')) + '</p></section>' + '<section><h2>' + t('Our values', 'Naše vrednosti') + '</h2><p>' + t('Innovation, creativity, excellence, privacy, security, community and transparency.', 'Inovacija, kreativnost, izvrsnost, privatnost, bezbednost, zajednica i transparentnost.') + '</p></section><section><h2>' + t('Technology and roadmap', 'Tehnologija i plan razvoja') + '</h2><p>' + t('VYRA uses a mobile-first web app, PostgreSQL and private account controls. Our current release work focuses on media delivery, accessibility testing and reliable communication across devices.', 'VYRA koristi mobilnu veb aplikaciju, PostgreSQL i kontrole privatnosti. Razvoj je usmeren na isporuku medija, pristupačnost i pouzdanu komunikaciju između uređaja.') + '</p></section>' + careers() + '<nav class="inline"><a class="btn" href="#help">' + t('Support and partnerships', 'Podrška i partnerstva') + '</a><a class="btn" href="#terms">' + t('Community guidelines', 'Smernice zajednice') + '</a></nav></main>' + foot();
}
async function render() {
    const nextHash=location.hash.slice(1);
    if(state.composerGuard && !state.composerGuard(nextHash)) {history.replaceState(null,'','#'+state.page+(state.arg?'/'+state.arg:''));return;}
    state.composerCleanup?.();state.composerCleanup=null;state.composerGuard=null;
    const version = ++state.version;
    close();
    let hash = decodeURIComponent(location.hash.slice(1)), [page, arg] = hash.split('/');
    if (!page) page=state.me?'home':'welcome';
    if(state.me && ['auth','register','welcome'].includes(page)){page='home';history.replaceState(null,'','/#home');}
    if(state.me && page==='home' && !location.hash) history.replaceState(null,'','/#home');
    state.page = page;
    state.arg = arg;
    document.title = 'VYRA · ' + (page === 'welcome' ? 'Your world. Your moments.' : page[0].toUpperCase() + page.slice(1));
    if (page.startsWith('confirm=')) {
        await api('confirm', { token: page.slice(8) });
        history.replaceState(null, '', '#auth');
        page = 'auth';
        toast(t('Email confirmed. Sign in to continue.', 'Imejl je potvrđen. Prijavi se.'));
    }
    if (page.startsWith('reset=')) {
        state.resetToken = page.slice(6);
        history.replaceState(null, '', '#reset');
        page = 'reset';
    }
    if (page === 'welcome') {
        root.innerHTML = nav() + landingPage(t, ico, careers, state.pioneer, state.registrationEnabled) + foot();
        return;
    }
    if (page === 'about') {
        root.innerHTML = about();
        return;
    }
    if(page==='supportdesk' && state.me && ['owner','administrator','support'].includes(state.me.role)){
        const html=await supportDesk();
        if(version===state.version) root.innerHTML=nav()+'<main class="prose stack"><a href="#help">'+t('Help center','Centar za pomoć')+'</a>'+html+'</main>'+foot();
        return;
    }
    if (page==='status') {
        const live=await api('bootstrap');
        if(version===state.version) root.innerHTML=nav()+'<main class="prose stack"><h1>'+t('Platform status','Status platforme')+'</h1><p>'+t('Server responded to this request. This is not continuous uptime monitoring.','Server je odgovorio na ovaj zahtev. Ovo nije neprekidno praćenje dostupnosti.')+'</p><p>'+ (live.maintenance?t('Maintenance mode is enabled.','Režim održavanja je uključen.'):t('Maintenance mode is off.','Režim održavanja je isključen.'))+'</p><p>'+ (live.callsEnabled?t('Calls are enabled by configuration.','Pozivi su omogućeni konfiguracijom.'):t('Calls are disabled by configuration.','Pozivi su isključeni konfiguracijom.'))+'</p></main>'+foot();
        return;
    }
    if (policies[page]) {
        const [h, s] = policies[page]();
        const help=page==='help'?await helpDesk():'';
        if(version!==state.version) return;
        root.innerHTML = nav() + '<main class="prose stack"><h1>' + h + '</h1><p>' + s + '</p>' + help + '</main>' + foot();
        return;
    }
    if (['auth', 'register', 'recover', 'onboard', 'reset'].includes(page) || !state.me) {
        root.innerHTML = authPage(['auth', 'register', 'recover', 'onboard', 'reset'].includes(page) ? page : 'auth');
        return;
    }
    const app = await appReady;
    if (version === state.version)
        await app.display(page, arg, version);
}
state.render = render;
async function safeRender() {
    try {
        await render();
    }
    catch (ex) {
        root.innerHTML = nav() + '<main class="prose stack"><h2>' + t('Unable to open this page', 'Stranica nije dostupna') + '</h2><p class="error">' + e(ex.message) + '</p>' + button('retry', t('Try again', 'Pokušaj ponovo')) + '<a class="btn" href="#' + (state.me ? 'home' : 'auth') + '">VYRA</a></main>';
    }
}
actions.retry = safeRender;
let booting=true;
window.addEventListener('hashchange',()=>{if(!booting)safeRender();});
actions.reconnect=()=>location.reload();
const appReady=import('./social.js');appReady.catch(()=>{});
let slow;
try {
    bootMessage(t('Opening VYRA…','Otvaranje VYRA…'));
    slow=setTimeout(()=>{if(booting && root.querySelector('.boot-screen'))bootMessage(t('Connecting to VYRA…','Povezivanje sa VYRA…'),t('The server may be waking up.','Server se možda pokreće.'));},3500);
    await refresh();
    const ret=new URLSearchParams(location.search).get('auth');
    if(ret && state.hosted){
        clearTimeout(slow);bootMessage(t('Completing secure sign-in…','Završavanje bezbedne prijave…'));
        const p=await provider();const session=checkResult(await p.auth.getSession()).session;
        if(!session)throw Error(t('Sign-in session expired. Sign in again.','Sesija prijave je istekla. Prijavi se ponovo.'));
        if(ret==='recovery'){history.replaceState(null,'','/#reset');await safeRender();}else await exchange({},session);
    }else await safeRender();
}catch(err){bootMessage(t('Unable to connect to VYRA','Veza sa VYRA nije dostupna'),err.message,true);}
finally{booting=false;clearTimeout(slow);}
if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(() => {
    });
