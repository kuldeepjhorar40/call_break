import { nextSeat } from '../seats.js';

export const FIRST_MIN = 5;
export const MAX_BID = 13;

export function createAuction(dealer) {
  return {
    turn: nextSeat(dealer),
    highBid: null,
    highBidder: null,
    passed: [false, false, false, false],
    firstBids: [null, null, null, null], // each seat's latest bid, kept even after passing
    log: [],
    done: false,
  };
}

export const minNextBid = (auction) => (auction.highBid === null ? FIRST_MIN : auction.highBid + 1);

// action: { type: 'bid', amount } or { type: 'pass' }
export function auctionAction(auction, seat, action) {
  if (auction.done) throw new Error('The auction is over');
  if (seat !== auction.turn) throw new Error('Not your turn');
  const a = structuredClone(auction);

  if (action.type === 'pass') {
    a.passed[seat] = true;
  } else if (action.type === 'bid') {
    const { amount } = action;
    if (!Number.isInteger(amount) || amount < minNextBid(a) || amount > MAX_BID) {
      throw new Error(`Bid must be between ${minNextBid(a)} and ${MAX_BID}`);
    }
    a.highBid = amount;
    a.highBidder = seat;
    a.firstBids[seat] = amount;
  } else {
    throw new Error('Expected bid or pass');
  }
  a.log.push({ seat, type: action.type, amount: action.amount ?? null });

  const active = a.passed.filter((p) => !p).length;
  a.done = a.highBid === MAX_BID || active === 0 || (active === 1 && a.highBidder !== null);
  if (a.done) {
    a.turn = null;
  } else {
    let turn = nextSeat(seat);
    while (a.passed[turn]) turn = nextSeat(turn);
    a.turn = turn;
  }
  return a;
}
