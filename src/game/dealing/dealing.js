import { clockwiseFrom, nextSeat } from '../seats.js';

// Five cards each, starting after the dealer. The deck's final card is set aside.
export function dealFirstFive(deck, dealer) {
  if (deck.length !== 52 || new Set(deck).size !== 52) throw new Error('Deck must have 52 unique cards');
  const stock = deck.slice(0, 51);
  const reserved = deck[51];
  const hands = [[], [], [], []];
  for (const seat of clockwiseFrom(nextSeat(dealer))) hands[seat] = stock.splice(0, 5);
  return { hands, stock, reserved };
}

// Two batches of four (dealer gets three in the last one), then the reserved card.
export function dealRemaining({ hands, stock, reserved }, dealer) {
  const left = [...stock];
  const newHands = hands.map((h) => [...h]);
  const deliveries = []; // order of delivery, private: never send to clients
  const give = (seat, card) => {
    newHands[seat].push(card);
    deliveries.push({ seat, card });
  };
  for (let batch = 0; batch < 2; batch++) {
    for (const seat of clockwiseFrom(nextSeat(dealer))) {
      const count = batch === 1 && seat === dealer ? 3 : 4;
      left.splice(0, count).forEach((card) => give(seat, card));
    }
  }
  give(dealer, reserved);
  return { hands: newHands, deliveries };
}
