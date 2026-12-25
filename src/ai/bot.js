// Bots receive ONLY a seat's view (see game/view.js), so they cannot cheat.
import { SUITS, suitOf, rankValue, createDeck } from '../game/deck/deck.js';
import { trickWinner } from '../game/validation/legalMoves.js';
import { getBidBias } from './learning.js';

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
  // Learn void suits from each opponent's public failure to follow the led suit.
  const voidSuits = Array.from({ length: 4 }, () => new Set());
  for (const past of [...view.completedTricks, { cards: trick }]) {
    const lead = past.cards?.[0] ? suitOf(past.cards[0].card) : null;
    if (!lead) continue;
    for (const play of past.cards.slice(1)) {
      if (suitOf(play.card) !== lead) voidSuits[play.seat].add(lead);
    }
  }
  const isBoss = (c) => {
    const higherUnseen = unseen.filter((u) => suitOf(u) === suitOf(c) && rankValue(u) > rankValue(c));
    return higherUnseen.every((u) => {
      const possibleHolders = [0, 1, 2, 3].filter((other) => other !== seat && !voidSuits[other].has(suitOf(c)));
      return possibleHolders.length === 0;
    });
  };
  const target = special ? (special.seat === seat ? special.bid : 2) : view.finalBids[seat];
  const needMore = view.tricksWon[seat] < target;
  const tricksLeft = Math.max(0, 13 - view.completedTricks.length);
  // Evaluate legal cards using public trick history, contract pressure and card economy.
  const score = (card) => {
    const winsNow = trickWinner([...trick, { seat, card }], trump) === seat;
    const suit = suitOf(card), rank = rankValue(card);
    const trumpCost = suit === trump ? 5 : 0;
    const bossBonus = isBoss(card) ? 3 : 0;
    const highCardCost = rank >= 12 ? (14 - rank) * 0.7 : 0;
    const suitLength = view.hand.filter((c) => suitOf(c) === suit).length;
    const shortSuitBonus = suitLength === 1 ? 1.5 : 0;
    const winningValue = winsNow ? (needMore ? 18 : 3) : (needMore ? -5 : 1);
    const wastePenalty = winsNow && !needMore ? rank * 0.45 : 0;
    const trumpPenalty = trumpCost * (tricksLeft > 2 ? 0.7 : 0.25);
    return winningValue + bossBonus + shortSuitBonus - highCardCost - wastePenalty - trumpPenalty;
  };
  return [...cards].sort((a, b) => score(b) - score(a))[0] ?? lowest(cards, trump);
}

export function chooseAction(view, difficulty = 'normal', random = Math.random) {
  const options = view.legalActions;
  if (!options.length) return null;
  const pick = () => options[Math.floor(random() * options.length)];
  const easy = difficulty === 'easy';
  const hand = view.reservedPreview ? [...view.hand, view.reservedPreview] : view.hand;

  switch (view.phase) {
    case 'first-auction': {
      const estimate = strength(hand, bestSuit(hand)) * 1.8 + (easy ? 0.5 : 1.5) + getBidBias(view.seat);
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
        const estimate = strength(hand, view.trump) - (easy ? 0.75 : -0.25) + getBidBias(view.seat);
        amount = Math.min(Math.floor(estimate), 10);
      }
      return { type: 'finalBid', amount: Math.max(min, Math.min(13, amount)) };
    }
    default:
      if (easy && random() < 0.6) return pick();
      return { type: 'play', card: chooseCard(view) };
  }
}
