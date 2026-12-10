# VYRA 4.0 RC1 — Media Optimization

## Šta je promenjeno
- Upload fotografija u porukama i drugim opštim putanjama automatski smanjuje dužu stranicu na 1440 px (bez uvećavanja); grupna slika 512 px, cover istaknute priče 720 px.
- Studio zadržava postojeći crop, rotaciju i filtere, najviše 1440 px za post i 1920 px za story. Profilna fotografija ostaje 512 × 512 px.
- WebP kvalitet se prilagođava (82, 72, 62); cilj veličine je oko 240 KiB za poruke, 260 KiB za objave, 320 KiB za story, 70 KiB za avatar i 100 KiB za cover. Ovo su ciljevi, ne garantovani maksimumi. PNG fallback čuva prozirnost. Animirani PNG/WebP u opštem uploadu ostaju originalni; editor i avatar su statični kao ranije.
- Derivati za post/story sada su 16, 320 i 720 px samo kada su manji od mastera, ukupno do 55% veličine mastera. Avatar ima najviše tri varijante (64/128/256). Stare varijante se ne brišu. Privatne URL putanje i postojeća pravila pristupa ostaju nepromenjena.
- Kvota po nalogu uključuje mastere, thumbnailove, varijante i rezervisane uploade. Limit je konfigurabilan i vidljiv vlasniku u Control Center > Media Storage.
- Opciona serverska FFmpeg obrada sada koristi do 1920 px i WebP 78, i preskače animirane PNG/WebP. Nije obavezna za browser kompresiju. Direktni API upload ne mora biti kompresovan ako FFmpeg nije uključen; FFmpeg može dodatno reenkodirati već kompresovan browser upload.

## Limiti aplikacije
| Env | Podrazumevano | Maksimalno dozvoljeno u aplikaciji |
| --- | ---: | ---: |
| MEDIA_DB_LIMIT_BYTES | 400000000 | 10000000000 |
| MEDIA_STORAGE_LIMIT_BYTES | 800000000 | 1000000000000 |
| MEDIA_ACCOUNT_LIMIT_BYTES | 536870912 | 100000000000 |

Podrazumevane vrednosti namerno ostaju iste. To nisu kupljene kvote provajdera. Pre povećanja proveriti stvarni prostor, egress, plan i troškove u Supabase kontrolnoj tabli. Ako stvarni plan podržava npr. 10 GB objekata, i želiš rezervu od 20%, postavi MEDIA_STORAGE_LIMIT_BYTES=8000000000 u server env. Ako je Storage privatni bucket već podešen, zadrži postojeće vrednosti MEDIA_STORAGE_MODE, MEDIA_STORAGE_BUCKET, SUPABASE_URL i SERVICE_ROLE_KEY. Nikad ne prepisuj postojeći .env generičkim primerom. Ne izlaži service-role ključ. Promene limita važe nakon restarta. Ne povećavaju fizički disk, niti prostor u hostingu. Maksimalna veličina jednog uploada ostaje 24 MiB.

## Deploy / provera
1. Sačuvaj postojeću verziju, bazu i privatne objekte; radi na test branchu i staging projektu.
2. `npm ci`, `npm run check`, `npm test` na lokalnoj kopiji bez produkcionih kredencijala.
3. Testiraj upload, story, avatar, grupu, highlight, privatne poruke, animacije, transparentne slike i slike sa mobilnog, kao i reprodukciju videa.
4. Ako je sve u redu, deploy i proveri Control Center > Media Storage. Nema novih SQL migracija. Postojeće slike nisu rekompresovane ili brisane; migracija starog medija je odvojena i zahteva backup.

Detalji privatnog bucket-a i offline migracije: `docs/STORAGE-1.3.md`. Taj stariji dokument opisuje tadašnje granice; gornja tabela ih zamenjuje za ovu verziju.
