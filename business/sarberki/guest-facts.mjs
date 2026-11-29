// Central, versioned guest facts – ONE source for the phone AI (ElevenLabs → voice-turn), the web chat and the e-mail
// assistant. Owner-approved only; nothing is invented (no fee for Wi-Fi/AC, no per-type differences, no heating, no
// exact buffet hours). The deterministic engine adds the matching answer as an approved knowledge line (like the fishing
// rules), and the chat/phone language model gets the same lines (shared-core/chat-assist.mjs) – no copy to maintain.
export const GUEST_FACTS_VERSION='2026-11-29.2';
export const GUEST_FACTS=Object.freeze([
 {id:'wifi',approved:'owner 2026-11-28 (#9 7246381404; earlier owner 2026-11-18)',
  ask:/wi-?\s?fi|wlan|internet/iu,
  text:{hu:'Van Wi-Fi.',de:'Es gibt WLAN.',en:'Wi-Fi is available.',si:'Na voljo je Wi-Fi.'}},
 {id:'airConditioning',approved:'owner 2026-11-28 (#9 7246381404; earlier owner 2026-11-18)',
  ask:/klím|klima(?!t)|légkond|legkond|air[\s-]*con|klimaanlage|klimatsk|(?<!\p{L})ac(?!\p{L})/iu,
  text:{hu:'Van klíma.',de:'Es gibt eine Klimaanlage.',en:'There is air conditioning.',si:'Na voljo je klimatska naprava.'}},
 {id:'supermarket',approved:'owner 2026-11-28 (#9 7246381404)',
  ask:/(?<!\p{L})bolt|üzlet|uzlet|szupermarket|(?<!\p{L})spar(?!\p{L})|bevásárl|bevasarl|vásárolni|vasarolni|supermarket|grocer|(?<!\p{L})shop(?:s|ping)?(?!\p{L})|einkauf|supermarkt|(?<!\p{L})laden(?!\p{L})|lebensmittel|trgovin|nakup/iu,
  text:{hu:'A horgásztótól 1 km-en belül SPAR szupermarket található.',de:'Weniger als 1 km vom Angelsee entfernt gibt es einen SPAR-Supermarkt.',
   en:'There is a SPAR supermarket within 1 km of the fishing lake.',si:'Manj kot 1 km od ribnika je supermarket SPAR.'}},
 {id:'buffet',approved:'owner 2026-11-28 (#9 7246381404); owner 2026-11-29: „büfé és étterem igazából … lehet akár büfének mondani, vagy étteremnek is” – one place',
  ask:/büfé|bufé|bufe(?!\p{L})|étterem|etterem|meleg\s*étel|meleg\s*etel|melegkonyh|hol\s+(?:lehet\s+)?enni|ennivaló|restaurant|snack\s*bar|buffet|hot\s+(?:food|meals?)|where\s+(?:can\s+we\s+|to\s+)?eat|imbiss|gaststätte|warme\s+küche|warmes\s+essen|restavracij|(?<!\p{L})bife|topl\p{L}*\s+(?:hran|obrok|kuhinj)/iu,
  text:{hu:'Áprilistól októberig a horgásztó területén melegkonyhás büfé-étterem működik.',de:'Von April bis Oktober gibt es auf dem Gelände des Angelsees ein Imbiss-Restaurant mit warmer Küche.',
   en:'From April to October a snack bar and restaurant serving hot food operates on the fishing lake grounds.',si:'Od aprila do oktobra na območju ribnika deluje bife-restavracija s toplo kuhinjo.'}}
]);
const LANGS=['hu','de','en','si'];
// The approved answers to what the guest asked, in the reply language (none when nothing matches).
export function guestFactAnswers(text='',language='hu'){
 const lang=LANGS.includes(language)?language:'hu',t=String(text||'');
 return GUEST_FACTS.filter(f=>f.ask.test(t)).map(f=>f.text[lang]);
}
// Every approved line in one language (the language model's knowledge list).
export function guestFactLines(language='hu'){const lang=LANGS.includes(language)?language:'hu';return GUEST_FACTS.map(f=>f.text[lang]);}
