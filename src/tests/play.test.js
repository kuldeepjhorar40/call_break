import test from 'node:test';
import assert from 'node:assert/strict';
import { legalCards, trickWinner } from '../game/validation/legalMoves.js';

// trump is Spade unless stated
const trick = (...cards) => cards.map((card, seat) => ({ seat, card }));
const check = (hand, cards, expected, trump = 'S') =>
  assert.deepEqual(legalCards(hand, trick(...cards), trump), expected);

test('the leader may play anything', () => check(['2H', '3S'], [], ['2H', '3S']));

test('A1: must beat the lead suit if able', () => {
  check(['3H', 'KH', '2S', 'AD'], ['10H'], ['KH']);
  check(['JH', 'AH'], ['10H', 'QH'], ['AH']);
});
test('A1: cannot beat, so any lead-suit card', () => check(['3H', '4H', 'AD'], ['10H'], ['3H', '4H']));
test('A2: after a trump cut any lead-suit card is legal', () => check(['3H', 'KH'], ['10H', '2S'], ['3H', 'KH']));
test('A3: trump led, must beat it if able', () => {
  check(['3S', 'KS', 'AH'], ['10S'], ['KS']);
  check(['3S', '4S', 'AH'], ['10S'], ['3S', '4S']);
  check(['JS', 'AS'], ['10S', 'QS'], ['AS']);
});
test('B: void in lead suit must trump', () => check(['2S', 'KS', 'AD'], ['10H'], ['2S', 'KS']));
test('B: must overtrump when able', () => check(['2S', 'KS', 'AD'], ['10H', '3S'], ['KS']));
test('B: cannot overtrump, still must play a trump', () => check(['2S', 'AD'], ['10H', '3S'], ['2S']));
test('C: neither lead nor trump, any card', () => check(['2C', 'AD'], ['10H', '3S'], ['2C', 'AD']));
test('the chosen trump suit is used, not always Spade', () => check(['2D', 'AS'], ['10H'], ['2D'], 'D'));

test('winner: highest trump, else highest lead-suit card', () => {
  assert.equal(trickWinner(trick('10H', 'AH', '2S', '3S'), 'S'), 3);
  assert.equal(trickWinner(trick('10H', 'KH', 'AD', 'AC'), 'S'), 1);
  assert.equal(trickWinner(trick('10S', 'AH', 'JS', '2S'), 'S'), 2);
});
