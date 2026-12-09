/* Sárberki website chat loader (owner 2026-12-09). One line on sarberkito.hu:
   <script src="https://<chat host>/chat-embed.js" defer></script>
   It adds a chat button (bottom right) and opens the guest chat window (widget.html) from the chat host in a frame.
   No cookies, no tracking, nothing loaded until the visitor clicks. The page language (WPML <html lang>) sets the chat
   language. The chat host only allows itself to be framed by sarberkito.hu (Content-Security-Policy frame-ancestors). */
(function(){
 'use strict';
 if(window.__sarberkiChat)return;window.__sarberkiChat=true;
 var script=document.currentScript,base=new URL('.',script&&script.src?script.src:location.href);
 var origin=base.origin;
 var raw=(document.documentElement.getAttribute('lang')||navigator.language||'hu').toLowerCase().slice(0,2);
 var lang=raw==='de'||raw==='en'||raw==='hu'?raw:(raw==='sl'||raw==='si')?'si':'hu';
 var T={hu:{open:'Kérdése van? Chat',close:'Chat bezárása'},de:{open:'Fragen? Chat',close:'Chat schließen'},
  en:{open:'Questions? Chat',close:'Close chat'},si:{open:'Vprašanja? Klepet',close:'Zapri klepet'}}[lang];
 var css='#sarberki-chat-btn{position:fixed;right:18px;bottom:18px;z-index:2147483000;display:flex;align-items:center;gap:8px;'+
  'background:#ff7a00;color:#0c2263;border:0;border-radius:999px;padding:12px 18px;font:700 15px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;'+
  'box-shadow:0 4px 16px rgba(0,0,0,.35);cursor:pointer}#sarberki-chat-btn:hover{background:#ff9d3d}#sarberki-chat-btn:focus-visible{outline:3px solid #0c2263;outline-offset:2px}'+
  '#sarberki-chat-btn svg{width:22px;height:22px}'+
  '#sarberki-chat-frame{position:fixed;right:18px;bottom:84px;z-index:2147483001;width:380px;height:600px;max-height:calc(100vh - 110px);'+
  'border:0;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.45);background:#0f2a7a}'+
  '@media (max-width:640px){#sarberki-chat-frame{right:0;bottom:0;width:100%;height:100%;max-height:none;border-radius:0}'+
  '#sarberki-chat-btn.open{display:none}}';
 var style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
 var btn=document.createElement('button');btn.type='button';btn.id='sarberki-chat-btn';btn.setAttribute('aria-expanded','false');
 btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg>';
 var label=document.createElement('span');label.textContent=T.open;btn.appendChild(label);
 var frame=null;
 function open(){
  if(!frame){frame=document.createElement('iframe');frame.id='sarberki-chat-frame';frame.title='Sárberki chat';
   frame.src=new URL('sarberki-chatbot-project/widget.html?lang='+lang,base).href;
   frame.setAttribute('allow','');frame.setAttribute('referrerpolicy','strict-origin');document.body.appendChild(frame);}
  frame.hidden=false;btn.classList.add('open');btn.setAttribute('aria-expanded','true');label.textContent=T.close;
 }
 function close(){if(frame)frame.hidden=true;btn.classList.remove('open');btn.setAttribute('aria-expanded','false');label.textContent=T.open;btn.focus();}
 btn.addEventListener('click',function(){frame&&!frame.hidden?close():open();});
 window.addEventListener('message',function(e){if(e.origin===origin&&frame&&e.source===frame.contentWindow&&e.data&&e.data.type==='sarberki-chat:close')close();});
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&frame&&!frame.hidden)close();});
 function mount(){document.body.appendChild(btn);}
 document.body?mount():document.addEventListener('DOMContentLoaded',mount);
})();
