import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, shuffle, rankValue } from '../game/deck/deck.js';
import { dealFirstFive, dealRemaining } from '../game/dealing/dealing.js';
import { createRound, applyAction } from '../game/round.js';
import { viewFor } from '../game/view.js';

const cardsIn = (value) => JSON.stringify(value).match(/"(10|[2-9JQKA])[SHCD]"/g) ?? [];

test('deck has 52 unique cards, Ace highest, shuffle keeps them all', () => {
  const deck = createDeck();
  assert.equal(new Set(deck).size, 52);
  assert.ok(rankValue('AS') > rankValue('KS'));
  const mixed = shuffle(deck);
  assert.deepEqual([...mixed].sort(), [...deck].sort());
});

test('five each first, 13 each at the end, reserved card delivered last', () => {
  for (let dealer = 0; dealer < 4; dealer++) {
    const deck = shuffle(createDeck());
    const first = dealFirstFive(deck, dealer);
    assert.deepEqual(first.hands.map((h) => h.length), [5, 5, 5, 5]);
    assert.deepEqual(first.hands[(dealer + 1) % 4], deck.slice(0, 5));
    assert.equal(first.reserved, deck[51]);
    assert.ok(!first.hands.flat().includes(first.reserved));
    assert.ok(!first.stock.includes(first.reserved));

    const { hands, deliveries } = dealRemaining(first, dealer);
    assert.deepEqual(hands.map((h) => h.length), [13, 13, 13, 13]);
    assert.equal(new Set(hands.flat()).size, 52);
    assert.deepEqual(deliveries.at(-1), { seat: dealer, card: deck[51] });
    // second batch: 4, 4, 4 then only 3 for the dealer before the reserved card
    assert.equal(deliveries.slice(16, -1).filter((d) => d.seat === dealer).length, 3);
    assert.equal(deliveries.length, 32);
  }
});

test('a deck with duplicates is rejected', () => {
  const deck = createDeck();
  deck[0] = deck[1];
  assert.throws(() => dealFirstFive(deck, 0));
});

test('only the dealer previews the reserved card, and only until trump is chosen', () => {
  const dealer = 2;
  let round = createRound(dealer);
  const { reserved } = round;
  const checkViews = (expectPreview) => {
    for (let seat = 0; seat < 4; seat++) {
      const view = viewFor(round, seat);
      const shouldSee = expectPreview && seat === dealer;
      assert.equal(view.reservedPreview, shouldSee ? reserved : null);
      // nothing but the seat's own cards (and the dealer preview) is sent
      const allowed = new Set([...view.hand, view.reservedPreview].filter(Boolean).map((c) => `"${c}"`));
      assert.ok(cardsIn(view).every((c) => allowed.has(c)), `leak to seat ${seat}`);
    }
  };
  checkViews(true);
  round = applyAction(round, 3, { type: 'bid', amount: 5 });
  round = applyAction(round, 0, { type: 'pass' });
  round = applyAction(round, 1, { type: 'pass' });
  round = applyAction(round, 2, { type: 'pass' });
  assert.equal(round.phase, 'trump-select');
  checkViews(true);
  round = applyAction(round, 3, { type: 'chooseTrump', suit: 'H' });
  assert.equal(round.hands[dealer].at(-1), reserved); // now officially delivered
  checkViews(false);
});

test('hidden final bids are not sent until all four are locked', () => {
  let round = createRound(0);
  for (const seat of [1, 2, 3, 0]) round = applyAction(round, seat, { type: 'pass' });
  round = applyAction(round, 2, { type: 'finalBid', amount: 9 });
  assert.deepEqual(viewFor(round, 1).finalBids, [null, null, null, null]);
  assert.deepEqual(viewFor(round, 1).finalBidLocked, [false, false, true, false]);
  assert.equal(viewFor(round, 2).finalBids[2], 9);
});
