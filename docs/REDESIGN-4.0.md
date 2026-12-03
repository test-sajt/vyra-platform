# VYRA 4.0.0-rc.1

Raspakuj ZIP u zaseban folder i pokreni `START-VYRA.cmd` uz Node.js 24 LTS. Windows pokretač instalira priloženu zavisnost i otvara lokalni server na portu 4174. U pregledaču otvori http://127.0.0.1:4174. Za GitHub prenesi sadržaj raspakovanog projekta. Primer konfiguracije je u `.env.example`. Svoje produkcijske vrednosti podesi na hostingu.

## Izgled

Zimska naslovnica ima planinski pejzaž, svetlost aurore i sneg. Na telefonu ostaje dovoljno prostora za priče i početak feeda. Na širokom ekranu sezonske informacije i predlozi imaju svoju bočnu kolonu. Vlasnik menja sezonu i intenzitet u Settings → Control Center. Uputstvo za Auto, pregled i Off je u [SEASONS.md](SEASONS.md).

[Početna na telefonu](preview/winter-home-412.png) · [Početna na računaru](preview/winter-home-1440.png)

## Ispravljene greške

| Fajl ili grupa | Problem | Prioritet | Izmena |
| --- | --- | --- | --- |
| Korenski folder | Stare kopije frontend fajlova otežavale su izbor verzije za objavu | Srednji | Uklonjeni duplikati iz paketa |
| src/asset-catalog.mjs | Prilikom ažuriranja aplikacije pregledač je morao ponovo da proverava statičke resurse | Srednji | Verzije prema sadržaju, kompresija i ETag |
| Serverske rute za medije | Učitavanje velikog objekta zbog malog video opsega trošilo je memoriju | Visok | Čitanje traženog opsega i provere odgovora skladišta |
| public/ui/studio.js | Prekid ili sporo slanje medija ostavljali su nejasno stanje | Srednji | Napredak, prekid slanja i postojeća zaštita od ponovljenog objavljivanja |
| public/ui/call-ui.js | Promena stanja poziva zahtevala je zajedničko upravljanje tajmerima i prikazom | Srednji | Eksplicitni prelazi stanja i čišćenje resursa |
| src i migracije 018–020 | Stari podaci o pričama i medijima morali su da rade uz nove opcije | Visok | Aditivne migracije, rezervni prikaz originala i test nadogradnje |

## Regresione provere

| Oblast | Provereno lokalno | Provera na hostingu ili uređaju |
| --- | --- | --- |
| Registracija, prijava, uloge, MFA, oporavak, suspenzija i brisanje | HTTP, lokalna baza, simulirani provajder i stanja pokretanja | Stvarni Supabase i dostava email-a |
| Feed, komentari, čuvanje, vidljivost, pratioci i privatni profili | Višekorisnički testovi i navigacija u Chrome-u | Ponoviti sa dva produkcijska test naloga |
| Priče, isticanje, istek i editor | Objavljivanje priče sa slojevima u Chrome-u, undo/redo, čuvanje i validacija | Snimanje kamerom i gestovi na fizičkom telefonu |
| Reels, slanje i video | Dekodiranje pravog MP4 fajla, opsezi, otkazivanje slanja i oporavak | Android galerija i iOS autoplay |
| Profil, pretraga, aktivnost, podešavanja, značka i otkrivanje | Prikaz verifikacije na mobilnom i desktopu, privatnost i opt-in | Provera dugačkih imena u Safari i Firefox |
| Poruke, grupe, blokiranje, zahtevi, potvrde čitanja i streaks | Članstvo, vidljivost i pristup, kvalifikovani mediji, dupli zahtevi, ponoć i DST | Push podsetnik na stvarnom uređaju |
| Pozivi | Dozvoljeni prelazi stanja, ograničenja razgovora, istek, oporavak i simulirane notifikacije | Dva telefona na različitim mrežama, TURN, kamera, mikrofon i audio-izlaz |
| Vlasnik, moderacija, prijave, podrška i regrutacija | Ovlašćenja, revizija i ponavljanje zahteva | Isporuka produkcijskim servisima |
| Creator Studio, Discovery, privatne grupe, Pioneer i Founding 1000 | Vidljivost, saglasnost, metrike, ograničenja i rangiranje | Provera sa stvarnom konfiguracijom hostinga |
| Sezone | Beogradski kalendar, vlasnička kontrola, Off, ušteda i smanjeno kretanje | Uporediti telefon i desktop pri različitim intenzitetima |
| Baza, prilozi i nadogradnja | Nadogradnja sa migracije 009 do 020, vraćanje rezervne kopije, kvote, rasponi i prava pristupa varijantama | Staging PostgreSQL, eksterno skladište i stvarne kvote |

## Brzina

`node scripts/perf-report.mjs` meri prenos sa lokalnog servera. Početni graf ima 16 zahteva. JavaScript zauzima 45.399 bajtova gzip, a CSS 20.311. Budžeti su 60 i 25 KiB. Dva početna CSS resursa su tokeni i objedinjeni stilovi. Sezonski paket učitava se prema stanju. Privatni mediji ponovo proveravaju dozvolu pristupa. Keš za feed i profil prvo proverava mrežu i koristi kratkotrajnu kopiju pri prekidu veze.

Na istoj test adresi izmeri prethodnu i novu verziju. U Chrome DevTools izaberi Pixel 7 Pro, Slow 4G i iste CPU postavke. Očisti podatke između hladnih učitavanja. Pokreni tri Lighthouse Mobile snimanja i upiši medijanu za LCP i CLS. U Performance snimku otvori feed, reaguj na objavu i promeni ekran. Zabeleži interakciju i njeno trajanje. Za terenski INP koristi stvarne posete kada ih bude dovoljno.

| Metrika | Pre | Posle | Cilj |
| --- | --- | --- | --- |
| LCP | — | — | < 2 s |
| CLS | — | — | < 0,05 |
| INP | — | — | < 200 ms |

Ako Render instanca ulazi u stanje mirovanja, odvojeno izmeri prvi zahtev posle mirovanja i ponovljeno učitavanje. Za proveru dostupnosti koristi `GET /api/health` u skladu sa izabranim planom. Servisni radnik ima rezervni prikaz za ranije posete. Ako uvedeš CDN, javno keširanje ograniči na verzionisane statičke fajlove.

## Rezultat i preostale provere

`npm run check` proverio je 87 modula. `npm test` ima 66 prolaznih testova i jedan preskočen jer opcioni FFmpeg nije instaliran. `npm run test:browser` prošao je u Chrome 158, uključujući obe jezičke verzije, svetlu temu, pristup po ulozi i objavljivanje priče. Produkcijski `npm run release:check` traži stvarnu HTTPS adresu, Supabase podešavanja, PostgreSQL vezu i drajver pg na hostingu. Pokreni ga na staging okruženju. Merenja na ciljnom telefonu i probni poziv sa dva uređaja ostaju otvoreni.

Dodatne ideje iz odeljka 12 prompta ostaju za period nakon produkcijskih provera. U njih spadaju Notes, fotografije za jedno gledanje, deljenje posta u priču i Reels remix.
