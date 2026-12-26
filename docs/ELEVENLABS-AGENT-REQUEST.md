# ElevenLabs TEST agent – beállítási kérések (Claude)
Tulajdonos 2026-11-25: „csináld meg”, „Megadom az engedélyt”. Hang: David; eszköz: sarberki_reply → voice-turn; telefonszám és publikálás nincs.

create-or-update 2026-11-25

update 2026-11-26: saját ElevenLabs-prompt (docs/V3-ELEVENLABS-PROMPT.md) + sarberki_request → voice-request (PERM-20261126-VOICE-OPTION)

update 2026-11-26b: prompt 8. pont – újrakérésnél „lassan és tagoltan” (tulajdonos)

update 2026-11-26c: hívás max. 5 perc + caller_id a sarberki_reply-ban (tesztvonal-szűrés, tulajdonos)

update 2026-11-26d: név + e-mail, számjegyenkénti visszaolvasás, foglalási szándéknál is sarberki_reply (tulajdonosi hívás conv_2601…)

update 2026-11-27a: beszédfelismerő-szótár (horgászjegy, napijegy, rekord tó…)

update 2026-11-27b: a cím visszaolvasását a szerver végzi (sarberki_request preview), a modell nem betűz

update 2026-11-27c: telefonszám-mező (phone) a sarberki_request-ben; csak hiányzó/rejtett hívószámnál vagy másik számnál

update 2026-11-27d: booked mező a sarberki_reply-ban, add_hot_tub művelet a sarberki_request-ben, prompt 12–13. pont

update 2026-11-27e: prompt 13. pont – a dézsa napjainak külön megadása is add_hot_tub
update 2026-11-27f: prompt 13. pont – a dézsa időpontjának külön megadása is add_hot_tub
update 2026-11-27g: conversation_id + conversation_history (system__conversation_history) a sarberki_reply-ban, conversation_history a sarberki_request-ben – teljes beszélgetés a napi kezelőbe
update 2026-11-28: a tárolt beállítás újra-feltöltése (tulajdonos: „mentődjenek el ezek a beállítások”)
Request 2026-11-28 (owner: „aktualizáld az agentet”): update the TEST agent (prompt/tools), voice kept.
Request 2026-11-28 (Nagy Sándor call fixes + ASR keyword sarberkito).
Request 2026-11-29 (owner: „Jóvá hagyom”): update the existing ElevenLabs TEST agent prompt and accepted_total schema for the checked loyalty quote.
Request 2026-12-02 (owner: „kapcsold be a nyelveket”): German and English language presets + automatic language detection on the existing TEST agent; voice unchanged.
Request 2026-12-02 (2): language detection as a system tool in the tools list (the built_in_tools form was not kept).
Request 2026-12-02 (3) (owner: „Ha szlovén nem szerepel, állítsd horvátra”): Croatian language preset for Slovenian callers.

update 2026-12-06: prompt 14. pont – dézsa-kitérő után a már megadott névvel/e-mail-címmel „igen” → sarberki_request consent (tulajdonosi hívás 11:40)
- 2026-12-06 (ismerős hívásai 14:13/14:19): sarberki_reply és sarberki_request `disable_interruptions:true` – a hívó hangja nem szakítja meg a futó választ (eddig „Tool execution was abandoned due to user input” → csend).
- 2026-12-06 tulajdonos („Igen emeld”): hívás felső határa 300 → 600 másodperc (10 perc).
- 2026-12-07 tulajdonos („Minden legyen előkészítve az utolsó pillanatos bekötésig”): staff-transfer dry-run – ideiglenes próbaagent (fiktív tesztszám, telefonvonal nélkül), beolvasás, azonnali törlés; a TEST agent változatlan.
- 2026-12-07 staff-transfer dry-run (2): átkapcsoló eszköz a tools listában is, DTMF-bemenet.
- 2026-12-13 (napi AI-ellenőrzés első futása): a TEST agent modellje (gemini-2.5-flash) kivezetés alatt, megszűnési dátum 2026-11-30, a platform már részben a helyettesítőt futtatja → átállás az ElevenLabs által javasolt utódra: gemini-3.5-flash. Minden más beállítás változatlan.
- 2026-12-15 tulajdonosi teszthívás után: sarberki_request várakozás 20 → 60 s (a végleges rögzítés + ellenőrző levél 20 s fölött volt); prompt 5. pont: végleges rögzítés hibájánál „nézze meg a postafiókját…”; 11. pont: nincs „munkatársunk küldi/megerősíti”. Minden más beállítás változatlan.
- 2026-12-15 második teszthívás után (félrehallott e-mail-cím): prompt 10. pont – EMAIL_SPELL válasznál a hívó betűzését kell átadni és újra visszaolvastatni. Minden más beállítás változatlan.
- 2026-12-15 tulajdonosi kérés: ha a hívó szerint a visszaolvasott e-mail-cím rossz, az AI betűzést kér, és a betűzést szó szerint adja át (prompt 9. pont). Minden más beállítás változatlan.
- 2026-12-15 tulajdonosi kérés: a visszaolvasott címre adott bármilyen tagadó, javító vagy bizonytalan válasz is betűzéskérést indít (prompt 9. pont, példákkal). Minden más beállítás változatlan.
- 2026-12-24 tulajdonosi engedély („Igen tedd ki”): prompt 0. pont – a modell soha nem beszél a hívó helyett, a kérdéssel végződő reply után vár (05:33-as hívás). Minden más beállítás változatlan.
- 2026-12-26 tulajdonosi engedély („Igen add ki”): prompt 9. pont – ha a hívó azt kéri, hogy az AI betűzze újra a címet („betűzd ki még egyszer”, félrehallva „tűzd el”), a sarberki_request preview-val újra betűz, a hívót nem kéri betűzésre (12-26-i hívás). Minden más beállítás változatlan.
