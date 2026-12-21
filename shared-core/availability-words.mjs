// Owner 2026-12-21: „van-e kiadó faház, szabad faház, üres faház, ennek mindenféle szinonimáját ismerje föl a rendszer”.
// One list of ways to ask „is there a free place?” (HU/DE/EN/SI), shared by the chat, the phone and the e-mail
// decision so they all route the question the same way: ask for dates and guests, then check real availability.
export const AVAILABILITY_WORDS=[
 // Hungarian: szabad, kiadó, üres, elérhető, foglalható, kapacitás, „van még hely/szoba/ház”, betelt/tele, „tudnak szállást adni”
 'szabad','kiadó','kiado','(?<!\\p{L})üres','(?<!\\p{L})ures(?!\\p{L})','elérhető','elerheto','foglalható','foglalhato','kapacit',
 '(?:van|akad|lenne|maradt|volna|lesz)(?:[- ]?e)?\\s+(?:\\p{L}+\\s+){0,3}(?:hely|helyük|helyetek|helyed|szoba|ház|faház|fahaz|szállás|szallas|apartman|hétvége)',
 'betel(?:t|ve|tek)','(?<!\\p{L})tele\\s+(?:van|vannak|vagytok|vannak-e)','telt\\s+ház','foglalt(?:ak)?[- ]?e(?!\\p{L})',
 'tud(?:nak|tok|na|nátok|nának)\\s+(?:\\p{L}+\\s+){0,2}szállást','fogad(?:ni|nak|tok)\\s+(?:\\p{L}+\\s+){0,2}(?:vendég|minket|bennünket)',
 // Owner 2026-12-21 („érdeklődnék, szeretném megkérdezni, érdekelne, megkérdezném … mind arra, hogy van-e szabad
 // faház”): an inquiry or rental wish about a place to stay, in either order, and the bare „érdeklődnék”.
 '(?:érdeklőd|erdeklod|érdekel|erdekel|információ|informacio|bérel|berel|bérbe|kivenn|kiven(?:ni|nénk|nék)|kibérel|kiberel)\\p{L}*[^.?!]{0,60}?(?:faház|fahaz|(?<!\\p{L})ház|(?<!\\p{L})haz(?!\\p{L})|szállás|szallas|szob|apartman|helyet|(?<!\\p{L})hely(?!\\p{L})|kabin|nyaral|pihen)',
 '(?:faház|fahaz|(?<!\\p{L})ház|szállás|szallas|szob|apartman|kabin)\\p{L}*[^.?!]{0,40}?(?:érdeklőd|erdeklod|érdekel|erdekel|bérel|berel|bérbe|kivenn|kibérel)',
 '^\\s*(?:(?:jó\\s+napot|üdvözlöm|szia|sziasztok|helló)[,!.\\s]+)?(?:(?:szeretnék|szeretnénk)\\s+)?(?:érdeklőd\\p{L}*|érdeklődni\\s+szeretnék|érdeklődni\\s+szeretnénk)(?:\\s+(?:szeretnék|szeretnénk|lenne|volna))?[\\s.!?]*$',
 // German / English / Slovenian
 'frei','verfügbar','verfueg','noch\\s+platz','ausgebucht','belegt','vacan','availab','fully\\s+booked','any\\s+(?:room|cabin|space|place)s?\\b','free\\s+(?:room|cabin|house)',
 'prost','razpoložljiv','razpolozljiv','zaseden',
];
export const AVAILABILITY_RE=new RegExp('(?:'+AVAILABILITY_WORDS.join('|')+')','iu');
