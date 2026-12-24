// Cards are short strings: rank + suit, e.g. "AS", "10H".
export const SUITS = ['S', 'H', 'C', 'D'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SUIT_INFO = {
  S: { name: 'Spade', indian: 'Hukum', symbol: '♠' },
  H: { name: 'Heart', indian: 'Paan', symbol: '♥' },
  C: { name: 'Club', indian: 'Chidi', symbol: '♣' },
  D: { name: 'Diamond', indian: 'Eent', symbol: '♦' },
};

export const suitOf = (card) => card.slice(-1);
export const rankValue = (card) => RANKS.indexOf(card.slice(0, -1)) + 2; // Ace = 14

export const createDeck = () => SUITS.flatMap((s) => RANKS.map((r) => r + s));

// Unbiased random integer in [0, max) using the platform's secure generator.
export function secureRandomInt(max) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % max;
}

// Fisher-Yates. `randomInt` can be replaced in tests.
export function shuffle(deck, randomInt = secureRandomInt) {
  const out = [...deck];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
