# VYRA: R2 + B2, 800 MB po skladištu

## Aktivacija na Renderu
1. Napravi rezervnu kopiju PostgreSQL baze i potvrdi da su R2 i B2 namenski, privatni i prazni (uključujući stare verzije); isključi druge procese koji upisuju u njih. Zameni prethodno izloženi R2 ključ. Zadrži Supabase URL, ključeve, postojeći bucket i DATABASE_URL.
2. Postavi novu verziju koda. Migracija 021 se automatski izvršava prilikom startovanja `src/server.mjs`; nije potrebno ručno izvršavati SQL. Prvi deploy može biti sa oba ENABLED=false i postojećim MEDIA_STORAGE_MODE.
3. Za aktiviranje, u Render Environment promeni:
   - MEDIA_STORAGE_MODE=cloud
   - R2_ENABLED=true
   - B2_ENABLED=true
   - R2_MAX_BYTES=800000000
   - B2_MAX_BYTES=800000000
   - B2_REGION=us-east-005
   - B2_ENDPOINT=https://s3.us-east-005.backblazeb2.com
   - B2_BUCKET=vyra-media-b2
   - R2_REGION=auto
   - R2_BUCKET=vyra-media-r2
   - Ostavi svoj stvarni R2_ENDPOINT i tajne pristupne podatke u Renderu; ne stavljaj ih na GitHub.
4. Deploy; proveri Control Center → Media Storage. Testiraj upload i čitanje male slike, privatnu poruku, story, video i stari medij. Za odvojeni test B2 možeš privremeno postaviti R2_MAX_BYTES ispod već rezervisane količine; ne menjaj ključeve ili bucket. Vrati 800000000 nakon testa. Prati dashboard provajdera.

## Ponašanje
- Novi korisnički mediji: R2 → B2; izbor se vrši za ceo fajl pre udaljenog PUT. Ako ne staje ni u jedan, HTTP 507; nema prelaska na bazu/Supabase. Slanje novih fotografija, video/audio datoteka, profila, priloga i varijanti prolazi kroz server. Tekstualne funkcije i već učitani mediji ostaju dostupni. Stari zapisi se ne migriraju automatski. U bazi ostaju metapodaci, postojeći mediji, thumbnailovi i varijante pod postojećim limitom baze. Administratorski brand_assets je odvojen lokalni DB mehanizam.
- Tvrdi maksimum u kodu je 800.000.000 bajtova po R2/B2 (1,6 GB zajedno); ni veći stari MAX_BYTES iz Rendera ga ne podiže. Rezervacije su transakcione i trajne. Neizvesni/neuspešni uploadovi, brisanje i B2 stare verzije ne oslobađaju automatski rezervaciju: namerno konzervativno, potreban je offline audit da bi se prostor ponovo koristio. Ne briši redove brojača ručno. Čuvaj bazu i istoriju rezervacija.
- R2: najviše 850.000 ukupnih aplikacijskih S3 zahteva po UTC mesecu. B2: 2.000 ukupnih aplikacijskih S3 zahteva i 800 MB rezervisanih preuzimanja po UTC danu (range se obračunava kao ceo fajl). Brojači se uvećavaju pre udaljenog zahteva; ne resetuju se restartom. Kada je operativni limit dostignut, i čitanje sa tog provajdera se pauzira do narednog perioda. Pun kapacitet za upis sam po sebi ne blokira čitanje. Isključivanje ENABLED blokira sve S3 zahteve tog provajdera. U cloud režimu oba false zaustavlja sve nove korisničke medije bez fallbacka; postojeći lokalni/Supabase mediji ostaju dostupni.
- Greška provajdera ne izaziva automatski ponovni PUT na drugom provajderu; rezervacija ostaje dok se ne utvrdi stanje. Na sledećem uploadu izbor se vrši ponovo.
- Ograničenja su aplikacijska, ne garancija nulte naplate. Ne obuhvataju druge tokene, druge buckete, direktne uploadove, retry na mrežnom nivou, vraćanje stare baze, stvarno stanje računa, Render/Supabase troškove ili odstupanja vremena/obračuna. Ostavi B2 Caps & Alerts na 0 USD, R2 privatnim, i prati potrošnju. Ako je nulta naplata bez izuzetka uslov, ostavi R2 isključen.

## Testiranje
`node --test test/cloud-storage.test.mjs test/storage.test.mjs test/image-optimize.test.mjs` koristi lokalnu PGlite bazu i simulirane S3/Supabase odgovore; ne kontaktira produkciju. Nema novog npm paketa. Implementacija koristi ograničen S3 SigV4 klijent (PUT/GET/DELETE). Live autentifikacija i produkcioni PostgreSQL nisu testirani.
