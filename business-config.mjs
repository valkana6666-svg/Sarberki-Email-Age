// Company-specific configuration.
// Keep reusable parsing/workflow code independent from these values so the same engine
// can be reused for another accommodation business by replacing configuration/adapters.
export const BUSINESS = Object.freeze({
  partyDefaults: Object.freeze({ adultOnlyChildren: 0 }),
  brandName: 'Sárberki Horgásztó',
  bookingUrl: 'https://sarberkito.hu/foglalas/',
  currency: 'HUF',
  locale: 'hu-HU',
  timezone: 'Europe/Budapest',
  bookingRules: Object.freeze({
    // Owner confirmation 2026-11-06: 1–15 guests 50%, from 16 guests 80% (key names are historical).
    depositPctUnder15Guests: 50,
    depositPctFrom15Guests: 80,
    depositLargeGroupMinGuests: 16,
    // Owner instruction 2026-10-22: exactly 14 calendar days uses 24 hours.
    // Owner clarification: cancellation threshold is 14 days for every group;
    // individual cancellation/payment handling still requires human review.
    depositDueDays: null,
    depositLeadDaysBoundary: 14,
    depositNormalWindowHours: 168,
    depositShortWindowHours: 24,
    depositExactBoundaryRequiresReview: false,
    cancellationAutomaticPolicyVerified: false,
    cancellationDaysUnder15Guests: 14,
    cancellationDaysFrom15Guests: 14,
    source: 'Owner instruction 2026-10-22: exactly 14 days = 24-hour payment; cancellation at least 14 days before arrival does not forfeit either 50% or 80% deposit; separate human approval required'
  }),
  operationalRules: Object.freeze({
    reception24h: true,
    confirmedLateArrivalExample: '18:30',
    checkinFrom: '14:00',
    checkoutBy: '10:00',
    // Owner 2026-11-05: every house has its own pier; each split house has two piers – one for the
    // upper C unit, and one shared half-and-half by units A and B. Never name internal house numbers.
    pierPerHouse: 'own',
    pierSplitHouse: 'c_own_ab_shared',
    electricitySettlement: 'metered_separate',
    parking: 'free_per_house', // owner 2026-11-29: split 2-person apartments 1 car, 4-person 2, other houses 3 (guest-facts.mjs)
    firewood: 'provided_free', // owner 2026-11-29: provided, not sold; own wood allowed but not recommended (guest-facts.mjs)
    returningGuestDiscountPct: 20,
    returningGuestLookbackDays: 730,
    // Owner 2026-11-28: the 20% is automatic when at least two of name / e-mail / phone match an earlier stay.
    returningGuestMinMatchingFields: 2,
    returningGuestRequiresHistoryCheck: true,
    // Owner 2026-11-21 (2027 price list: „20% a szállás és dézsa árából”): the hot tub is discounted too.
    returningGuestDiscountAppliesTo: Object.freeze(['accommodation','hotTub']),
    petAllowedForFee: true,
    petFeeVerified: true,
    petFeeHufPerPetPerDay: 2000,
    petFeeHufPerPetPerDay2027: 2100, // owner 2026-11-29 (#9 7253709816)
    hotTubAvailabilityRequiresCheck: true,
    hotTubFeeVerified: true, // owner confirmed the hotTubRentalRules tariff on 2026-11-05
    hotTubSeparateRental: true
  }),
  hotTubRentalRules: Object.freeze({
    separateRental: true,
    baseHufPer24Hours: 30000,
    includedPeople: 6,
    extraPersonHufPer24Hours: 4000,
    // Where the tubs STAND. Owner 2026-11-24: a guest of a house without one (split apartments 7-10) may rent a free
    // tub at another house; the team arranges which one and when.
    houseNumbers: Object.freeze([1,2,3,4,5,6,11,12,13,14,15]),
    source: "Tulajdonosi döntés, 2026-10-05; érvényesség megerősítve 2026-11-05; másik ház szabad dézsája bérelhető: 2026-11-24"
  }),
  // Owner 2026-11-12: split houses 7-8-9-10 stand in a row (neighbours = consecutive numbers). A and B are on the
  // ground floor and share one ground-floor terrace; C is upstairs, reached by a spiral staircase, with its own terrace.
  // Facts only - not yet used in guest letters (needs owner-approved wording).
  splitHouseLayout: Object.freeze({
    order: Object.freeze([7,8,9,10]),
    groundFloor: Object.freeze({segments:Object.freeze(['A','B']),terrace:'shared'}),
    upperFloor: Object.freeze({segments:Object.freeze(['C']),access:'spiral_staircase',terrace:'own'}),
    source: 'Tulajdonos, 2026-11-12'
  }),
  splitPhysicalUnits: Object.freeze([
    Object.freeze({id:'7A',physicalHouse:7,segment:'A',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'7B',physicalHouse:7,segment:'B',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'7C',physicalHouse:7,segment:'C',level:'upper',nominalGuests:4,previoPool:'splitC',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'8A',physicalHouse:8,segment:'A',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'8B',physicalHouse:8,segment:'B',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'8C',physicalHouse:8,segment:'C',level:'upper',nominalGuests:4,previoPool:'splitC',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'9A',physicalHouse:9,segment:'A',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'9B',physicalHouse:9,segment:'B',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'9C',physicalHouse:9,segment:'C',level:'upper',nominalGuests:4,previoPool:'splitC',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'10A',physicalHouse:10,segment:'A',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'10B',physicalHouse:10,segment:'B',level:'ground',nominalGuests:2,previoPool:'splitAB',hotTub:false,individualPrevioMappingVerified:false}),
    Object.freeze({id:'10C',physicalHouse:10,segment:'C',level:'upper',nominalGuests:4,previoPool:'splitC',hotTub:false,individualPrevioMappingVerified:false})
  ]),
  pricingRules: Object.freeze({
    extraAdultNightlyHuf: 4500,
    child0to3NightlyHuf: 0,
    child3to8NightlyHuf: 2250,
    publicExtraGuestRatesVerified: false,
    publicExtraGuestRatesNote: 'Legacy public price-list values conflict with the current accommodation base prices; do not use automatically without fresh verification.',
    tourismTaxAdultNightlyHuf: 550,
    highSeasonSurchargePct: 10,
    highSeasonStart: '07-01',
    highSeasonEnd: '08-20',
    oneNightSurchargePct: 20,
    source: 'Sárberki public website / price list'
  }),
  accommodationTypes: Object.freeze({
    deluxe: Object.freeze({
      label:'Deluxe',
      bookingName:'DELUXE faház',
      publicBookingRoomId:766439,
      basePriceGuests:4,
      publicListedNightlyHuf:60000,
      maxAdults:6,
      maxGuests:6,
      extraAdultPricing:'standard',
      physicalHouseNumbers:Object.freeze([11,12,13,14])
    }),
    family: Object.freeze({
      label:'Családi',
      bookingName:'Családi faház',
      publicBookingRoomId:766435,
      basePriceGuests:4,
      publicListedNightlyHuf:52000,
      maxAdults:8,
      maxGuests:8,
      extraAdultPricing:'standard',
      physicalHouseNumbers:Object.freeze([2,3,4,5,6])
    }),
    vip: Object.freeze({
      label:'VIP',
      bookingName:'VIP apartman',
      publicBookingRoomId:766437,
      basePriceGuests:4,
      publicListedNightlyHuf:60000,
      maxAdults:7,
      maxGuests:7,
      extraAdultPricing:'standard',
      physicalHouseNumbers:Object.freeze([1])
    }),
    small: Object.freeze({
      label:'Különálló 2 fős',
      bookingName:'Különálló 2 fős faház',
      publicBookingRoomId:766433,
      basePriceGuests:2,
      publicListedNightlyHuf:30000,
      maxAdults:2,
      maxGuests:3,
      extraAdultPricing:'not-allowed',
      childExtraBedPossible:true,
      physicalHouseNumbers:Object.freeze([15])
    }),
    splitA: Object.freeze({
      label:'Osztott A',
      bookingName:null,
      publicBookingRoomId:766441,
      publicBookingPoolName:'2 Fős apartman',
      previoTypeMappingVerified:true,
      previoObjectKindName:'2 fős apartman',
      previoObjectKindId:766441,
      previoObjectKindPoolSize:8,
      previoIndividualUnitMappingVerified:false,
      previoPairingVerified:false,
      basePriceGuests:2,
      publicListedNightlyHuf:23000,
      maxAdults:2,
      maxGuests:2,
      splitUnit:'A',
      physicalHouseNumbers:Object.freeze([7,8,9,10]),
      previoMappingVerified:false,
      publicPriceLabel:'2 fős apartman',
      publicPriceUrl:'https://sarberkito.hu/accomodation/',
      extraAdultPricing:'not-allowed'
    }),
    splitB: Object.freeze({
      label:'Osztott B',
      bookingName:null,
      publicBookingRoomId:766441,
      publicBookingPoolName:'2 Fős apartman',
      previoTypeMappingVerified:true,
      previoObjectKindName:'2 fős apartman',
      previoObjectKindId:766441,
      previoObjectKindPoolSize:8,
      previoIndividualUnitMappingVerified:false,
      previoPairingVerified:false,
      basePriceGuests:2,
      publicListedNightlyHuf:23000,
      maxAdults:2,
      maxGuests:2,
      splitUnit:'B',
      physicalHouseNumbers:Object.freeze([7,8,9,10]),
      previoMappingVerified:false,
      publicPriceLabel:'2 fős apartman',
      publicPriceUrl:'https://sarberkito.hu/accomodation/',
      extraAdultPricing:'not-allowed'
    }),
    splitC: Object.freeze({
      label:'Osztott C',
      bookingName:null,
      publicBookingRoomId:766443,
      publicBookingPoolName:'4 Fős apartman',
      previoTypeMappingVerified:true,
      previoObjectKindName:'4 fős apartman',
      previoObjectKindId:766443,
      previoObjectKindPoolSize:4,
      previoIndividualUnitMappingVerified:false,
      previoPairingVerified:false,
      basePriceGuests:4,
      publicListedNightlyHuf:44000,
      maxAdults:5,
      maxGuests:5,
      nominalGuests:4,
      fifthGuestRequiresExtraBed:true,
      splitUnit:'C',
      physicalHouseNumbers:Object.freeze([7,8,9,10]),
      previoMappingVerified:false,
      publicPriceLabel:'4 fős apartman',
      publicPriceUrl:'https://sarberkito.hu/accomodation/',
      extraAdultPricing:'standard'
    })
  }),
  // Owner 2026-12-15: per-business switches for automatic guest letters. Changed only on the owner's word.
  // checkMail: after OUR AI wrote a 48-hour option to Previo, a short check letter (date, party, cabin, price).
  automation: Object.freeze({
    checkMail: Object.freeze({ phone: true, chat: true })
  }),
  bookingProvider: Object.freeze({
    kind: 'previo-public-booking',
    root: 'https://booking.previo.cz',
    hotelId: '753011',
    language: 'hu'
  })
});
