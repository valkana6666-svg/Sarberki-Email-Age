// Owner 2026-12-09: the sarberkito.hu website chat (widget.html, opened by /chat-embed.js).
// The test notice shows on the TEST host (and anywhere unknown); only the live chat host hides it. The live host serves
// the chat only after the owner's go-live permission (LIVE_CHAT=on, scripts/live-site-functions.cjs).
export const TEST_CHAT_ORIGIN='https://leafy-chimera-2403e5.netlify.app';
export function widgetIsTest(origin){return origin===TEST_CHAT_ORIGIN||!/^https:\/\//.test(String(origin||''));}
// The page language (WordPress/WPML: hu-HU, en-US, de-DE; Slovene sl/si) → the chat language; anything else: automatic.
export function widgetLanguage(value){
 const v=String(value||'').trim().toLowerCase().slice(0,2);
 return v==='hu'||v==='de'||v==='en'?v:v==='sl'||v==='si'?'si':'auto';
}
const PRIVACY='https://sarberkito.hu/adatvedelmi-nyilatkozat/';
export const WIDGET_TEXT={
 hu:{subtitle:'Kérdezzen bátran!',close:'Bezárás',input:'Üzenet',placeholder:'Írja ide kérdését…',testNote:'Tesztüzem – kérjük, ne adjon meg valódi adatot.',
  privacy:'Az üzenetet a válaszhoz mesterséges intelligencia dolgozza fel.',privacyLink:'Adatvédelem',privacyUrl:PRIVACY},
 de:{subtitle:'Fragen Sie uns!',close:'Schließen',input:'Nachricht',placeholder:'Ihre Frage…',testNote:'Testbetrieb – bitte keine echten Daten eingeben.',
  privacy:'Ihre Nachricht wird für die Antwort mit künstlicher Intelligenz verarbeitet.',privacyLink:'Datenschutz',privacyUrl:PRIVACY},
 en:{subtitle:'Ask us anything!',close:'Close',input:'Message',placeholder:'Type your question…',testNote:'Test mode – please do not enter real data.',
  privacy:'Your message is processed by artificial intelligence to answer it.',privacyLink:'Privacy',privacyUrl:PRIVACY},
 si:{subtitle:'Vprašajte nas!',close:'Zapri',input:'Sporočilo',placeholder:'Vpišite vprašanje…',testNote:'Testni način – prosimo, ne vnašajte resničnih podatkov.',
  privacy:'Vaše sporočilo za odgovor obdela umetna inteligenca.',privacyLink:'Zasebnost',privacyUrl:PRIVACY}};
