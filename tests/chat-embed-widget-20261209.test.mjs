// Owner 2026-12-09: prepare the website chat (sarberkito.hu) - loader, guest window, frame policy. Not live yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {widgetLanguage,WIDGET_TEXT,widgetIsTest} from '../sarberki-chatbot-project/widget-config.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('page language maps to the chat language',()=>{
 for(const [v,want] of [['hu','hu'],['hu-HU','hu'],['de-DE','de'],['en-US','en'],['EN','en'],['sl','si'],['sl-SI','si'],['si','si'],['fr','auto'],['',"auto"],[null,'auto'],['<x>','auto']])
  assert.equal(widgetLanguage(v),want,String(v));
});
test('every language has all window texts and the site privacy page',()=>{
 for(const l of ['hu','de','en','si']){
  for(const k of ['subtitle','close','input','placeholder','testNote','privacy','privacyLink','privacyUrl'])assert.ok(WIDGET_TEXT[l][k],l+' '+k);
  assert.equal(WIDGET_TEXT[l].privacyUrl,'https://sarberkito.hu/adatvedelmi-nyilatkozat/');
 }
});
test('test notice on the TEST host and unknown hosts; hidden only on another https chat host',()=>{
 assert.equal(widgetIsTest('https://leafy-chimera-2403e5.netlify.app'),true);assert.equal(widgetIsTest('null'),true);assert.equal(widgetIsTest(''),true);
 assert.equal(widgetIsTest('https://chat.sarberkito.hu'),false);
});
test('the window is guest-only: no operator view, no capacity tools',()=>{
 const html=read('sarberki-chatbot-project/widget.html');
 assert.match(html,/audience:'guest'/);
 assert.doesNotMatch(html,/audience:'operator'|capacityProvider|operator-session|version-status/);
 assert.match(html,/noindex/);
});
test('only the Sárberki website may frame the window',()=>{
 const toml=read('netlify.toml');
 const block=toml.split('[[headers]]').find(b=>b.includes('for = "/sarberki-chatbot-project/widget.html"'));
 assert.ok(block);
 assert.match(block,/Content-Security-Policy = "frame-ancestors 'self' https:\/\/sarberkito\.hu https:\/\/www\.sarberkito\.hu"/);
});
test('loader: lazy frame, origin-checked close, no cookies or storage',()=>{
 const js=read('chat-embed.js');
 assert.match(js,/sarberki-chatbot-project\/widget\.html\?lang=/);
 assert.match(js,/e\.origin===origin/);
 assert.match(js,/e\.source===frame\.contentWindow/);
 assert.doesNotMatch(js,/document\.cookie|localStorage|sessionStorage|fetch\(|XMLHttpRequest/);
 assert.match(js,/if\(!frame\)\{frame=document\.createElement\('iframe'\)/);
});
test('the static build publishes the window and the loader',()=>{
 const build=read('scripts/build-static.cjs');
 assert.match(build,/'widget\.html','widget-config\.mjs'/);
});
test('website window: automatic language that greets in the page language and follows the guest',async()=>{
 const {createChatInquirySession}=await import('../sarberki-chatbot-project/chat-session.mjs');
 const s=createChatInquirySession({language:'auto',startLanguage:'de'});
 assert.equal(s.languageMode,'auto');assert.equal(s.language,'de');
 s.reset();assert.equal(s.language,'de');
 assert.equal(createChatInquirySession({language:'auto',startLanguage:'sl'}).language,'si');
 assert.equal(createChatInquirySession({language:'auto',startLanguage:'xx'}).language,'hu');
 assert.equal(createChatInquirySession({language:'en',startLanguage:'de'}).language,'en');
 const html=read('sarberki-chatbot-project/widget.html');
 assert.match(html,/language:'auto',startLanguage:/);
});
