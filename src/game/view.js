// What ONE seat is allowed to see. Built as a whitelist, so new private
// fields in the state are never sent by accident.
import { legalActions } from './round.js';
import { trickWinner } from './validation/legalMoves.js';
import { SEATS } from './seats.js';

export function viewFor(state, seat) {
  if (!SEATS.includes(seat)) throw new Error('Unknown seat');
  const preview = seat === state.dealer && ['first-auction', 'trump-select'].includes(state.phase);
  const revealed = !state.finalBids.includes(null);

  return structuredClone({
    seat,
    phase: state.phase,
    version: state.version,
    dealer: state.dealer,
    turn: state.turn,
    hand: state.hands[seat],
    reservedPreview: preview ? state.reserved : null,
    handSizes: state.hands.map((h) => h.length),
    auction: state.auction,
    initialTrump: state.initialTrump,
    trump: state.trump,
    finalBidLocked: state.finalBids.map((b) => b !== null),
    finalBids: state.finalBids.map((b, i) => (revealed || i === seat ? b : null)),
    special: state.special,
    trickNumber: Math.min(state.completedTricks.length + 1, 13),
    trick: state.trick,
    trickLeader: state.trick[0]?.seat ?? (state.phase === 'playing' ? state.turn : null),
    trickWinning: state.trick.length ? trickWinner(state.trick, state.trump) : null,
    completedTricks: state.completedTricks,
    tricksWon: state.tricksWon,
    scores: state.scores,
    legalActions: legalActions(state, seat),
  });
}
