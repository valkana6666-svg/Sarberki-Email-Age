# Honlapi chat – élesítési terv (sarberkito.hu)

Tulajdonosi döntés 2026-12-09: „kezdjük felkészíteni a rákötést”, élesítés csak a tulajdonos külön szavára.
Állapot: **TEST-ben kész, élesben NINCS bekötve.** Próba: https://leafy-chimera-2403e5.netlify.app/chat-embed-demo.html

## Kész (TEST)
- `chat-embed.js` betöltő: egy sor a honlapra. Kattintásra nyitja a csak vendégeknek szóló chatablakot (`sarberki-chatbot-project/widget.html`).
- Az ablakot csak a sarberkito.hu ágyazhatja be (CSP frame-ancestors). Sütit nem használ, nem követ.
- A nyelvet automatikusan követi, az oldal nyelvén köszön. A `WIDGET_LIVE=false` beállítás miatt a „Tesztüzem” felirat látszik.

## Tulajdonosi döntések az élesítés előtt
1. **Az első éles szakasz köre** (javaslat: A, mert ehhez nem kell éles Previo-olvasás és vendégadat-tárolás):
   - **A – csak kérdés-válasz:** faházak, árak, horgászjegy, szabályok. Foglalási szándéknál a chat a honlap meglévő foglalási útjára vagy elérhetőségére irányít.
   - **B – A + ajánlat:** friss szabad hely és ár. Csak olvasó kapcsolat kell az éles Previóhoz (753011), külön engedéllyel.
   - **C – B + foglalási igény a napi kezelőbe:** éles adattár, és vendégadat (név, e-mail, telefon) tárolása.
2. **Éles háttér.** Az éles Netlify-profil (`scripts/live-site-functions.cjs`) ma szándékosan chat nélkül épül. Élesítéskor a kiválasztott körhöz tartozó chatfunkciók kerülnek bele, alapból kikapcsolt kapcsolóval. Az engedélyezett cím az éles host lesz, nem a teszthost.
3. **Adatvédelmi nyilatkozat kiegészítése** (tervezet lent). Jogi átnézése a tulajdonos döntése.
4. **„Powered by Netlify” jelvény kikapcsolása.** A teszthoston kitakarja az ablak alját. A Netlify oldalbeállításaiban kapcsolható ki.
5. **Beillesztés a WordPressbe:** egy sor, kódbeillesztő bővítménnyel (pl. WPCode), a lábléc elé. Az éles cím a 2. pont után derül ki:
   `<script src="https://<éles chat host>/chat-embed.js" defer></script>`
6. **Visszavonás egy lépésben:** a sor kikapcsolása a WPCode-ban, vagy az éles kapcsoló KI.

## Adatvédelmi kiegészítés – TERVEZET (jogi átnézésre)
**HU:** A honlap chatablaka a vendég kérdéseire ad választ. A beírt üzenetet a válasz elkészítéséhez az OpenAI (mesterségesintelligencia-szolgáltató) dolgozza fel, tárolás nélkül („store: false”). A chat sütit nem használ. Foglalási igény leadásakor a megadott nevet, e-mail-címet és telefonszámot az igény intézéséhez kezeljük (jogalap: szerződéskötést megelőző lépések). Megőrzési idő: [tulajdonos tölti ki]. Tárhely- és adatfeldolgozók: Netlify (tárhely), Supabase (igények tárolása), OpenAI (szövegfeldolgozás).
**DE:** Das Chatfenster der Website beantwortet Fragen der Gäste. Die eingegebene Nachricht wird zur Beantwortung von OpenAI (KI-Anbieter) ohne Speicherung verarbeitet. Der Chat verwendet keine Cookies. Bei einer Buchungsanfrage verarbeiten wir Name, E-Mail-Adresse und Telefonnummer zur Bearbeitung der Anfrage (Rechtsgrundlage: vorvertragliche Maßnahmen). Speicherdauer: [vom Eigentümer auszufüllen].
**EN:** The website chat answers guests' questions. To answer, the message is processed by OpenAI (AI provider) without being stored. The chat uses no cookies. For a booking request we process the name, e-mail address and phone number given in order to handle the request (legal basis: steps prior to a contract). Retention: [to be completed by the owner].

A szöveg csak a 1/C körnél említse a foglalási igényt; az A körnél ez a mondat elhagyható.
