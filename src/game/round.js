// Round state machine. Phases:
// first-auction -> trump-select -> final-bid -> [special-trump] -> playing -> complete
// The state holds every hand: keep it on the server (see view.js).
import { createDeck, shuffle, SUITS } from './deck/deck.js';
import { dealFirstFive, dealRemaining } from './dealing/dealing.js';
import { createAuction, auctionAction, minNextBid, MAX_BID } from './bidding/firstAuction.js';
import { finalBidFloor, finalBidRange, isValidFinalBid } from './bidding/finalBidding.js';
import { DEFAULT_TRUMP, isSuit, findSpecialBidder } from './trump/trump.js';
import { legalCards, trickWinner } from './validation/legalMoves.js';
import { scoreRound } from './scoring/scoring.js';
import { nextSeat, SEATS } from './seats.js';

export function createRound(dealer, deck = shuffle(createDeck())) {
  const { hands, stock, reserved } = dealFirstFive(deck, dealer);
  return {
    dealer,
    phase: 'first-auction',
    version: 0, // goes up on every action; the server uses it to reject stale writes
    hands,
    stock,
    reserved,
    auction: createAuction(dealer),
    initialTrump: null,
    trump: null,
    finalBids: [null, null, null, null],
    special: null,
    turn: nextSeat(dealer),
    firstLeader: null,
    trick: [],
    completedTricks: [],
    tricksWon: [0, 0, 0, 0],
    scores: null,
  };
}

function setInitialTrump(state, suit) {
  state.initialTrump = suit;
  state.trump = suit;
  state.hands = dealRemaining(state, state.dealer).hands;
  state.stock = [];
  state.phase = 'final-bid';
  state.turn = null; // everyone submits, in any order
}

function startPlay(state) {
  state.phase = 'playing';
  state.turn = state.firstLeader;
}

const requireTurn = (state, seat) => {
  if (seat !== state.turn) throw new Error('Not your turn');
};
const requireType = (action, type) => {
  if (action?.type !== type) throw new Error(`Expected a "${type}" action`);
};

const handlers = {
  'first-auction'(state, seat, action) {
    state.auction = auctionAction(state.auction, seat, action);
    state.turn = state.auction.turn;
    if (!state.auction.done) return;
    const { highBidder } = state.auction;
    state.firstLeader = highBidder ?? nextSeat(state.dealer);
    if (highBidder === null) {
      setInitialTrump(state, DEFAULT_TRUMP);
    } else {
      state.phase = 'trump-select';
      state.turn = highBidder;
    }
  },

  'trump-select'(state, seat, action) {
    requireType(action, 'chooseTrump');
    requireTurn(state, seat);
    if (!isSuit(action.suit)) throw new Error('Unknown suit');
    setInitialTrump(state, action.suit);
  },

  'final-bid'(state, seat, action) {
    requireType(action, 'finalBid');
    if (state.finalBids[seat] !== null) throw new Error('Final bid is already locked');
    if (!isValidFinalBid(finalBidFloor(state.auction, seat), action.amount)) {
      const { min, max } = finalBidRange(finalBidFloor(state.auction, seat));
      throw new Error(`Final bid must be between ${min} and ${max}`);
    }
    state.finalBids[seat] = action.amount;
    if (state.finalBids.includes(null)) return;
    state.special = findSpecialBidder(state.finalBids, state.dealer);
    if (state.special) {
      state.phase = 'special-trump';
      state.turn = state.special.seat;
    } else {
      startPlay(state);
    }
  },

  'special-trump'(state, seat, action) {
    requireType(action, 'chooseSpecialTrump');
    requireTurn(state, seat);
    if (!isSuit(action.suit)) throw new Error('Unknown suit');
    state.trump = action.suit;
    startPlay(state);
  },

  playing(state, seat, action) {
    requireType(action, 'play');
    requireTurn(state, seat);
    const hand = state.hands[seat];
    if (!hand.includes(action.card)) throw new Error('You do not hold that card');
    if (!legalCards(hand, state.trick, state.trump).includes(action.card)) {
      throw new Error('That card is not a legal move');
    }
    hand.splice(hand.indexOf(action.card), 1);
    state.trick.push({ seat, card: action.card });
    if (state.trick.length < 4) {
      state.turn = nextSeat(seat);
      return;
    }
    const winner = trickWinner(state.trick, state.trump);
    state.tricksWon[winner]++;
    state.completedTricks.push({ cards: state.trick, winner });
    state.trick = [];
    state.turn = winner;
    if (state.completedTricks.length === 13) {
      state.phase = 'complete';
      state.turn = null;
      state.scores = scoreRound(state.finalBids, state.tricksWon, state.special);
    }
  },
};

// `seat` must come from the authenticated user on the server, never from the request body.
export function applyAction(state, seat, action) {
  if (!SEATS.includes(seat)) throw new Error('Unknown seat');
  const handler = handlers[state.phase];
  if (!handler) throw new Error('The round is over');
  const next = structuredClone(state);
  handler(next, seat, action);
  next.version++;
  return next;
}

// Every action this seat may take right now (used by UI and bots).
export function legalActions(state, seat) {
  const mine = state.turn === seat;
  if (state.phase === 'first-auction' && mine) {
    const actions = [{ type: 'pass' }];
    for (let amount = minNextBid(state.auction); amount <= MAX_BID; amount++) {
      actions.push({ type: 'bid', amount });
    }
    return actions;
  }
  if (state.phase === 'trump-select' && mine) return SUITS.map((suit) => ({ type: 'chooseTrump', suit }));
  if (state.phase === 'special-trump' && mine) return SUITS.map((suit) => ({ type: 'chooseSpecialTrump', suit }));
  if (state.phase === 'final-bid' && state.finalBids[seat] === null) {
    const { min, max } = finalBidRange(finalBidFloor(state.auction, seat));
    return Array.from({ length: max - min + 1 }, (_, i) => ({ type: 'finalBid', amount: min + i }));
  }
  if (state.phase === 'playing' && mine) {
    return legalCards(state.hands[seat], state.trick, state.trump).map((card) => ({ type: 'play', card }));
  }
  return [];
}
