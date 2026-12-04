// Owner 2026-12-04 („kezdd a százalék gombbal”): the Previo „%” button as an API line. Pure helpers, no I/O.
// Previo's own line (Work's PMS test 11-28, read back 12-04 run 47332026178): name „Kedvezmény 20 % - Szállás”,
// count 1, price = −(percent × the accommodation lines), VAT = the accommodation's (5 %), segment 14, item type 9.
// The accommodation lines are item type 1; the tourist tax (type 4) is never discounted.
// Owner 2026-12-04: „Nekünk 20% kedvezménnyel kell csak számolni, más kedvezmény nincsen.”
export const DISCOUNT_PCTS=Object.freeze([20]),DISCOUNT_SEGMENT=14;
const num=s=>{const v=Number(s);return Number.isFinite(v)?v:null;};
export function parseAccountItems(xml){
 return [...String(xml||'').matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>{const b=m[1],f=t=>(b.match(new RegExp('<'+t+'>([^<]{0,200})</'+t+'>'))||[])[1]??null;
  const vat=(b.match(/<vat>([\s\S]*?)<\/vat>/)||[])[1]||'';
  return {coaId:f('coaId'),name:f('name'),price:num(f('price')),count:num(f('count')),itemType:num(f('itemType')),segId:num(f('segId')),vatRate:num((vat.match(/<rate>([0-9.]+)<\/rate>/)||[])[1])};});
}
export const discountName=pct=>`Kedvezmény ${pct} % - Szállás`;
const isDiscount=i=>i.itemType===9||/^kedvezmény\b/i.test(String(i.name||''));
// A booking whose price ALREADY carries our returning-guest or 7=6 deduction (the system's Previo note says so) must not
// get a second discount line: owner 11-28, „kettős levonás tilos”.
const NOTE_DEDUCTED=/(?:törzsvendég kedvezmény[^.]{0,40}levonva|már le lett vonva|hetedik éjszaka ingyen[^.]{0,40}levonva)/i;
export function discountPlan({items,note='',pct}){
 if(!DISCOUNT_PCTS.includes(pct))return {ok:false,reason:'DISCOUNT_PCT_INVALID'};
 if(!Array.isArray(items))return {ok:false,reason:'PREVIO_ITEMS_UNREADABLE'};
 const existing=items.find(isDiscount);
 if(existing)return {ok:false,reason:'ALREADY_DISCOUNTED',existing:{name:existing.name,price:existing.price}};
 if(NOTE_DEDUCTED.test(String(note||'')))return {ok:false,reason:'PRICE_ALREADY_DISCOUNTED'};
 const acc=items.filter(i=>i.itemType===1);
 if(!acc.length||acc.some(i=>i.price===null||i.count===null||i.price<=0||i.count<=0))return {ok:false,reason:'NO_ACCOMMODATION_LINE'};
 const rates=[...new Set(acc.map(i=>i.vatRate))];
 if(rates.length!==1||rates[0]===null)return {ok:false,reason:'ACCOMMODATION_VAT_UNCLEAR'};
 const accommodation=Math.round(acc.reduce((a,i)=>a+i.price*i.count,0));
 const amount=Math.round(accommodation*pct/100);
 const total=Math.round(items.reduce((a,i)=>a+(i.price??0)*(i.count??0),0));
 return {ok:true,pct,name:discountName(pct),amount,accommodation,vatRate:rates[0],totalBefore:total,totalAfter:total-amount};
}
const esc=s=>String(s).replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));
export function discountItemXml({comId,plan}){
 if(!/^\d{1,12}$/.test(String(comId))||!plan?.ok)throw Error('INVALID_DISCOUNT_ITEM');
 return `<comId>${comId}</comId><currency><code>HUF</code></currency><account><item><name>${esc(plan.name)}</name><count>1</count><price>${-plan.amount}</price><taxRate>${plan.vatRate}</taxRate><segId>${DISCOUNT_SEGMENT}</segId></item></account>`;
}
