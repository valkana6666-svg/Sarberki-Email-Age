# Previo: mély, hibátlan használat – tulajdonosi elv (2026-12-02)

**Tulajdonos (2026-12-02, Claude-munkamenet):** „Írd meg ezt a partnerségi dolgot, hogy ne küldjünk el nekik semmit. Fontos nekünk az, hogy jól működjünk, és a preview ezt lássa … tényleg mélyen használjuk a preview-t, ne csak felszínesen, hanem tényleg hozzunk létre foglalásokat, ütközésvédelem … ezeket valósítsuk meg, ellenőrizzük le többször.”

**Tulajdonos, pontosítás (2026-12-02):** „a preview-nak addig nem kell semmit írni, ameddig jól nem működik a saját rendszerünk … nem álmokat … meg ígéreteket akarunk majd eladni, hanem valós tényekre … működő tényekre … nem akarom őket meggyőzni … először teljesíteni kell, és utána lehet majd esetleg partneri kapcsolatról beszélni.”

## Elv
- **Sorrend: előbb teljesítünk, csak utána beszélünk.** A Previónak a partnerségről semmit nem írunk, amíg a saját rendszerünk igazoltan jól nem működik. Nem győzködünk és nem ígérünk: az a cél, hogy ők lássák a működést a saját rendszerükben. Partnerségről csak ezután, a tulajdonos döntésére lehet szó.
- **A Previónak most nem küldünk semmit** a partnerségről: nincs ajánlat, kérés vagy bemutató. A partnerségre alapot a munkánk minősége ad. A Previo a saját rendszerében látja, hogyan használjuk az API-ját.
- **Mélyen használjuk a Previót.** Nem csak lekérdezünk: valódi opciót írunk, visszaolvassuk, a lejárt opciót lemondjuk, megerősítünk és módosítunk. Mindezt csak az engedélyezett körben (TEST 73521; éles írás nincs).
- **Pozíció, ha egyszer szóba kerül:** a Previót erősítjük, nem helyettesítjük; mi több foglalást viszünk a Previóba.
- A partnerségi megkeresésről a tulajdonos dönt, akkor, ha a Sárberki éles eredményei már megvannak.

## Minőségi követelmények és állapotuk
| Követelmény | Megvalósítás | Ellenőrzés |
|---|---|---|
| Valódi opcióírás (chat, telefon, e-mail) | `server-previo-booking-sync.mjs`, `server-chat-prefill.mjs` | TEST-ben korábbi engedélyekkel létrejött; folyamatos ismétlés: lent |
| **Siker csak friss visszaolvasás után.** Ugyanaz a resId, aktív állapot, voucher szerint, rövid újrapróbálással | `writePrevioReservation` (2026-12-02) | unit PASS (hiány, eltérő resId, lemondott, dupla, hibás keresés, késleltetett index); **élő chat-út PASS 12-02** (build `2fcc876`) |
| Idempotencia: egy ügy = egy foglalási szám (SC-…), ismételt kérésre nincs második foglalás | keresés az írás előtt | unit PASS; élő 12-02: ismételt kérés → nincs második foglalás |
| Ütközésvédelem: egyidejű és ismételt kérés, külső foglalás az ellenőrzés és az írás között | friss egységellenőrzés; UNIT_TAKEN → a következő azonos típusú egység | unit PASS (`tests/collision-safety-20261202.test.mjs`); **élő chat-út PASS 12-02:** két egyidejű kérés → két külön egység |
| Bizonytalan Previo-válasz → azonnali megállás, sikert nem közlünk | `PREVIO_WRITE_UNCERTAIN`, újraküldés nincs | unit PASS |
| Lejárt rendszer-opció lemondása és visszaolvasása | `OPTION_EXPIRY_CANCEL=test-only` | engedély: PERM-20261122 |
| Kíméletes API-használat: csak szükséges lekérdezés, nincs ismételt élő lekérdezési lánc | AGENTS.md lekérdezési sorrend | szabály |
| TEST és éles szigorú szétválasztása: írás csak a 73521-be | `SANDBOX_ONLY` kapu, kapcsolók alapból KI | unit PASS |
| Vendégadat nem kerül GitHubra | `tests/guest-data-guard.test.mjs` | minden `npm test`-ben |

## Ismételt ellenőrzés
1. **Minden push előtt:** teljes `npm test`, benne az ütközés-, visszaolvasás- és idempotencia-tesztekkel.
2. **Élő TEST-sorozat (csak előzetes tulajdonosi engedéllyel, a `V1-ALLAPOT.md` „Engedélyek” részében rögzítve):**
   - chat-, telefon- és e-mail-opció a 73521-ben, mindegyik visszaolvasással;
   - két egyidejű kérés ugyanarra az utolsó szabad egységre (pontosan egy opció, vagy a következő egység);
   - ismételt kérés (ugyanaz a foglalási szám);
   - takarítás: minden próbaopció lemondása és visszaolvasása.

   Kitalált adatokkal, a tesztpár címeivel. A sorozat többször megismételhető.

## Élő eredmény – PERM-20261202-TEST-LIVE-SERIES (2026-12-02, chat-út, TEST 73521)
| Lépés | Eredmény |
|---|---|
| (1) 2027-09-13–16 family, 2 fő | 1 opció, ár 168 300 Ft, 48 órás lejárat – **PASS** (megmarad) |
| (2) 2027-09-20–23 deluxe, 2 fő | 1 opció, ár 192 300 Ft – **PASS**, majd lemondva, visszaolvasva (7) |
| (3) ugyanaz a kérés ismételten | második opció nem jött létre – **PASS**; a vendég „próbálja később” választ kap (javítható: „már megkaptuk”) |
| (4) két egyidejű kérés, 2027-09-27–30 family | két külön egység – **PASS**; az egyik lemondva, visszaolvasva (7), a másik megmarad |
A megmaradt két opciót 48 óra után az `OPTION_EXPIRY_CANCEL` mondja le. Telefon- és e-mail-út: NEM IGAZOLT (tulajdonosi hívás / kezelői kattintás kell).

## Élő ütközéspróba – PERM-20261206-COLLISION-PROBE (2026-12-06, TEST 73521, run 47619554951)

- **A – foglalt egységre írás:** Deluxe 11, 2027-10-12→19 (megerősített 118667351 rajta). Előzetes egységellenőrzés: *taken*. Írási kísérlet: Previo **elutasította**, de NEM 1001-es kóddal (rendszerkód PREVIO_REJECTED) → a „1001 = UNIT_TAKEN” leképezés élőben nem igazolt. Foglalás nem jött létre. **PASS (a Previo véd)**.
- **B – két egyidejű chat-előkitöltés VIP 1-re (2027-09-06→09, szabad):** **MINDKETTŐ létrejött** (118911425, 118911427) ugyanarra az egységre. **KRITIKUS:** egyidejű kéréseknél a friss egységellenőrzés mindkettőnek „szabad”, és a Previo az opció-opció átfedést nem utasította el. Mindkettőt a szkript azonnal lemondta, visszaolvasva status 7. Egymás utáni kérésnél a friss ellenőrzés továbbra is véd (A).
- Javítási javaslat (tulajdonosi engedélyre vár): írás utáni visszaellenőrzés – ha ugyanarra az egységre/időszakra másik aktív foglalás is van, a rendszer a saját, később létrejött (nagyobb resId) opcióját lemondja és a következő szabad egységgel próbálkozik / „nincs szabad” választ ad.
