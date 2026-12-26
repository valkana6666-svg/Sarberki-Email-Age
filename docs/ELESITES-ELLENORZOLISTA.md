# Élesítési ellenőrzőlista – Sárberki (összefoglaló)

Tulajdonos 2026-12-25: „Igen, kezdd el” – az éles változat előkészítése a tesztágon, **minden alapból KI**.
Ez a lap nem engedély: minden bekapcsolás a tulajdonos külön szavával, az AGENTS.md szerint (adatkezelő: édesapa).
Részletek: [`CHAT-HONLAP-ELESITES.md`](CHAT-HONLAP-ELESITES.md) (honlapi chat), [`V1-LIVE-MAILBOX-PLAN.md`](V1-LIVE-MAILBOX-PLAN.md) (info@ olvasása, éles adattár).

## Hol tart az éles változat
| Rész | Kód | Mi kell még a bekapcsoláshoz |
|---|---|---|
| Éles Previo **olvasása** (szabad hely, ár, törzsvendég) | KÉSZ, élesben is használjuk | – |
| Éles adattár (külön Supabase-projekt, `sarberki-live`) | KÉSZ (telepítési sorrend PGlite-tal igazolva) | projekt létrehozása, telepítés, mentés-visszaállítás próba |
| Napi kezelő élesben (belépés, jóváhagyás) | KÉSZ | éles felhasználók és tagságok |
| info@ **csak olvasása** (Gmail-lánc, automatikus levelek kiszűrve) | KÉSZ, KI (`MAILBOX_PROFILES` éles profil `enabled:false`) | apu hozzájárulása; Workspace OAuth-kliens `gmail.readonly` joggal |
| Honlapi chat (válasz, ajánlat élesből, igény a napi kezelőbe) | KÉSZ, KI (`LIVE_CHAT=on`) | éles Netlify-oldal, adatvédelmi kiegészítés, WordPress-beillesztés |
| Éles Previo **írása** (opció létrehozása) | **ELŐKÉSZÍTVE 12-25, KI** – lent | apu és a tulajdonos írási engedélye, külön éles írókulcs |
| Éles Previo módosítás / megjegyzés / lemondás | csak TEST | következő lépés |
| Telefon élesben | csak TEST (az éles buildben nincs benne) | saját szám (ElevenLabs), éles kapcsolók; az adatvédelmi tájékoztatóban az ElevenLabs (és alfeldolgozói) adatfeldolgozóként |
| Vendéglevél élesből (ajánlat, visszaigazolás, ellenőrző levél) | csak TEST | éles küldő postafiók és küldési szabály |

## Éles Previo-írás – zárak (12-25, `shared-core/server-previo-reservation-write.mjs`)
A 753011 írása csak akkor lehetséges, ha **mind** igaz; bármelyik hiányzik → `SANDBOX_ONLY`, kérés nélkül:
1. `SARBERKI_DEPLOYMENT=live` (csak az éles oldalon);
2. `PREVIO_LIVE_WRITE=live-753011-owner-approved` (sehol nincs beállítva);
3. `PREVIO_LIVE_WRITE_PERMISSION=PERM-ÉÉÉÉHHNN-LIVE-WRITE…` – előbb a `V1-ALLAPOT.md` „Engedélyek” részébe kerül, és a hívónak ugyanezt kell átadnia;
4. `PREVIO_LIVE_WRITE_API_KEY`: saját éles írókulcs, nem a TEST-kulcs és nem az éles olvasókulcs;
5. csak az ellenőrzött éles azonosítók (`PREVIO_LIVE_753011`: típusok, 23 ház, alap árlista 146385, vendégkategóriák).
A meglévő védelmek ugyanúgy élnek: előbb keresés az SC-számra (nincs dupla foglalás), írás után visszaolvasás dátumegyezéssel.
Leállítás egy lépésben: `PREVIO_LIVE_WRITE` törlése.

**Éles vendégkategóriák** (csak olvasva, run 51797020181): Felnőtt 254357 (IFA-köteles), Gyerek 0-3 255815 (0–2 év, ágy nélkül), Gyerek 3-8 254359 (3–7 év), Gyerek 8-18 255813 (8–17 év).
**Tulajdonosi döntés (12-26):** 3 év alatt ingyenes, 3–8 év gyerekár, 9 évtől teljes ár (mint a TEST-ben). A foglalásíró ezért a 8 évest a „Gyerek 3-8” (254359), a 9–17 éveseket a „Gyerek 8-18” (255813) kategóriába írja. Az éles Previo saját korhatárai (3–7, 8–17) ettől eltérnek: javasolt átírni őket (3–8, 9–17) – ez éles Previo-beállítás, csak apu engedélyével, kézzel.

## Bekapcsolási sorrend (javaslat)
1. Éles adattár + napi kezelő (vendégadat még nincs).
2. info@ csak olvasása → próbaidőszak: a rendszer tervezetet ír, a választ kézzel küldjük.
3. Honlapi chat élesben, az opció még a TEST-be (meglévő terv).
4. Éles Previo-írás az engedélyekkel; az első napokban minden opciót kézzel ellenőrzünk.
5. Telefon és automatikus levelek élesben.
Visszaút mindegyik lépésnél: a lépés kapcsolójának törlése és újratelepítés.
