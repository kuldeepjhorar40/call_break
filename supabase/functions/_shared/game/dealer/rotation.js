import { clockwiseFrom } from '../seats.js';

// Lowest cumulative score deals next; ties are checked from the current dealer.
export function nextDealer(totals, currentDealer) {
  const lowest = Math.min(...totals);
  return clockwiseFrom(currentDealer).find((seat) => totals[seat] === lowest);
}
