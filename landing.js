// Public artwork is independent of user uploads and never appears in the feed.
export function landingPage(t, ico, careers, pioneer, registrationEnabled = true) {
    const started = pioneer?.started === true && Number.isInteger(pioneer.awarded) && pioneer.awarded >= 0 && pioneer.awarded <= 1000;
    const complete = started && pioneer.awarded === 1000;
    const features = [
        ['reels',t('Stories & Reels','Priče i Reels'),t('Share a clip with everyone or a story with close friends.','Objavi kratak video ili podeli priču sa bliskim prijateljima.')],
        ['messages',t('Private chats','Privatni razgovori'),t('Send a voice note, start a group or share a photo that expires.','Pošalji glasovnu poruku, napravi grupu ili podeli sliku koja nestaje.')],
        ['save',t('Collections','Kolekcije'),t('Save posts you love and sort them into your own collections.','Sačuvaj omiljene objave i rasporedi ih u svoje kolekcije.')]
    ];
    return `<main class="landing landing-v16" id="main-content">
      <section class="welcome-hero" aria-labelledby="welcome-heading">
        <div class="welcome-copy">
          <span class="welcome-eyebrow"><i></i> VYRA &nbsp; / &nbsp; BETA</span>
          <h1 id="welcome-heading">${t('Find your people.', 'Pronađi svoje ljude.')}<br><span>${t('Grow with us.','Porasti zajedno sa nama.')}</span></h1>
          <p>${t('Post your favorite shots, trade voice notes and discover creators who share your interests.', 'Podeli omiljene fotografije, razmeni glasovne poruke i otkrij kreatore koje zanimaju iste stvari kao i tebe.')}</p>
          <div class="welcome-actions">${registrationEnabled ? `<a class="btn welcome-primary" href="#register">${t('Create your account','Otvori nalog')} ${ico('arrow')}</a>` : `<span>${t('New registrations are temporarily closed.','Nove registracije su privremeno zatvorene.')}</span>`}<a class="btn welcome-secondary" href="#auth">${t('Sign in','Prijavi se')}</a></div>
        </div>
        <div class="welcome-emblem" aria-hidden="true"><img src="/brand/rooftop.webp" width="1254" height="1254" fetchpriority="high" alt=""></div>
      </section>
      <section class="welcome-features" aria-label="${t('Platform features','Funkcije platforme')}">${features.map(([icon,title,desc])=>`<article class="welcome-feature"><span class="welcome-feature-icon">${ico(icon)}</span><h2>${title}</h2><p>${desc}</p></article>`).join('')}</section>
      <section class="welcome-pioneer" aria-labelledby="pioneer-preview-title"><div class="pioneer-preview-icon" aria-hidden="true">✦</div><div><span class="welcome-kicker">${started ? (complete ? t('FIRST GENERATION COMPLETE','PRVA GENERACIJA KOMPLETIRANA') : t('FIRST GENERATION','PRVA GENERACIJA')) : t('IN DEVELOPMENT','U RAZVOJU')}</span><h2 id="pioneer-preview-title">The Founding 1000</h2><p>${started ? (complete ? t('Our first generation is complete. Everyone is welcome to join VYRA.','Prva generacija je kompletirana. Svi su i dalje dobrodošli na VYRA.') : t('A permanent symbolic badge for the first 1,000 eligible confirmed accounts, excluding the owner and test accounts. No special privileges.','Trajna simbolična oznaka za prvih 1.000 potvrđenih naloga koji ispunjavaju uslove, bez vlasnika i testnih naloga. Bez posebnih ovlašćenja.')) : t('A planned permanent Pioneer badge for the first 1,000 eligible members. Full eligibility rules will be published when the program launches.','Planirana trajna Pioneer oznaka za prvih 1.000 članova koji ispunjavaju uslove. Kompletna pravila biće objavljena kada program počne.')}</p>${started ? `<div class="pioneer-progress"><strong>${pioneer.awarded.toLocaleString('en-US')} / 1,000</strong> <span>${t('badges issued','dodeljenih oznaka')}</span><progress max="1000" value="${pioneer.awarded}" aria-label="${t('Pioneer badges issued','Dodeljene Pioneer oznake')}"></progress></div>` : ''}</div><a class="welcome-more" href="#about">${t('About VYRA','O platformi')} ${ico('arrow')}</a></section>
      ${careers()}
    </main>`;
}
