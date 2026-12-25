import test from 'node:test';
import assert from 'node:assert/strict';
import {
  playBhabhiCard, requestHandCall, respondHandCall, legalCards,
} from '../game/bhabhiEngine.js';

const state = (overrides = {}) => ({
  hands: [['AS'], ['KS'], ['QS'], ['JS']],
  turn: 0, trick: [], leader: 0, out: [], discard: [],
  firstTrick: false, done: false, loser: null, draw: false,
  pendingOut: [], pendingCall: null, lastKaat: '', announcement: '',
  log: '', lastWinner: 0, lastTrick: [], resolving: false,
  ...overrides,
});

test('opening trick requires A spades and off-suit discards are dead cards, not a Thulla', () => {
  const game = state({
    firstTrick: true,
    hands: [['AS', '2H'], ['KS', 'AH'], ['3D', '4D'], ['JS', '4C']],
  });
  assert.deepEqual(legalCards(game, 0), ['AS']);
  let next = playBhabhiCard(game, 0, 'AS');
  next = playBhabhiCard(next, 1, 'KS');
  next = playBhabhiCard(next, 2, '3D');
  assert.equal(next.trick.length, 3);
  next = playBhabhiCard(next, 3, 'JS');
  assert.equal(next.firstTrick, false);
  assert.equal(next.trick.length, 0);
  assert.equal(next.discard.length, 4);
  assert.equal(next.hands[2].includes('3D'), false);
  assert.equal(next.out.includes(2), false);
  assert.equal(next.turn, 0);
});

test('a Thulla ends the trick immediately and the highest led-suit player picks up only cards already played', () => {
  const game = state({
    hands: [['10H'], ['KH'], ['2C'], ['AS', '4D']],
    turn: 0,
  });
  let next = playBhabhiCard(game, 0, '10H');
  next = playBhabhiCard(next, 1, 'KH');
  next = playBhabhiCard(next, 2, '2C');
  assert.equal(next.trick.length, 0);
  assert.equal(next.turn, 1);
  assert.deepEqual(next.hands[1], ['10H', 'KH', '2C']);
  assert.equal(next.out.includes(0), true);
  assert.equal(next.out.includes(2), true);
  assert.deepEqual(next.hands[3], ['AS', '4D']);
  assert.equal(next.hands[3].length, 2, 'players after the Thulla do not play');
});

test('Hand Call acceptance transfers the target full hand and marks them safe', () => {
  const game = state({
    hands: [['AS', '2H'], ['KH'], ['3S', '4D', '5C'], ['JS']],
    firstTrick: false,
  });
  const request = requestHandCall(game, 0, 2);
  assert.deepEqual(request.pendingCall, { from: 0, to: 2 });
  const accepted = respondHandCall(request, 2, true);
  assert.deepEqual(accepted.hands[0], ['AS', '2H', '3S', '4D', '5C']);
  assert.deepEqual(accepted.hands[2], []);
  assert.equal(accepted.out.includes(2), true);
  assert.equal(accepted.turn, 0);
});

test('Hand Call refusal leaves both hands unchanged and returns lead to requester', () => {
  const game = state({ firstTrick: false, hands: [['AS'], ['KS'], ['QS', '2C'], ['JS']] });
  const request = requestHandCall(game, 0, 2);
  const refused = respondHandCall(request, 2, false);
  assert.deepEqual(refused.hands, game.hands);
  assert.equal(refused.pendingCall, null);
  assert.equal(refused.turn, 0);
});

test('two-player high last card triggers a random card transfer from opponent hand', () => {
  const game = state({
    hands: [['AS'], ['2S', '3H', '4D'], [], []],
    out: [2, 3],
    turn: 0,
  });
  let next = playBhabhiCard(game, 0, 'AS', () => 0);
  next = playBhabhiCard(next, 1, '2S', () => 0);
  assert.equal(next.turn, 0);
  assert.deepEqual(next.hands[0], ['3H']);
  assert.deepEqual(next.hands[1], ['4D']);
  assert.equal(next.out.includes(0), false);
  assert.equal(next.out.includes(1), false);
});

test('if a last-card player is not the highest in a two-player clean trick, the other player is Bhabhi', () => {
  const game = state({
    hands: [['2S'], ['AS', '3H'], [], []],
    out: [2, 3],
    turn: 0,
  });
  let next = playBhabhiCard(game, 0, '2S');
  next = playBhabhiCard(next, 1, 'AS');
  assert.equal(next.done, true);
  assert.equal(next.loser, 1);
});


test('random last-card draw must be the only legal next lead', () => {
  const game = state({
    hands: [['AS'], ['2S', '3H', '4D'], [], []],
    out: [2, 3],
    turn: 0,
  });
  let next = playBhabhiCard(game, 0, 'AS', () => 0);
  next = playBhabhiCard(next, 1, '2S', () => 0);
  assert.deepEqual(legalCards(next, 0), ['3H']);
});

test('in the last two, the random picked card is led and normal follow-suit still applies', () => {
  const start = state({
    hands: [['AS'], ['2S', '3H', '4D'], [], []],
    out: [2, 3],
    turn: 0,
  });
  let game = playBhabhiCard(start, 0, 'AS', () => 0);
  game = playBhabhiCard(game, 1, '2S', () => 0);
  assert.deepEqual(legalCards(game, 0), ['3H']);

  game = playBhabhiCard(game, 0, '3H');
  assert.deepEqual(legalCards(game, 1), ['4D'], 'a player without hearts may cut with any card');
  game = playBhabhiCard(game, 1, '4D');
  assert.equal(game.loser, 0, 'the player who led the drawn heart picks up the Thulla pile and is left holding cards');
  assert.equal(game.hands[0].length, 2, 'the player who led the drawn heart picks up the Thulla pile');
  assert.equal(game.out.includes(1), true, 'opponent got away after using their last card');
});

test('in the last two, if the opponent follows with a higher card, the drawn-card player gets away', () => {
  const start = state({
    hands: [['AS'], ['2S', '3H', '4H'], [], []],
    out: [2, 3],
    turn: 0,
  });
  let game = playBhabhiCard(start, 0, 'AS', () => 0);
  game = playBhabhiCard(game, 1, '2S', () => 0);
  assert.deepEqual(legalCards(game, 0), ['3H']);
  game = playBhabhiCard(game, 0, '3H');
  assert.deepEqual(legalCards(game, 1), ['4H']);
  game = playBhabhiCard(game, 1, '4H');
  assert.equal(game.done, true);
  assert.equal(game.loser, 1);
  assert.equal(game.out.includes(0), true);
});

test('in the last two, lower final response means the player holding power loses, not a draw', () => {
  const start = state({
    hands: [['AS'], ['2S'], [], []],
    out: [2, 3],
    turn: 0,
  });
  let game = playBhabhiCard(start, 0, 'AS', () => 0);
  game = playBhabhiCard(game, 1, '2S', () => 0);
  assert.equal(game.done, true);
  assert.equal(game.loser, 0);
  assert.equal(game.out.includes(1), true);
});
