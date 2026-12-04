// Server-only. Owner 2026-12-04 („Legyen egy díjbekérő gombunk … amit mi kiküldünk a Sárberkiről”): our own díjbekérő
// (payment request) as a PDF, in the usual layout of a Hungarian/Previo díjbekérő. It is NOT an invoice and is never
// reported anywhere: the invoice and the advance invoice (előlegszámla) stay with Previo (NAV). No dependency: a small
// PDF 1.4 writer with an embedded TrueType font (Identity-H) so Hungarian letters (ő, ű) print correctly.
// TEST: the issuer block is FICTIONAL (AGENTS.md: no live/official data leaves the test system).
import {deflateSync} from 'node:zlib';
import {REGULAR,BOLD} from './server-pdf-fonts.mjs';

const fail=code=>{const e=Error(code);e.code=code;throw e;};

function parseTtf(buf){
 const u16=o=>buf.readUInt16BE(o),i16=o=>buf.readInt16BE(o),u32=o=>buf.readUInt32BE(o),t={};
 for(let i=0;i<u16(4);i++){const o=12+16*i;t[buf.toString('latin1',o,o+4)]=u32(o+8);}
 const upem=u16(t.head+18),bbox=[i16(t.head+36),i16(t.head+38),i16(t.head+40),i16(t.head+42)];
 const asc=i16(t.hhea+4),desc=i16(t.hhea+6),nh=u16(t.hhea+34);
 let sub=null;for(let i=0;i<u16(t.cmap+2);i++){const o=t.cmap+4+8*i;if(u16(o)===3&&u16(o+2)===1&&u16(t.cmap+u32(o+4))===4)sub=t.cmap+u32(o+4);}
 if(sub===null)fail('FONT_INVALID');
 const seg=u16(sub+6)/2,ends=sub+14,starts=ends+2*seg+2,deltas=starts+2*seg,ranges=deltas+2*seg;
 const glyph=cp=>{
  for(let i=0;i<seg;i++){if(u16(ends+2*i)<cp)continue;const s=u16(starts+2*i);if(s>cp)return 0;const ro=u16(ranges+2*i);
   if(!ro)return (cp+u16(deltas+2*i))&0xffff;const g=u16(ranges+2*i+ro+2*(cp-s));return g?(g+u16(deltas+2*i))&0xffff:0;}
  return 0;};
 const scale=v=>Math.round(v*1000/upem);
 return {buf,bbox:bbox.map(scale),asc:scale(asc),desc:scale(desc),glyph,adv:g=>scale(u16(t.hmtx+4*Math.min(g,nh-1)))};
}
let FONTS=null;
const fonts=()=>FONTS||(FONTS={F1:parseTtf(Buffer.from(REGULAR,'base64')),F2:parseTtf(Buffer.from(BOLD,'base64'))});

// A tiny page builder: text (with measured width), lines and filled boxes. Coordinates in points, origin bottom-left.
function page(){
 const f=fonts(),used={F1:new Map(),F2:new Map()},ops=[];
 const glyphs=(font,s)=>[...String(s)].map(ch=>{let g=f[font].glyph(ch.codePointAt(0));if(!g){ch='?';g=f[font].glyph(63);}used[font].set(g,ch);return g;});
 const width=(font,size,s)=>glyphs(font,s).reduce((a,g)=>a+f[font].adv(g),0)*size/1000;
 const n=v=>Number(v.toFixed(2));
 return {used,ops,width,
  text(x,y,s,{font='F1',size=10,align='left',gray=0,rgb=null}={}){
   const w=width(font,size,s),hex=glyphs(font,s).map(g=>g.toString(16).padStart(4,'0')).join('');
   const xx=align==='right'?x-w:align==='center'?x-w/2:x;
   ops.push(`${rgb?rgb+' rg':gray+' g'} BT /${font} ${size} Tf ${n(xx)} ${n(y)} Td <${hex}> Tj ET`);return w;},
  wrap(font,size,s,max){const out=[];let line='';for(const word of String(s).split(/\s+/)){const t=line?line+' '+word:word;if(line&&width(font,size,t)>max){out.push(line);line=word;}else line=t;}if(line)out.push(line);return out;},
  line(x1,y1,x2,y2,w=0.6){ops.push(`0 G ${w} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);},
  box(x,y,w,h,gray=0.94){ops.push(`${gray} g ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f 0 g`);}};
}

function serialize(p,title){
 const f=fonts(),objs=[];
 const stream=(dict,data,raw=null)=>{const z=deflateSync(data);return Buffer.concat([Buffer.from(`<< ${dict} /Length ${z.length} /Filter /FlateDecode${raw!==null?' /Length1 '+raw:''} >>\nstream\n`,'latin1'),z,Buffer.from('\nendstream','latin1')]);};
 const set=(id,b)=>{objs[id-1]=Buffer.isBuffer(b)?b:Buffer.from(b,'latin1');};
 set(1,'<< /Type /Catalog /Pages 2 0 R >>');
 set(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
 set(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 5 0 R /F2 10 0 R >> >> /Contents 4 0 R >>');
 set(4,stream('',Buffer.from(p.ops.join('\n'),'latin1')));
 for(const [font,base,name] of [['F1',5,'SarberkiSans'],['F2',10,'SarberkiSans-Bold']]){
  const ff=f[font],gids=[...p.used[font].keys()].sort((a,b)=>a-b);
  const W=gids.map(g=>`${g} [${ff.adv(g)}]`).join(' ');
  const map=gids.map(g=>`<${g.toString(16).padStart(4,'0')}> <${[...p.used[font].get(g)].map(c=>c.codePointAt(0).toString(16).padStart(4,'0')).join('')}>`);
  const chunks=[];for(let i=0;i<map.length;i+=100)chunks.push(`${map.slice(i,i+100).length} beginbfchar\n${map.slice(i,i+100).join('\n')}\nendbfchar`);
  const cmap=`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
  set(base,`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${base+1} 0 R] /ToUnicode ${base+4} 0 R >>`);
  set(base+1,`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${base+2} 0 R /DW 1000 /W [${W}] /CIDToGIDMap /Identity >>`);
  set(base+2,`<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${ff.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${ff.asc} /Descent ${ff.desc} /CapHeight ${ff.asc} /StemV ${font==='F2'?120:80} /FontFile2 ${base+3} 0 R >>`);
  set(base+3,stream('',ff.buf,ff.buf.length));
  set(base+4,stream('',Buffer.from(cmap,'latin1')));
 }
 const hexTitle='FEFF'+[...title].map(c=>c.codePointAt(0).toString(16).padStart(4,'0')).join('');
 set(15,`<< /Title <${hexTitle}> /Producer (Sarberki) >>`);
 const parts=[Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n','latin1')],offsets=[];let pos=parts[0].length;
 objs.forEach((b,i)=>{offsets.push(pos);const chunk=Buffer.concat([Buffer.from(`${i+1} 0 obj\n`,'latin1'),b,Buffer.from('\nendobj\n','latin1')]);parts.push(chunk);pos+=chunk.length;});
 const xref=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+offsets.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+
  `trailer\n<< /Size ${objs.length+1} /Root 1 0 R /Info 15 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
 parts.push(Buffer.from(xref,'latin1'));
 return Buffer.concat(parts);
}

const huf=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
// doc: {number, issued, due, supplier:{name,lines[],bank,account,iban,swift}, customer:{name,lines[]}, items:[{name,qty,unit,total}],
//       total, reference, notes[], test}
export function proformaPdf(doc){
 const p=page(),L=50,R=545;let y=790;
 p.text(L,y,'DÍJBEKÉRŐ',{font:'F2',size:22});p.text(L,y-16,'Proforma / payment request',{size:9,gray:0.35});
 p.text(R,y+4,'Sorszám / No.: '+doc.number,{font:'F2',size:11,align:'right'});
 p.text(R,y-12,'Kelte / Issued: '+doc.issued,{size:9.5,align:'right'});
 p.text(R,y-25,'Fizetési határidő / Due: '+doc.due,{font:'F2',size:9.5,align:'right'});
 p.text(R,y-38,'Fizetési mód / Payment: banki átutalás / bank transfer',{size:9.5,align:'right'});
 if(doc.test)p.text(L,y-38,'TESZT – nem valódi bizonylat',{font:'F2',size:10,rgb:'0.75 0.1 0.1'});
 y-=70;p.line(L,y,R,y,1);y-=20;
 const col=(x,title,name,lines)=>{let yy=y;p.text(x,yy,title,{font:'F2',size:8.5,gray:0.4});yy-=15;p.text(x,yy,name,{font:'F2',size:11});yy-=14;
  for(const l of lines){p.text(x,yy,l,{size:9.5});yy-=13;}return yy;};
 const s=doc.supplier,c=doc.customer;
 const y1=col(L,'SZÁLLÍTÓ / SUPPLIER',s.name,s.lines),y2=col(305,'VEVŐ / CUSTOMER',c.name,c.lines);
 y=Math.min(y1,y2)-14;
 p.box(L,y-62,R-L,62,0.95);
 p.text(L+10,y-16,'Bank: '+s.bank,{size:9.5});p.text(L+10,y-30,'Számlaszám / Account: '+s.account,{font:'F2',size:9.5});
 p.text(L+10,y-44,'IBAN: '+s.iban+'   SWIFT: '+s.swift,{size:9.5});
 p.text(L+10,y-57,'Közlemény / Reference: '+doc.reference,{font:'F2',size:9.5});
 y-=90;
 p.box(L,y-4,R-L,18,0.9);
 p.text(L+6,y+1,'Megnevezés / Description',{font:'F2',size:9});p.text(370,y+1,'Menny.',{font:'F2',size:9,align:'right'});
 p.text(455,y+1,'Egységár',{font:'F2',size:9,align:'right'});p.text(R-6,y+1,'Összeg',{font:'F2',size:9,align:'right'});
 y-=20;
 for(const it of doc.items){
  const lines=p.wrap('F1',9.5,it.name,280);
  p.text(370,y,String(it.qty),{size:9.5,align:'right'});p.text(455,y,huf(it.unit)+' Ft',{size:9.5,align:'right'});p.text(R-6,y,huf(it.total)+' Ft',{size:9.5,align:'right'});
  for(const l of lines){p.text(L+6,y,l,{size:9.5});y-=13;}
  y-=4;p.line(L,y+6,R,y+6,0.3);
 }
 y-=14;p.text(R-6,y,'Fizetendő / Total due: '+huf(doc.total)+' Ft',{font:'F2',size:13,align:'right'});
 y-=34;
 for(const note of doc.notes){for(const l of p.wrap('F1',8.5,note,R-L)){p.text(L,y,l,{size:8.5,gray:0.3});y-=11.5;}y-=4;}
 return serialize(p,'Díjbekérő '+doc.number);
}

// TEST issuer: fictional on purpose (owner 12-04: nothing official leaves the test system). Live data: owner decision later.
export const TEST_SUPPLIER=Object.freeze({name:'Sárberki Horgásztó – TESZT kiállító',lines:['0000 Tesztváros, Teszt utca 1.','Adószám: 00000000-0-00 (TESZT)'],
 bank:'TESZT Bank (nem valódi)',account:'00000000-00000000-00000000',iban:'HU00 0000 0000 0000 0000 0000 0000',swift:'TESTHUXX'});

const budapest=(iso,withTime)=>{const d=new Date(iso);if(Number.isNaN(d.getTime()))return null;
 const parts=Object.fromEntries(new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
 return `${parts.year}. ${parts.month}. ${parts.day}.`+(withTime?` ${parts.hour}:${parts.minute}`:'');};
const day=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''))?s.replaceAll('-','. ')+'.':null;

// Pure: the díjbekérő facts of one booked case (deposit still open). Everything comes from the stored case.
export function proformaFromCase(record,{supplier=TEST_SUPPLIER,now=new Date(),test=true}={}){
 const data=record?.data||{},b=data.booking||{},v=data.state?.values||{},dep=b.deposit||{};
 if(b.status!=='finalized')fail('PROFORMA_NOT_DUE');
 if(!Number.isSafeInteger(dep.amount)||dep.amount<=0||!budapest(dep.deadlineUtc))fail('PROFORMA_NO_DEPOSIT');
 const name=String(v.name||'').trim();if(!name)fail('NAME_REQUIRED');
 const ref=/^V2-(\d{1,12})$/.exec(String(b.previo?.reference||b.previoReference||''));
 const number=`DB-${budapest(now.toISOString()).slice(0,4)}-${ref?ref[1]:String(record.caseId).slice(3,11).toUpperCase()}`;
 const adults=Number(v.adults)||0,children=Number(v.children)||0;
 const units=Array.isArray(b.units)&&b.units.length?b.units.length+' egység':null;
 const stay=[String(v.unit||'szállás').trim(),day(v.arrival)&&day(v.departure)?day(v.arrival)+' – '+day(v.departure):null,
  adults?adults+' felnőtt'+(children?', '+children+' gyermek':''):null,units].filter(Boolean).join(', ');
 return {number,issued:budapest(now.toISOString()),due:budapest(dep.deadlineUtc,true),supplier,
  customer:{name,lines:[String(v.email||'').trim()].filter(Boolean)},
  items:[{name:`Foglaló${Number.isFinite(dep.pct)?' (a szállásdíj '+dep.pct+' %-a)':''} – ${stay}`,qty:1,unit:dep.amount,total:dep.amount}],
  total:dep.amount,reference:number,test,
  notes:['Ez a díjbekérő nem számla, áfa levonására nem jogosít. A foglaló beérkezése után előlegszámlát állítunk ki. / This is not an invoice; an advance invoice is issued once the deposit has arrived.',
   'Kérjük, a közleményben tüntesse fel a díjbekérő sorszámát. A foglalás a foglaló beérkezése után válik véglegessé. / Please quote the number above as the payment reference.']};
}
export function ownProformaAttachment(record,options){
 const doc=proformaFromCase(record,options);
 return Object.freeze({filename:'dijbekero-'+doc.number+'.pdf',bytes:proformaPdf(doc),number:doc.number,total:doc.total});
}
