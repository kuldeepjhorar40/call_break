import { MAX_BID } from './firstAuction.js';

export const NEVER_BID_MIN = 2;

export function finalBidRange(firstBid) {
  return { min: firstBid ?? NEVER_BID_MIN, max: MAX_BID };
}

export function isValidFinalBid(firstBid, amount) {
  const { min, max } = finalBidRange(firstBid);
  return Number.isInteger(amount) && amount >= min && amount <= max;
}
