// Authoritative online game logic. The database is passed in as `store`, so this
// file is tested with Node and runs unchanged inside the Supabase Edge Function.
import { createMatch, playAction, startNextRound, clientView } from '../game/match.js';
import { chooseAction } from '../ai/bot.js';
import { viewFor } from '../game/view.js';
import { SEATS } from '../game/seats.js';

export class GameError extends Error {}
const fail = (message) => {
  throw new GameError(message);
};

export const BOT_DELAY_MS = 100;

function buildViews(state) {
  const seats = state.seats.map(({ userId, name, avatar }) => ({ userId, name, avatar, bot: !userId }));
  const views = {};
  for (const seat of SEATS) {
    const { userId } = state.seats[seat];
    if (userId) views[userId] = { ...clientView(state.match, seat), seats, hostId: state.hostId };
  }
  return views;
}

async function start(store, userId, { squadId }, now) {
  const squad = await store.getSquad(squadId);
  if (!squad || squad.host_id !== userId) fail('Only the host can start the match');
  if (squad.members.length !== 4) fail('All four seats must be filled');
  const humans = squad.members.filter((m) => !m.is_bot);
  if (humans.some((m) => !m.ready && m.user_id !== userId)) fail('Not everyone is ready');
  if (humans.some((m) => !m.online && m.user_id !== userId)) fail('A player is offline');

  const seats = SEATS.map((seat) => {
    const m = squad.members.find((x) => x.seat === seat);
    return m.is_bot
      ? { userId: null, name: `Bot ${seat + 1}`, avatar: '🤖' }
      : { userId: m.user_id, name: m.name, avatar: m.avatar };
  });
  const state = {
    match: createMatch(squad.total_rounds),
    seats,
    hostId: userId,
    difficulty: squad.difficulty,
    updatedAt: now,
  };
  return { ok: true, matchId: await store.createMatch(squadId, state, buildViews(state)) };
}

// Moves for bot seats and disconnected players. Returns the new match or null.
async function autoMove(store, state, now) {
  let { match } = state;
  if (match.round.phase === 'complete') return null;
  const online = await store.onlineUsers(state.seats.map((s) => s.userId).filter(Boolean));
  const auto = (seat) => !state.seats[seat].userId || !online.has(state.seats[seat].userId);
  const move = (seat) => {
    match = playAction(match, seat, chooseAction(viewFor(match.round, seat), state.difficulty));
  };

  if (match.round.phase === 'final-bid') {
    const waiting = SEATS.filter((s) => match.round.finalBids[s] === null && auto(s));
    waiting.forEach(move);
    return waiting.length ? match : null;
  }
  if (!auto(match.round.turn) || now - state.updatedAt < BOT_DELAY_MS) return null;
  move(match.round.turn);
  return match;
}

export async function handle(store, userId, body, now = Date.now()) {
  if (!userId) fail('Please sign in');
  if (body?.type === 'start') return start(store, userId, body, now);

  const row = await store.getMatch(body?.matchId);
  if (!row) fail('Match not found');
  const state = row.state;
  // The seat always comes from the signed-in user, never from the request.
  const seat = state.seats.findIndex((s) => s.userId === userId);
  if (seat < 0) fail('You are not in this match');

  let leaving = false;
  if (body.type === 'act') {
    try {
      state.match = playAction(state.match, seat, body.action);
    } catch (error) {
      fail(error.message);
    }
  } else if (body.type === 'tick') {
    const match = await autoMove(store, state, now);
    if (!match) return { ok: true, idle: true };
    state.match = match;
  } else if (body.type === 'next') {
    const hostOnline = (await store.onlineUsers([state.hostId])).has(state.hostId);
    if (userId !== state.hostId && hostOnline) fail('Waiting for the host');
    if (state.match.round.phase !== 'complete' || state.match.finished) fail('No next round now');
    state.match = startNextRound(state.match);
  } else if (body.type === 'leave') {
    leaving = true;
    state.seats[seat] = { userId: null, name: `Bot ${seat + 1}`, avatar: '🤖' };
    if (state.hostId === userId) state.hostId = state.seats.find((s) => s.userId)?.userId ?? null;
  } else {
    fail('Unknown request');
  }

  state.updatedAt = now;
  const saved = await store.commit(row.id, row.version, state, buildViews(state));
  if (!saved) return { ok: false, conflict: true }; // someone else moved first
  if (leaving) await store.removeMember(row.squad_id, userId);
  return { ok: true };
}
