import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle, GameError } from '../_shared/server/gameService.js';

const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
const secret = secretKeys ? JSON.parse(secretKeys).default : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false } });

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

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
  try {
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data } = await db.auth.getUser(token);
    if (!data.user) return reply({ error: 'Please sign in' }, 401);
    return reply(await handle(store, data.user.id, await req.json()));
  } catch (error) {
    if (error instanceof GameError) return reply({ error: error.message });
    console.error(error);
    return reply({ error: 'Server error' }, 500);
  }
});
