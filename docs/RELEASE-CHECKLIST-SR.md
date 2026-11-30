# VYRA V3.0 RC1 — kontrolna lista za objavu

Ovo je radna lista, ne potvrda da je platforma spremna. Upisati datum, rezultat i osobu koja je proverila svaku stavku. Kritične stavke moraju biti završene pre javne registracije.

## Lokalno
- [ ] Raspakovan ZIP u novu fasciklu; START-VYRA.cmd radi bez produkcionih ključeva.
- [ ] npm run check i npm test prolaze.
- [ ] Provereni SR/EN, mobilni prikaz, prijava, feed, poruke, objave, Reels, Stories, privatnost.
- [ ] Owner, Admin, Moderator i Developer titule; samo Owner menja uloge; uklanjanje uloge odmah deluje.
- [ ] Pioneer: vlasnik izuzet, broj jedinstven, testni nalozi izuzeti, nema ponovne dodele.

## GitHub / Supabase / Render
- [ ] Sačuvan trenutni commit i isključen automatski deploy.
- [ ] Nova grana release/v3.0-rc1; pregled izmena i uspešan CI.
- [ ] Privatna kopija stvarnih podataka, Auth i medija; uspešan restore u izolovanom okruženju.
- [ ] Migracija do 017 na realnom PostgreSQL-u, ponovni startup, pg i TLS provereni.
- [ ] Staging koristi isključivo odvojene testne podatke i ključeve.
- [ ] Proveren Google login, email, recovery i 2FA vlasnika/osoblja; žalbe i opoziv dozvola.
- [ ] Provereni privatni mediji, Storage, egress i postupak brisanja; pozivi isključeni ako nema prihvatljivog budžeta.
- [ ] Stvarni push, Android/iOS, tastatura, pristupačnost, slab internet; pozivi samo ako su odobreni i testirani.
- [ ] Proveren kapacitet u stagingu, stabilnost, RAM, baza, kvote, oporavak i procedure za incidente.

## Beta i lansiranje
- [ ] Pravni pregled uslova i privatnosti; bezbednost mlađih, obučena moderacija i realan kontakt za podršku/oporavak naloga.
- [ ] Zatvorena beta 5–10 testera i dokumentovani rezultati; ispravljene kritične greške.
- [ ] Potvrđen plan migracije i kompatibilan rollback. Odobren konkretan commit.
- [ ] Kontrolisani deploy na main; potvrđene osnovne funkcije na stvarnoj infrastrukturi uz zatvorene nove registracije.
- [ ] Proverena istorija i kriterijumi za Pioneer. Tek nakon odobrenja aktivirati program i postepeno otvoriti registracije.

Preostale opcione funkcije: pogledati dokumentaciju 1.3, 1.5, 1.8, 2.0–2.4. Nisu sve stavke originalnog plana potpuno realizovane. Ne predstavljati RC kao proverenu javnu verziju.
