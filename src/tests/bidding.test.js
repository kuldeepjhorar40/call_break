import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuction, auctionAction } from '../game/bidding/firstAuction.js';
import { finalBidRange, isValidFinalBid } from '../game/bidding/finalBidding.js';
import { findSpecialBidder, scoringTargets } from '../game/trump/trump.js';
import { createRound, applyAction } from '../game/round.js';

const bid = (amount) => ({ type: 'bid', amount });
const pass = { type: 'pass' };
const fin = (amount) => ({ type: 'finalBid', amount });

test('player after the dealer starts; limits and strict increase', () => {
  let a = createAuction(3);
  assert.equal(a.turn, 0);
  assert.throws(() => auctionAction(a, 1, bid(5)), /turn/);
  for (const bad of [4, 14, 5.5, '6']) assert.throws(() => auctionAction(a, 0, bid(bad)));
  a = auctionAction(a, 0, bid(7));
  assert.throws(() => auctionAction(a, 1, bid(7)));
  assert.throws(() => auctionAction(a, 1, bid(6)));
});

test('a passed player is skipped; last active bidder wins; earlier bids are remembered', () => {
  let a = createAuction(3);
  a = auctionAction(a, 0, bid(5));
  a = auctionAction(a, 1, pass);
  a = auctionAction(a, 2, bid(6));
  a = auctionAction(a, 3, pass);
  a = auctionAction(a, 0, bid(7));
  assert.equal(a.turn, 2); // seats 1 and 3 are out
  assert.throws(() => auctionAction(a, 1, bid(9)), /turn/);
  a = auctionAction(a, 2, pass);
  assert.ok(a.done);
  assert.equal(a.highBidder, 0);
  assert.deepEqual(a.firstBids, [7, null, 6, null]);
});

test('three passes still give the fourth player a choice', () => {
  let a = createAuction(0);
  for (const s of [1, 2, 3]) a = auctionAction(a, s, pass);
  assert.equal(a.done, false);
  assert.equal(auctionAction(a, 0, bid(5)).highBidder, 0);
});

test('a bid of 13 ends the auction at once', () => {
  const a = auctionAction(createAuction(0), 1, bid(13));
  assert.ok(a.done);
  assert.equal(a.highBidder, 1);
});

test('all pass: Spade trump, player after dealer leads, everyone may bid 2-13', () => {
  let r = createRound(1);
  for (const s of [2, 3, 0, 1]) r = applyAction(r, s, pass);
  assert.equal(r.phase, 'final-bid');
  assert.equal(r.trump, 'S');
  assert.equal(r.firstLeader, 2);
  [2, 3, 4, 10].forEach((n, s) => (r = applyAction(r, s, fin(n))));
  assert.deepEqual(r.finalBids, [2, 3, 4, 10]);
  assert.equal(r.special, null); // exactly 10 is not special
  assert.equal(r.phase, 'playing');
  assert.equal(r.turn, 2);
  assert.equal(r.trump, 'S');
});

test('final bid ranges: keep or raise, never lower', () => {
  for (const first of [5, 7, 10, 12, 13]) {
    assert.deepEqual(finalBidRange(first), { min: first, max: 13 });
    assert.ok(isValidFinalBid(first, first));
    assert.ok(!isValidFinalBid(first, first - 1));
  }
  assert.deepEqual(finalBidRange(null), { min: 2, max: 13 });
  assert.ok(!isValidFinalBid(null, 1));
  assert.ok(!isValidFinalBid(null, 14));
});

test('only the first-auction winner is held to their bid; outbid players may bid 2-13', () => {
  let r = createRound(3);
  r = applyAction(r, 0, bid(5));
  r = applyAction(r, 1, bid(6));
  for (const s of [2, 3, 0]) r = applyAction(r, s, pass);
  r = applyAction(r, 1, { type: 'chooseTrump', suit: 'H' });
  assert.throws(() => applyAction(r, 1, fin(5)), /between 6 and 13/);
  assert.equal(applyAction(r, 0, fin(2)).finalBids[0], 2); // bid 5 earlier, was outbid
});

test('a locked final bid cannot be changed', () => {
  let r = createRound(0);
  for (const s of [1, 2, 3, 0]) r = applyAction(r, s, pass);
  r = applyAction(r, 1, fin(4));
  assert.throws(() => applyAction(r, 1, fin(5)), /locked/);
});

test('special contract: 11-13 only, highest wins, ties clockwise after dealer', () => {
  assert.equal(findSpecialBidder([10, 10, 3, 2], 0), null);
  for (const n of [11, 12, 13]) assert.deepEqual(findSpecialBidder([2, 2, n, 2], 0), { seat: 2, bid: n });
  assert.deepEqual(findSpecialBidder([11, 12, 13, 2], 0), { seat: 2, bid: 13 });
  assert.equal(findSpecialBidder([12, 3, 12, 3], 0).seat, 2); // order 1,2,3,0
  assert.equal(findSpecialBidder([12, 3, 12, 3], 2).seat, 0); // order 3,0,1,2
  assert.equal(findSpecialBidder([12, 12, 12, 12], 3).seat, 0);
  assert.deepEqual(scoringTargets([12, 8, 6, 4], { seat: 0, bid: 12 }), [12, 2, 2, 2]);
});

test('special bidder alone picks the trump, which overrides the initial one', () => {
  let r = createRound(0);
  r = applyAction(r, 1, bid(5));
  for (const s of [2, 3, 0]) r = applyAction(r, s, pass);
  r = applyAction(r, 1, { type: 'chooseTrump', suit: 'H' });
  r = applyAction(r, 0, fin(2));
  r = applyAction(r, 1, fin(5));
  assert.equal(r.trump, 'H'); // final bidding alone changes nothing
  r = applyAction(r, 2, fin(12));
  r = applyAction(r, 3, fin(8));
  assert.equal(r.phase, 'special-trump');
  assert.throws(() => applyAction(r, 1, { type: 'chooseSpecialTrump', suit: 'C' }), /turn/);
  r = applyAction(r, 2, { type: 'chooseSpecialTrump', suit: 'C' });
  assert.equal(r.trump, 'C');
  assert.equal(r.initialTrump, 'H');
  assert.equal(r.turn, 1); // first-auction winner still leads
});
