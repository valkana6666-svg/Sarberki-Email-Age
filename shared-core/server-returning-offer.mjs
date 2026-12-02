// Contact-aware adapter for the shared price engine and the TEST-only history source.
import {applyReturningDiscount,normEmail,normName,normPhone} from './returning-guest.mjs';
import {previoGuestHistoryChecker} from './server-previo-guest-history.mjs';
import {fetchPublicPriceReference} from '../price-source/public-price-fallback.mjs';

// Owner rule (2026-11-28): two matching fields of name / e-mail / phone are enough. Name and e-mail are needed for the
// check (the chat does not require a phone number); a phone, when given, must be a valid number and then counts too.
export function completeReturningContact(guest){
 const phoneGiven=typeof guest?.phone==='string'&&guest.phone.trim()!=='';
 return Boolean(typeof guest?.name==='string'&&guest.name.length<=80&&normName(guest.name)
  &&typeof guest.email==='string'&&guest.email.length<=254&&normEmail(guest.email)
  &&(!phoneGiven||/^\+?[0-9][0-9 ()/-]{5,22}$/.test(guest.phone)&&normPhone(guest.phone)));
}

export function returningOfferPricing({env,fetchImpl,guest,history=previoGuestHistoryChecker(env,fetchImpl),quoteFn=fetchPublicPriceReference}={}){
 return async input=>{
  const quote=await quoteFn(input);
  let decision=null;
  if(quote?.status==='public_reference'&&history&&completeReturningContact(guest)){
   try{decision=await history({guest,referenceDay:input.arrival});}catch{decision={status:'unknown'};}
  }
  return {quote:applyReturningDiscount(quote,decision),decision};
 };
}

const huf=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const TEXT={
 hu:{loyal:p=>`Ön törzsvendégünk, ezért a szállás és a dézsa árából ${p} százalék kedvezmény jár.`,
  weekly:'Minden hetedik éjszaka ajándék.',total:n=>`A szállás kedvezményes végösszege az idegenforgalmi adóval együtt ${n} forint.`},
 de:{loyal:p=>`Als Stammgast erhalten Sie ${p} Prozent Rabatt auf die Unterkunft und den Badezuber.`,
  weekly:'Jede siebte Nacht ist kostenlos.',total:n=>`Der ermäßigte Gesamtpreis für die Unterkunft inklusive Kurtaxe beträgt ${n} Forint.`},
 en:{loyal:p=>`As a returning guest, you get ${p} percent off the accommodation and the hot tub.`,
  weekly:'Every seventh night is free.',total:n=>`Your discounted accommodation total, including tourist tax, is ${n} forints.`},
 si:{loyal:p=>`Kot stalni gost imate ${p}-odstotni popust na nastanitev in masažno kad.`,
  weekly:'Vsaka sedma noč je brezplačna.',total:n=>`Znižana končna cena nastanitve s turistično takso je ${n} forintov.`},
};

export function discountOfferText({language,returningDiscountPct,weeklyFreeNights,total}){
 const t=TEXT[language]||TEXT.hu;
 if(!Number.isSafeInteger(total)||!(returningDiscountPct>0||weeklyFreeNights>0))return '';
 return [returningDiscountPct>0?t.loyal(returningDiscountPct):'',weeklyFreeNights>0?t.weekly:'',t.total(huf(total))].filter(Boolean).join(' ');
}
