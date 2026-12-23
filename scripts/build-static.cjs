// Publish app assets only. Environment variables are never interpolated.
const fs = require('node:fs');
const path = require('node:path');
require('./write-build-info.cjs');
const live=require('./live-site-functions.cjs');
const output = path.resolve('dist');
fs.rmSync(output, {recursive:true, force:true});
fs.mkdirSync(output);
const allowedDirectories = new Set(['business','guest-reply','shared-core','price-source','sarberki-chatbot-project','napi-kezelo','indito']);
const chatbotAssets = new Set(['index.html','widget.html','widget-config.mjs','chat-session.mjs','chat-view.mjs','chat-capacity-client.mjs','chat-request-client.mjs','chat-assist-client.mjs','remote-chat-client.mjs','inquiry-preview.mjs','operator-session.mjs','version-status.mjs','manifest.webmanifest','guest.webmanifest','icons']);
const dailyAssets = new Set(['index.html','napi.mjs','napi-email.mjs','email-visibility.mjs','napi-view.mjs','napi-next.mjs','staff-request-link.mjs','napi.css','penzugy.html','penzugy.mjs','penzugy-view.mjs','manifest.webmanifest','icons']);
// Owner 2026-11-14: static launcher (logo, two links, manifest, icons) - nothing else from that folder.
const launcherAssets = new Set(['index.html','logo.svg','manifest.webmanifest','icons']);
function copyDirectory(source, relative='') {
 for (const entry of fs.readdirSync(source,{withFileTypes:true})) {
  const rel=path.join(relative,entry.name);
  if(relative==='sarberki-chatbot-project'&&!chatbotAssets.has(entry.name))continue;
  if(relative==='napi-kezelo'&&!dailyAssets.has(entry.name))continue;
  if(relative==='indito'&&!launcherAssets.has(entry.name))continue;
  if(['napi-kezelo/icons','sarberki-chatbot-project/icons','indito/icons'].includes(relative)&&!['icon-192.png','icon-512.png','apple-touch-icon.png'].includes(entry.name)&&!(relative==='sarberki-chatbot-project/icons'&&['guest-icon-192.png','guest-icon-512.png','guest-apple-touch-icon.png'].includes(entry.name)))continue;
  if(/\.(?:png|webmanifest)$/.test(entry.name)&&!relative.startsWith('sarberki-chatbot-project')&&!relative.startsWith('napi-kezelo')&&!relative.startsWith('indito')&&!(relative===''&&entry.name==='operator.webmanifest'))continue;
  if(entry.isSymbolicLink()) continue;
  if(entry.isDirectory()) {
   if(relative==='' && !allowedDirectories.has(entry.name))continue;
   if(entry.name==='fixtures')continue;
   copyDirectory(path.join(source,entry.name),rel);
  } else if(live.isLiveBuild(process.env) && live.LIVE_STATIC_SKIP.includes(rel.split(path.sep).join('/'))) {
   continue;
  } else if(entry.isFile() && /\.(?:html|m?js|css|svg|txt|webmanifest|png)$/.test(entry.name) && !/\.test\./.test(entry.name) && !/(?:^server-|^supabase-case-repository|^price-server|^recorded-previo-test)/.test(entry.name)) {
   if(/^isolated-persistent-(?:runtime|http)\.mjs$/.test(entry.name)||entry.name==='operator-cookie-session.mjs'||entry.name==='cloud-synthetic-approval.mjs')continue;
   fs.mkdirSync(path.dirname(path.join(output,rel)),{recursive:true});
   fs.copyFileSync(path.join(source,entry.name),path.join(output,rel));
  }
 }
}
copyDirectory('.');
// Live site: only the V1 functions are bundled (scripts/live-site-functions.cjs).
if(live.isLiveBuild(process.env))console.log('Live build: removed functions',live.pruneLiveFunctions(path.resolve('netlify/functions'),process.env).length);
