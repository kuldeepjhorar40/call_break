// All scores are integer tenths: 52 means +5.2
import { scoringTargets } from '../trump/trump.js';

export function scoreTarget(target, tricks) {
  return tricks >= target ? target * 10 + (tricks - target) : -target * 10;
}

export function scoreRound(finalBids, tricksWon, special) {
  const total = tricksWon.reduce((a, b) => a + b, 0);
  if (total !== 13 || tricksWon.some((t) => !Number.isInteger(t) || t < 0)) {
    throw new Error('Tricks must add up to 13');
  }
  const targets = scoringTargets(finalBids, special);
  const specialFailed = special !== null && tricksWon[special.seat] < special.bid;
  return targets.map((target, seat) => {
    if (specialFailed && seat !== special.seat) return 20; // automatic +2
    return scoreTarget(target, tricksWon[seat]);
  });
}

export const formatScore = (tenths) => `${tenths > 0 ? '+' : ''}${(tenths / 10).toFixed(1)}`;
