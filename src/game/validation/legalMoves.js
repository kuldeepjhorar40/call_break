// The ONE legal-move engine. UI, server and bots must all import this.
import { suitOf, rankValue } from '../deck/deck.js';

// trick = [{ seat, card }, ...] in play order
const highest = (trick, suit) =>
  Math.max(0, ...trick.filter((p) => suitOf(p.card) === suit).map((p) => rankValue(p.card)));

export function legalCards(hand, trick, trump) {
  if (trick.length === 0) return [...hand];

  const lead = suitOf(trick[0].card);
  const follow = hand.filter((c) => suitOf(c) === lead);

  if (follow.length > 0) {
    // A non-trump lead that has been cut: any card of the lead suit.
    const cut = lead !== trump && trick.some((p) => suitOf(p.card) === trump);
    if (cut) return follow;
    const higher = follow.filter((c) => rankValue(c) > highest(trick, lead));
    return higher.length > 0 ? higher : follow;
  }

  const trumps = hand.filter((c) => suitOf(c) === trump);
  if (trumps.length === 0) return [...hand];

  // If another player has already trumped the lead suit, overtrump only
  // when we can beat the highest trump currently on the table.
  // If we cannot overtrump, we may discard any card instead of wasting
  // a lower trump. If no trump has been played yet, trumping is mandatory.
  const highestTrump = highest(trick, trump);
  if (highestTrump > 0) {
    const overtrumps = trumps.filter((c) => rankValue(c) > highestTrump);
    return overtrumps.length > 0 ? overtrumps : [...hand];
  }

  return trumps;
}

export function trickWinner(trick, trump) {
  if (trick.length === 0) return null;
  const suit = trick.some((p) => suitOf(p.card) === trump) ? trump : suitOf(trick[0].card);
  return trick
    .filter((p) => suitOf(p.card) === suit)
    .reduce((best, p) => (rankValue(p.card) > rankValue(best.card) ? p : best)).seat;
}
