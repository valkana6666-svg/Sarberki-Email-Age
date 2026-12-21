// Codex report on #9 (2026-12-21), owner: „Igen, javítsd ki a kettőt”.
// „12 faházat szeretnék foglalni.” lost the 12; „Két fő szeretne foglalni.” asked for the party size again.
// The cancellation sentence already worked (fixed 2026-11-02/04) and stays as a regression guard.
import test from 'node:test';
import assert from 'node:assert/strict';
import {guestCountFromText,requestedUnitsFromText} from '../sarberki-core.mjs';
import {evaluateCentralInquiry} from '../shared-core/central-inquiry-decision.mjs';
import {buildChatInquiryReply} from '../shared-core/inquiry-channel-adapters.mjs';
const now=new Date('2026-12-21T10:00:00Z');

test('cancellation sentence is answered as a cancellation request',()=>{
  const r=buildChatInquiryReply({message:'Lemondanám a foglalásomat.',language:'hu',now});
  assert.match(JSON.stringify(r),/lemondási kérelm/u);
});

test('12 cabins: the count is kept and flagged for the operator',()=>{
  assert.equal(requestedUnitsFromText('12 faházat szeretnék foglalni.').count,12);
  const d=evaluateCentralInquiry({message:'12 faházat szeretnék foglalni.',now});
  assert.equal(d.facts.units_requested,12);
  assert.ok(d.contradictions.some(c=>c.code==='party_or_units_out_of_range'));
  // A date before the noun is not a unit count; small counts are unchanged.
  assert.equal(requestedUnitsFromText('július 12 faházat foglalnánk').count,0);
  assert.equal(requestedUnitsFromText('2 faházat szeretnék foglalni.').count,2);
});

test('„Két fő” is two guests and is not asked again',()=>{
  for(const [t,g] of [['Két fő szeretne foglalni.',2],['Három főre foglalnék.',3],['2 fő szeretne foglalni.',2]])
    assert.equal(guestCountFromText(t),g,t);
  const d=evaluateCentralInquiry({message:'Két fő szeretne foglalni.',now});
  assert.equal(d.facts.guests,2);
  // „Két fős ház” describes the cabin, not the party.
  assert.equal(guestCountFromText('Két fős házat keresünk.'),null);
});
