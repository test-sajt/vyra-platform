# VYRA — Home Compact / Winter Background

Datum: 3. decembar 2026. Osnova: korisnički ZIP `vyra-platform-main(10).zip`, commit oznaka `9fedcbeb9b331a4dbff425183762e529798a187a`. Ovo je izmena izvornog koda, ne izvršeni deployment.

## Izmene koje su tražene

- Home: postojeći VYRA logo + naziv VYRA + Home (Početna na SR jeziku), postojeće ikone i donja navigacija su zadržane. Uklonjen je sezonski baner s datumom i planinom iz glavnog prikaza i desktop Home bočne trake. Uklonjena je i planinska ilustracija iz praznog Home feeda; koristi se postojeća neutralna ilustracija. Ostali ekrani nisu redizajnirani.
- Stories: smanjeni padding, veličina prstena, visina reda i vertikalni razmaci. Cilj je približno 30% manja visina, ne potvrđena merenjem fizičkog telefona. Funkcije priča ostaju iste.
- Sneg: z-index 0 za zimske čestice, aplikacija iznad njih, neprovidne kartice objava. Animacija koristi jedan translate3d i visinu 100vh, bez zavisnosti od novijih odvojenih CSS transformacija ili dvh u ključnim kadrovima. Smanjena gustina i uklonjene senke/blur na zimskim česticama. Pahulje se gase pri skrivenoj kartici, reprodukciji u punom ekranu i smanjenom kretanju, umesto da stoje zamrznute. Sneg prekidač je pored Stories, radi samo za zimu, čuva izbor u localStorage na uređaju. Globalnu sezonu i dalje kontroliše vlasnik; izbor ne menja globalnu postavku. Ako je na uređaju ili nalogu uključen Reduce motion, sneg se ne prikazuje ni kada je prekidač uključen — namerno zbog pristupačnosti.
- Preporučeni profili: prazan Home feed prikazuje preporuke odraslim korisnicima koji su uključili preporuke; koriste se stvarni, dostupni javni kreatori iz postojećeg API-ja, do četiri profila, sa dugmetom Follow. Ako je izbor isključen, postoji link na Explore i uputstvo za uključivanje. Ako nema podobnih profila, prikazuje se poruka umesto izmišljenih naloga. Za tinejdžerske naloge automatske preporuke nisu dodate. Zadržani postojeći kriterijumi: privatnost, blokade, mute/restrict, već praćeni nalozi, podobnost objava.
- Performanse: glavni feed i Stories se traže pre sekundarnih upita; desktop rail, brojači i preporuke počinju nakon prikaza glavnog sadržaja. Dolazni pozivi ne učitavaju modul za poruke ako su pozivi isključeni. Udaljenost dodatnog eager učitavanja slika smanjena je sa 500 na 200 px. Nezavisni bootstrap upiti izvršavaju se paralelno (posebno korisno uz PostgreSQL pool), bez preskakanja provere sesije. Smanjen rad animacije; promene DOM-a se grupišu. Uklonjen redundantan preload start modula, verzija javnog service worker keša osvežena. Postojeći kompresovani i hashirani javni resursi ostaju. Nije uvedeno javno keširanje privatnih API podataka.

## 1. Izveštaj o bezbednosti

Obim: pregled relevantnog koda i lokalni ciljani regresioni testovi. Nije nezavisan penetracioni test, potpuni audit, niti potvrda bezbednosti produkcije.

### Postojeće zaštite, zadržane u ovom paketu

- `src/auth.mjs`: server proverava sesije, rok trajanja, aktivnost i suspenziju; HttpOnly / SameSite=Lax, Secure i __Host prefiks na HTTPS. Lokalni password hash koristi scrypt (`src/core.mjs`). Hosted staff operacije zahtevaju AAL2 prema postojećem kodu; lokalni test režim ima drugačije uslove.
- `src/server.mjs`: CSP, zaštita od uokviravanja, nosniff, HSTS na HTTPS, provera porekla POST zahteva, ograničenja određenih akcija, no-store za odgovore po podrazumevanoj postavci. Produkcija zahteva Supabase, DATABASE_URL i HTTPS APP_ORIGIN.
- `src/discovery.mjs` i `migrations/010_security_privacy.sql`: zaštita privatnih i tinejdžerskih profila, filtriranje preporuka i provere vidljivosti. Preporuke koriste postojeći API i ne šalju dodatne lične podatke. HTML imena i ID vrednosti prolaze kroz postojeće escape funkcije.
- `src/media-delivery.mjs`: postojeće privatno keširanje medija i kontrola pristupa ostaju. Nema novih ruta, privilegija, promena šeme baze, niti izmene naloga i podataka korisnika.
- `.env` iz dostavljenog paketa ima 1 bajt (prazan red); paket ne sadrži novounete tajne. Zadržani su `.env.example` i postojeća pravila ignorisanja.

### Rizici / preporučene provere pre javnog lansiranja

| Prioritet | Nalaz ili preostala provera |
|---|---|
| Visok | Produkcijski build u README instalira `pg@8` van lockfile-a. Zaključati proverenu verziju i pokrenuti proveru zavisnosti u okruženju sa pristupom registru. Nije promenjeno u ovom UI izdanju. |
| Visok | Proveriti hosted MFA, OAuth callback, prava uloga, opoziv sesija i privatne medije na staging okruženju. Lokalni test sa simuliranim providerom nije dokaz produkcijske konfiguracije. |
| Visok | Testirati backup/restore baze i skladišta, ograničenja prijava i zloupotrebe iza Render proxy-ja, kao i zaštitu od spama i uznemiravanja. |
| Srednji | Proveriti service worker privatni offline keš na deljenim uređajima, nakon logout-a, blokiranja ili promene privatnosti. Ne proširivati offline keš privatnog sadržaja bez testa. |
| Srednji | CSP sadrži `style-src 'unsafe-inline'` zbog postojećih dinamičkih stilova. Razmotriti postepeno uklanjanje nakon analize kompatibilnosti; nije menjano. |
| Srednji | Postojeće starosne kategorije, moderacija sadržaja, prijave i odgovor na zloupotrebe zahtevaju kontinuiranu proveru. Ne oslanjati se samo na starosnu kategoriju koju korisnik sam navede. |

## Provere i ograničenja

- Node 22.16.0: `npm ci --offline --no-audit --no-fund` uspešno.
- `npm run check`: sintaksa 90 modula, package i lock metapodaci usklađeni.
- Završno pokretanje `node --test test/startup.test.mjs test/season.test.mjs test/push-worker.test.mjs`: 12/12 testova prošlo (uključuje Home HTML, sezonske dozvole, density, motion i snow toggle stanje, startup i push).
- Ranije tokom izmena: discovery, oba security testa i edition-perf prošli. U prvom prolazu sezonski HTTP test pao je zbog nepotpunog DOM stub-a; stub je dopunjen i završni prolaz je zelen. Nisu pokrenuti svi testovi čitave platforme.
- Chromium 144 pokrenut, ali okruženje je blokiralo pristup lokalnom 127.0.0.1 pre otvaranja stranice. Browser suite nije prošao do stvarnih provera. Nije potvrđena fizička Android/iOS animacija, vizuelna visina Stories, niti stvarno vreme učitavanja produkcije. Browser test je dopunjen proverama kretanja, slojeva, prekidača i zaglavlja.
- Render/Supabase/PostgreSQL i postojeći GitHub nisu menjani. Nema merenja ubrzanja na mreži niti tvrdnje o procentu poboljšanja. Ako hosting uspavljuje servis, pokretanje instance i konekcije baze ostaje ograničenje odvojeno od UI optimizacija.

## 2. Ideje za naredne verzije (nisu implementirane)

1. Najpre staging i mobilni testovi: 320–430 px, Android Chrome i iOS Safari, light/dark, obična i spora mreža. Meriti TTFB, LCP, INP i CLS; postaviti budžet za feed. Razdvojiti hladan start i toplo učitavanje.
2. Ako merenja pokažu da je server usko grlo: testirati upite na reprezentativnoj bazi, EXPLAIN i indekse, pool i region baze. Razmotriti hosting bez uspavljivanja prema budžetu.
3. Nastaviti optimizaciju slika i video snimaka: CDN za javne resurse, pravilno autorizovani privatni mediji, manji thumbnail i adaptivni video. Ne menjati vidljivost medija zbog brzine.
4. Poboljšati onboarding: izbor tema, jasan prvi korak za pronalaženje poznatih naloga i bezbedne, dobrovoljne preporuke. Bez izmišljenih korisnika ili prisilne personalizacije.
5. Ojačati bezbednost i stabilnost: moderacija, prijave i blokiranje, 2FA, monitoring grešaka, backup/restore i automatski regresioni testovi.

## Instalacija

1. Sačuvaj kopiju postojećeg repozitorijuma i, odvojeno, backup produkcijskih podataka.
2. Raspakuj ZIP; sadržaj foldera `vyra-platform-main` odgovara korenu repozitorijuma. Prenesi samo promenjene fajlove iz spiska ispod (ili ažuriraj izvorni kod u novoj grani). Nemoj prepisati produkcijske ENV vrednosti, bazu ni skladište.
3. Lokalno: `npm ci` → `npm run check` → `npm test` → `npm run test:browser` → `npm start`. Za postojeći Render, zadrži sadašnju produkcijsku konfiguraciju (README opisuje dodatni pg korak). Testiraj staging pre spajanja i deploy-a.
4. Na telefonu nakon deploy-a osveži stranicu. Proveri da li je Home bez banera, da su objave iznad snega i da prekidač pamti izbor. Ako sneg nije vidljiv, proveri globalnu zimsku sezonu, prekidač i Reduce motion.

### Promenjeni fajlovi

`public/index.html`, `public/sw.js`, `public/ui/edition.css`, `public/ui/rail.js`, `public/ui/season.js`, `public/ui/season-pack.css`, `public/ui/season-pack.js`, `public/ui/social.js`, `src/server.mjs`, `test/browser.py`, `test/season.test.mjs`, `test/startup-case.mjs`, ovaj izveštaj. Ostali originalni fajlovi zadržani.
