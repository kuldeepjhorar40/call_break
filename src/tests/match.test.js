import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreRound, formatScore } from '../game/scoring/scoring.js';
import { nextDealer } from '../game/dealer/rotation.js';
import { createMatch, playAction, startNextRound, winners, leaderboard, MATCH_LENGTHS } from '../game/match.js';
import { legalActions } from '../game/round.js';
import { secureRandomInt } from '../game/deck/deck.js';

test('normal scoring in integer tenths', () => {
  assert.deepEqual(scoreRound([5, 6, 2, 2], [7, 4, 2, 0], null), [52, -60, 20, -20]);
  assert.deepEqual(scoreRound([10, 2, 2, 2], [12, 1, 0, 0], null), [102, -20, -20, -20]);
  assert.equal(formatScore(52), '+5.2');
  assert.equal(formatScore(-100), '-10.0');
});

test('special failure: bidder loses the bid, others get exactly +2', () => {
  assert.deepEqual(scoreRound([12, 8, 6, 4], [9, 4, 0, 0], { seat: 0, bid: 12 }), [-120, 20, 20, 20]);
  assert.deepEqual(scoreRound([3, 11, 3, 3], [5, 8, 0, 0], { seat: 1, bid: 11 }), [20, -110, 20, 20]);
});

test('special success: others scored against 2', () => {
  assert.deepEqual(scoreRound([13, 8, 6, 4], [13, 0, 0, 0], { seat: 0, bid: 13 }), [130, -20, -20, -20]);
  assert.deepEqual(scoreRound([11, 8, 6, 4], [11, 2, 0, 0], { seat: 0, bid: 11 }), [110, 20, -20, -20]);
});

test('tricks must total 13', () => {
  assert.throws(() => scoreRound([12, 2, 2, 2], [14, 0, 0, 0], null));
});

test('dealer is the lowest total; ties checked from current dealer', () => {
  assert.equal(nextDealer([50, -20, 10, 30], 0), 1);
  assert.equal(nextDealer([-20, 10, -20, 30], 2), 2);
  assert.equal(nextDealer([-20, 10, -20, 30], 3), 0);
  assert.equal(nextDealer([0, 0, 0, 0], 3), 3);
});

test('first dealer comes from the random source', () => {
  for (let d = 0; d < 4; d++) {
    const match = createMatch(7, (max) => (max === 4 ? d : 0));
    assert.equal(match.round.dealer, d);
  }
  assert.throws(() => createMatch(10));
});

test('equal top totals share the win', () => {
  const match = { finished: true, totals: [100, 40, 100, -20] };
  assert.deepEqual(winners(match), [0, 2]);
  assert.deepEqual(leaderboard(match).map((p) => p.rank), [1, 1, 3, 4]);
});

// Full random matches through the real state machine, using only legal actions.
for (const length of MATCH_LENGTHS) {
  test(`complete ${length}-round match`, () => {
    let match = createMatch(length);
    for (;;) {
      while (match.round.phase !== 'complete') {
        const seat = match.round.turn ?? match.round.finalBids.indexOf(null);
        const options = legalActions(match.round, seat);
        assert.ok(options.length > 0, `stuck in ${match.round.phase}`);
        match = playAction(match, seat, options[secureRandomInt(options.length)]);
      }
      assert.equal(match.round.tricksWon.reduce((a, b) => a + b), 13);
      assert.ok(match.round.hands.every((h) => h.length === 0));
      if (match.finished) break;
      const expected = nextDealer(match.totals, match.round.dealer);
      match = startNextRound(match);
      assert.equal(match.round.dealer, expected);
    }
    assert.equal(match.history.length, length);
    for (let s = 0; s < 4; s++) {
      assert.equal(match.totals[s], match.history.reduce((sum, r) => sum + r.scores[s], 0));
    }
    assert.ok(winners(match).length >= 1);
    assert.throws(() => startNextRound(match), /over/);
  });
}
