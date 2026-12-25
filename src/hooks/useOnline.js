import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, rpc, game } from '../services/supabase.js';
import { useSpeed } from './useSpeed.js';

export function useSession() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

// Friends, invitations and squad. Realtime gives instant updates; the 25s
// heartbeat keeps online status honest and covers any missed event.
export function useSocial(userId) {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setSnapshot(await rpc('heartbeat'));
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    let pending;
    const soon = () => {
      clearTimeout(pending);
      pending = setTimeout(refresh, 200);
    };
    const channel = supabase.channel(`social-${userId}`);
    for (const table of ['friendships', 'invites', 'squads', 'squad_members']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, soon);
    }
    channel.subscribe((status) => status === 'SUBSCRIBED' && soon());
    refresh();
    const beat = setInterval(refresh, 25000);
    window.addEventListener('focus', soon);
    return () => {
      clearInterval(beat);
      clearTimeout(pending);
      window.removeEventListener('focus', soon);
      supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  return { snapshot, refresh, error };
}

export function useOnlineGame(matchId, userId, squad) {
  const [row, setRow] = useState(null);
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const busy = useRef(false);
  const speed = useSpeed();

  const accept = useCallback((next) => {
    setRow((old) => (!old || next.match_id !== old.match_id || next.version >= old.version ? next : old));
  }, []);

  const load = useCallback(async () => {
    const { data } = await supabase.from('match_views').select('*')
      .eq('match_id', matchId).eq('user_id', userId).maybeSingle();
    if (data) accept(data);
  }, [matchId, userId, accept]);

  useEffect(() => {
    setRow(null);
    if (!matchId) return;
    const channel = supabase
      .channel(`match-${matchId}-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_views', filter: `user_id=eq.${userId}` },
        (payload) => payload.new?.match_id === matchId && accept(payload.new))
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') load(); // restore state after a reconnect
      });
    load();
    window.addEventListener('online', load);
    window.addEventListener('focus', load);
    return () => {
      window.removeEventListener('online', load);
      window.removeEventListener('focus', load);
      supabase.removeChannel(channel);
    };
  }, [matchId, userId, accept, load]);

  const view = row?.match_id === matchId ? row.view : null;

  const send = useCallback(async (body) => {
    if (busy.current) return; // ignore double taps
    busy.current = true;
    try {
      await game({ matchId, ...body });
      setError('');
    } catch (e) {
      setError(e.message);
    }
    await load();
    busy.current = false;
  }, [matchId, load]);

  // Ask the server to move for bots and disconnected players.
  useEffect(() => {
    if (!view || view.phase === 'complete') return;
    const online = (id) => squad?.members?.some((m) => m.user_id === id && m.online);
    const auto = (s) => view.seats[s].bot || !online(view.seats[s].userId);
    const needed = view.phase === 'final-bid'
      ? view.finalBidLocked.some((locked, s) => !locked && auto(s))
      : auto(view.turn);
    if (!needed) return;
    // One player normally does the asking; the others are a slower backup.
    const first = view.seats.findIndex((s, i) => !auto(i));
    const trickJustEnded = !view.trick.length && view.completedTricks.length;
    const delay = (trickJustEnded ? speed.times.collect : speed.times.bot) + (first === view.seat ? 0 : 900);
    const timer = setTimeout(async () => {
      await game({ type: 'tick', matchId }).catch((e) => setError(e.message));
      await load();
      setRetry((n) => n + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [view, squad, retry, matchId, load, speed.times]);

  return { view, send, connected, error };
}
