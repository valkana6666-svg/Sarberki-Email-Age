import test from 'node:test';import assert from 'node:assert/strict';
import {cabinFromText,cabinClarificationRequired,guestCountFromText,adultCountFromText,childCountFromText,dateRangeFromText,phoneFromText,childAgesFromText,pierPreferenceFromText,languageFromText,replySummary,replyQuestions,buildReplyDraft,requestedUnitsFromText,nameFromText} from './sarberki-core.mjs';
const now=new Date('2026-09-28T08:00:00Z');
test('HU parse',()=>{assert.equal(cabinFromText('Deluxe faház'), 'Deluxe');assert.equal(guestCountFromText('5 fő'),5);assert.deepEqual(dateRangeFromText('2026 október 16-19',now),{arrival:'2026-10-16',departure:'2026-10-19',inferredYear:false});});
test('EN parse',()=>{assert.equal(cabinFromText('family cabin'),'Családi');assert.equal(guestCountFromText('4 guests'),4);assert.equal(childCountFromText('2 children'),2);assert.deepEqual(dateRangeFromText('October 16-19 2026',now),{arrival:'2026-10-16',departure:'2026-10-19',inferredYear:false});});
test('DE parse',()=>{assert.equal(cabinFromText('Familien Unterkunft'),'Családi');assert.equal(guestCountFromText('4 Personen'),4);assert.equal(childCountFromText('2 Kinder'),2);assert.deepEqual(dateRangeFromText('Oktober 16-19 2026',now),{arrival:'2026-10-16',departure:'2026-10-19',inferredYear:false});});
test('SI parse',()=>{assert.equal(cabinFromText('Deluxe nastanitev'),'Deluxe');assert.equal(guestCountFromText('4 oseb'),4);assert.equal(childCountFromText('2 otroka'),2);assert.deepEqual(dateRangeFromText('oktober 16-19 2026',now),{arrival:'2026-10-16',departure:'2026-10-19',inferredYear:false});});
test('missing cabin is never inferred from party size',()=>assert.equal(cabinFromText('8 guests'),'? – emberi döntésre vár'));
test('requested unit count is shared across HU EN DE SI',()=>{
  assert.deepEqual(requestedUnitsFromText('két Deluxe házat szeretnénk'),{count:2,open:false,evidence:'két Deluxe házat'});
  assert.equal(requestedUnitsFromText('two Deluxe cabins please').count,2);
  assert.equal(requestedUnitsFromText('zwei Deluxe-Häuser').count,2);
  assert.equal(requestedUnitsFromText('dve Deluxe hiški').count,2);
  assert.deepEqual(requestedUnitsFromText('több szállásegység is megfelelő'),{count:null,open:true,evidence:'több szállásegység'});
});


test('HU repeated month range',()=>assert.deepEqual(dateRangeFromText('2026. október 16-tól október 19-ig',now),{arrival:'2026-10-16',departure:'2026-10-19',inferredYear:false}));
test('past yearless date rolls to next year and requires review',()=>assert.deepEqual(dateRangeFromText('augusztus 10-12',now),{arrival:'2027-08-10',departure:'2027-08-12',inferredYear:true}));
test('next-year wording is explicit inference without review flag',()=>assert.deepEqual(dateRangeFromText('jövőre október 16-19',now),{arrival:'2027-10-16',departure:'2027-10-19',inferredYear:false}));

test('language detection is conservative across HU DE EN SI',()=>{assert.equal(languageFromText('Szeretnénk szállást foglalni 4 fő részére'),'hu');assert.equal(languageFromText('Wir möchten eine Unterkunft für 4 Personen buchen'),'de');assert.equal(languageFromText('We would like accommodation for 4 guests'),'en');assert.equal(languageFromText('Želimo nastanitev za 4 oseb'),'si');assert.equal(languageFromText('Hello'),'unknown');});
test('reply questions follow detected language and only ask missing fields',()=>{assert.deepEqual(replyQuestions('de',{needPhone:true,needCabin:true}),['Könnten Sie uns bitte noch eine Telefonnummer mitteilen, unter der wir Sie erreichen können?','Welchen Haustyp wünschen Sie: VIP, Familienhaus, Deluxe oder geteiltes Haus?']);assert.deepEqual(replyQuestions('unknown',{needPhone:true}),[]);});


test('Teszt Elek concrete regression parses all confirmed core fields',()=>{
 const message=`Kedves Sárberki Horgásztó!

Szeretnék érdeklődni szállásfoglalással kapcsolatban 2026. október 16–18. közötti időszakra.

4 fő érkezne: 2 felnőtt és 2 gyermek, 7 és 11 évesek. Deluxe háztípust szeretnénk, lehetőleg dézsával.

Egy kisebb kutyát is vinnénk magunkkal.

Telefonszámom: +36 30 555 1234.

Kérem, írják meg, hogy van-e szabad szállás erre az időpontra, és mennyibe kerülne összesen.

Köszönöm!

Üdvözlettel,
Teszt Elek`;
 assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-10-16',departure:'2026-10-18',inferredYear:false});
 assert.equal(cabinFromText(message),'Deluxe');
 assert.equal(guestCountFromText(message),4);
 assert.equal(childCountFromText(message),2);
 assert.deepEqual(childAgesFromText(message),[7,11]);
 assert.equal(phoneFromText(message),'+36 30 555 1234');
});
test('HU abbreviated October range',()=>assert.deepEqual(dateRangeFromText('okt. 16-18.',now),{arrival:'2026-10-16',departure:'2026-10-18',inferredYear:true}));
test('compact European numeric date ranges work in DE SI and HU wording',()=>{
  assert.deepEqual(dateRangeFromText('vom 16.10. bis 18.10.2027',now),{arrival:'2027-10-16',departure:'2027-10-18',inferredYear:false});
  assert.deepEqual(dateRangeFromText('od 16. 10. do 18. 10. 2027',now),{arrival:'2027-10-16',departure:'2027-10-18',inferredYear:false});
  assert.deepEqual(dateRangeFromText('16.10.–18.10.2027 között',now),{arrival:'2027-10-16',departure:'2027-10-18',inferredYear:false});
});
test('yearless compact European range follows the shared year inference rule',()=>{
  assert.deepEqual(dateRangeFromText('16.10.–18.10.',now),{arrival:'2026-10-16',departure:'2026-10-18',inferredYear:true});
  assert.deepEqual(dateRangeFromText('16.08.–18.08.',now),{arrival:'2027-08-16',departure:'2027-08-18',inferredYear:true});
});


test('colloquial Hungarian without accents still parses core booking facts',()=>{
  const message='szia, oktober 16tol 18ig mennénk, oten lennenk, csaladi haz jo lenne';
  assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-10-16',departure:'2026-10-18',inferredYear:true});
  assert.equal(guestCountFromText(message),5);
  assert.equal(cabinFromText(message),'Családi');
});

test('Hungarian guest count words are recognized conservatively',()=>{
  assert.equal(guestCountFromText('hatan mennénk'),6);
  assert.equal(guestCountFromText('negyen jönnénk'),4);
  assert.equal(guestCountFromText('8 fo részére'),8);
});

test('adult plus child counts produce total guests in HU EN DE SI',()=>{
  assert.equal(guestCountFromText('2 felnőtt és 2 gyermek'),4);
  assert.equal(guestCountFromText('2 adults and 2 children'),4);
  assert.equal(guestCountFromText('2 Erwachsene und 2 Kinder'),4);
  assert.equal(guestCountFromText('2 odrasla in 2 otroka'),4);
});


test('informal Hungarian child count and ages are recognized',()=>{
  const message='szia, ket gyerekkel mennénk, 7 meg 11 evesek';
  assert.equal(childCountFromText(message),2);
  assert.deepEqual(childAgesFromText(message),[7,11]);
  assert.equal(languageFromText(message),'hu');
});

test('accentless Hungarian booking text is detected as Hungarian',()=>{
  assert.equal(languageFromText('szallas erdekelne, 4 fo mennénk, dezsa is kellene'),'hu');
});

test('Hungarian missing-cabin follow-up uses natural wording',()=>{
  assert.deepEqual(replyQuestions('hu',{needCabin:true}),['Melyik háztípust szeretné: VIP, Családi, Deluxe vagy Osztott?']);
});


test('real German Gmail regression parses current test message',()=>{
  const message=`Guten Tag,

wir möchten gerne vom 16. bis 19. Oktober bei Ihnen übernachten.

Wir sind 4 Erwachsene und 2 Kinder im Alter von 6 und 10 Jahren. Wir
möchten gerne wissen, ob in diesem Zeitraum noch eine passende
Unterkunft verfügbar ist und wie hoch der Gesamtpreis wäre.

Wenn möglich, hätten wir gerne ein Haus mit eigenem Steg.

Vielen Dank im Voraus.

Mit freundlichen Grüßen
Thomas Berger`;
  assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-10-16',departure:'2026-10-19',inferredYear:true});
  assert.equal(guestCountFromText(message),6);
  assert.equal(childCountFromText(message),2);
  assert.deepEqual(childAgesFromText(message),[6,10]);
  assert.equal(languageFromText(message),'de');
});


test('real German inbox regression parses yesterday\'s message',()=>{
  const message=`Guten Tag,

wir möchten gerne vom 16. bis 19. Oktober bei Ihnen übernachten.

Wir sind 4 Erwachsene und 2 Kinder im Alter von 6 und 10 Jahren. Wir
möchten gerne wissen, ob in diesem Zeitraum noch eine passende
Unterkunft verfügbar ist und wie hoch der Gesamtpreis wäre.

Wenn möglich, hätten wir gerne ein Haus mit eigenem Steg.

Vielen Dank im Voraus.

Mit freundlichen Grüßen
Thomas Berger`;
  assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-10-16',departure:'2026-10-19',inferredYear:true});
  assert.equal(guestCountFromText(message),6);
  assert.equal(childCountFromText(message),2);
  assert.deepEqual(childAgesFromText(message),[6,10]);
  assert.equal(languageFromText(message),'de');
  assert.equal(pierPreferenceFromText(message),true);
  assert.equal(cabinFromText(message),'? – emberi döntésre vár');
});


test('private pier preference is recognized without inferring a cabin type',()=>{
  assert.equal(pierPreferenceFromText('Haus mit eigenem Steg'),true);
  assert.equal(pierPreferenceFromText('private fishing pier please'),true);
  assert.equal(pierPreferenceFromText('saját stéget szeretnénk'),true);
  assert.equal(cabinFromText('Haus mit eigenem Steg'),'? – emberi döntésre vár');
});


test('German reply summary preserves the real inbox facts without inventing a cabin or price',()=>{
  const summary=replySummary('de',{arrival:'2026-10-16',departure:'2026-10-19',guests:6,children:2,childAges:[6,10],pier:true});
  assert.match(summary,/16\.10\.2026/u);
  assert.match(summary,/19\.10\.2026/u);
  assert.match(summary,/6 Personen/u);
  assert.match(summary,/4 Erwachsene/u);
  assert.match(summary,/2 Kinder/u);
  assert.match(summary,/6 und 10 Jahren/u);
  assert.match(summary,/eigenem Steg/u);
  assert.doesNotMatch(summary,/VIP|Családi|Deluxe|Osztott|€|Ft|Preis:/u);
});


test('English reply summary uses the shared facts without inventing a cabin or price',()=>{
  const summary=replySummary('en',{arrival:'2026-10-16',departure:'2026-10-19',guests:6,children:2,childAges:[6,10],pier:true,hotTub:true,dog:true});
  assert.match(summary,/16 October 2026/u);
  assert.match(summary,/19 October 2026/u);
  assert.match(summary,/6 guests/u);
  assert.match(summary,/4 adults/u);
  assert.match(summary,/2 children/u);
  assert.match(summary,/aged 6 and 10/u);
  assert.match(summary,/own fishing pier/u);
  assert.match(summary,/hot tub/u);
  assert.match(summary,/bring a dog/u);
  assert.doesNotMatch(summary,/VIP|Családi|Deluxe|Osztott|€|Ft|Price:/u);
});


test('guest-facing email style follows language-specific conventions',()=>{
  const common={arrival:'2026-10-16',departure:'2026-10-18',guests:4,adults:2,children:2,childAges:[7,11],phone:'+36 30 555 1234',cabin:'Deluxe',original:'Van szabad hely? / Is it available? / Ist es verfügbar? / Ali je prosto?'};
  const hu=buildReplyDraft({language:'hu',name:'Nagy Péter',...common});
  const de=buildReplyDraft({language:'de',name:'Thomas Berger',...common});
  const en=buildReplyDraft({language:'en',name:'John Smith',...common});
  const si=buildReplyDraft({language:'si',name:'Janez Novak',...common});
  assert.match(hu,/^Tisztelt Nagy Péter!/u);
  assert.match(de,/^Guten Tag, Thomas!/u);
  assert.match(en,/^Dear John,/u);
  assert.match(en,/16 October 2026/u);
  assert.doesNotMatch(en,/16\.10\.2026/u);
  assert.match(si,/2 odrasli osebi/u);
  assert.match(si,/2 otroka/u);
  assert.match(si,/Lep pozdrav\nSárberki Horgásztó$/u);
  assert.doesNotMatch(si,/Lep pozdrav,/u);
});

test('polite German and English follow-up questions avoid robotic repetition',()=>{
  assert.deepEqual(replyQuestions('de',{needDates:true,needAdults:true,needChildStatus:true}),[
    'Könnten Sie uns bitte das genaue An- und Abreisedatum nennen?',
    'Wie viele Erwachsene reisen an?',
    'Reisen auch Kinder mit? Falls ja, wie alt sind sie?'
  ]);
  assert.deepEqual(replyQuestions('en',{needDates:true,needPhone:true}),[
    'Could you please confirm the exact arrival and departure dates?',
    'Could you please send us a phone number where we can reach you?'
  ]);
});

test('English full inquiry regression uses the shared multilingual core',()=>{
  const message=`Hello,

I would like to inquire about accommodation from October 16 to 18, 2026.

There will be 4 guests: 2 adults and 2 children, aged 7 and 11.
We would like a Deluxe cabin, preferably with a hot tub.

We would also like to bring a small dog.

My phone number is +36 30 555 1234.

Could you please let us know whether accommodation is available and what the total price would be?

Thank you,
John Test`;
  assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-10-16',departure:'2026-10-18',inferredYear:false});
  assert.equal(cabinFromText(message),'Deluxe');
  assert.equal(guestCountFromText(message),4);
  assert.equal(childCountFromText(message),2);
  assert.deepEqual(childAgesFromText(message),[7,11]);
  assert.equal(phoneFromText(message),'+36 30 555 1234');
  assert.equal(languageFromText(message),'en');
  const summary=replySummary('en',{arrival:'2026-10-16',departure:'2026-10-18',guests:4,children:2,childAges:[7,11],hotTub:true,dog:true});
  assert.match(summary,/4 guests/u);
  assert.match(summary,/2 adults/u);
  assert.match(summary,/2 children/u);
  assert.match(summary,/aged 7 and 11/u);
  assert.match(summary,/hot tub/u);
  assert.match(summary,/bring a dog/u);
});


test('German orthography markers are recognized',()=>{
  assert.equal(languageFromText('Wir möchten für März eine Unterkunft. Grüße aus München!'),'de');
  assert.equal(languageFromText('Wir haetten gerne eine Unterkunft im Maerz.'),'de');
});

test('Slovenian orthography markers are recognized',()=>{
  assert.equal(languageFromText('Želimo hiško z lastnim pomolom. Prosim, sporočite, če je prosto.'),'si');
  assert.equal(languageFromText('Čez vikend bi želeli nastanitev za 4 osebe. Hvala in lep pozdrav.'),'si');
});

test('English aged child syntax is recognized',()=>{
  assert.deepEqual(childAgesFromText('2 children, aged 7 and 11'),[7,11]);
});

test('labelled child age lists parse all ages in DE EN SI',()=>{
  assert.deepEqual(childAgesFromText('3 Kinder: 4, 9 und 13 Jahre alt'),[4,9,13]);
  assert.deepEqual(childAgesFromText('3 children: 4, 9 and 13 years old'),[4,9,13]);
  assert.deepEqual(childAgesFromText('3 otroci: 4, 9 in 13 let'),[4,9,13]);
});


test('varied real-world DE SI EN inquiry regressions',()=>{
  const de=`Guten Abend,

für unseren Familienausflug suchen wir vom 7. bis 10. November 2026 eine Unterkunft.
Wir wären insgesamt 5 Personen: 3 Erwachsene und 2 Kinder im Alter von 8 und 12 Jahren.
Am liebsten hätten wir ein Deluxe-Haus mit Badefass. Einen kleinen Hund würden wir ebenfalls mitbringen.
Sie erreichen mich unter +43 660 123 4567.

Könnten Sie uns bitte mitteilen, ob etwas frei ist und wie hoch der Gesamtpreis wäre?

Viele Grüße
Anna Müller`;
  assert.equal(languageFromText(de),'de');
  assert.deepEqual(dateRangeFromText(de,now),{arrival:'2026-11-07',departure:'2026-11-10',inferredYear:false});
  assert.equal(cabinFromText(de),'Deluxe');
  assert.equal(guestCountFromText(de),5);
  assert.equal(childCountFromText(de),2);
  assert.deepEqual(childAgesFromText(de),[8,12]);
  assert.equal(phoneFromText(de),'+43 660 123 4567');

  const si=`Pozdravljeni,

novembra bi z družino radi preživeli nekaj dni pri vas. Zanimajo nas datumi od 20. do 23. novembra 2026.
Prišli bi 4: dva odrasla in dva otroka, stara 5 in 9 let.
Če je mogoče, bi želeli Deluxe hiško in vročo kad. S seboj bi pripeljali tudi manjšega psa.
Moja telefonska številka je +386 41 234 567.

Prosim, sporočite, ali je termin prost in kakšna bi bila skupna cena.

Hvala in lep pozdrav,
Maja Kovačič`;
  assert.equal(languageFromText(si),'si');
  assert.deepEqual(dateRangeFromText(si,now),{arrival:'2026-11-20',departure:'2026-11-23',inferredYear:false});
  assert.equal(cabinFromText(si),'Deluxe');
  assert.equal(guestCountFromText(si),4);
  assert.equal(childCountFromText(si),2);
  assert.deepEqual(childAgesFromText(si),[5,9]);
  assert.equal(phoneFromText(si),'+386 41 234 567');

  const en=`Hi there,

We're planning a short break and are looking at December 4-7, 2026.
Our group has 6 guests: 4 adults plus 2 children, aged 6 and 13.
A Deluxe cabin would be our first choice, and we'd also like a hot tub if one is available.
We'll be travelling with a small dog. You can reach me on +44 7700 900123.

Could you let me know if you have availability and the total cost?

Best regards,
Emily Carter`;
  assert.equal(languageFromText(en),'en');
  assert.deepEqual(dateRangeFromText(en,now),{arrival:'2026-12-04',departure:'2026-12-07',inferredYear:false});
  assert.equal(cabinFromText(en),'Deluxe');
  assert.equal(guestCountFromText(en),6);
  assert.equal(childCountFromText(en),2);
  assert.deepEqual(childAgesFromText(en),[6,13]);
  assert.equal(phoneFromText(en),'+44 7700 900123');
});


test('real Gmail comprehensive English end-to-end regression',()=>{
  const message=`Hello,

We are planning a family fishing holiday and would like to stay from
November 12 to November 16, 2026.

There would be 8 guests altogether: 5 adults and 3 children, aged 4, 9
and 13. We would prefer a Deluxe cabin, but if one cabin is not
suitable for our group, we would also be interested in two separate
accommodation units.

If available, we would like accommodation with a private fishing pier
and a hot tub. We will also bring one small dog.

We are travelling with three cars, so please let us know whether
parking for all three vehicles is available.

Is electricity included in the accommodation price, or is consumption
charged separately according to the meter?
Is firewood available, and if so, is there an additional charge?
Would it be possible to arrive at approximately 6:30 PM?
What time do we need to leave the accommodation on the day of departure?

Could you please tell us the total accommodation price, including any
applicable seasonal surcharge, tourist tax and hot-tub charge?

We have stayed at Sárberki before, approximately one year ago. Please
also check whether we may qualify for a returning-guest discount.

Could you also let us know how much deposit is required, when it must
be paid, and what the cancellation conditions would be for a group of
this size?

If the Deluxe option is not available for these dates, please suggest
another suitable cabin type or a combination of units for eight
people.

We are also interested in fishing. Could you tell us the price of a
24-hour adult ticket for the Normal lake, whether children need a
separate ticket, and whether barbed hooks are allowed? We would also
like to know whether there are minimum fish sizes or separate prices
for fish that may be taken away.

My phone number is +44 7700 912345.

Thank you very much. We look forward to your reply.

Best regards,
Michael Thompson`;
  assert.equal(languageFromText(message),'en');
  assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-11-12',departure:'2026-11-16',inferredYear:false});
  assert.equal(cabinFromText(message),'Deluxe');
  assert.equal(guestCountFromText(message),8);
  assert.equal(childCountFromText(message),3);
  assert.deepEqual(childAgesFromText(message),[4,9,13]);
  assert.equal(phoneFromText(message),'+44 7700 912345');
  assert.equal(pierPreferenceFromText(message),true);
});


test('family holiday wording does not invent Family cabin',()=>{
  assert.equal(cabinFromText('We are planning a family fishing holiday. We would prefer a Deluxe cabin.'),'Deluxe');
  assert.equal(cabinFromText('We would like a Family cabin.'),'Családi');
  assert.equal(cabinFromText('Wir planen einen Familienurlaub und möchten eine Deluxe Unterkunft.'),'Deluxe');
});


test('English multiple-cabin regression from iPhone screen recording',()=>{
  const message=`Hello,

We would like to stay at Sárberki Fishing Lake from 16 October 2026 to 18 October 2026.

There will be 8 people in total: 6 adults and 2 children, aged 7 and 11. We would like to book two cabins, preferably Deluxe cabins with hot tubs.

We are also bringing one dog.

Could you please let us know the availability and the price for each cabin separately, as well as the total price?

Phone: +36 30 555 1234

Kind regards,
John Smith`;
  assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-10-16',departure:'2026-10-18',inferredYear:false});
  assert.equal(languageFromText(message),'en');
  assert.equal(cabinFromText(message),'Deluxe');
  assert.equal(guestCountFromText(message),8);
  assert.equal(childCountFromText(message),2);
  assert.deepEqual(childAgesFromText(message),[7,11]);
  assert.equal(phoneFromText(message),'+36 30 555 1234');
});


test('shared reply builder keeps manual and Gmail drafts identical for the same normalized facts',()=>{
  const facts={
    name:'Teszt Elek',
    original:'2026 október 16-18, 4 fő, 2 gyermek 7 és 11 éves, Deluxe, dézsa, kutya. Mennyi a teljes ár?',
    arrival:'2026-10-16',
    departure:'2026-10-18',
    guests:4,
    children:2,
    childAges:[7,11],
    phone:'+36 30 555 1234',
    cabin:'Deluxe',
    hotTub:true,
    dog:true,
    intent:'booking_request'
  };
  for(const language of ['hu','de','en','si']){
    const manual=buildReplyDraft({language,...facts});
    const gmail=buildReplyDraft({language,...facts});
    assert.equal(manual,gmail,language);
    assert.match(manual,/Sárberki Horgásztó/u);
    assert.doesNotMatch(manual,/122[ .]?200|128[ .]?000/u);
  }
});

test('shared reply builder asks child age and phone while discovering generic four-person availability',()=>{
  const draft=buildReplyDraft({
    language:'hu',
    original:'október 16-18, 4 fő, 2 gyermek',
    arrival:'2026-10-16',
    departure:'2026-10-18',
    guests:4,
    children:2,
    childAges:[],
    phone:null,
    cabin:'? – emberi döntésre vár',
    intent:'booking_request'
  });
  assert.match(draft,/gyermek életkorát/u);
  assert.match(draft,/telefonszámot/u);
  assert.doesNotMatch(draft,/Melyik háztípust/u);
  assert.match(draft,/ténylegesen szabad lehetőségeket/u);
});


test('custom business timezone is supported',()=>{
  const instant=new Date('2026-10-01T22:30:00Z');
  assert.deepEqual(dateRangeFromText('október 1-2',instant,'Pacific/Honolulu'),{arrival:'2026-10-01',departure:'2026-10-02',inferredYear:true});
  assert.deepEqual(dateRangeFromText('október 1-2',instant,'Europe/Budapest'),{arrival:'2027-10-01',departure:'2027-10-02',inferredYear:true});
});


test("HU natural 'és ... között' range regression",()=>{
  assert.deepEqual(
    dateRangeFromText('2026. október 23. és 26. között szeretnénk megszállni',new Date('2026-10-01T12:00:00Z')),
    {arrival:'2026-10-23',departure:'2026-10-26',inferredYear:false}
  );
});

test('booking subquestions return only the relevant known policy details',()=>{
  const base={
    language:'hu',
    arrival:'2026-10-23',
    departure:'2026-10-26',
    guests:8,
    children:3,
    childAges:[4,9,13],
    phone:'+36 30 555 1234',
    cabin:'Osztott',
    intent:'booking_request',
    bookingRules:{depositPct:50,depositDueDays:10,cancellationDaysUnder15Guests:14,cancellationDaysFrom15Guests:30}
  };
  const deadlineOnly=buildReplyDraft({...base,original:'Mennyi időn belül kell befizetni az előleget?'});
  assert.match(deadlineOnly,/10 napon belül/u);
  assert.doesNotMatch(deadlineOnly,/foglalást töröljük/u);
  assert.match(deadlineOnly,/munkatársunk tájékoztat/u);
  assert.doesNotMatch(deadlineOnly,/Az előleg a szállásdíj/u);
  assert.doesNotMatch(deadlineOnly,/lemondási határidő/u);

  const general=buildReplyDraft({...base,original:'Mik a foglalási feltételek és a lemondási szabályok?'});
  assert.match(general,/Az előleg a szállásdíj 50%-a/u);
  assert.match(general,/10 napon belül/u);
  assert.match(general,/14 nap/u);
});

test('dense HU inquiry keeps dates and answers booking conditions together',()=>{
  const message=`Tisztelt Sárberki Horgásztó!

2026. október 23. és 26. között szeretnénk Önöknél megszállni, összesen 3 éjszakára.
Összesen 8 fő érkezne: 5 felnőtt és 3 gyermek. A gyermekek 4, 9 és 13 évesek.
Osztott szállást szeretnénk két egységben, dézsával és egy kis kutyával.
Kérem írják meg, mennyi előleget kell fizetni, hány napon belül kell átutalni, és mik a lemondási feltételek.`;
  const range=dateRangeFromText(message,new Date('2026-10-01T12:00:00Z'));
  assert.deepEqual(range,{arrival:'2026-10-23',departure:'2026-10-26',inferredYear:false});
  const draft=buildReplyDraft({
    language:'hu',original:message,arrival:range.arrival,departure:range.departure,
    guests:8,children:3,childAges:[4,9,13],phone:'+36 30 555 1234',cabin:'Osztott',
    hotTub:true,dog:true,intent:'booking_request',
    bookingRules:{depositPct:50,depositDueDays:10,cancellationDaysUnder15Guests:14,cancellationDaysFrom15Guests:30}
  });
  // Hungarian date order: year.month.day.
  assert.match(draft,/2026\.10\.23\./u);
  assert.match(draft,/2026\.10\.26\./u);
  assert.match(draft,/8 fő/u);
  assert.match(draft,/Az előleg a szállásdíj 50%-a/u);
  assert.match(draft,/10 napon belül/u);
  assert.match(draft,/14 nap/u);
});


test('booking policy answers stay equivalent in DE EN SI',()=>{
  const rules={
    depositPct:50,
    depositDueDays:10,
    cancellationDaysUnder15Guests:14,
    cancellationDaysFrom15Guests:30
  };
  const cases=[
    ['de','Wie hoch ist die Anzahlung, wann muss sie bezahlt werden und was sind die Stornierungsbedingungen?',8,/50%.*10 Tagen.*14 Tage/su],
    ['en','How much deposit is required, when must it be paid, and what are the cancellation conditions?',8,/50%.*10 days.*14 days/su],
    ['si','Kolikšno predplačilo je potrebno, kdaj ga moramo plačati in kakšni so pogoji odpovedi?',8,/50%.*10 dneh.*14 dni/su]
  ];
  for(const [language,original,guests,pattern] of cases){
    const draft=buildReplyDraft({
      language,
      original,
      arrival:'2026-11-12',
      departure:'2026-11-16',
      guests,
      children:0,
      childAges:[],
      phone:'+36 30 555 1234',
      cabin:'Deluxe',
      intent:'booking_request',
      bookingRules:rules
    });
    assert.match(draft,pattern,language);
  }
});

test('14, 15 and 16 guest cancellation boundaries are localized consistently',()=>{
  const rules={
    depositPct:80,
    depositDueDays:10,
    cancellationDaysUnder15Guests:14,
    cancellationDaysFrom15Guests:30
  };
  for(const language of ['hu','de','en','si']){
    const original={
      hu:'Mik a foglalási feltételek és a lemondási szabályok?',
      de:'Was sind die Buchungsbedingungen und Stornierungsbedingungen?',
      en:'What are the booking conditions and cancellation terms?',
      si:'Kakšni so rezervacijski pogoji in pogoji odpovedi?'
    }[language];
    for(const [guests,days] of [[14,14],[15,30],[16,30]]){
      const draft=buildReplyDraft({
        language,original,arrival:'2026-11-12',departure:'2026-11-16',
        guests,children:0,childAges:[],phone:'+36 30 555 1234',
        cabin:'Deluxe',intent:'booking_request',bookingRules:rules
      });
      assert.match(draft,new RegExp(days+' (?:nap|Tage|days|dni)','u'),language+'/'+guests);
    }
  }
});


test('dense operational questions are answered from verified config',()=>{
  const operationalRules={
    reception24h:true,
    confirmedLateArrivalExample:'18:30',
    checkoutBy:'10:00',
    electricitySettlement:'metered_separate',
    parking:'available_large_group_review',
    firewood:'surcharge_price_unverified',
    returningGuestDiscountPct:20,
    returningGuestLookbackDays:730,
    returningGuestRequiresHistoryCheck:true
  };
  const draft=buildReplyDraft({
    language:'en',
    original:'We have three cars. Is electricity included or charged by the meter? Is firewood available and is there an extra charge? Can we arrive at 6:30 PM? What time do we need to leave? We stayed about one year ago; please check the returning-guest discount.',
    arrival:'2026-11-12',departure:'2026-11-16',guests:8,children:0,childAges:[],
    phone:'+44 7700 912345',cabin:'Deluxe',intent:'booking_request',
    operationalRules
  });
  assert.match(draft,/Electricity is charged separately/u);
  assert.match(draft,/Firewood is available/u);
  assert.match(draft,/Parking is available/u);
  assert.match(draft,/18:30/u);
  assert.match(draft,/10:00/u);
  assert.match(draft,/20%/u);
  assert.match(draft,/730 days/u);
  assert.match(draft,/not applied automatically/u);
});

test('deposit percentage changes from 16 guests (15 still 50%) and unknown group size stays explicit',()=>{
  const rules={depositPctUnder15Guests:50,depositPctFrom15Guests:80,depositDueDays:10,cancellationDaysUnder15Guests:14,cancellationDaysFrom15Guests:30};
  const under=buildReplyDraft({language:'hu',original:'Mekkora előleg kell?',guests:14,phone:'x',cabin:'Deluxe',bookingRules:rules});
  const boundary=buildReplyDraft({language:'hu',original:'Mekkora előleg kell?',guests:15,phone:'x',cabin:'Deluxe',bookingRules:rules});
  const over=buildReplyDraft({language:'hu',original:'Mekkora előleg kell?',guests:16,phone:'x',cabin:'Deluxe',bookingRules:rules});
  const unknown=buildReplyDraft({language:'hu',original:'Mekkora előleg kell?',guests:null,phone:'x',cabin:'Deluxe',bookingRules:rules});
  assert.match(under,/50%/u);
  assert.match(boundary,/50%/u);
  assert.doesNotMatch(boundary,/80%/u);
  assert.match(over,/80%/u);
  assert.match(unknown,/Az előleg 15 főig a szállásdíj 50%-a, 16 főtől 80%-a\./u);
});


test('pricing subquestions acknowledge season tax and alternatives',()=>{
  const pricingRules={highSeasonSurchargePct:10,highSeasonStart:'07-01',highSeasonEnd:'08-20',tourismTaxAdultNightlyHuf:550};
  const outside=buildReplyDraft({
    language:'en',
    original:'Please include any seasonal surcharge and tourist tax. If Deluxe is not available, suggest another suitable cabin type or a combination of units.',
    arrival:'2026-11-12',departure:'2026-11-16',guests:8,phone:'x',cabin:'Deluxe',pricingRules
  });
  assert.match(outside,/outside the period with the 10% high-season surcharge/u);
  assert.match(outside,/550 HUF per adult per night/u);
  assert.match(outside,/another suitable cabin type or a combination of units/u);

  const inside=buildReplyDraft({
    language:'hu',
    original:'Van szezonfelár?',
    arrival:'2027-07-10',departure:'2027-07-13',guests:4,phone:'x',cabin:'Deluxe',pricingRules
  });
  assert.match(inside,/10%-os főszezoni felár/u);
  assert.match(inside,/szállásdíjra vonatkozik, a dézsára nem/u);
});


test('dense guest letter keeps every verified answer in one final draft',async()=>{
  const {BUSINESS}=await import('./business-config.mjs');
  const {fishingQuestion}=await import('./fishing-rules.mjs');
  const original=`Hello,

We are planning a family fishing holiday and would like to stay from November 12 to November 16, 2026.
There would be 8 guests altogether: 5 adults and 3 children, aged 4, 9 and 13. We would prefer a Deluxe cabin, but if it is not available, please suggest another suitable cabin type or a combination of units.
If available, we would like a private fishing pier and a hot tub. We will also bring one small dog.
We are travelling with three cars.
Is electricity included or charged separately according to the meter?
Is firewood available and is there an additional charge?
Would it be possible to arrive at approximately 6:30 PM?
What time do we need to leave on departure day?
Please include any applicable seasonal surcharge, tourist tax and hot-tub charge.
We stayed about one year ago. Please check whether we may qualify for a returning-guest discount.
How much deposit is required, when must it be paid, and what are the cancellation conditions?
For fishing: what is the price of a 24-hour adult ticket for the Normal lake, do children need a separate ticket, are barbed hooks allowed, what are the minimum fish sizes, and what are the take-away fish prices?
Phone: +44 7700 912345.`;

  const fishingInfo=fishingQuestion(original,'en');
  const draft=buildReplyDraft({
    language:'en',original,arrival:'2026-11-12',departure:'2026-11-16',
    guests:8,children:3,childAges:[4,9,13],phone:'+44 7700 912345',
    cabin:'Deluxe',pier:true,hotTub:true,dog:true,intent:'booking_request',
    bookingRules:BUSINESS.bookingRules,operationalRules:BUSINESS.operationalRules,
    pricingRules:BUSINESS.pricingRules,knowledgeLines:fishingInfo?[fishingInfo.answer]:[]
  });

  assert.match(draft,/The deposit is 50% of the accommodation price/u);
  assert.match(draft,/The deposit is due within 7 days of the confirmation; if arrival is at most 14 days away, within 24 hours\./u);
  assert.match(draft,/If you cancel at least 14 days before arrival, the deposit is not forfeited\./u);
  assert.match(draft,/Electricity is charged separately/u);
  assert.match(draft,/Yes, there is firewood: it comes free with the hot tub/u);
  assert.match(draft,/Free parking/u);
  assert.match(draft,/18:30/u);
  assert.match(draft,/10:00/u);
  assert.match(draft,/20%/u);
  assert.match(draft,/730 days/u);
  assert.match(draft,/Pets are allowed.*2,000 HUF in 2026, 2,100 HUF in 2027 per pet per day/u);
  // Owner 2026-11-05: a hot-tub wish (no question) gets no tub sentence.
  assert.doesNotMatch(draft,/The hot tub can be rented separately/u);
  assert.match(draft,/outside the period with the 10% high-season surcharge/u);
  assert.match(draft,/550 HUF per adult per night/u);
  assert.match(draft,/another suitable cabin type or a combination of units/u);
  assert.match(draft,/7,500 \/ 3,750 HUF/u);
  assert.match(draft,/3,750 HUF/u);
  assert.match(draft,/Barbed hooks are not allowed/u);
  assert.match(draft,/zander 30 cm/u);
  assert.match(draft,/Take-away fish prices per kg/u);
  assert.match(draft,/Accommodation\n/u);
  assert.match(draft,/Fishing\n/u);
  assert.match(draft,/Booking terms\n/u);
  assert.doesNotMatch(draft,/only confirm them after a verified check|HUMAN_APPROVAL_REQUIRED|human approval required/iu);
  assert.doesNotMatch(draft,/122[ .]?200|244[ .]?400/u);
});

test('explicit total guest count overrides conflicting component wording',()=>{
  assert.equal(guestCountFromText('There will be 8 guests in total: 5 adults and 2 children.'),8);
  assert.equal(guestCountFromText('Összesen 8 fő érkezik: 5 felnőtt és 2 gyermek.'),8);
  assert.equal(guestCountFromText('Wir sind 8 Personen: 5 Erwachsene und 2 Kinder.'),8);
  assert.equal(guestCountFromText('Skupaj 8 oseb: 5 odraslih in 2 otroka.'),8);
});

test('adult plus child pairs still infer total when no explicit total is present',()=>{
  assert.equal(guestCountFromText('5 felnőtt és 3 gyermek érkezne.'),8);
  assert.equal(guestCountFromText('5 adults and 3 children would stay.'),8);
  assert.equal(guestCountFromText('5 Erwachsene und 3 Kinder kommen.'),8);
  assert.equal(guestCountFromText('5 odraslih in 3 otroci bi prišli.'),8);
});

test('cross-month ranges keep both months in EN DE SI and year rollover',()=>{
  const now=new Date('2026-10-01T12:00:00Z');
  assert.deepEqual(dateRangeFromText('October 30 to November 2, 2026',now),{arrival:'2026-10-30',departure:'2026-11-02',inferredYear:false});
  assert.deepEqual(dateRangeFromText('30. Oktober bis 2. November 2026',now),{arrival:'2026-10-30',departure:'2026-11-02',inferredYear:false});
  assert.deepEqual(dateRangeFromText('od 30. oktobra do 2. novembra 2026',now),{arrival:'2026-10-30',departure:'2026-11-02',inferredYear:false});
  assert.deepEqual(dateRangeFromText('December 30 to January 2, 2027',now),{arrival:'2026-12-30',departure:'2027-01-02',inferredYear:false});
});

test('Slovenian family cabin wording maps to Családi',()=>{
  assert.equal(cabinFromText('Želeli bi družinsko hiško.'),'Családi');
  assert.equal(cabinFromText('Zanima nas družinska nastanitev.'),'Családi');
});


test('short guest emails keep the correct reply language',()=>{
  assert.equal(languageFromText('Hi, 2 adults, Deluxe, 2 nights. Price please?'),'en');
  assert.equal(languageFromText('Hallo, 2 Erwachsene, Deluxe, 2 Nächte. Preis bitte?'),'de');
  assert.equal(languageFromText('Pozdravljeni, 2 odrasla, Deluxe, 2 noči. Cena?'),'si');
  assert.equal(languageFromText('Szia, 2 felnőtt, Deluxe, 2 éjszaka. Mennyi az ára?'),'hu');
});


test('explicit total guest count beats earlier per-unit wording',()=>{
  assert.equal(guestCountFromText('We need two cabins for 4 people each, 8 guests in total.'),8);
  assert.equal(guestCountFromText('Két házban 4 fő lenne házanként, összesen 8 fő.'),8);
  assert.equal(guestCountFromText('Pro Haus 4 Personen, insgesamt 8 Personen.'),8);
  assert.equal(guestCountFromText('V vsaki hiški 4 osebe, skupaj 8 oseb.'),8);
});


test('adult count parser reads all supported languages',async()=>{
  const {adultCountFromText}=await import('./sarberki-core.mjs');
  assert.equal(adultCountFromText('5 felnőtt és 3 gyermek'),5);
  assert.equal(adultCountFromText('5 adults and 3 children'),5);
  assert.equal(adultCountFromText('5 Erwachsene und 3 Kinder'),5);
  assert.equal(adultCountFromText('5 odraslih in 3 otroci'),5);
});


test('European numeric date ranges work in German and Slovenian style',()=>{
  const now=new Date('2026-10-02T12:00:00Z');
  assert.deepEqual(dateRangeFromText('Wir möchten vom 16.10.2026 bis 18.10.2026 bleiben.',now),{
    arrival:'2026-10-16',departure:'2026-10-18',inferredYear:false
  });
  assert.deepEqual(dateRangeFromText('Bivali bi od 16.10.2026 do 18.10.2026.',now),{
    arrival:'2026-10-16',departure:'2026-10-18',inferredYear:false
  });
});


test('written Hungarian and Slovenian adult-child counts are parsed without a numeric total',()=>{
  assert.equal(guestCountFromText('két felnőtt és két gyermek érkezne'),4);
  assert.equal(adultCountFromText('két felnőtt és két gyermek érkezne'),2);
  assert.equal(childCountFromText('két felnőtt és két gyermek érkezne'),2);

  assert.equal(guestCountFromText('dva odrasla in dva otroka bi prišla'),4);
  assert.equal(adultCountFromText('dva odrasla in dva otroka bi prišla'),2);
  assert.equal(childCountFromText('dva odrasla in dva otroka bi prišla'),2);

  assert.equal(guestCountFromText('trije odrasli in dva otroka'),5);
  assert.equal(adultCountFromText('trije odrasli in dva otroka'),3);
});


test('unknown child status also asks for child ages in HU DE EN SI',()=>{
  const cases=[
    ['hu',/Ha igen, kérjük, adja meg a gyermek\(ek\) életkorát is/u],
    ['de',/Falls ja, wie alt sind sie/u],
    ['en',/If so, please let us know their ages/u],
    ['si',/Če bodo z vami otroci, prosimo navedite tudi njihovo starost/u]
  ];
  for(const [lang,pattern] of cases){
    const questions=replyQuestions(lang,{needChildStatus:true});
    assert.equal(questions.length,1);
    assert.match(questions[0],pattern);
  }
});

test('real Kovacs Istvan numeric Hungarian date range is parsed',()=>{
  const message='2026.10.09-től 10.13.ig szeretnénk házat foglalni. 6 fő részére.';
  assert.deepEqual(dateRangeFromText(message,now),{arrival:'2026-10-09',departure:'2026-10-13',inferredYear:false});
});

test('known dates and party size offer capacity options without asking for a cabin type',()=>{
 const reply=buildReplyDraft({language:'hu',arrival:'2026-10-09',departure:'2026-10-13',guests:6,adults:null,children:null,cabin:'? – emberi döntésre vár',original:'6 fő részére. Milyen lehetőségek vannak erre az időpontra?'});
 assert.doesNotMatch(reply,/Melyik háztípust szeretné/u);
 assert.match(reply,/Szállás\n/u);
 assert.match(reply,/6 fő/u);
 assert.match(reply,/Deluxe[\s\S]*Családi[\s\S]*VIP/u);
 // Owner 2026-11-03 / AGENTS: a split is offered only after the whole houses are verified unavailable.
 assert.doesNotMatch(reply,/A\+C|B\+C|Osztott elhelyezés/u);
 assert.match(reply,/hány felnőtt érkezik/u);
 assert.match(reply,/érkezik-e gyermek/u);
});

test('guest reply keeps accommodation and fishing in separate thematic blocks',async()=>{
 const {BUSINESS}=await import('./business-config.mjs');
 const {fishingQuestion}=await import('./fishing-rules.mjs');
 const original='2026.10.09-től 10.13.ig 6 fő részére keresünk szállást. Milyen lehetőségek vannak? Horgászni is szeretnénk, milyen szabályok vannak?';
 const fishing=fishingQuestion(original,'hu');
 const reply=buildReplyDraft({language:'hu',arrival:'2026-10-09',departure:'2026-10-13',guests:6,cabin:'? – emberi döntésre vár',original,operationalRules:BUSINESS.operationalRules,bookingRules:BUSINESS.bookingRules,pricingRules:BUSINESS.pricingRules,knowledgeLines:fishing?[fishing.answer]:[]});
 assert.match(reply,/Szállás\n/u);
 assert.match(reply,/Horgászat\n/u);
 assert.ok(reply.indexOf('Szállás\n')<reply.indexOf('Horgászat\n'));
 assert.doesNotMatch(reply,/Melyik háztípust szeretné/u);
});


test('Hungarian short signature extracts guest name',()=>{
  assert.equal(nameFromText('Jó napot!\n6 fő részére érdeklődöm.\nÜdv.: Kovács István'),'Kovács István');
  const draft=buildReplyDraft({
    language:'hu',
    original:'2026.10.09-től 10.13.ig szeretnénk megszállni. 6 fő részére. Horgászat és parkolás érdekel.\nÜdv.: Kovács István',
    arrival:'2026-10-09',departure:'2026-10-13',guests:6,adults:null,children:null,phone:null,cabin:'? – emberi döntésre vár',
    knowledgeLines:['Horgászati tájékoztató.']
  });
  assert.match(draft,/^Tisztelt Kovács István!/u);
});

test('guest reply is grouped by topic and avoids repeated review language',()=>{
  const draft=buildReplyDraft({
    language:'hu',
    name:'Kovács István',
    original:'2026.10.09-től 10.13.ig 6 fő. Van szabad hely? Horgászni szeretnénk. Parkolás is érdekel.',
    arrival:'2026-10-09',departure:'2026-10-13',guests:6,adults:null,children:null,phone:null,cabin:'? – emberi döntésre vár',
    operationalRules:{parking:'available_large_group_review'},
    knowledgeLines:['Horgászati tájékoztató.']
  });
  assert.ok(draft.indexOf('Szállás\n')<draft.indexOf('Horgászat\n'));
  assert.match(draft,/Horgászat\nHorgászati tájékoztató\./u);
  assert.doesNotMatch(draft,/Melyik háztípust/u);
  assert.doesNotMatch(draft,/ellenőrzésre vár|emberi jóváhagyás|HUMAN_APPROVAL_REQUIRED/u);
});


test('standalone two-person wording maps to the 15th-house type while generic two-person stays stay ambiguous',()=>{
  assert.equal(cabinFromText('különálló kétfős faházat szeretnénk'),'Különálló 2 fős');
  assert.equal(cabinFromText('kétfős apartmant szeretnénk'),'? – emberi döntésre vár');
  assert.equal(cabinClarificationRequired('kétfős apartmant szeretnénk',2),true);
  assert.equal(cabinClarificationRequired('különálló kétfős faházat szeretnénk',2),false);
});

test('generic two-person enquiry asks cabin type and includes the standalone option',()=>{
  const reply=buildReplyDraft({
    language:'hu',
    original:'2026. november 6-8. között ketten jönnénk, egy kétfős apartmant szeretnénk.',
    arrival:'2026-11-06',departure:'2026-11-08',guests:2,adults:2,children:0,phone:'+36 30 555 1234',
    cabin:'? – emberi döntésre vár'
  });
  assert.match(reply,/Melyik háztípust szeretné/u);
  assert.match(reply,/Különálló 2 fős/u);
  assert.doesNotMatch(reply,/megkeressük a megfelelő szabad szállástípusokat/u);
});

test('generic four-person enquiry asks cabin type instead of silently treating it as split C',()=>{
  const reply=buildReplyDraft({
    language:'hu',
    original:'2026. november 6-8. között négyen jönnénk, egy négyfős apartmant szeretnénk.',
    arrival:'2026-11-06',departure:'2026-11-08',guests:4,adults:4,children:0,phone:'+36 30 555 1234',
    cabin:'? – emberi döntésre vár'
  });
  assert.match(reply,/Melyik háztípust szeretné/u);
  assert.doesNotMatch(reply,/megkeressük a megfelelő szabad szállástípusokat/u);
});

test('two explicitly requested two-person apartments are parsed as two units',()=>{
  assert.deepEqual(requestedUnitsFromText('kettő darab kétfős osztott apartmant szeretnénk'),{
    count:2,open:false,evidence:'kettő darab kétfős osztott apartmant'
  });
});


test('hot-tub questions always state separate rental when business rules say so',async()=>{
  const {BUSINESS}=await import('./business-config.mjs');
  const reply=buildReplyDraft({
    language:'hu',
    original:'Deluxe faházat szeretnénk dézsával. A dézsa mennyibe kerül?',
    arrival:'2026-11-06',departure:'2026-11-08',guests:2,adults:2,children:0,phone:'+36 30 555 1234',
    cabin:'Deluxe',
    operationalRules:BUSINESS.operationalRules
  });
  assert.match(reply,/Dézsa külön bérelhető: 30 000 Ft\/24 óra 6 főig, felette \+4 000 Ft\/fő, a díjat a helyszínen kell rendezni; a szabad időpontot külön ellenőrizzük\./u);
});


test('singular named cabin without a numeral is one booking unit, not one unit per guest',()=>{
  for(const message of [
    '2026. október 23–25. között 2 felnőtt és 2 gyermek részére Családi faházat szeretnénk.',
    'Deluxe faházban szeretnénk megszállni.',
    'VIP házra kérünk ajánlatot.'
  ]){
    const result=requestedUnitsFromText(message);
    assert.equal(result.count,1,message);
    assert.equal(result.open,false);
    assert.ok(result.evidence,message);
  }
  assert.equal(requestedUnitsFromText('2026. október 23–25. között 4 főre melyik ház elérhető?').count,0);
  assert.equal(requestedUnitsFromText('Családi vagy Deluxe faházat keresünk').count,0);
  assert.equal(requestedUnitsFromText('Családi faházak érdekelnek').count,0);
  assert.equal(requestedUnitsFromText('Két Családi faházat szeretnénk').count,2);
  assert.equal(requestedUnitsFromText('Több Családi faházat szeretnénk').open,true);
});
test('signed Test Guest name is not shortened to generic Vendég in HU salutation',()=>{
 const original='2026. október 23–25. között Családi faházat szeretnénk.\nÜdvözlettel:\nTeszt Vendég';
 assert.equal(nameFromText(original),'Teszt Vendég');
 const draft=buildReplyDraft({language:'hu',name:'Teszt Vendég',original,arrival:'2026-10-23',departure:'2026-10-25',cabin:'Családi',adults:2,children:2,childAges:[5,8],guests:4});
 assert.match(draft,/^Tisztelt Teszt Vendég!/u);
 assert.doesNotMatch(draft,/^Tisztelt Vendég!/u);
 const ordinary=buildReplyDraft({language:'hu',name:'Kovács László',original:'Deluxe faházat szeretnék',cabin:'Deluxe'});
 assert.match(ordinary,/^Tisztelt Kovács László!/u);
});
