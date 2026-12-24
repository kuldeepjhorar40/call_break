// Bots receive ONLY a seat's view (see game/view.js), so they cannot cheat.
import { SUITS, suitOf, rankValue, createDeck } from '../game/deck/deck.js';
import { trickWinner } from '../game/validation/legalMoves.js';

// Rough number of tricks a hand can win with this trump suit.
export function strength(hand, trump) {
  let total = 0;
  const trumps = hand.filter((c) => suitOf(c) === trump).length;
  for (const suit of SUITS) {
    const ranks = hand.filter((c) => suitOf(c) === suit).map(rankValue);
    if (ranks.includes(14)) total += 1;
    if (ranks.includes(13)) total += ranks.length >= 2 ? 0.75 : 0.3;
    if (ranks.includes(12) && ranks.length >= 3) total += 0.4;
    if (suit === trump) total += Math.max(0, ranks.length - 3) * 0.85;
    else if (ranks.length <= 1 && trumps >= 3) total += 0.5;
  }
  return total;
}

const bestSuit = (hand) =>
  SUITS.map((suit) => ({
    suit,
    score: strength(hand, suit) + hand.filter((c) => suitOf(c) === suit).length * 0.3,
  })).sort((a, b) => b.score - a.score)[0].suit;

const lowest = (cards, trump) =>
  [...cards].sort((a, b) => (suitOf(a) === trump) - (suitOf(b) === trump) || rankValue(a) - rankValue(b))[0];

function chooseCard(view) {
  const { seat, trick, trump, special } = view;
  const cards = view.legalActions.map((a) => a.card);
  const seen = new Set([...view.completedTricks.flatMap((t) => t.cards), ...trick].map((p) => p.card));
  view.hand.forEach((c) => seen.add(c));
  const unseen = createDeck().filter((c) => !seen.has(c));
  const isBoss = (c) => !unseen.some((u) => suitOf(u) === suitOf(c) && rankValue(u) > rankValue(c));

  const target = special ? (special.seat === seat ? special.bid : 2) : view.finalBids[seat];
  const needMore = view.tricksWon[seat] < target;

  if (trick.length === 0) {
    const boss = cards.find((c) => isBoss(c) && suitOf(c) !== trump);
    if (boss) return boss;
    const trumpBoss = cards.find((c) => isBoss(c) && suitOf(c) === trump);
    if (trumpBoss && needMore) return trumpBoss;
    return lowest(cards, trump);
  }
  const winning = cards.filter((c) => trickWinner([...trick, { seat, card: c }], trump) === seat);
  if (winning.length === 0) return lowest(cards, trump);
  // Not last to play: a card nobody can beat in its suit is safest.
  const boss = trick.length < 3 ? winning.find(isBoss) : null;
  return boss ?? lowest(winning, trump);
}

export function chooseAction(view, difficulty = 'normal', random = Math.random) {
  const options = view.legalActions;
  if (!options.length) return null;
  const pick = () => options[Math.floor(random() * options.length)];
  const easy = difficulty === 'easy';
  const hand = view.reservedPreview ? [...view.hand, view.reservedPreview] : view.hand;

  switch (view.phase) {
    case 'first-auction': {
      const estimate = strength(hand, bestSuit(hand)) * 1.8 + (easy ? 0.5 : 1.5);
      const cheapest = options.find((a) => a.type === 'bid');
      return cheapest && cheapest.amount <= estimate ? cheapest : { type: 'pass' };
    }
    case 'trump-select':
      return { type: 'chooseTrump', suit: bestSuit(hand) };
    case 'special-trump':
      return { type: 'chooseSpecialTrump', suit: bestSuit(hand) };
    case 'final-bid': {
      const min = options[0].amount;
      const best = Math.max(...SUITS.map((s) => strength(hand, s)));
      let amount;
      if (!easy && best >= 11) amount = Math.floor(best);
      else {
        const estimate = strength(hand, view.trump) - (easy ? 0.75 : -0.25);
        amount = Math.min(Math.floor(estimate), 10);
      }
      return { type: 'finalBid', amount: Math.max(min, Math.min(13, amount)) };
    }
    default:
      if (easy && random() < 0.6) return pick();
      return { type: 'play', card: chooseCard(view) };
  }
}
