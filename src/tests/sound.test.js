import test from 'node:test';
import assert from 'node:assert/strict';
import { isKaat, soundsFor } from '../audio/events.js';

const trick = (...cards) => cards.map((card, seat) => ({ seat, card }));
const view = (cards, done = [], roundNumber = 1) => ({ trick: trick(...cards), completedTricks: done, roundNumber, trump: 'S' });

test('kaat only when a trump takes over a non-trump lead', () => {
  assert.ok(isKaat(trick('10H', '2S'), 'S'));
  assert.ok(isKaat(trick('10H', '2S', '5S'), 'S')); // overtrump
  assert.ok(!isKaat(trick('10H', '9S', '2S'), 'S')); // too small to cut
  assert.ok(!isKaat(trick('10H', 'AH'), 'S'));
  assert.ok(!isKaat(trick('10S', 'AS'), 'S')); // trump was led
  assert.ok(!isKaat(trick('2S'), 'S'));
});

test('each card sounds once; reload and repeat updates are silent', () => {
  let { next, sounds } = soundsFor(null, view(['10H', '2S']));
  assert.deepEqual(sounds, []);
  ({ next, sounds } = soundsFor(next, view(['10H', '2S'])));
  assert.deepEqual(sounds, []);
  ({ next, sounds } = soundsFor(next, view(['10H', '2S', '3H'])));
  assert.deepEqual(sounds, ['place']);
  const done = [{ cards: trick('10H', '2S', '3H', '5S'), winner: 3 }];
  ({ next, sounds } = soundsFor(next, view([], done)));
  assert.deepEqual(sounds, ['kaat', 'collect']);
  assert.deepEqual(soundsFor(next, view([], done)).sounds, []);
  assert.deepEqual(soundsFor(next, view(['4C'], [], 2)).sounds, ['place']); // new round
});
