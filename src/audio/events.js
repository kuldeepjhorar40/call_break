// Works out which sounds a state change calls for. Pure, so re-renders and
// repeated server updates can never play a sound twice.
import { suitOf } from '../game/deck/deck.js';
import { trickWinner } from '../game/validation/legalMoves.js';

// A "kaat" is a trump played on a non-trump lead that takes over the trick.
export function isKaat(trick, trump) {
  const last = trick.at(-1);
  if (trick.length < 2 || suitOf(last.card) !== trump || suitOf(trick[0].card) === trump) return false;
  return trickWinner(trick, trump) === last.seat;
}

// `seen` is what was returned last time (null on first load or reconnect from a reload).
export function soundsFor(seen, view) {
  const plays = [...view.completedTricks.flatMap((t) => t.cards), ...view.trick];
  const next = { round: view.roundNumber, count: plays.length };
  if (!seen) return { next, sounds: [] };
  const before = seen.round === next.round && seen.count <= next.count ? seen.count : 0;
  if (next.count === before) return { next, sounds: [] };

  // Only the newest card, so catching up after a network gap is not a burst of noise.
  const trick = plays.slice(Math.floor((next.count - 1) / 4) * 4);
  const sounds = [isKaat(trick, view.trump) ? 'kaat' : 'place'];
  if (trick.length === 4) sounds.push('collect');
  return { next, sounds };
}
