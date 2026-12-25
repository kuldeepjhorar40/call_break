import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle, GameError } from '../_shared/server/gameService.js';

const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
const secret = secretKeys ? JSON.parse(secretKeys).default : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false } });

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const reply = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...cors, ...extraHeaders } });

async function run<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

async function onlineUsers(ids: string[]) {
  const since = new Date(Date.now() - 75_000).toISOString();
  const rows: any = await run(db.from('presence').select('user_id').in('user_id', ids).gt('last_seen', since));
  return new Set(rows.map((r: any) => r.user_id));
}

const store = {
  onlineUsers,
  async getSquad(id: string) {
    const squad: any = await run(db.from('squads').select('*').eq('id', id).maybeSingle());
    if (!squad) return null;
    const members: any = await run(db.from('squad_members').select('*').eq('squad_id', id).order('seat'));
    const ids = members.map((m: any) => m.user_id).filter(Boolean);
    const profiles: any = await run(db.from('profiles').select('id, username, avatar').in('id', ids));
    const online = await onlineUsers(ids);
    squad.members = members.map((m: any) => {
      const p = profiles.find((x: any) => x.id === m.user_id);
      return { ...m, name: p?.username, avatar: p?.avatar, online: online.has(m.user_id) };
    });
    return squad;
  },
  getMatch: (id: string) => run(db.from('matches').select('*').eq('id', id).maybeSingle()) as Promise<any>,
  createMatch: (p_squad: string, p_state: unknown, p_views: unknown) =>
    run(db.rpc('create_match', { p_squad, p_state, p_views })),
  commit: (p_match: string, p_version: number, p_state: unknown, p_views: unknown) =>
    run(db.rpc('commit_match', { p_match, p_version, p_state, p_views })),
  removeMember: (p_squad: string, p_user: string) => run(db.rpc('bot_takeover', { p_squad, p_user })),
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  try {
    const authorization = req.headers.get('Authorization') ?? '';
    const token = /^Bearer\s+(.+)$/i.exec(authorization)?.[1];
    if (!token) return reply({ error: 'Please sign in' }, 401);

    const { data, error: authError } = await db.auth.getUser(token);
    if (authError || !data.user) return reply({ error: 'Please sign in' }, 401);

    // Atomic database-backed limit: 180 requests per authenticated user per 60 seconds.
    // Fail closed if the limiter cannot be reached; do not silently disable protection.
    const { data: limitRows, error: limitError } = await db.rpc('consume_game_api_rate_limit', {
      p_user_id: data.user.id,
      p_limit: 180,
      p_window_seconds: 60,
    });
    if (limitError) {
      console.error('Game API rate limiter failed:', limitError);
      return reply({ error: 'Temporarily unavailable' }, 503);
    }
    const limit = Array.isArray(limitRows) ? limitRows[0] : limitRows;
    if (!limit?.allowed) {
      return reply(
        { error: 'Too many requests. Please wait before trying again.' },
        429,
        { 'Retry-After': String(limit?.retry_after_seconds ?? 60) },
      );
    }

    const bodyText = await req.text();
    if (bodyText.length > 8192) return reply({ error: 'Request too large' }, 413);
    let body: unknown;
    try {
      body = JSON.parse(bodyText);
    } catch {
      return reply({ error: 'Invalid JSON body' }, 400);
    }
    return reply(await handle(store, data.user.id, body));
  } catch (error) {
    if (error instanceof GameError) return reply({ error: error.message });
    console.error(error);
    return reply({ error: 'Server error' }, 500);
  }
});
