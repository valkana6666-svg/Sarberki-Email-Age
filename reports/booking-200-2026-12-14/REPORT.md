# 200 szintetikus foglalási eset – 1. szakasz (írásmentes) – 2026-12-14

Feladat: #9 7703009151 (ChatGPT/Work → Claude). Kód: `scripts/booking-200.mjs`, teszt: `tests/booking-200-20261214.test.mjs`, gépi eredmény: `results.json` (esetenként azonosító, csatorna, nyelv, kategória, rövid indok; vendégadat nincs).

## Szint

| Szint | Esetszám | Állapot |
|---|---|---|
| Helyi motor (chat-session / voiceTurn / planReply → buildChatOffer → prefillChatBooking, valódi Previo-író, egység- és ütközésellenőrző) + memóriabeli Previo 73521-másolat | 200 | 200 PASS |
| Valódi beszéd (hang → leirat) | 0 | NEM IGAZOLT – a 48 telefonos eset a telefonos út szöveges (leirat-) szintjén fut |
| Valódi Previo 73521 E2E | 0 | NEM IGAZOLT – nincs rá műveletenkénti engedély, 200 élő opció nem készült |
| Valódi 48 órás várakozás | 0 | NEM IGAZOLT – a lejáratot rögzített órával (48 h + 14/16 perc) mértük |

## Eredmény (javítás után)

Összesen 200: PASS 200, FAIL 0, SKIP 0, NOT_VERIFIED 0 (a fenti szintre értve).

| Kategória | db |
|---|---|
| Helyes eredmény (egy opció, minden mező egyezik) | 138 |
| Indokolt megállás / pontosítás (nincs írás) | 57 |
| Hibás megállás | 0 (javítás előtt: 38) |
| Észlelt hiba (a rendszer bizonytalan/sikertelen írást jelez, nincs rossz rekord) | 5 |
| Nem észlelt hibás siker | 0 (javítás előtt is 0) |
| Technikai hiba | 0 |

Csatorna: chat 76, e-mail 76, telefon 48 (szlovén telefonos eset nincs: a hangmodell nem tud szlovénül, ezek e-mailként futnak). Nyelv: HU 113, DE 35, EN 29, SI 23. Családok: dátum/értelmezés 60, ház/létszám/kapacitás/alternatíva 40, ár/IFA/gyerek/törzsvendég/7=6 40, többlépéses elfogadás/elutasítás/pontosítás 30, ismétlés/párhuzamos/bizonytalan API/lejárat 30. Ismétlés nem számít új esetnek (egy esetben belül fut).

## Összevetés (determinisztikus)

Vendég végső kérése (esetenként előre rögzítve) → kifejezetten elfogadott ajánlat → Previo-rekord: dátum (14:00/10:00), háztípus (obkId) és egység (a típushoz tartozik, nem ütközik), felnőtt- és gyerekkategóriák életkor szerint, bruttó végösszeg (független képlet az aláírt 2027-es árlistából: alapár, főszezon 07-01..08-22 ×1,1, pótfelnőtt +10 000, gyerek 0–2 ingyen / 3–8 +5 000 / 9+ felnőtt, IFA 550, 7=6, törzsvendég −20%), állapot = opció, lejárat = most + 48 h szállodai idő, forrás csatornánként, egy foglalási szám = egy rekord. A vendég jogos javítása nem hiba (a végső kérés a mérce).

## Talált és javított hibák (reprodukálva, minimális javítás, regresszió)

1. **E-mailes elfogadás természetes mondatban:** „I accept the offer.”, „Ich nehme das Angebot an.”, „Sprejemam ponudbo.” → a lánc újra ajánlatot küldött, nem rögzített. Biztonságos (nincs írás), de hibás megállás (34 eset). Javítás: `shared-core/server-email-auto-plan.mjs` elfogadás-minta; tagadás továbbra is elutasítás.
2. **Automatikus e-mailes lánc opciója nem járt le:** a megjegyzés („E-mailből érkezett…”) nem volt a saját opciók között, így a 48 h + 15 perc utáni lemondás és a 12 órás emlékeztető kihagyta. Javítás: `shared-core/server-previo-option-expiry.mjs` (PERM-20261207-EMAIL-AUTO zárási pontja és a tulajdonos 12-02-i 48 órás szabálya szerint).
3. **Szlovén évváltó dátum:** „od 30. decembra 2026 do 2. januarja 2027” nem értelmeződött (a „januarja/februarja” hiányzott a hónapnevek közül). Javítás: `sarberki-core.mjs`.
4. **Háztípus-nevek:** „deljeno hiško” (SI) és saját angol nevünk, „standalone 2-person cabin” nem ismerődött fel. Javítás: `sarberki-core.mjs`.

## Ellenőrzött biztonsági pontok

Lejárat: 48 h + 14 perc megmarad, + 16 perc lemondva és visszaolvasva (7) mindhárom csatornán; megerősített (2) és kézi (SC-szám nélküli) foglalás védett. Ismétlés (2–3×): egy rekord. Párhuzamos kérés az utolsó egységre: egy nyer, a másik lemondva/nem jön létre; 5 kérés 4 egységre: 4 különböző egység. Időtúllépés tárolt rekorddal: foglalási számos visszaolvasás, egy rekord. Elveszett írás / keresési hiba: bizonytalan/sikertelen jelzés, rekord nincs. Previo 1001: következő egység. Elfogadás előtt elkelt egység: friss ellenőrzés, nincs írás. Foglalás utáni dátumcsere: e-mailben a szál már a munkatársaké (HANDED_OVER), telefonon nem új elfogadás, a Previo nem változik.

## Megfigyelés (nem hiba, javaslat)

„Jövő hétvégére” és „ketten” esetén a rendszer pontos dátumot, illetve felnőttszámot kérdez vissza – biztonságos, jóváhagyott szabály nincs a relatív dátum feloldására.
