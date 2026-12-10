# Honlapi chat – élesítési terv (sarberkito.hu)

Tulajdonosi döntés 2026-12-09: „kezdjük felkészíteni a rákötést”, élesítés csak a tulajdonos külön szavára.
Állapot: **TEST-ben kész, élesben NINCS bekötve.** Próba: https://leafy-chimera-2403e5.netlify.app/chat-embed-demo.html

## Kész (TEST)
- `chat-embed.js` betöltő: egy sor a honlapra. Kattintásra nyitja a csak vendégeknek szóló chatablakot (`sarberki-chatbot-project/widget.html`).
- Az ablakot csak a sarberkito.hu ágyazhatja be (CSP frame-ancestors). Sütit nem használ, nem követ.
- A nyelvet automatikusan követi, az oldal nyelvén köszön. A „Tesztüzem” felirat a teszthoston látszik.

## Döntés: B + C (tulajdonos, 2026-12-09: „C plusz B”)
A chat élesben válaszol, ajánlatot ad (szabad hely + ár), és a foglalási igényt a napi kezelőbe küldi. **Ez a kör döntése, nem élesítési engedély.**

### Előkészítve a kódban (alapból KI)
- Egy kapcsoló: `LIVE_CHAT=on` az éles Netlify-oldalon. Enélkül az éles build pontosan a V1 három funkciója marad (`scripts/live-site-functions.cjs`).
- Közös helybeállítás: `shared-core/server-chat-site.mjs`.
  - Élesben csak a saját éles címről hívható.
  - Csak a saját éles adattárba ír (bérlő: `sarberki-live`), a teszt címét és adattárát elutasítja.
- Ajánlat élesben: a szabad helyet az éles Previóból (753011) csak olvassa, `GET /rest/calendar/availability`, saját olvasókulccsal (`PREVIO_LIVE_API_KEY`, sosem a TEST-kulcs). Az ár a meglévő árlistából jön.
- Igény élesben: az éles napi kezelőbe kerül. Pushover „Sárberki” címmel, az éles napi kezelő linkjével.
- **Opció (tulajdonos 12-09: „az élesből olvas, és a foglalást a tesztbe írja bele. 48 órás akcióval”, PERM-20261209-LIVE-CHAT-TEST-OPTION):**
  - a „Foglalás véglegesítése” után egy 48 órás opció kerül a **Previo 73521 TEST**-be, a meglévő úton: idempotens SC-szám, ütközéskezelés, lejárat után automatikus lemondás a tesztoldalról;
  - kapcsoló: `LIVE_CHAT_TEST_OPTION=73521`;
  - az éles Previo (753011) írása tilos, később jön, külön engedéllyel.
- A TEST-opció az éles készletet nem zárolja: a kezelő a végleges foglalást kézzel rögzíti az éles Previóban.
  - Tükörfoglalás (tulajdonos 12-09): a TEST-opcióba a vendég teljes neve, e-mail-címe és telefonszáma is bekerül (`PREVIO_SEND_GUEST_CONTACT` kapcsolóval).
- Átmásolás (tulajdonos 12-09): az éles Previo-írás engedélyéig a személyzet a TEST-opcióból kézzel rögzíti a foglalást az éles Previóban, ugyanazzal az SC-számmal; a házat az éles naptár szerint választja. A Previo-megjegyzés és a Pushover ezt írja.
- Menet: rövid próbaüzem az éles oldalon (olvasás élesből, írás TEST-be). Ha hibátlan, átállás az éles Previo-írásra, külön éles írási engedéllyel.
- Törzsvendég (20%) élesben (PERM-20261209-LIVE-GUEST-HISTORY-READ): teljes kapcsolattartásnál (név + e-mail + telefon) az éles Previo távozott foglalásait csak olvassa (`searchReservations`, 753011). Az összevetés csak memóriában történik. Kapcsoló: `LIVE_RETURNING_CHECK=read-only`. Az éles kulcs jogosultsága igazolva (12-09, run 48378671917: HTTP 200, 1960 távozott tartózkodás 2 év alatt).
- A „Tesztüzem” felirat csak a teszthoston látszik.
- Javítva: a közös döntési mag eddig nem ismerte az éles bérlőt (`sarberki-live`). Élesben az e-mailes ügy is elakadt volna.

### Élesítés előtt kell (sorrendben)
1. **Éles Supabase telepítése** és mentés/visszaállítás próba (Work + engedély). Benne az intake-fiók az éles adattárban.
2. **Éles Netlify-oldal:** `SARBERKI_DEPLOYMENT=live`, `SARBERKI_LIVE_ORIGIN`, `SARBERKI_LIVE_SUPABASE_URL`, az intake-kulcsok, az OpenAI-kulcs és a modellek, `PREVIO_LIVE_API_KEY`, `LIVE_RETURNING_CHECK=read-only`, `INTAKE_NOTIFY=pushover`; a TEST-opcióhoz a TEST Previo kulcsa és zárai (`PREVIO_API_KEY`, `PREVIO_HOTEL_ID=73521`, `PREVIO_READ_API_ENABLED`, `PREVIO_WRITE_ENABLED`, `PREVIO_WRITE_PERMISSION_ID`, `CHAT_PREVIO_PREFILL`, `PREVIO_SEND_GUEST_CONTACT`, `LIVE_CHAT_TEST_OPTION=73521`). Utoljára `LIVE_CHAT=on`. A kiadás `[netlify-live-release]` jelöléssel épül.
3. **Engedélyek rögzítése a `docs/V1-ALLAPOT.md`-be:**
   - éles Previo-olvasás a vendégajánlathoz (a PERM-20261123-LIVE-SHOW csak a kezelői megjelenítésre szólt);
   - valódi vendégadat fogadása;
   - éles aktiválás.
4. Adatvédelmi kiegészítés (tervezet lent, jogi átnézés), és a „Powered by Netlify” jelvény kikapcsolása.
5. **Beillesztés a WordPressbe** (WPCode, lábléc): `<script src="https://<éles chat host>/chat-embed.js" defer></script>`.
6. **Visszavonás egy lépésben:** a sor kikapcsolása a WPCode-ban, vagy `LIVE_CHAT` törlése + újratelepítés. Az opció külön is kikapcsolható: `LIVE_CHAT_TEST_OPTION` törlése.

## Adatvédelmi kiegészítés – TERVEZET (jogi átnézésre)
**HU:** A honlap chatablaka a vendég kérdéseire ad választ. A beírt üzenetet a válasz elkészítéséhez az OpenAI (mesterségesintelligencia-szolgáltató) dolgozza fel, tárolás nélkül („store: false”). A chat sütit nem használ. Foglalási igény leadásakor a megadott nevet, e-mail-címet és telefonszámot az igény intézéséhez kezeljük (jogalap: szerződéskötést megelőző lépések). Megőrzési idő: [tulajdonos tölti ki]. Tárhely- és adatfeldolgozók: Netlify (tárhely), Supabase (igények tárolása), OpenAI (szövegfeldolgozás).
**DE:** Das Chatfenster der Website beantwortet Fragen der Gäste. Die eingegebene Nachricht wird zur Beantwortung von OpenAI (KI-Anbieter) ohne Speicherung verarbeitet. Der Chat verwendet keine Cookies. Bei einer Buchungsanfrage verarbeiten wir Name, E-Mail-Adresse und Telefonnummer zur Bearbeitung der Anfrage (Rechtsgrundlage: vorvertragliche Maßnahmen). Speicherdauer: [vom Eigentümer auszufüllen].
**EN:** The website chat answers guests' questions. To answer, the message is processed by OpenAI (AI provider) without being stored. The chat uses no cookies. For a booking request we process the name, e-mail address and phone number given in order to handle the request (legal basis: steps prior to a contract). Retention: [to be completed by the owner].

## Éles adatbázis – a chatigény telepítési sorrendje (Claude, 2026-12-09; PGlite-próbával igazolva)
`tests/intake-live-profile-pglite-20261209.test.mjs` pontosan ezt a sorrendet futtatja valódi PostgreSQL-en, éles profillal:
1. `supabase/migrations/202610090001_case_store.sql`
2. `deployment/deployment-profile/install.sql`, egy tranzakcióban: `sarberki.deployment_environment=live`, `sarberki.deployment_project_ref=<éles ref>`.
3. `insert into sc_tenants(tenant_id,name) values('sarberki-live','Sárberki')`
4. `deployment/cloud-approval/install.sql` + `separate-approver-permission.sql`, a `sarberki.*_install_project_ref=<éles ref>` és a friss mentés hash-ével.
5. `sc_isolated_approval_key`: saját, új kulcs; az éles Netlify `ISOLATED_APPROVAL_ATTESTATION_KEY` párja, sosem a TEST-kulcs.
6. `deployment/test-mailbox/install.sql` + `booking-status/unit/cancel/multiunit.sql`; a kapcsoló: `sc_test_mailbox_config.enabled=true`.
7. Supabase Auth-ban új felhasználó: `intake-live@sarberki.invalid`, tagság nélkül. Utána `deployment/intake/enable-chat.sql`, majd `enable-chat.verify.sql` → VERIFY PASS.

- A TEST intake-fiók, a TEST-token és a TEST bérlő élesben el van utasítva.
- A napi kezelő éles bejelentkezéséhez és tagságaihoz a `docs/V1-LIVE-MAILBOX-PLAN.md` éles ügytár-lépései kellenek.
- Telepítés csak tulajdonosi jóváhagyással történhet. Javaslat: a TEST-telepítő mintájára külön éles telepítő workflow, védett GitHub-környezettel és telefonos jóváhagyással.

## Éles telepítő folyamat (tulajdonos 2026-12-10: „Igen, készítsd elő.”) – kész, még nem futott
- **Mi ez:** `.github/workflows/sarberki-live-db-install.yml`. A fenti 7 lépést egy rögzített tervként futtatja (`scripts/live-db-install-plan.mjs`, terv: `chat-store`). A PGlite-teszt (`tests/live-db-install-plan-pglite.test.mjs`) pontosan ezt a tervet futtatja.
- **Indítás:** a tesztág HEAD-commitjában `[live-db-install chat-store]` jelölés kell, és a tulajdonos telefonos jóváhagyása a `live-db-install` GitHub-környezetben.
- **A kapu leáll, ha:**
  - a környezetnek nincs kötelező jóváhagyója;
  - a cím nem az éles projektre mutat, vagy a teszt projektre mutat;
  - a kulcs hibás;
  - a projekt nem üres.

  Csak az első, üres projektre szóló telepítésre való.

**Beállítás a futtatás előtt (a tulajdonos fiókjával, értékek soha nem chatbe vagy GitHub-kommentbe):**
1. GitHub → Settings → Environments → új környezet: `live-db-install`, a „Required reviewers” mezőben a tulajdonos.
2. A környezet titkai:
   - `SARBERKI_LIVE_DB_INSTALL_URL`: az éles Supabase adatbázis-kapcsolati címe;
   - `SARBERKI_LIVE_ATTESTATION_KEY`: 64 hexa karakter, újonnan generálva; ugyanez kerül az éles Netlify `ISOLATED_APPROVAL_ATTESTATION_KEY` változójába.
3. A környezet változója (nem titok): `SARBERKI_LIVE_PROJECT_REF` = az éles Supabase-projekt 20 betűs azonosítója.
4. Supabase Auth: új felhasználó, `intake-live@sarberki.invalid`, erős jelszóval. A jelszó az éles Netlify `INTAKE_ACCOUNT_PASSWORD` változójába kerül, az e-mail-cím az `INTAKE_ACCOUNT_EMAIL`-be. Tagságot nem kap.
5. Utána Claude teszi fel a jelölő commitot, és a tulajdonos a telefonján jóváhagyja a futást.

