# Chatbot – nyitott kérdések a tulajdonosnak

A chatbot csak jóváhagyott tényből válaszol. Az alábbiakra nincs jóváhagyott adat, ezért most „munkatársunk segít” a válasz.
A tulajdonos válasza után a tény bekerül a tudásbázisba (`shared-core/chat-assist.mjs`), és a kérdéssor újrafut
(`node scripts/chat-question-battery.mjs --live`).

Forrás: kérdéssor 2026-11-15 (102 kérdés) és 2026-11-16 (+40 nehezebb kérdés), célzott foglalási forgatókönyvek (26/26 jó).

## Szállás, felszereltség
1. ✅ **Van wifi.** (tulajdonos 11-18)
2. ✅ **Van TV és légkondi.** (tulajdonos 11-18)
3. ✅ **Van konyha, lehet főzni, mikró is van.** (tulajdonos 11-18; hűtő/kávéfőző nem megerősítve)
4. ✅ **Van ágynemű és törölköző, nem kell külön fizetni.** (tulajdonos 11-18)
5. ✅ **Van külön kialakított grillezési lehetőség.** (tulajdonos 11-18)
6. ✅ **Gyerekágy és etetőszék nincs.** (tulajdonos 11-18)
7. ✅ **Későbbi kijelentkezés: egyedi elbírálás, foglaltságtól függ.** (tulajdonos 11-18)

## Árak, fizetés
8. ✅ **Helyszínen bankkártya, készpénz és SZÉP-kártya; az előleg csak banki átutalással.** (tulajdonos 11-18; SZÉP a 2027-es árlistában is)
9. ✅ **Hivatalos 2027-es árlista:** alaplétszám felett +10 000 Ft/fő/éj, főszezonban +11 000 Ft/fő/éj, a férőhelyig.
10. ✅ **0–2 év ingyenes; 3–8 év 5 000 Ft/fő/éj az alaplétszám felett; 9 évtől felnőttár.** Forrás: a legutóbbi tulajdonosi szabály (2026-11-09, `docs/PREVIO-GYEREKAR-JAVASLAT-2026-11-09.md`; az árkalkulátor is így számol), egyezik a tulajdonos 11-18-i „3 éves kortól fizet” válaszával. (11-18-án először tévesen a régebbi, 10-26-i „0–3 ingyenes” változat került be – javítva.)
11. Lehet-e foglalás dátumát módosítani, és milyen feltétellel?

## Horgászat
12. ✅ **Lehet éjszaka horgászni.** (tulajdonos 11-18)
13. ✅ **2 bottal.** (tulajdonos 11-18)
14. ✅ **Csónakból nem; etetőhajóval (robothajó) lehet etetni.** (tulajdonos 11-18)
15. ✅ **A recepción.** (tulajdonos 11-18)
16. ✅ **A rekord tóba nagyobb méretű halakat telepítettek; ebben különbözik a normál tótól.** (tulajdonos 11-18)
17. ✅ **A hivatalos gyermekjegy-árak maradnak** (fishing-rules.mjs); a tulajdonos 11-18-án jelezte, hogy a „nem kell” válasz téves volt.
18. ✅ **Nem szállóvendég is vehet napijegyet.** (tulajdonos 11-18)

## Környék, egyéb
19. ✅ **Áprilistól októberig melegkonyhás büfé-étterem a horgásztó területén (egy hely, büfének és étteremnek is mondható).** (tulajdonos 11-18, 11-28, 11-29) – `business/sarberki/guest-facts.mjs`
20. ✅ **1 km-en belül bevásárlóközpont (Penny, SPAR).** (tulajdonos 11-18)
21. ✅ **Játszótér van.** (tulajdonos 11-18)
22. ✅ **A tóban nem lehet fürödni; 1 km-re városi strand és termálfürdő.** (tulajdonos 11-18)
23. ✅ **Hétvégén halászlé- és lángossütés; külön vendégprogram nincs.** (tulajdonos 11-18)

## Ellenőrizendő (a modell következtetett)
24. ✅ **Macska is hozható.** (tulajdonos 11-18)
25. ✅ **Hivatalos forrás szerint igen:** a Previo-voucher 14:00–2:00 bejelentkezést ír, a recepció 24 órás (szabalyok.txt 2.2a). Nincs ellentmondás, nem kérdezzük újra.

## Később megjelölendő (tulajdonos 2026-12-10: „később megjelölendő kérdésként mentsd el … majd utólag korrigáljuk”)
26. ✅ **Főszezon vége:** a 2027-es árlista számít (07-01 – 08-22 utolsó feláras éjszakával); évenként 1–2 nap eltérés természetes, a 2026-os 08-20 nem módosítandó. A rendszer így számol. (tulajdonos 2026-12-10)
27. ❓ **Kempingárak a vendégnek:** a 2027-es díjtábla megvan (sátor/lakókocsi/autó/motor 2 200, lakóautó 3 600, áram 2 600 Ft/nap, 1 850 Ft/fő/nap, villanyautó-töltés 26 000 Ft/24 óra, IFA nélkül). Mondja-e el a rendszer, ha rákérdeznek? Addig árat nem mond.
28. ❓ **Kutyadíj a kempingben:** van-e, és mennyi (a tulajdonos szerint valószínűleg nincs, nem lényeges). Addig a kempingválasz csak annyit mond: kutyát lehet hozni.
29. ❓ **Stég a különálló két fős háznál:** van-e. Addig: „nincs jóváhagyott adat”.
30. ❓ **Különálló ház dézsája:** a „külön bérelhető” a többi házhoz igazítva került be; ha az árban benne van, javítandó.

---
Állapot: a válaszokat a tulajdonos napi összefoglalóban adja meg; minden válasz után a tényt beírjuk és a kérdéssor újrafut.
