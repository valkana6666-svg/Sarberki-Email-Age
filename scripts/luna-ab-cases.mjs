// Owner 2026-12-07 (5 USD budget, „Rendben, így legyen”): synthetic cases for the gpt-5.6-luna vs gpt-6-luna A/B
// measurement. Fictional guests only – no real names, e-mails or phone numbers.

// Intent routing: every message of a conversation has a gold label (question / stay / both / other).
export const INTENT_CASES=[
 {id:'i-hu-1',m:[['Jó napot!','other'],['Mennyibe kerül a VIP faház?','question'],['Akkor július 10-től 13-ig kérnénk, 2 felnőtt.','stay']]},
 {id:'i-hu-2',m:[['Szeretnék foglalni.','stay'],['Hány fő fér el a deluxe faházban?','question'],['Köszönöm!','other']]},
 {id:'i-hu-3',m:[['Van szabad faház augusztus 3-tól 6-ig 4 főre?','both']]},
 {id:'i-hu-4',m:[['Lehet kutyát vinni?','question'],['és mennyi a díja?','question']]},
 {id:'i-hu-5',m:[['A családi faházat kérjük.','stay'],['Két felnőtt és két gyerek, 5 és 9 évesek.','stay'],['Van dézsa is?','question']]},
 {id:'i-hu-6',m:[['teszt.vendeg@example.com','other'],['Igen, mehet.','other']]},
 {id:'i-hu-7',m:[['Mi az a VIP faház?','question'],['Miért osztott a ház?','question']]},
 {id:'i-hu-8',m:[['május 1-től 3-ig lennénk, mennyibe kerül a családi?','both']]},
 {id:'i-hu-9',m:[['jo napot szeretnek erdeklodni','other'],['3 ejszakara kene haz 2 felnottnek','stay']]},
 {id:'i-hu-10',m:[['Hánytól lehet érkezni?','question'],['Rendben, akkor a Deluxe-ot kérjük június 5-től 7-ig.','stay']]},
 {id:'i-de-1',m:[['Guten Tag!','other'],['Was kostet das VIP Haus?','question'],['Dann bitte vom 10. bis 13. Juli für 2 Erwachsene.','stay']]},
 {id:'i-de-2',m:[['Haben Sie vom 3. bis 6. August ein Haus für 4 Personen frei?','both']]},
 {id:'i-de-3',m:[['Darf ich meinen Hund mitbringen?','question'],['Danke schön.','other']]},
 {id:'i-de-4',m:[['Wir nehmen das Familienhaus.','stay'],['Gibt es dort eine Spülmaschine?','question']]},
 {id:'i-de-5',m:[['Zwei Erwachsene und ein Kind, 6 Jahre alt.','stay'],['Wie hoch ist die Anzahlung?','question']]},
 {id:'i-en-1',m:[['Hello!','other'],['How much is the family cabin?','question'],['Then from July 10 to 13 for 2 adults, please.','stay']]},
 {id:'i-en-2',m:[['Is there a free cabin from August 3 to 6 for 4 people?','both']]},
 {id:'i-en-3',m:[['We would like to book the Deluxe cabin.','stay'],['What time is check-out?','question'],['Thanks!','other']]},
 {id:'i-en-4',m:[['Can we fish at night?','question'],['and the ticket price?','question']]},
 {id:'i-en-5',m:[['Two adults and two kids, ages 4 and 8.','stay'],['My name is Test Guest.','other']]},
 {id:'i-si-1',m:[['Dober dan!','other'],['Koliko stane VIP hiška?','question'],['Potem od 10. do 13. julija za 2 odrasla.','stay']]},
 {id:'i-si-2',m:[['Ali imate prosto hiško od 3. do 6. avgusta za 4 osebe?','both']]},
 {id:'i-si-3',m:[['Lahko pripeljem psa?','question'],['Hvala.','other']]},
 {id:'i-si-4',m:[['Rezervirali bi družinsko hiško.','stay'],['Ali je tam masažna kad?','question']]},
];

// E-mail extraction: gold fields (null = must stay empty). Received 2026-12-07.
export const EMAIL_RECEIVED='2026-12-07T10:00:00Z';
export const EMAIL_CASES=[
 {id:'e-hu-1',text:'Jó napot! 2027. március 12-től 15-ig szeretnénk a VIP faházat 2 felnőtt részére. Üdvözlettel: Teszt Elek',gold:{arrival:'2027-03-12',departure:'2027-03-15',adults:2,children:null,unit:'VIP'}},
 {id:'e-hu-2',text:'Tisztelt Sárberki! Április 2-án érkeznénk és 5-én mennénk, 2 felnőtt és 2 gyerek (6 és 10 évesek). Családi faház érdekelne.',gold:{arrival:'2027-04-02',departure:'2027-04-05',adults:2,children:2,child_ages:[6,10],unit:'Családi'}},
 {id:'e-hu-3',text:'Sziasztok, 4 felnőtt jönne horgászni, valamikor nyáron. Milyen házak vannak?',gold:{arrival:null,departure:null,adults:4,children:null,unit:null}},
 {id:'e-hu-4',text:'Jó napot, a deluxe faházat foglalnánk május 20-tól 23-ig, 3 felnőtt. Köszönöm.',gold:{arrival:'2027-05-20',departure:'2027-05-23',adults:3,children:null,unit:'Deluxe'}},
 {id:'e-de-1',text:'Guten Tag, wir möchten vom 8. bis 11. Juni 2027 das Familienhaus für 2 Erwachsene und 1 Kind (7 Jahre) buchen. Mit freundlichen Grüßen',gold:{arrival:'2027-06-08',departure:'2027-06-11',adults:2,children:1,child_ages:[7],unit:'Családi'}},
 {id:'e-de-2',text:'Hallo, haben Sie ein Apartment im geteilten Haus vom 14. bis 16. Mai für 2 Personen frei?',gold:{arrival:'2027-05-14',departure:'2027-05-16',adults:2,children:null,unit:'Osztott'}},
 {id:'e-de-3',text:'Sehr geehrte Damen und Herren, wir sind 3 Angler und interessieren uns für einen Aufenthalt. Was kostet das?',gold:{arrival:null,departure:null,adults:3,children:null,unit:null}},
 {id:'e-en-1',text:'Hi, we would like to stay in the VIP cabin from July 1 to July 4, 2027. Two adults. Best regards',gold:{arrival:'2027-07-01',departure:'2027-07-04',adults:2,children:null,unit:'VIP'}},
 {id:'e-en-2',text:'Hello, is the Deluxe cabin available arriving 20 August and leaving 24 August? We are 2 adults and a child aged 3.',gold:{arrival:'2027-08-20',departure:'2027-08-24',adults:2,children:1,child_ages:[3],unit:'Deluxe'}},
 {id:'e-en-3',text:'Hey, how much is a fishing ticket? Thanks',gold:{arrival:null,departure:null,adults:null,children:null,unit:null}},
 {id:'e-si-1',text:'Pozdravljeni, želeli bi družinsko hiško od 10. do 13. junija 2027 za 2 odrasla in 2 otroka (5 in 8 let).',gold:{arrival:'2027-06-10',departure:'2027-06-13',adults:2,children:2,child_ages:[5,8],unit:'Családi'}},
 {id:'e-si-2',text:'Dober dan, ali je VIP hiška prosta od 3. do 5. septembra? Sva dva odrasla.',gold:{arrival:'2027-09-03',departure:'2027-09-05',adults:2,children:null,unit:'VIP'}},
];

// Translation into Hungarian: the existing safe check (numbers kept) must pass; `want` = words the translation must hold.
export const TRANSLATION_CASES=[
 {id:'t-de-1',lang:'de',text:'Guten Tag, wir möchten vom 12.07.2027 bis 15.07.2027 ein Ferienhaus für 2 Erwachsene und 1 Kind (6 Jahre) mieten. Ist ein Hund erlaubt?',want:[/faház/i,/kutya/i]},
 {id:'t-de-2',lang:'de',text:'Hallo, was kostet die Angelkarte pro Tag? Wir sind 3 Personen und bleiben 2 Nächte.',want:[/horgász/i]},
 {id:'t-de-3',lang:'de',text:'Wir interessieren uns für das Deluxe Haus im August. Gibt es einen Badezuber?',want:[/Deluxe/,/dézsa|fürdő/i]},
 {id:'t-en-1',lang:'en',text:'Hello, we would like to book a cabin from 3 to 6 August 2027 for 4 adults. Could you send us the price?',want:[/faház/i,/ár/i]},
 {id:'t-en-2',lang:'en',text:'Hi, is it possible to arrive at 18:00 on Friday? We booked the Deluxe cabin for 2 nights.',want:[/Deluxe/,/18/]},
 {id:'t-en-3',lang:'en',text:'Can we bring our two dogs? They are small and quiet. Thank you!',want:[/kutya/i]},
 {id:'t-si-1',lang:'si',text:'Pozdravljeni, želeli bi rezervirati hiško od 10. do 13. julija 2027 za 2 odrasla in 1 otroka.',want:[/faház/i]},
 {id:'t-si-2',lang:'si',text:'Koliko stane ribiška karta za en dan? Hvala in lep pozdrav.',want:[/horgász/i]},
];
