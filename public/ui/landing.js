// Pure presentation: no account data, tracking or network calls.
export function landingPage(t, ico, careers, pioneer, registrationEnabled = true) {
    const started = pioneer?.started === true && Number.isInteger(pioneer.awarded) && pioneer.awarded >= 0 && pioneer.awarded <= 1000;
    const complete = started && pioneer.awarded === 1000;
    const features = [
        ['photo',t('Share your world','Podeli svoj svet'),t('Posts, Stories and Reels for your everyday moments and creative work.','Objave, Stories i Reels za svakodnevne trenutke i kreativni rad.')],
        ['messages',t('Stay connected','Ostani povezan/a'),t('Private conversations, group chats, voice messages and calls.','Privatni razgovori, grupne poruke, glasovne poruke i pozivi.')],
        ['reels',t('Create from the start','Kreiraj od početka'),t('Find your own voice and build a community as VYRA develops.','Pronađi svoj izraz i izgradi zajednicu dok se VYRA razvija.')]
    ];
    return `<main class="landing landing-v16" id="main-content">
      <section class="welcome-hero" aria-labelledby="welcome-heading">
        <div class="welcome-copy"><span class="welcome-eyebrow"><span aria-hidden="true"></span>${t('A NEW SOCIAL PLATFORM · BETA','NOVA DRUŠTVENA PLATFORMA · BETA')}</span>
          <h1 id="welcome-heading">${t("Don't wait for us to grow.",'Ne čekaj da platforma poraste.')}<br><span>${t('Grow with us.','Porasti zajedno sa nama.')}</span></h1>
          <p>${t('Share what you create, connect with people and help shape a new social community from the very beginning.','Podeli ono što stvaraš, poveži se sa ljudima i učestvuj u oblikovanju nove društvene zajednice od samog početka.')}</p>
          <div class="welcome-actions">${registrationEnabled ? `<a class="btn welcome-primary" href="#register">${t('Create your account','Otvori nalog')} ${ico('arrow')}</a>` : `<span class="muted">${t('New registrations are temporarily closed.','Nove registracije su privremeno zatvorene.')}</span>`}<a class="btn welcome-secondary" href="#auth">${t('Sign in','Prijavi se')}</a></div>
          <span class="welcome-origin">${t('Built in Serbia. Made for the world.','Nastala u Srbiji. Namenjena svetu.')}</span>
        </div>
        <div class="welcome-visual" aria-hidden="true"><div class="welcome-orbit orbit-a"></div><div class="welcome-orbit orbit-b"></div><div class="welcome-emblem"><img src="/brand/vyra-icon.webp" alt="" width="160" height="160" fetchpriority="high"></div><div class="welcome-chip chip-a">${ico('messages')}<span>${t('Connect','Poveži se')}</span></div><div class="welcome-chip chip-b">${ico('reels')}<span>${t('Create','Kreiraj')}</span></div><div class="welcome-chip chip-c">${ico('heart')}<span>${t('Belong','Pripadaj')}</span></div></div>
      </section>
      <section class="welcome-features" aria-label="${t('Platform features','Funkcije platforme')}">${features.map(([icon,title,desc])=>`<article class="welcome-feature"><span class="welcome-feature-icon">${ico(icon)}</span><h2>${title}</h2><p>${desc}</p></article>`).join('')}</section>
      <section class="welcome-pioneer" aria-labelledby="pioneer-preview-title"><div class="pioneer-preview-icon" aria-hidden="true">✦</div><div><span class="welcome-kicker">${started ? (complete ? t('FIRST GENERATION COMPLETE','PRVA GENERACIJA KOMPLETIRANA') : t('FIRST GENERATION','PRVA GENERACIJA')) : t('IN DEVELOPMENT','U RAZVOJU')}</span><h2 id="pioneer-preview-title">The Founding 1000</h2><p>${started ? (complete ? t('Our first generation is complete. Everyone is welcome to join VYRA.','Prva generacija je kompletirana. Svi su i dalje dobrodošli na VYRA.') : t('A permanent symbolic badge for the first 1,000 eligible confirmed accounts, excluding the owner and test accounts. No special privileges.','Trajna simbolična oznaka za prvih 1.000 potvrđenih naloga koji ispunjavaju uslove, bez vlasnika i testnih naloga. Bez posebnih ovlašćenja.')) : t('A planned permanent Pioneer badge for the first 1,000 eligible members. Full eligibility rules will be published when the program launches.','Planirana trajna Pioneer oznaka za prvih 1.000 članova koji ispunjavaju uslove. Kompletna pravila biće objavljena kada program počne.')}</p>${started ? `<div class="pioneer-progress"><strong>${pioneer.awarded.toLocaleString('en-US')} / 1,000</strong> <span>${t('badges issued','dodeljenih oznaka')}</span><progress max="1000" value="${pioneer.awarded}" aria-label="${t('Pioneer badges issued','Dodeljene Pioneer oznake')}"></progress></div>` : ''}</div><a class="welcome-more" href="#about">${t('About VYRA','O platformi')} ${ico('arrow')}</a></section>
      ${careers()}
    </main>`;
}
