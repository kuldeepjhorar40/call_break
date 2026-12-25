// Bhabhi / Thulla rules engine. Independent from the Call Break engine.
export const SUITS = ['S', 'H', 'C', 'D'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const SYMBOL = { S: '♠', H: '♥', C: '♣', D: '♦' };
export const SUIT_NAME = { S: 'Hukum', H: 'Paan', C: 'Chidi', D: 'Eent' };
export const NAMES = ['You', 'Bot 1', 'Bot 2', 'Bot 3'];
export const suitOf = (card) => card.slice(-1);
export const rankOf = (card) => card.slice(0, -1);
export const valueOf = (card) => RANKS.indexOf(rankOf(card));

export function shuffle(cards, random = Math.random) {
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
const nextSeat = (seat, excluded) => {
  for (let step = 1; step <= 4; step++) {
    const candidate = (seat + step) % 4;
    if (!excluded.includes(candidate)) return candidate;
  }
  return null;
};
const activeSeats = (game) => [0, 1, 2, 3].filter((seat) => !game.out.includes(seat));
const highestLed = (trick) => {
  const led = suitOf(trick[0].card);
  return trick.filter((item) => suitOf(item.card) === led)
    .reduce((best, item) => valueOf(item.card) > valueOf(best.card) ? item : best).seat;
};
const sortHigh = (items) => [...items].sort((a, b) => valueOf(b.card) - valueOf(a.card));

export function createBhabhiGame(random = Math.random) {
  const deck = shuffle(SUITS.flatMap((suit) => RANKS.map((rank) => rank + suit)), random);
  const hands = [0, 1, 2, 3].map((seat) => deck.slice(seat * 13, (seat + 1) * 13));
  const starter = hands.findIndex((hand) => hand.includes('AS'));
  return {
    hands, turn: starter, trick: [], leader: starter, out: [], discard: [],
    firstTrick: true, done: false, loser: null, draw: false,
    pendingOut: [], pendingCall: null, forcedLead: null, lastKaat: '', announcement: '',
    log: starter === 0 ? 'Hukum ka Ekka (A♠) tumhare paas hai. Pehli chaal tumhari!' : 'Hukum ka Ekka (A♠) se game shuru hoga.',
    lastWinner: starter, lastTrick: [],
  };
}

export function legalCards(game, seat) {
  if (game.done || game.out.includes(seat) || game.turn !== seat || game.resolving) return [];
  const hand = game.hands[seat] || [];
  if (game.forcedLead?.seat === seat && hand.includes(game.forcedLead.card)) return [game.forcedLead.card];
  if (!game.trick.length && game.firstTrick && game.trick.length === 0 && game.leader === seat && game.discard.length === 0) {
    // The opening card is compulsory only for the player holding A♠.
    if (hand.includes('AS')) return ['AS'];
  }
  if (!game.trick.length) return hand;
  const ledSuit = suitOf(game.trick[0].card);
  const follow = hand.filter((card) => suitOf(card) === ledSuit);
  return follow.length ? follow : hand;
}

function nextUnplayed(game, fromSeat) {
  const played = game.trick.map((item) => item.seat);
  for (let step = 1; step <= 4; step++) {
    const candidate = (fromSeat + step) % 4;
    if (!game.out.includes(candidate) && !played.includes(candidate)) return candidate;
  }
  return null;
}

function endGame(game, remaining) {
  if (remaining.length === 0) return { ...game, done: true, draw: true, loser: null, turn: null, log: 'Sab bach gaye! Match draw.' };
  if (remaining.length === 1) return { ...game, done: true, loser: remaining[0], turn: null,
    log: remaining[0] === 0 ? 'Tum Bhabhi ho! Aakhri patte tumhare paas bache.' : NAMES[remaining[0]] + ' Bhabhi hai!' };
  return game;
}

function settleOuts(game, candidateSeats, leaderCandidates) {
  const out = [...new Set([...game.out, ...candidateSeats.filter((seat) => game.hands[seat].length === 0)])];
  const next = { ...game, out, pendingOut: [] };
  const remaining = activeSeats(next);
  if (remaining.length <= 1) return endGame(next, remaining);
  const nextLeader = leaderCandidates.find((seat) => !out.includes(seat));
  next.turn = nextLeader ?? remaining[0];
  next.leader = next.turn;
  return next;
}

function resolveCleanTrick(game, random = Math.random) {
  const trick = game.trick;
  const winner = highestLed(trick);
  const activeBefore = activeSeats(game);
  const empty = activeBefore.filter((seat) => game.hands[seat].length === 0);
  const discard = [...game.discard, ...trick.map((item) => item.card)];
  const lastTrick = trick;
  const base = { ...game, trick: [], discard, lastTrick, lastWinner: winner, announcement: '', resolving: false };

  // The last-card trap: with two players left, the high last card does not get away.
  if (activeBefore.length === 2 && empty.length === 2) {
    // Both players used their last card in this clean trick. The higher
    // led-suit card still has the power and is the Bhabhi; the other gets away.
    const safeSeat = activeBefore.find((seat) => seat !== winner);
    return endGame({ ...base, out: [...base.out, safeSeat] }, [winner]);
  }

  // With two players, all normal follow-suit / Thulla rules still apply.
  // The only special case is the winning last card: take one random card from
  // the opponent's remaining hand and lead that exact card next.
  if (activeBefore.length === 2 && empty.length === 1 && empty[0] === winner) {
    const other = activeBefore.find((seat) => seat !== winner);
    if (game.hands[other].length === 0) return endGame({ ...base, out: [...game.out, ...empty] }, []);
    const hand = [...game.hands[other]];
    const pickIndex = Math.floor(random() * hand.length);
    const [picked] = hand.splice(pickIndex, 1);
    const hands = base.hands.map((cards, seat) => seat === winner ? [...cards, picked] : seat === other ? hand : [...cards]);
    const out = hand.length === 0 ? [...base.out, other] : [...base.out];
    const remaining = [0, 1, 2, 3].filter((seat) => !out.includes(seat));
    if (remaining.length <= 1) return endGame({ ...base, hands, out }, remaining);
    return {
      ...base, hands, out, forcedLead: { seat: winner, card: picked }, turn: winner, leader: winner,
      log: `${NAMES[winner]} ka last card sabse bada tha — opponent ke haath se random ${picked} nikla. Ab isi se agla lead!`,
      announcement: 'Last card trap! Random patta nikla.',
    };
  }

  if (activeBefore.length === 2 && empty.length) {
    const safe = empty.filter((seat) => seat !== winner);
    const next = { ...base, out: [...base.out, ...safe] };
    return endGame(next, activeSeats(next));
  }

  // Three or more players: anyone who empties safely gets away, even if their
  // card was highest; next-highest remaining card leads.
  const ledSuit = suitOf(trick[0].card);
  const leaderOrder = sortHigh(trick.filter((item) => suitOf(item.card) === ledSuit)).map((item) => item.seat);
  return settleOuts(base, empty, leaderOrder);
}

function resolveThulla(game) {
  const picker = highestLed(game.trick);
  const pickedCards = game.trick.map((item) => item.card);
  const hands = game.hands.map((cards, seat) => seat === picker ? [...cards, ...pickedCards] : [...cards]);
  const emptyOthers = game.pendingOut.filter((seat) => seat !== picker && hands[seat].length === 0);
  const out = [...new Set([...game.out, ...emptyOthers])];
  const remaining = [0, 1, 2, 3].filter((seat) => !out.includes(seat));
  const lastTrick = game.trick;
  if (remaining.length <= 1) return endGame({
    ...game, hands, out, trick: [], pendingOut: [], lastTrick, lastWinner: picker,
    announcement: game.announcement, lastKaat: game.announcement, resolving: false,
  }, remaining);
  return {
    ...game, hands, out, trick: [], pendingOut: [], turn: picker, leader: picker,
    lastTrick, lastWinner: picker, resolving: false, firstTrick: false,
    discard: game.discard, // a thulla pile is picked up, never discarded
    log: `${NAMES[picker]} ne sabse bada ${suitOf(lastTrick[0].card)} card lagaya — poori thulla uthayi aur dobara lead karega.`,
    lastKaat: game.announcement,
  };
}

export function playBhabhiCard(game, seat, card, random = Math.random) {
  const legal = legalCards(game, seat);
  if (!legal.includes(card) || game.done || game.pendingCall) return game;
  const hands = game.hands.map((hand) => [...hand]);
  hands[seat] = hands[seat].filter((item) => item !== card);
  const trick = [...game.trick, { seat, card }];
  const pendingOut = hands[seat].length === 0 && !game.pendingOut.includes(seat)
    ? [...game.pendingOut, seat] : [...game.pendingOut];
  const announcement = trick.length > 1 && !game.firstTrick && suitOf(card) !== suitOf(trick[0].card)
    ? card : '';
  const next = {
    ...game, hands, trick, pendingOut, forcedLead: game.forcedLead?.seat === seat ? null : game.forcedLead, announcement: announcement ? announcement : '',
    lastKaat: announcement ? announcement : game.lastKaat, resolving: false,
    log: announcement
      ? `${NAMES[seat]} ne Thulla/kaat lagayi: ${card}. Trick turant ruk gayi.`
      : `${NAMES[seat]} ne ${card} chala.`,
  };

  // First trick is safe: off-suit discards are dead cards, not a Thulla.
  if (!game.firstTrick && trick.length > 1 && suitOf(card) !== suitOf(trick[0].card)) {
    return resolveThulla(next);
  }

  const nextSeatToPlay = nextUnplayed(next, seat);
  if (nextSeatToPlay !== null) return { ...next, turn: nextSeatToPlay };
  const finished = resolveCleanTrick(next, random);
  return { ...finished, firstTrick: false };
}

export function requestHandCall(game, from, to) {
  const active = activeSeats(game);
  if (game.done || game.firstTrick || game.trick.length || game.pendingCall || game.turn !== from ||
      !active.includes(to) || to === from || active.length <= 2) return game;
  return { ...game, pendingCall: { from, to }, log: `${NAMES[from]} ne ${NAMES[to]} se poora hand maanga hai.` };
}

export function respondHandCall(game, seat, accept) {
  const call = game.pendingCall;
  if (!call || call.to !== seat) return game;
  if (!accept) return { ...game, pendingCall: null, turn: call.from, leader: call.from, log: `${NAMES[seat]} ne request mana kar di. ${NAMES[call.from]} ab lead karega.` };
  const hands = game.hands.map((cards, index) => index === call.from
    ? [...cards, ...game.hands[call.to]] : index === call.to ? [] : [...cards]);
  const out = [...new Set([...game.out, call.to])];
  const remaining = [0, 1, 2, 3].filter((index) => !out.includes(index));
  const next = { ...game, hands, out, pendingCall: null, turn: call.from, leader: call.from,
    log: `${NAMES[seat]} ne hand de diya — ${NAMES[call.from]} ko saare patte mil gaye!` };
  return endGame(next, remaining);
}

export function chooseBotCard(game, seat) {
  const cards = legalCards(game, seat);
  if (!cards.length) return null;
  const led = game.trick[0] && suitOf(game.trick[0].card);
  if (!led) return [...cards].sort((a, b) => valueOf(a) - valueOf(b))[0];
  const follow = cards.filter((card) => suitOf(card) === led);
  return [...(follow.length ? follow : cards)].sort((a, b) => valueOf(a) - valueOf(b))[0];
}

export function activePlayerCount(game) { return activeSeats(game).length; }
