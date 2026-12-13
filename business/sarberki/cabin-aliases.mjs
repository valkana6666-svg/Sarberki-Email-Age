// Owner 2026-12-13: „azt a VIP apartmant is VIP faháznak értse” – a guest who writes or says „VIP apartman”
// (DE VIP-Apartment, EN VIP apartment, SI VIP apartma) means the VIP cabin. Every channel reads it as the VIP cabin.
const HU_SUFFIX={'':'',ban:'ban',ba:'ba',t:'at',ot:'at',ra:'ra',rol:'ról',ról:'ról',hoz:'hoz',nak:'nak',nal:'zal',nál:'nál',tol:'tól',tól:'tól',bol:'ból',ból:'ból',ert:'ért',ért:'ért',ok:'ak',on:'on',os:'as'};
const SI_SUFFIX={'':'hiška',ju:'hiški',ja:'hiške',jem:'hiško',ji:'hiški'};
const GERMAN=/(?<!\p{L})(?:das|ein|im|ins|für|fur|wie|ist|wir|gibt|haben|möchten|mochten|bitte|und)(?!\p{L})/iu;
export function vipApartmentAsCabin(text){
 let t=String(text??'');
 if(!/vip/i.test(t))return t;
 t=t.replace(/(?<!\p{L})(VIP)[\s-]*apartman(\p{L}*)/giu,(m,v,suf)=>`${v} faház${HU_SUFFIX[suf.toLowerCase()]??suf}`);
 t=t.replace(/(?<!\p{L})(VIP)[\s-]*apartments?(?!\p{L})/giu,(m,v)=>GERMAN.test(t)?`${v}-Haus`:`${v} cabin`);
 t=t.replace(/(?<!\p{L})(VIP)[\s-]*apartma(ju|ja|jem|ji|)(?!\p{L})/giu,(m,v,suf)=>`${v} ${SI_SUFFIX[suf.toLowerCase()]}`);
 return t;
}
