// Server logic with an in-memory database: 4 players, bots, privacy, duplicates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../server/gameService.js';
import { chooseAction } from '../ai/bot.js';

function fakeStore(humanCount) {
  const members = [0, 1, 2, 3].map((seat) =>
    seat < humanCount
      ? { seat, user_id: `u${seat}`, is_bot: false, ready: true, online: true, name: `P${seat}`, avatar: '🙂' }
      : { seat, user_id: null, is_bot: true, ready: true },
  );
  const store = {
    online: new Set(members.map((m) => m.user_id).filter(Boolean)),
    row: null,
    views: {},
    removed: [],
    getSquad: async () => ({ id: 's', host_id: 'u0', total_rounds: 7, difficulty: 'normal', members }),
    getMatch: async () => structuredClone(store.row),
    createMatch: async (squad_id, state, views) => {
      store.row = { id: 'm', squad_id, version: 0, state: structuredClone(state) };
      store.views = views;
      return 'm';
    },
    commit: async (id, version, state, views) => {
      if (version !== store.row.version) return false;
      store.row = { ...store.row, version: version + 1, state: structuredClone(state) };
      store.views = views;
      return true;
    },
    onlineUsers: async (ids) => new Set(ids.filter((id) => store.online.has(id))),
    removeMember: async (_s, user) => store.removed.push(user),
  };
  return store;
}

async function playMatch(store, humans) {
  let now = 1000;
  await handle(store, 'u0', { type: 'start', squadId: 's' }, now);
  for (let step = 0; step < 3000; step++) {
    const { match } = store.row.state;
    for (const [user, view] of Object.entries(store.views)) {
      const seat = Number(user.slice(1));
      assert.deepEqual(view.hand, match.round.hands[seat], 'own hand only');
      assert.equal(view.hands, undefined);
      assert.equal(view.stock, undefined);
    }
    if (match.finished) return match;
    now += 2000;
    if (match.round.phase === 'complete') {
      await handle(store, 'u0', { type: 'next', matchId: 'm' }, now);
      continue;
    }
    const actor = Object.entries(store.views).find(([, v]) => v.legalActions.length);
    if (actor) {
      await handle(store, actor[0], { type: 'act', matchId: 'm', action: chooseAction(actor[1]) }, now);
    } else {
      await handle(store, `u${humans - 1}`, { type: 'tick', matchId: 'm' }, now);
    }
  }
  assert.fail('match did not finish');
}

for (const humans of [1, 2, 3, 4]) {
  test(`server plays a full match with ${humans} human(s)`, async () => {
    const match = await playMatch(fakeStore(humans), humans);
    assert.equal(match.history.length, 7);
  });
}

test('start checks host, readiness and presence', async () => {
  const store = fakeStore(2);
  await assert.rejects(handle(store, 'u1', { type: 'start', squadId: 's' }), /host/);
  (await store.getSquad()).members[1].online = false;
  await assert.rejects(handle(store, 'u0', { type: 'start', squadId: 's' }), /offline/);
});

test('rejects outsiders, wrong turns and duplicate actions', async () => {
  const store = fakeStore(4);
  await handle(store, 'u0', { type: 'start', squadId: 's' });
  await assert.rejects(handle(store, 'intruder', { type: 'act', matchId: 'm', action: { type: 'pass' } }), /not in this match/);
  const turn = store.row.state.match.round.turn;
  await assert.rejects(handle(store, `u${(turn + 1) % 4}`, { type: 'act', matchId: 'm', action: { type: 'pass' } }), /turn/);
  await handle(store, `u${turn}`, { type: 'act', matchId: 'm', action: { type: 'pass' } });
  await assert.rejects(handle(store, `u${turn}`, { type: 'act', matchId: 'm', action: { type: 'pass' } }), /turn/);
});

test('a simultaneous write is reported as a conflict', async () => {
  const store = fakeStore(4);
  await handle(store, 'u0', { type: 'start', squadId: 's' });
  const stale = await store.getMatch();
  const turn = stale.state.match.round.turn;
  await handle(store, `u${turn}`, { type: 'act', matchId: 'm', action: { type: 'pass' } });
  store.getMatch = async () => structuredClone(stale);
  const result = await handle(store, `u${turn}`, { type: 'act', matchId: 'm', action: { type: 'pass' } });
  assert.deepEqual(result, { ok: false, conflict: true });
});

test('disconnected player is played for, and can return', async () => {
  const store = fakeStore(4);
  await handle(store, 'u0', { type: 'start', squadId: 's' }, 0);
  const turn = store.row.state.match.round.turn;
  const other = `u${(turn + 1) % 4}`;
  assert.equal((await handle(store, other, { type: 'tick', matchId: 'm' }, 5000)).idle, true);
  store.online.delete(`u${turn}`);
  await handle(store, other, { type: 'tick', matchId: 'm' }, 5000);
  assert.notEqual(store.row.state.match.round.turn, turn);
  assert.equal(store.row.state.seats[turn].userId, `u${turn}`); // seat is kept
});

test('leaving hands the seat to a bot and passes on host', async () => {
  const store = fakeStore(2);
  await handle(store, 'u0', { type: 'start', squadId: 's' });
  await handle(store, 'u0', { type: 'leave', matchId: 'm' });
  assert.equal(store.row.state.seats[0].userId, null);
  assert.equal(store.row.state.hostId, 'u1');
  assert.deepEqual(store.removed, ['u0']);
  assert.equal(store.views.u0, undefined);
});
