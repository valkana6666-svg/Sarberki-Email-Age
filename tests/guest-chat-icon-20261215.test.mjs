// Owner 2026-12-15: the guest chat gets its own home-screen icon; the blue icon stays the operator chatbot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('guest chat: own manifest, name and icons; operator manifest unchanged',()=>{
 const g=JSON.parse(read('sarberki-chatbot-project/guest.webmanifest')),o=JSON.parse(read('sarberki-chatbot-project/manifest.webmanifest'));
 assert.equal(g.start_url,'/sarberki-chatbot-project/widget.html');assert.notEqual(g.id,o.id);assert.equal(o.start_url,'/sarberki-chatbot-project/index.html');
 for(const i of g.icons)assert.ok(existsSync(new URL('../sarberki-chatbot-project/'+i.src.slice(2),import.meta.url)),i.src);
 const html=read('sarberki-chatbot-project/widget.html');
 assert.match(html,/<link rel="manifest" href="\.\/guest\.webmanifest">/);assert.match(html,/apple-mobile-web-app-title" content="Vendég chat"/);
 assert.match(html,/href="\.\/icons\/guest-apple-touch-icon\.png"/);
 assert.match(read('scripts/build-static.cjs'),/'guest\.webmanifest'/);
});
