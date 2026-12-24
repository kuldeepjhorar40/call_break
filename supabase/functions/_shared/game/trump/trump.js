import { SUITS } from '../deck/deck.js';
import { clockwiseFrom, nextSeat } from '../seats.js';

export const DEFAULT_TRUMP = 'S';
export const SPECIAL_ABOVE = 10; // 11, 12, 13 activate the special contract

export const isSuit = (suit) => SUITS.includes(suit);

// Highest bid above 10. Ties go to the first seat clockwise after the dealer.
export function findSpecialBidder(finalBids, dealer) {
  let best = null;
  for (const seat of clockwiseFrom(nextSeat(dealer))) {
    const bid = finalBids[seat];
    if (bid > SPECIAL_ABOVE && (best === null || bid > best.bid)) best = { seat, bid };
  }
  return best;
}

export function scoringTargets(finalBids, special) {
  if (!special) return [...finalBids];
  return finalBids.map((_, seat) => (seat === special.seat ? special.bid : 2));
}
