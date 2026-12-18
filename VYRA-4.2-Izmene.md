# VYRA 4.2.0 — izmene i postavljanje na GitHub

**18. decembar 2026.** · Vlasnik i direktor platforme — **Srecko Prodanovic**

Ovo izdanje je pripremljeno na osnovu dostavljene verzije 4.1.0-rc.1. Zadržava svih 22 postojećih migracija i koristi postojeće tabele za sačuvane objave, kolekcije i lajkove. Za prelazak sa dostavljene verzije nema novog SQL-a koji moraš ručno da pokreneš.

## Kako da ažuriraš postojeću platformu

1. Sačuvaj rezervnu kopiju baze i zapamti poslednji ispravan commit. Ako si posle slanja projekta na GitHub-u menjao iste fajlove, prvo uporedi te izmene.
2. Raspakuj **VYRA-4.2-Update.zip**. Za postojeći repozitorijum dovoljan je samo ovaj paket. Kompletna verzija **VYRA-4.2-Full.zip** služi za čistu kopiju projekta i ne sadrži korisničke podatke.
3. Na GitHub-u otvori granu povezanu sa Renderom. U glavnom direktorijumu, gde već vidiš `package.json`, izaberi **Add file → Upload files**. Prevuci ceo sadržaj raspakovanog paketa zajedno sa folderima. Bitno je da se poklope putanje poput `public/ui/saved.js` i `vendor/pg/pg-8.23.1.tgz`. Nemoj postavljati sam ZIP ili dodatni spoljni folder.
4. Potvrdi sve zajedno kroz **Commit changes**. Zadrži ostale fajlove, bazu, skladišta i Render promenljive. Nikada ne postavljaj privatni `.env`, ključeve, korisničke slike ili rezervnu kopiju baze na GitHub.
5. Ako je na Renderu uključen **Auto-Deploy** za tu granu, novi commit pokreće objavu. Ako je isključen, izaberi **Manual Deploy → Deploy latest commit**. Kada servis dobije oznaku **Live**, otvori `/api/health` na svom domenu. Očekivani odgovor je `{"ok":true}`.
6. Osveži aplikaciju, proveri prijavu postojećeg naloga, otvori staru objavu, sačuvaj je i pronađi u **Više → Biblioteka**. Na računaru je Biblioteka i u bočnom meniju. Proveri slanje jedne fotografije i poruke na svom serveru.

Za povratak na prethodni kod vrati commit ažuriranja preko `git revert` i pošalji novi commit na povezanu granu ili vrati poslednje ispravno izdanje na Renderu. Za ovu verziju nije predviđeno brisanje tabela.

### Podešavanja servisa

| Stavka | Vrednost |
| --- | --- |
| Node.js | Preporučena verzija 24. Podržan je i 22 od 22.16.0. |
| Build Command | `npm ci` ili `npm ci && npm run build` za dodatnu proveru |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Produkcija | `NODE_ENV=production` i postojeći `APP_ORIGIN` sa tačnim HTTPS domenom bez završne kose crte |
| Baza i nalozi | Zadrži postojeće `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` i serverski `SUPABASE_SERVICE_ROLE_KEY`. |
| Ostali servisi | Zadrži postojeća podešavanja za skladištenje medija, e-poštu, obaveštenja, pozive i registraciju. |

Ako povezani servis već radi sa ovim parametrima, zadrži ih. Drajver `pg` sada se instalira uz projekat. Posebna instalacija posle `npm ci` je suvišna. Render dodeljuje port. Ako je `HOST` ručno podešen na `127.0.0.1` u produkciji, ukloni tu vrednost ili koristi `0.0.0.0`. Fajl `env.example` je primer za lokalni rad. Produkcijske vrednosti ostaju na serveru. Javna registracija zavisi od postojećeg podešavanja `VYRA_PUBLIC_SIGNUP`.

## Šta se promenilo

### Izgled i vlasništvo

- Nova naslovna strana ima originalni vizual napravljen za VYRA, preuređenu navigaciju, jasnije dugmiće za registraciju i prijavu i prikaz prilagođen uskim ekranima. Slika je komprimovana u WebP. Font Plus Jakarta Sans sa podrškom za srpsku latinicu i licencom učitava se sa istog servera.
- **Srecko Prodanovic** je predstavljen kao vlasnik i direktor na stranici o platformi i u podnožju. Ime je dodato i u metapodatke i dokumentaciju. Sačuvan je prikaz tima.
- Pravo vlasnika ostaje vezano za postojeći nalog i serversku proveru uloge. Samo unošenje istog imena u profil ne daje administrativni pristup.

### Početna strana, priče i galerije

- Preglednije kartice za preporuke, praćene naloge i omiljene, brže otvaranje nove objave, priče i kratkog videa, jasniji brojači i direktan pristup podešavanjima. Bočni meni pamti da li je skupljen.
- Kada nema priča, prikazuje se poziv da dodaš svoju. Ispravljeni su položaji zaglavlja i kružni prikaz profilnih slika.
- Galerije imaju strelice, broj trenutne slike i prevlačenje prstom. Pri promeni slajda video se pauzira. Fotografije zadržavaju proporcije.
- Nedeljne teme računaju se iz dostupnih objava u poslednjih sedam dana. Ponovljena oznaka u jednoj objavi računa se jednom.

### Biblioteka i pronalaženje sadržaja

- Svaki prijavljeni nalog ima privatni pregled sačuvanih i lajkovanih objava. Rezultati se učitavaju po stranama, uz pretragu po autoru, opisu i lokaciji.
- Preko ikone obeleživača možeš napraviti kolekciju, dodati ili premestiti objavu i ukloniti je iz sačuvanih. Pristup se ponovo proverava na serveru, uključujući blokade i vidljivost objave.
- Oznake i korisnička imena u tekstu mogu da se otvore. Pretraga razlikuje `#art` od `#artist` i prepoznaje oznake poput `#Život`. Možeš ukloniti jedan ili sve prethodne upite. Zakasneli odgovori pretrage više ne prepisuju noviji prikaz.

### Nalozi, privatnost i rad aplikacije

- Dodati su prikaz i skrivanje lozinke, uputstvo za izbor lozinke, ponovno slanje potvrde i povratak na podržani interni link posle prijave. Odjava se prenosi na druge otvorene kartice istog pregledača.
- Aplikacija prijavljuje prekid i povratak mreže. Instalirana veb-aplikacija ima prečice za objavu, poruke i Biblioteku u pregledačima koji ih podržavaju.
- Servisni radnik drži ograničeni broj poslednjih privatnih odgovora privremeno u memoriji. Pri odjavi ih uklanja. Interfejs za goste i stilovi za poruke učitavaju se po potrebi.

### Server i održavanje

- Uključeni su PostgreSQL drajver i zavisnosti. Kontrola izdanja proverava JavaScript module, verzije paketa i integritet lokalnih arhiva. Ispravljeno je učitavanje `env.example` pri lokalnom pokretanju.
- Posle prekida PostgreSQL veze za događaje server ponovo uspostavlja pretplatu sa rastućim razmakom između pokušaja. Upisi u bazu se pri tome ne ponavljaju.
- Zadržani su vatrice, trenutne fotografije, uloge i podešavanja skladišta R2/B2. U kompletnom paketu uklonjene su četiri suvišne kopije iz glavnog foldera. Isti sadržaj ostaje u `docs` i `migrations`. Pri ažuriranju postojećeg projekta ne moraš ništa ručno da obrišeš.

## Provere pre predaje

| Provera | Rezultat u lokalnom okruženju |
| --- | --- |
| Instalacija i provera koda | Instalacija bez mreže sa praznim npm kešom. Proveren je 101 JavaScript modul i usklađenost paketa. |
| Automatski testovi | 90 od 90 je prošlo. Obuhvaćeni su nalozi, oporavak, uloge, moderacija, objave, poruke, vatrice, trenutne slike, privatnost Biblioteke i simulirani limiti skladišta. |
| Chromium | Provereni su javni prikaz na 10 širina od 320 do 1920 px, srpski i engleski, mobilna navigacija, svetla tema, smanjene animacije, priče, galerije, kolekcije, pretraga, video i administratorske uloge. |
| Prikaz slika | Provereno 12 kombinacija formata i širina ekrana na 320, 390 i 1366 px. |
| Rad u dve kartice | Provereni su prijava preko direktnog linka, izbor i slanje dve slike, objava, ponovno učitavanje, privatni keš i odjava u obe kartice. |
| Lokalni PostgreSQL 17 | Proverene su postojeće migracije, pristup Biblioteci sa različitih naloga, blokade i oporavak veze za događaje posle namerno izazvanog prekida. |
| Produkcijski režim | Dva lokalna pokretanja preko `npm start` sa probnim parametrima za spoljne servise. Provereni su odgovor servera, inicijalni podaci, početna strana i stilovi. |

**Granice provere.** Izdanje nije postavljeno na tvoj GitHub ili Render. Testovi su radili sa izdvojenim bazama i probnom konfiguracijom. Stvarne prijave preko Google-a i Supabase-a, isporuka mejla, R2/B2, mobilna push obaveštenja i pozivi preko različitih mreža zavise od tvog okruženja i nisu provereni uživo. Mobilne širine su proverene u Chromium-u. Pokretanje na fizičkom telefonu i Windows pokretač nisu testirani na tim uređajima.
