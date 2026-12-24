import { createRound, applyAction } from './round.js';
import { createDeck, shuffle, secureRandomInt } from './deck/deck.js';
import { nextDealer } from './dealer/rotation.js';
import { SEATS } from './seats.js';
import { viewFor } from './view.js';

export const MATCH_LENGTHS = [7, 11, 21, 31, 41];

export function createMatch(totalRounds, randomInt = secureRandomInt) {
  if (!MATCH_LENGTHS.includes(totalRounds)) throw new Error('Invalid match length');
  const dealer = randomInt(4);
  return {
    totalRounds,
    roundNumber: 1,
    totals: [0, 0, 0, 0],
    history: [],
    finished: false,
    round: createRound(dealer, shuffle(createDeck(), randomInt)),
  };
}

// Applies an action; when the round completes, records it in the totals and history.
export function playAction(match, seat, action) {
  const round = applyAction(match.round, seat, action);
  const next = { ...match, round };
  if (round.phase !== 'complete') return next;

  next.totals = match.totals.map((t, i) => t + round.scores[i]);
  next.history = [
    ...match.history,
    {
      round: match.roundNumber,
      dealer: round.dealer,
      trump: round.trump,
      special: round.special,
      bids: round.finalBids,
      tricksWon: round.tricksWon,
      scores: round.scores,
      totals: next.totals,
    },
  ];
  next.finished = match.roundNumber === match.totalRounds;
  return next;
}

export function startNextRound(match, randomInt = secureRandomInt) {
  if (match.finished) throw new Error('The match is over');
  if (match.round.phase !== 'complete') throw new Error('The current round is not finished');
  const dealer = nextDealer(match.totals, match.round.dealer);
  return {
    ...match,
    roundNumber: match.roundNumber + 1,
    round: createRound(dealer, shuffle(createDeck(), randomInt)),
  };
}

// Best first. Equal totals share the same rank.
export function leaderboard(match) {
  return SEATS.map((seat) => ({
    seat,
    total: match.totals[seat],
    rank: 1 + match.totals.filter((t) => t > match.totals[seat]).length,
  })).sort((a, b) => a.rank - b.rank || a.seat - b.seat);
}

export const winners = (match) =>
  match.finished ? leaderboard(match).filter((p) => p.rank === 1).map((p) => p.seat) : [];

// Everything one seat needs on screen.
export const clientView = (match, seat) => ({
  ...viewFor(match.round, seat),
  totals: match.totals,
  history: match.history,
  roundNumber: match.roundNumber,
  totalRounds: match.totalRounds,
  finished: match.finished,
});
