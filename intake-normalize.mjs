import {vipApartmentAsCabin} from './business/sarberki/cabin-aliases.mjs';
import {
  activeMessageText,
  requestFlagsFromText,
  cabinFromText,
  guestCountFromText,
  adultCountFromText,
  childCountFromText,
  hasChildMention,
  childAgesFromText,
  dateRangeFromText,
  languageFromText,
  phoneFromText,
  requestedUnitsFromText,
  specialRequestsFromText
} from './sarberki-core.mjs';
import { createInquiryEnvelope } from './shared-core/inquiry-contract.mjs';
import { splitRequestFromText } from './split-units.mjs';

export function normalizeInquiryInput({
  sourceChannel,
  rawText='',
  receivedAt=null,
  sender=null,
  now=new Date(),
  timeZone='Europe/Budapest'
}={}){
  const text=vipApartmentAsCabin(activeMessageText(rawText));

  const dateRange=dateRangeFromText(text,now,timeZone);
  const guests=guestCountFromText(text);
  // Chat test 2026-11-16: "négyen jönnénk, felnőttek" / "ketten, gyerek nélkül" - a total plus "all adults" is an
  // adult count (no child mentioned with a number).
  const allAdults=Number.isInteger(guests)&&/(?<!\p{L})(?:mind(?:annyian)?\s+)?felnőttek(?!\p{L})|csak\s+felnőtt|gyerek(?:ek)?\s+nélkül|gyermek(?:ek)?\s+nélkül|(?<!\p{L})(?:all|only)\s+adults(?!\p{L})|nur\s+erwachsene|ohne\s+kinder|brez\s+otrok|samo\s+odrasl/iu.test(text);
  const adults=adultCountFromText(text) ?? (allAdults?guests:null);
  const explicitChildren=childCountFromText(text) ?? (allAdults&&adultCountFromText(text)==null?0:null);
  // Adult-only requests imply zero children unless the message mentions a child
  // whose count is still unresolved. Do not silently discard ambiguous children.
  const childMention=hasChildMention(text);
  const children=explicitChildren ?? (adults>0&&!childMention?0:null);
  const childAges=childAgesFromText(text);
  const units=requestedUnitsFromText(text);

  return createInquiryEnvelope({
    schemaVersion:'sarberki_inquiry_v1',
    sourceChannel,
    rawText:text,
    receivedAt,
    sender,
    normalized:{
      language:languageFromText(text),
      dates:dateRange ? {
        arrival:dateRange.arrival,
        departure:dateRange.departure,
        inferred_year:Boolean(dateRange.inferredYear)
      } : null,
      cabin:cabinFromText(text),
      guests:guests ?? null,
      adults:adults ?? null,
      children:children ?? null,
      child_ages:Array.isArray(childAges)?childAges:[],
      phone:phoneFromText(text),
      ...requestFlagsFromText(text),
      units_requested:units?.open ? null : (units?.count||null),
      units_open_request:Boolean(units?.open),
      special_requests:specialRequestsFromText(text),
      split_request:splitRequestFromText(text)
    }
  });
}

export function normalizePhoneAiTranscript(input={}){
  return normalizeInquiryInput({...input,sourceChannel:'phone_ai'});
}
