// Owner 2026-12-23: „Ha a rendszer be tudja azonosítani a foglalást, akkor … a napi kezelő egyből azt a foglalást nyissa
// meg, amelyiket változtatni szeretne … és csatolja hozzá a kérelmet meg a dátumot.” A guest's change/cancellation
// request (chat form: the booking's name + e-mail) is matched to a booking in the same daily list: the same e-mail and,
// when both have one, the same name. Read only – nothing is changed; the staff decide and change the booking themselves.
import {shiftText,shiftedDates} from '../shared-core/cancellation-request.mjs';
const fold=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9@. ]+/g,' ').trim();
const nameMatch=(a,b)=>{const x=fold(a).split(/\s+/).filter(w=>w.length>1),y=new Set(fold(b).split(/\s+/).filter(w=>w.length>1));
 return !x.length||!y.size||x.filter(w=>y.has(w)).length>=Math.min(2,x.length,y.size);};
export const isStaffRequestRow=row=>['cancellation','modification'].includes(row?.summary?.request?.kind);
const STATE_RANK={deposit_received:0,finalized:1};
export function matchBooking(requestRow,rows){
 const s=requestRow?.summary||{},mail=fold(s.email);
 if(!isStaffRequestRow(requestRow)||!mail.includes('@'))return null;
 const found=(rows||[]).filter(r=>r!==requestRow&&r?.caseId!==requestRow.caseId&&!isStaffRequestRow(r)&&r?.summary?.booking!=='cancelled'
  &&fold(r?.summary?.email)===mail&&/^\d{4}-\d{2}-\d{2}$/.test(r?.summary?.arrival||'')&&nameMatch(s.name,r.summary.name));
 found.sort((a,b)=>(STATE_RANK[a.summary.booking]??2)-(STATE_RANK[b.summary.booking]??2)||String(b.summary.arrival).localeCompare(String(a.summary.arrival)));
 return found[0]||null;
}
// The requests that point at this booking (newest first).
export const requestsFor=(bookingRow,rows)=>(rows||[]).filter(r=>isStaffRequestRow(r)&&matchBooking(r,rows)===bookingRow)
 .sort((a,b)=>String(b.summary?.receivedAt||'').localeCompare(String(a.summary?.receivedAt||'')));
const day=d=>d?d.replace(/-/g,'.')+'.':'?';
export function requestNote(requestRow,bookingRow){
 const r=requestRow.summary.request,b=bookingRow?.summary||{};
 const head=r.kind==='cancellation'?'📝 LEMONDÁSI KÉRELEM':'📝 MÓDOSÍTÁSI KÉRELEM';
 const when=requestRow.summary.receivedAt?' ('+new Date(requestRow.summary.receivedAt).toLocaleString('hu-HU',{timeZone:'Europe/Budapest',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})+')':'';
 const lines=[head+when];
 if(bookingRow){lines.push('Foglalás most: '+day(b.arrival)+' – '+day(b.departure)+(b.unit?' · '+b.unit:''));}
 if(r.kind==='modification'){
  if(r.shift){const nd=bookingRow?shiftedDates(b,r.shift):null;lines.push('Kért változás: '+shiftText(r.shift)+(nd?' → '+day(nd.arrival)+' – '+day(nd.departure):''));
   lines.push('A dátumot a vendég szavaiból számoltuk: ellenőrizd a kérelemben, és nézd meg a szabad helyet, mielőtt módosítasz.');}
  else lines.push('A kért változás a kérelem szövegében olvasható.');
 }
 return lines.join('\n');
}
