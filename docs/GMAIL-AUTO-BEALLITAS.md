# Tartós Gmail-hozzáférés az automatikus e-mailes TEST-lánchoz – tulajdonosi lépések (2026-12-08)

Engedély: PERM-20261207-EMAIL-AUTO. Ezt a beállítást Work nem tudta elvégezni, mert a Google Cloud oldala az ő böngészőjében nem nyílik meg (#9 7507504023).

Számítógépről, nagyjából 10 perc alatt elvégezhető.

**Titkos értéket (kliens-titok, frissítő token) ne írj chatbe, GitHubra vagy a #9-be.** Csak a Google-oldalon és a Netlify-ban jelenjenek meg.

## 1. Google Cloud: saját OAuth-kliens a szerverhez
1. Nyisd meg a https://console.cloud.google.com/apis/credentials oldalt. Jelentkezz be azzal a Google-fiókkal, amelyikhez a meglévő Sárberki-projekt tartozik: abban van a `233144344335-…apps.googleusercontent.com` azonosítójú kliens.
2. Felül ellenőrizd, hogy ez a projekt van-e kiválasztva.
3. Hozd létre az új klienst:
   1. Kattints a **+ Create credentials → OAuth client ID** gombra.
   2. Application type: **Web application**. Name: `Sarberki email-auto TEST`.
   3. Az **Authorized redirect URIs** mezőbe írd be: `https://developers.google.com/oauthplayground`
   4. Kattints a **Create** gombra.
4. A felugró ablakból másold ki a **Client ID** és a **Client secret** értékét. Ezekre a 2. és a 3. lépésben lesz szükség.

## 2. Hozzáférés a tesztpostafiókhoz (frissítő token)
1. Nyisd meg a https://developers.google.com/oauthplayground oldalt.
2. Állítsd be a saját klienst:
   1. Kattints a jobb felső fogaskerékre.
   2. Pipáld be a **Use your own OAuth credentials** lehetőséget.
   3. Illeszd be az 1. lépésben kimásolt Client ID-t és Client secretet.
3. Válaszd ki a jogosultságokat:
   1. Bal oldalt a „Input your own scopes” mezőbe írd be ezt a két címet, szóközzel elválasztva:
      `https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send`
   2. Kattints az **Authorize APIs** gombra.
4. Jelentkezz be, és add meg a hozzáférést:
   1. Bejelentkezéskor **a `sarberkiprojecttest@gmail.com` fiókot** válaszd.
   2. Ha „Google hasn’t verified this app” üzenet jön, kattints az **Advanced → Go to … (unsafe)** lehetőségre. Ez a saját alkalmazásod, ezért ez rendben van.
   3. Engedélyezd mindkét hozzáférést.
5. Kérd le a tokent:
   1. Kattints az **Exchange authorization code for tokens** gombra.
   2. Másold ki a **Refresh token** értékét. Erre a 3. lépésben lesz szükség.

**Ne legyen 7 napos lejárat:** a Google Cloudban nyisd meg az **OAuth consent screen** (vagy **Audience**) oldalt. Ha a Publishing status **Testing**, kattints a **Publish app** gombra (→ In production).
- Testing módban a frissítő token 7 nap után lejár.
- Ellenőrzés nélkül is működik a saját fiókokra; bejelentkezéskor csak a fenti figyelmeztetés jelenik meg.
- Ha a publikálás után a 2. lépésben kapott token mégsem működik, a 2. lépést egyszer meg kell ismételni.

## 3. Netlify: a három érték a TEST-oldalra
1. Nyisd meg a Netlify-t, és lépj be a **leafy-chimera-2403e5** oldal beállításaiba: Site configuration → **Environment variables** → **Add a variable**.
2. Vedd fel egyenként az alábbi hármat:

| Kulcs | Érték |
|---|---|
| `GMAIL_AUTO_CLIENT_ID` | az 1. lépés Client ID-ja |
| `GMAIL_AUTO_CLIENT_SECRET` | az 1. lépés Client secretje |
| `GMAIL_AUTO_REFRESH_TOKEN` | a 2. lépés Refresh tokenje |

   Mindhárom változónál ezeket a beállításokat használd:
   - Scopes: **Functions**.
   - Values: **Production** kontextus (vagy „Same value for all deploy contexts”).
   - Ha felajánlja, pipáld be: **Contains secret values**.
3. **Még ne** vedd fel az `EMAIL_AUTO` változót.

## 4. Utána
1. Írd meg Claude-nak: „Kész a Gmail-beállítás.” Claude egy TEST-kiadással érvényesíti a változókat.
2. Az élő próbához vedd fel az `EMAIL_AUTO` = `test-only` változót, majd jelezd Claude-nak. Leállítás: az `EMAIL_AUTO` törlése, ez egyetlen lépés.
3. A próba menete a `valkana6666@gmail.com` címről:
   1. hiányos levél a tesztpostafiókba;
   2. pótlás;
   3. ajánlat;
   4. „Elfogadom”;
   5. 48 órás opció a Previo 73521 TEST-ben.
