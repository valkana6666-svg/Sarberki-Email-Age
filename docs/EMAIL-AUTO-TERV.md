# Automatikus e-mailes TEST-lánc – terv (Claude, 2026-12-07)
Engedély: PERM-20261207-EMAIL-AUTO (AGENTS.md, `docs/V1-ALLAPOT.md`), feladat: ChatGPT #9 7492867385. Kizárólag `valkana6666@gmail.com` ↔ `sarberkiprojecttest@gmail.com`, kitalált adat, Previo 73521.

## Meglévő elemek (újrahasznosítás, nincs párhuzamos motor)
- Levélértelmezés és szálon belüli adatmegőrzés: `createBookingCaseStore` (memóriában, a szál összes vendéglevele sorban) + `extractServerMessage`.
- Válaszlevél (hiányzó adatok kérése / tájékoztatás): `serverInquiryOptions` + `emailDraftWithCapacity` (friss Previo TEST-kapacitással).
- Ajánlat ár + szabad ház + alternatívák: `buildChatOffer` (ugyanaz, mint a chatben), elfogadás: a közös `ACCEPT` minta.
- Igény mentése a napi kezelőbe: `createIntakeRequest` (új csatorna: `email`), 48 órás opció: `prefillChatBooking` (csatorna `email`, kapcsoló `EMAIL_AUTO`), Pushover: `notifyOperator`.
- Küldés: a meglévő Gmail-válasz a szálban (`server-test-mailbox-send` mintája), egy címzett, Cc/Bcc nélkül.

## Új elem (egy ütemezett függvény, `EMAIL_AUTO=test-only`, alapból KI)
5 percenként: tartós tesztpostafiók-token (Work: `GMAIL_AUTO_*`) → a `valkana6666@gmail.com` szálai az elmúlt 7 napból → szálanként a legutolsó üzenet:
1. Csak ha a legutolsó üzenet a vendégé (a saját válasz után nincs teendő), feladó pontosan az engedélyezett cím, címzett csak a tesztpostafiók, nincs Cc/Bcc, nem automatikus levél (Auto-Submitted, List-*, Precedence), és a Google hitelesítése rendben (`Authentication-Results`: SPF/DKIM pass a gmail.com-ra – feladóhamisítás ellen).
2. Idempotencia a Gmail-szálban: minden válaszunk `X-Sarberki-Auto: <vendéglevél-azonosító>` fejlécet visel; ha a szálban már van ilyen, nem küldünk újra (időtúllépés után sem). Szálanként legfeljebb 8 automatikus válasz (hurokvédelem).
3. Hiányos igény → csak a hiányzó adatok kérése. Teljes igény → friss kapacitás és ár, ajánlat (`X-Sarberki-Offer: <összeg>`). Elfogadás az ajánlat után → friss újraszámítás; eltérésnél új ajánlat új elfogadással; egyezésnél igény a napi kezelőbe + pontosan egy 48 órás opció + visszaolvasás + Pushover + válasz („opció rögzítve, munkatársunk megerősíti”).
4. Bármely bizonytalan válasz (Gmail/Previo/tároló) → nincs küldés, a következő futás újra ellenőriz; ismeretlen küldési kimenet → a szálban lévő fejléc dönt.

## Bizonyítás
Egységtesztek + negatív tesztek (idegen feladó, Cc, saját levél, automatikus levél, hamisított feladó, ismételt futás, ismeretlen kimenet, árváltozás). Élő: tulajdonosi Gmail-szál hiányos → pótlás → ajánlat → elfogadás → opció, build-SHA és Previo-visszaolvasás a #9-ben.
