// Owner 2026-12-13: „azt a VIP apartmant is VIP faháznak értse” and „ha családi apartman, deluxe apartman, ezt is úgy
// értelmezze, hogy faház” – a guest who writes or says VIP / Deluxe / Családi / különálló + apartman (DE …-Apartment,
// EN … apartment, SI … apartma) means that cabin. Every channel reads it so. „Osztott apartman” stays as it is.
const HU_SUFFIX={'':'',ban:'ban',ba:'ba',t:'at',ot:'at',ra:'ra',rol:'ról',ról:'ról',hoz:'hoz',nak:'nak',nal:'zal',nál:'nál',tol:'tól',tól:'tól',bol:'ból',ból:'ból',ert:'ért',ért:'ért',ok:'ak',on:'on',os:'as',okat:'akat',okban:'akban'};
const SI_HOUSE={'':'hiška',ju:'hiški',ja:'hiške',jem:'hiško',ji:'hiški'};
const GERMAN=/(?<!\p{L})(?:das|ein|im|ins|für|fur|wie|ist|wir|gibt|haben|möchten|mochten|bitte|und)(?!\p{L})/iu;
const HU_NAME='VIP|Deluxe|csal[aá]di|k[uü]l[oö]n[aá]ll[oó]';
export function vipApartmentAsCabin(text){
 let t=String(text??'');
 if(!/vip|deluxe|csal[aá]d|k[uü]l[oö]n[aá]ll|famil|dru[zž]insk/i.test(t)||!/apartm/i.test(t))return t;
 t=t.replace(new RegExp(`(?<!\\p{L})(${HU_NAME})[\\s-]*apartman(\\p{L}*)`,'giu'),(m,n,suf)=>`${n} faház${HU_SUFFIX[suf.toLowerCase()]??suf}`);
 const de=GERMAN.test(t);
 t=t.replace(/(?<!\p{L})Familien[\s-]*apartments?(?!\p{L})/giu,'Familienhaus');
 t=t.replace(/(?<!\p{L})family[\s-]+apartments?(?!\p{L})/giu,m=>/^F/.test(m)?'Family cabin':'family cabin');
 t=t.replace(/(?<!\p{L})(VIP|Deluxe)[\s-]*apartments?(?!\p{L})/giu,(m,n)=>de?`${n}-Haus`:`${n} cabin`);
 t=t.replace(/(?<!\p{L})(VIP|Deluxe)[\s-]*apartma(ju|ja|jem|ji|)(?!\p{L})/giu,(m,n,suf)=>`${n} ${SI_HOUSE[suf.toLowerCase()]}`);
 t=t.replace(/(?<!\p{L})dru[zž]insk\p{L}*\s+apartma(ju|ja|jem|ji|)(?!\p{L})/giu,(m,suf)=>`družinsk${suf?'i':'a'} ${SI_HOUSE[suf.toLowerCase()]}`);
 return t;
}
