// Owner 2026-12-04: the „%” button – one discount line on a Previo TEST booking's folio (XML Hotel.addAccountItem).
// OFF unless PREVIO_DISCOUNT=test-only, hotel 73521 and the TEST key (AGENTS.md: Previo TEST writes only with the
// owner's recorded permission; live 753011 never). Read → plan → write once → read back. Never repeated automatically.
import {parseAccountItems,discountPlan,discountItemXml} from './previo-discount-line.mjs';
const ORIGIN='https://api.previo.app/x1/hotel/';
const fail=code=>{const e=Error(code);e.code=code;throw e;};
export function previoDiscountService(env,fetchImpl=globalThis.fetch){
 if(env.PREVIO_DISCOUNT!=='test-only'||String(env.PREVIO_HOTEL_ID)!=='73521'||typeof env.PREVIO_API_KEY!=='string'||env.PREVIO_API_KEY.length<16)return null;
 const post=async(method,inner)=>{let r;
  try{r=await fetchImpl(ORIGIN+method,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),
   headers:{Authorization:'ApiKey '+env.PREVIO_API_KEY,'X-Previo-Hotel-Id':'73521','Content-Type':'application/xml',Accept:'application/xml'},
   body:`<?xml version="1.0"?><request><hotId>73521</hotId>${inner}</request>`});}catch{fail('PREVIO_TIMEOUT');}
  const t=await r.text();if(/<code>1022<\/code>/.test(t))fail('PREVIO_AUTH_REFUSED');return t;};
 async function read({resId,arrival,departure,pct}){
  if(!Number.isSafeInteger(resId)||!/^\d{4}-\d{2}-\d{2}$/.test(arrival)||!/^\d{4}-\d{2}-\d{2}$/.test(departure))fail('INVALID_INPUT');
  const s=await post('searchReservations',`<term><from>${arrival}</from><to>${departure}</to></term><termType>overlap</termType>`);
  if(/<error>/.test(s))fail('PREVIO_SEARCH_FAILED');
  const b=[...s.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).find(x=>(x.match(/<resId>(\d+)<\/resId>/)||[])[1]===String(resId));
  if(!b)fail('PREVIO_BOOKING_NOT_ACTIVE');
  const comId=(b.match(/<comId>(\d+)<\/comId>/)||[])[1],status=Number((b.match(/<statusId>(\d+)<\/statusId>/)||[])[1]);
  if(!comId||status===7)fail('PREVIO_BOOKING_NOT_ACTIVE');
  const note=[(b.match(/<note>([\s\S]*?)<\/note>/)||[])[1]||'',(b.match(/<gNote>([\s\S]*?)<\/gNote>/)||[])[1]||''].join(' ');
  const a=await post('getAccountItems',`<resId>${resId}</resId>`);if(/<error>/.test(a))fail('PREVIO_SEARCH_FAILED');
  return {comId,plan:discountPlan({items:parseAccountItems(a),note,pct})};
 }
 return Object.freeze({
  async preview(q){const {plan}=await read(q);return plan;},
  // expectedAmount: what the operator saw in the preview; any change stops before the write.
  async apply({expectedAmount,...q}){
   const {comId,plan}=await read(q);
   if(!plan.ok)fail(plan.reason);
   if(plan.amount!==expectedAmount)fail('DISCOUNT_CHANGED');
   const t=await post('addAccountItem',discountItemXml({comId,plan}));
   if(/<error>/.test(t)||!/<hotelAccount>/.test(t))fail('PREVIO_WRITE_UNCERTAIN');
   const after=parseAccountItems(await post('getAccountItems',`<resId>${q.resId}</resId>`));
   const line=after.find(i=>i.name===plan.name&&i.price===-plan.amount&&i.count===1);
   if(!line)fail('PREVIO_WRITE_UNCERTAIN');
   return {...plan,status:'added'};
  }
 });
}
