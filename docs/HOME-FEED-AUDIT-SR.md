# VYRA — izveštaj o unapređenju feeda i tehničkoj spremnosti
**Datum:** 10.12.2026. | **Osnova:** poslednji dostavljeni ZIP (`vyra-platform-main (1)(1).zip`), verzija `4.0.0-rc.1` i screenshot objave. Ovo je pregled izvornog koda i lokalnih testova, ne revizija produkcionih naloga, infrastrukture ili bezbednosti.

## 1. Izvršene izmene

### Prikaz fotografija
Pre: `public/ui/social.js` postavljao je varijantu od 16 px kao pozadinsku sliku na istom `<img>` elementu. Uz `object-fit: contain` i ograničenu visinu, ta pozadina ostaje vidljiva levo/desno kao razvučen, zamućen duplikat. `public/ui/social.css` je već koristio contain, pa problem nije bio samo u kompresiji.

Posle: `media()` u karticama objava (početna, otvorena objava i drugi prikazi kartica) dobija opciju čistog prikaza. Ona ne dodaje blur ni pozadinsku boju na samu sliku. `public/ui/edition.css` centrira sliku u neutralnoj podlozi, čuva originalni odnos stranica, ograničava širinu na raspoloživu širinu i visinu na manju vrednost od 78% visine ekrana i 760 px. Landscape, kvadratne, portretne i vrlo visoke slike se ne seku i ne razvlače. Za ekstremne proporcije je normalno da ostane neutralni prostor sa strane. Profilne mreže, Stories, Reels ekran i obrada uploada nisu redizajnirani. Postojeći srcset i lazy loading ostaju, kao i WebP; nema novog skladištenja ili ponovnog uploada starih slika.

### Početna strana — cold start
Pre: `public/ui/social.js` automatski prebacuje početnu na Following kad `settings.recommendations !== 'on'`; `src/social.mjs` u istom slučaju ograničava Home na sopstvene i praćene autore. Nov nalog ima prazna podešavanja (`migrations/001_platform.sql`), pa se početna prikazuje prazna čak i uz postojeće javne objave.

Posle: Home/Za tebe se prikazuje podrazumevano ako korisnik nije izričito isključio preporuke. Backend vraća sopstvene i praćene objave kao prioritet, pa javne objave drugih korisnika po vremenu objave (za korisnika bez praćenja i sopstvenih objava: skorašnje javne objave). Oznaka „Preporučena objava“ / „Suggested post“ je izračunata server-side. Following/Pratim i Favorites/Omiljeni ostaju zasebni, strogi filteri. Za odrasle koji su dobrovoljno uključili personalizaciju ostaje postojeće bodovanje prema izabranim hashtagovima. Ne koristi se istorija privatnih poruka niti nova bihevioralna analitika. Izričito isključivanje preporuka i reset ostaju na snazi; takvi nalozi otvaraju Pratim. UI izbor feeda resetuje se pri promeni naloga u istoj sesiji browsera.

Privatnost: postojeća `visible()`/`permitted()` provera ostaje obavezna. Nema preporučivanja nepoznatih privatnih naloga, maloletničkih naloga, sadržaja za bliske prijatelje, osetljivih objava, arhiviranih ili zakazanih objava, blokiranih i utišanih autora, skrivenih objava i autora koje je gledalac ograničio. Postojeći odnosi praćenja i pravila vidljivosti ostaju na snazi. Ako platforma nema nijednu dozvoljenu javnu objavu, feed ne može biti popunjen bez kršenja privatnosti. Podrazumevano privatni nalozi ostaju privatni. Za tinejdžerske gledaoce nema personalizacije prema hashtagovima; javna otkrića su nepersonalizovana i podležu postojećim filterima. To nije zamena za moderaciju stvarnog sadržaja.

Nema nove SQL migracije ni novih environment promenljivih. R2/B2, prethodni cloud diagnostic, rezervacije prostora i limiti nisu menjani.

## 2. Šta već dobro radi u arhitekturi

| Oblast | Dokaz u kodu | Vrednost |
|---|---|---|
| Mediji | `src/storage.mjs`, `src/cloud-storage.mjs`, `migrations/021_cloud_media.sql` | Odvojeno skladištenje, privatni pristup preko servera, trajna rezervacija bajtova i API kvote. |
| Slike | `public/ui/image-optimize.js`, `variants.js`, `src/media-delivery.mjs` | WebP, prilagodljiva veličina, responsive srcset, autorizovani pristup varijantama i HTTP range. |
| Privatnost | `migrations/010_security_privacy.sql`, `src/social.mjs`, `src/media.mjs` | Vidljivost na serveru, blokiranje, privatni nalozi, posebna zaštita maloletničkih profila. |
| Pristup | `src/core.mjs`, `src/auth.mjs`, `src/server.mjs` | Scrypt za lokalne lozinke, sesije, ograničavanje zahteva, CSP. Produkcija zahteva Supabase Auth, HTTPS i DATABASE_URL. |
| Brzina klijenta | `src/asset-catalog.mjs`, `public/sw.js`, `public/ui/long-lists.js` | Verzije statičkih resursa po hash-u, Brotli/gzip, lazy loading i virtualizacija velikih lista. |
| Funkcionalnost | `src/chat.mjs`, `src/community.mjs`, `public/ui/studio.js`, `src/safety.mjs`, `src/control.mjs` | Objave, priče, Reels, poruke, podrška, prijave i upravljanje. |
| Testovi | `test/`, `scripts/test-isolated.mjs` | Lokalni izolovani testovi; produkcioni pristup nije potreban za većinu provera. |

## 3. Šta bih menjao — prioriteti

### P0 — bezbednost, troškovi i pouzdanost pre većeg beta testa
1. **Tajne i distribucija koda.** Ulazni ZIP sadrži `.env`. Ne uključujem ga u rezultat i nisam pregledao vrednosti tajni. Proveriti da li je fajl praćen na GitHubu; `.gitignore` ne uklanja prethodno praćen fajl. Ako je sadržao stvarne ključeve i bio deljen, opozvati/zameniti ih (R2, B2, DB, Supabase, TURN, VAPID prema stvarnom sadržaju); proveriti Git istoriju. Ne kopirati `.env.example` u produkcioni `.env` bez namernog podešavanja. Render je mesto za stvarne vrednosti.
2. **Kvote i prekoračenja.** `cloud-storage.mjs` limitira 800.000.000 bajtova po R2/B2 i 850.000 R2 operacija mesečno, 2.000 B2 operacija i 800 MB B2 preuzimanja dnevno. Ledger je konzervativan: brisanje ne vraća automatski potrošnju; spoljne operacije nisu obuhvaćene. `storage.mjs` bira B2 ako R2 nema kapacitet/operacije, ne prebacuje svaki mrežni neuspeh na B2. Očuvati zaštitu. Dodati auditovani reconciliation koji poredi provider i DB, prikaz stvarnih i rezervisanih bajtova, alarm na 70/85/95% i testove paralelnih zahteva. Backblaze dnevni bandwidth može biti usko grlo; mediji mogu postati nedostupni kad se dostigne limit. Ne tvrditi da je cena garantovano nula.
3. **Baza i varijante.** U `src/media-delivery.mjs` thumbnail/varijante se i dalje čuvaju u bazi. Cloud originali ne znače da DB više ne raste. U `storage.mjs` je limit DB medija 400 MB (podrazumevano, stvarna konfiguracija može biti drugačija), ne i limit ukupne baze. Razmotriti migriranje većih varijanti i ograničavanje broja derivata, uz validaciju, kontrolu pristupa i backup. Meriti stvarnu veličinu cele baze, indeksa i logova.
4. **Backup i test vraćanja.** Pre novog beta talasa napraviti i proveriti restorabilan backup baze i mapiranja medija. Prazan bucket bez DB metapodataka ili baza bez objekata nije potpun oporavak. Definisati RPO/RTO i testirati vraćanje na odvojenom okruženju.
5. **Moderacija preporuka.** `src/safety.mjs` i mehanizmi prijava su dobra osnova, ali javni feed po definiciji povećava vidljivost sadržaja. Potrebni su testovi prijave, blokiranja, privatnosti medija, moderation queue, spam zaštita, pravila sadržaja i posebna provera bezbednosti maloletnika. Samo oznaka sensitive nije dokaz da je sav sadržaj bezbedan. Ne preporučujem otvaranje privatnih naloga radi popunjavanja feeda.

### P1 — najvažniji UX i performanse
6. **Onboarding i prazni ekrani.** Posle registracije ponudi jezik, jasna podešavanja privatnosti, dobrovoljno biranje tema i mogućnost preskakanja. Za nove korisnike daj jasne početne radnje (otkrij, objavi, pronađi ljude), ali ne zahtevaj praćenje pre pregledanja javnog feeda. Testirati naloge sa 0, 1 i više praćenja i eksplicitnim opt-outom.
7. **Reels i video.** `src/storage.mjs` ograničava pojedinačni medij na 24 MiB. Trenutna optimizacija fotografija nije kompresija videa; `public/ui/capture.js` koristi MediaRecorder za snimanje. Predlog: ograničena rezolucija 720p, adaptivan bitrate, thumbnail, proverene stvarne dimenzije/dužina, otkazivanje obrade i jasna poruka o limitu. Ne uvoditi CPU-intenzivan FFmpeg u isti Render proces bez merenja memorije i vremena. Prvo odvojeni worker ili jednostavna kompatibilna klijentska obrada sa fallbackom.
8. **Feed SQL.** `src/social.mjs` koristi više korelisanih podupita po objavi (reakcije, komentari, varijante, saradnici, vidljivost i score), plus hashtag regex pri opt-in personalizaciji. Pozitivno je paginiranje po tier/published/id i postojeći indeksi iz `001_platform.sql`/`013_performance.sql`. Sledeće: EXPLAIN ANALYZE na sintetičkih 10k–100k objava, prvo izbor 20 ID-jeva pa učitavanje detalja, materijalizovani agregati samo ako su potrebni i uz korektnu privatnost. Ne može se oceniti kapacitet korisnika bez merenja.
9. **Mobilni UX i pristupačnost.** Testirati stvarne Android/iOS uređaje, navigaciju sa tastature, fokus, `alt` tekst, kontrast, touch targete, 320–430 px, tastaturu u porukama, galeriju više slika i prikaz različitih tema. Zadržati opciju isključivanja snega; poštovati reduced-motion. Uvesti galerijski indikator 1/10 i jasan prikaz pune slike ako testovi pokažu potrebu.
10. **Brzina učitavanja.** Statički fajlovi se već kompresuju i verzioniraju. Mediji se čitaju kroz Render (`src/media-delivery.mjs`), a pristup se proverava pre čitanja. Ne pretvarati privatne slike u javni CDN. Mogući napredak: ograničen cache iza autorizacije, manje nepotrebnih media zahteva, merenje LCP, INP, CLS i cache hit ratio, provere na sporoj mreži. Ukidanje blur pozadine u karticama već uklanja poseban zahtev za 16px placeholder tamo gde je korišćen.
11. **RAM i sesije.** `public/ui/social.js` drži `cards` u Map bez eksplicitnog ograničenja; `long-lists.js` virtualizuje tek od 200 stavki. Razmotriti čišćenje pri promeni naloga, ograničavanje cache-a i raniju virtualizaciju. `src/media-delivery.mjs` i `src/cloud-storage.mjs` privremeno čitaju bajtove u memoriju. Uvesti test paralelnih upload/download zahteva, profilisanje heap/RSS, backpressure i streaming gde bezbedno. Postojeći SSE i intervali zahtevaju merenje broja otvorenih veza, ne proizvoljno podizanje limita.

### P2 — rast proizvoda nakon stabilizacije
12. **Preporuke 2.0.** Za odrasle koji izaberu personalizaciju: dobrovoljne teme, raznovrsnost autora, vremenska svežina, ograničenje ponavljanja istog autora, mogućnost „Ne zanima me“ (već postoji) i kontrola/reset. Za nove naloge prioritet ostaje kvalitetan nepersonalizovan feed. Ne uvoditi angažman-po-svaku-cenu ili profilisanje privatnih poruka.
13. **Praćenje performansi i QA.** Kontrolni centar već ima operativne podatke. Dodati merenje p50/p95 vremena feeda, neuspelih uploadova, DB veličine, R2/B2 operacija, broja SSE konekcija i grešaka. Uvesti release checklist, automatski CI za relevantne testove i staging sa testnim ključevima. Vrednosti tajni ne smeju biti u logovima.
14. **Rast zajednice.** Posle stabilne početne: tematske zajednice, lakše otkrivanje autora, jasna podešavanja notifikacija, podrška i feedback beta korisnika. Dati prioritet malom broju kvalitetnih funkcija umesto dodavanja još deset modula pre testiranja.

## 4. Ocena i redosled rada
Nije opravdano dati numeričku ocenu bez merenja produkcije, bezbednosnog audita i testiranja sa stvarnim korisnicima. Iz koda se vidi funkcionalno široka beta platforma sa dobrom osnovom za privatnost, skladištenje i optimizaciju slika. Najveći tehnički rizici su neizmerene granice infrastrukture, DB medijski derivati, video i operativna bezbednost; najveći UX rizik je bio prazan početni feed. Ne tvrdim da je VYRA spremna za 1000 istovremeno aktivnih korisnika.

Predložen redosled: bezbednost i backup → verifikacija novog feeda na test nalozima → video/derivati i Storage observability → merenje feed SQL/RAM → onboarding i pristupačnost → dodatne društvene funkcije.

## 5. Testovi u ovoj izmeni
- `npm run check`: 94 JS/MJS modula, provera package/lock metadata — prošlo.
- `node --test test/discovery.test.mjs`: prošao; uključuje cold start, oznaku preporuke, opt-out, Following, privatne/maloletničke/sensitive/close objave, block/hide/restrict, mute, paginiranje i postojeće hashtag rangiranje.
- `test/cloud-storage.test.mjs`: 4/4 prošla, uključujući clamp na 800 MB, konkurentne upise, R2 → B2, blokadu i trajne operativne limite. Testovi koriste simulirane cloud zahteve, ne stvarne provajdere.
- `test/image-optimize.test.mjs`: 3/3 prošla.
- `test/product-ui.test.mjs`: 7/8 prošlo; postojeći test `upload abort and timeout settle instead of hanging` pada zbog simulacije browsera (XHR nije inicijalizovan pre asinhrone obrade slike; `Image is not defined`). Isti neuspeh je reprodukovan na originalnom ZIP-u. Ne prikazujem ga kao prolaz niti tvrdim da je stvarni produkcioni upload neispravan.
- `test/post-layout.py`: 12/12 kombinacija u Chromiumu — 1366×900, 390×844, 320×568; formati 9:16, 16:9, 1:1 i 1:3. Provereni proporcija, maksimalna širina/visina, contain i odsustvo pozadinske slike. Izolovana HTML/CSS provera, ne puna sesija VYRA niti test realnog cloud uploada. Pokretanje opciono: Python sa Playwright i Chromium/Chrome, `python test/post-layout.py`.
- Nije izvršeno: kompletan suite, produkcioni deploy, fizički telefoni, stvarni provajderi, load test, eksterni bezbednosni audit.

## 6. Instalacija i provera
1. Preuzeti UPDATE i raspakovati. Spojiti foldere sa postojećim projektom; ne brisati stare foldere. Zameniti `src/social.mjs`, `public/ui/social.js`, `public/ui/edition.css`. Test i dokumentacija su opcioni za runtime, korisni za CI i održavanje. Ne dirati `.env`, `storage.mjs`, `cloud-storage.mjs`, postojeće migracije, package.json ili Render promenljive.
2. Commit na grani koju Render koristi. Manual Deploy → Deploy latest commit. Ako browser zadržava prethodni prikaz, osvežiti Ctrl+F5; verzioniranje statičkih resursa već postoji. Ne treba novi SQL.
3. Testirati novu i postojeću vertikalnu sliku, landscape, kvadratnu, carousel i mobilni prikaz. Proveriti da li nema blur ivica i da nema cropa. Tamna/neutralna podloga ostaje kad je potreban prostor oko slike.
4. Na zasebnom test nalogu bez praćenja proveriti Home/Za tebe. Test mora imati barem jednu već objavljenu, javnu, dozvoljenu objavu odraslog naloga. Proveriti da Pratim ostane prazan, da preporučene objave imaju oznaku i da nakon eksplicitnog isključivanja preporuka Home ne preporučuje strance. Proveriti blok, mute i privatnost, kao i stari i novi upload.
5. Ako postoje greške, vratiti prethodni Git commit/redeploy. Pošto nema izmene baze i konfiguracije, rollback koda ne traži migraciju.
