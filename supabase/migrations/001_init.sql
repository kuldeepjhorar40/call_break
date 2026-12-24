-- Clients can only READ (through RLS). Every write goes through a function below.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  player_code text not null unique,
  avatar text not null default '🙂' check (char_length(avatar) <= 8)
);
create unique index on profiles (lower(username));

create table presence (
  user_id uuid primary key references profiles on delete cascade,
  last_seen timestamptz not null default now()
);

create table friendships (
  requester uuid not null references profiles on delete cascade,
  addressee uuid not null references profiles on delete cascade,
  accepted boolean not null default false,
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index on friendships (least(requester, addressee), greatest(requester, addressee));

create table squads (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references profiles on delete cascade,
  total_rounds int not null default 7 check (total_rounds in (7, 11, 21, 31, 41)),
  difficulty text not null default 'normal' check (difficulty in ('easy', 'normal')),
  status text not null default 'lobby' check (status in ('lobby', 'playing')),
  updated_at timestamptz not null default now()
);

create table squad_members (
  squad_id uuid not null references squads on delete cascade,
  seat int not null check (seat between 0 and 3),
  user_id uuid references profiles on delete cascade,
  is_bot boolean not null default false,
  ready boolean not null default false,
  primary key (squad_id, seat),
  check (is_bot = (user_id is null))
);
create unique index on squad_members (user_id) where user_id is not null;

create table invites (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references squads on delete cascade,
  from_id uuid not null references profiles on delete cascade,
  to_id uuid not null references profiles on delete cascade,
  expires_at timestamptz not null default now() + interval '2 minutes'
);
create unique index on invites (squad_id, to_id);

-- Full game state (all hands). No policy and no grant: clients can never read it.
create table matches (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references squads on delete cascade,
  version int not null default 0,
  state jsonb not null
);
create index on matches (squad_id);

-- One filtered view per human player.
create table match_views (
  match_id uuid not null references matches on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  version int not null,
  view jsonb not null,
  primary key (match_id, user_id)
);
create index on match_views (user_id);

create function is_member(p_squad uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from squad_members where squad_id = p_squad and user_id = auth.uid())
$$;

alter table profiles enable row level security;
alter table presence enable row level security;
alter table friendships enable row level security;
alter table squads enable row level security;
alter table squad_members enable row level security;
alter table invites enable row level security;
alter table matches enable row level security;
alter table match_views enable row level security;

create policy read on profiles for select to authenticated using (true);
create policy read on friendships for select to authenticated using (auth.uid() in (requester, addressee));
create policy read on squads for select to authenticated using (is_member(id));
create policy read on squad_members for select to authenticated using (is_member(squad_id));
create policy read on invites for select to authenticated using (auth.uid() in (from_id, to_id));
create policy read on match_views for select to authenticated using (user_id = auth.uid());

revoke all on all tables in schema public from anon, authenticated;
grant select on profiles, friendships, squads, squad_members, invites, match_views to authenticated;
grant all on all tables in schema public to service_role;

------------------------------------------------------------------ helpers
create function me() returns uuid language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'Create your profile first';
  end if;
  return auth.uid();
end $$;

create function touch(p_squad uuid) returns void language sql security definer set search_path = public as $$
  update squads set updated_at = now() where id = p_squad
$$;

-- Returns my squad id (locked), requiring host rights and the lobby state.
create function my_lobby_as_host() returns uuid
language plpgsql security definer set search_path = public as $$
declare s squads;
begin
  select q.* into s from squads q join squad_members m on m.squad_id = q.id
    where m.user_id = me() for update of q;
  if s.id is null or s.host_id <> auth.uid() then raise exception 'Only the host can do that'; end if;
  if s.status <> 'lobby' then raise exception 'The match has already started'; end if;
  return s.id;
end $$;

-- Removes a user from their squad, passing on host rights or closing an empty squad.
create function drop_member(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_squad uuid; v_next uuid;
begin
  select squad_id into v_squad from squad_members where user_id = p_user;
  if v_squad is null then return; end if;
  perform 1 from squads where id = v_squad for update;
  delete from squad_members where user_id = p_user;
  select user_id into v_next from squad_members where squad_id = v_squad and not is_bot order by seat limit 1;
  if v_next is null then
    delete from squads where id = v_squad;
  else
    update squads set host_id = case when host_id = p_user then v_next else host_id end,
      updated_at = now() where id = v_squad;
  end if;
end $$;

------------------------------------------------------------------ profile, presence
create function create_profile(p_username text, p_avatar text default '🙂') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  insert into profiles (id, username, avatar, player_code)
  values (auth.uid(), p_username, p_avatar, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)));
exception when unique_violation then raise exception 'That username is taken';
end $$;

-- Marks me online and returns everything the menu and lobby show, in one call.
create function heartbeat() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_squad uuid; v_host uuid; result jsonb;
begin
  if not exists (select 1 from profiles where id = uid) then return jsonb_build_object('me', null); end if;
  insert into presence values (uid, now()) on conflict (user_id) do update set last_seen = now();
  delete from invites where expires_at < now();

  select squad_id into v_squad from squad_members where user_id = uid;
  select host_id into v_host from squads where id = v_squad;
  -- host disconnected: the first online player takes over
  if v_host is not null and v_host <> uid and not exists (
       select 1 from presence where user_id = v_host and last_seen > now() - interval '75 seconds') then
    update squads set host_id = uid, updated_at = now() where id = v_squad and host_id = v_host;
  end if;

  with online as (select user_id from presence where last_seen > now() - interval '75 seconds')
  select jsonb_build_object(
    'me', (select to_jsonb(p) from profiles p where p.id = uid),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'avatar', p.avatar,
        'online', p.id in (select user_id from online)) order by p.username)
      from friendships f join profiles p on p.id = case when f.requester = uid then f.addressee else f.requester end
      where f.accepted and uid in (f.requester, f.addressee)), '[]'),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'avatar', p.avatar))
      from friendships f join profiles p on p.id = f.requester
      where not f.accepted and f.addressee = uid), '[]'),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'from', p.username, 'expires_at', i.expires_at))
      from invites i join profiles p on p.id = i.from_id where i.to_id = uid), '[]'),
    'squad', (
      select to_jsonb(s) || jsonb_build_object(
        'match_id', (select id from matches where squad_id = s.id limit 1),
        'members', (select jsonb_agg(jsonb_build_object('seat', m.seat, 'user_id', m.user_id,
            'is_bot', m.is_bot, 'ready', m.ready, 'name', p.username, 'avatar', p.avatar,
            'online', m.user_id in (select user_id from online)) order by m.seat)
          from squad_members m left join profiles p on p.id = m.user_id where m.squad_id = s.id))
      from squads s where s.id = v_squad and s.status in ('lobby', 'playing'))
  ) into result;
  return result;
end $$;

------------------------------------------------------------------ friends
create function search_players(p_query text) returns table (id uuid, username text, avatar text, player_code text)
language sql stable security definer set search_path = public as $$
  select id, username, avatar, player_code from profiles
  where id <> me() and char_length(p_query) >= 3
    and (player_code = upper(p_query) or starts_with(lower(username), lower(p_query)))
  order by username limit 10
$$;

create function send_friend_request(p_to uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into friendships (requester, addressee) values (me(), p_to);
exception
  when unique_violation then raise exception 'Already friends or already requested';
  when check_violation then raise exception 'You cannot add yourself';
end $$;

create function respond_friend_request(p_from uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_accept then
    update friendships set accepted = true where requester = p_from and addressee = me();
  else
    delete from friendships where requester = p_from and addressee = me() and not accepted;
  end if;
end $$;

create function remove_friend(p_other uuid) returns void
language sql security definer set search_path = public as $$
  delete from friendships where (requester = me() and addressee = p_other) or (requester = p_other and addressee = me())
$$;

------------------------------------------------------------------ squad
create function create_squad() returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform me();
  select squad_id into v_id from squad_members where user_id = auth.uid();
  if v_id is not null then return v_id; end if;
  insert into squads (host_id) values (auth.uid()) returning id into v_id;
  insert into squad_members (squad_id, seat, user_id, ready) values (v_id, 0, auth.uid(), true);
  return v_id;
end $$;

create function set_options(p_rounds int, p_difficulty text) returns void
language plpgsql security definer set search_path = public as $$
declare v_squad uuid := my_lobby_as_host();
begin
  update squads set total_rounds = p_rounds, difficulty = p_difficulty, updated_at = now() where id = v_squad;
end $$;

create function add_bot(p_seat int) returns void
language plpgsql security definer set search_path = public as $$
declare v_squad uuid := my_lobby_as_host();
begin
  insert into squad_members (squad_id, seat, is_bot, ready) values (v_squad, p_seat, true, true);
  perform touch(v_squad);
exception when unique_violation then raise exception 'That seat is taken';
end $$;

create function remove_seat(p_seat int) returns void
language plpgsql security definer set search_path = public as $$
declare v_squad uuid := my_lobby_as_host();
begin
  delete from squad_members where squad_id = v_squad and seat = p_seat and user_id is distinct from auth.uid();
  perform touch(v_squad);
end $$;

create function set_ready(p_ready boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_squad uuid;
begin
  update squad_members set ready = p_ready where user_id = me() returning squad_id into v_squad;
  perform touch(v_squad);
end $$;

create function invite_friend(p_friend uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_squad uuid := my_lobby_as_host();
begin
  if not exists (select 1 from friendships where accepted
      and ((requester = auth.uid() and addressee = p_friend) or (requester = p_friend and addressee = auth.uid()))) then
    raise exception 'You can only invite friends';
  end if;
  if exists (select 1 from squad_members where squad_id = v_squad and user_id = p_friend) then
    raise exception 'Already in your squad';
  end if;
  delete from invites where expires_at < now();
  insert into invites (squad_id, from_id, to_id) values (v_squad, auth.uid(), p_friend);
exception when unique_violation then raise exception 'Invitation already sent';
end $$;

create function respond_invite(p_invite uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare inv invites; s squads; v_seat int;
begin
  delete from invites where id = p_invite and to_id = me() returning * into inv;
  if inv.id is null or inv.expires_at < now() then
    if p_accept then raise exception 'This invitation has expired'; end if;
    return;
  end if;
  if not p_accept then return; end if;
  if exists (select 1 from squad_members m join squads q on q.id = m.squad_id
      where m.user_id = auth.uid() and q.status = 'playing') then
    raise exception 'Leave your current match first';
  end if;
  select * into s from squads where id = inv.squad_id for update;
  if s.id is null or s.status <> 'lobby' then raise exception 'That squad is no longer open'; end if;
  if exists (select 1 from squad_members where squad_id = s.id and user_id = auth.uid()) then return; end if;
  -- first empty seat, otherwise replace a bot
  select n into v_seat from generate_series(0, 3) n
    left join squad_members m on m.squad_id = s.id and m.seat = n
    where m.seat is null or m.is_bot order by (m.seat is not null), n limit 1;
  if v_seat is null then raise exception 'The squad is full'; end if;
  perform drop_member(auth.uid());
  delete from squad_members where squad_id = s.id and seat = v_seat;
  insert into squad_members (squad_id, seat, user_id) values (s.id, v_seat, auth.uid());
  perform touch(s.id);
end $$;

create function leave_squad() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from squad_members m join squads q on q.id = m.squad_id join matches g on g.squad_id = q.id
      where m.user_id = me() and not (g.state->'match'->>'finished')::boolean) then
    raise exception 'Leave from inside the match';
  end if;
  perform drop_member(auth.uid());
end $$;

create function back_to_lobby() returns void
language plpgsql security definer set search_path = public as $$
declare v_squad uuid;
begin
  select id into v_squad from squads where host_id = me() and status = 'playing' for update;
  if v_squad is null then raise exception 'Only the host can do that'; end if;
  if exists (select 1 from matches where squad_id = v_squad and not (state->'match'->>'finished')::boolean) then
    raise exception 'The match is still running';
  end if;
  delete from matches where squad_id = v_squad;
  update squads set status = 'lobby', updated_at = now() where id = v_squad;
end $$;

------------------------------------------------------------------ game (server only)
create function save_views(p_match uuid, p_version int, p_views jsonb) returns void
language sql security definer set search_path = public as $$
  delete from match_views where match_id = p_match and not p_views ? user_id::text;
  insert into match_views (match_id, user_id, version, view)
    select p_match, key::uuid, p_version, value from jsonb_each(p_views)
  on conflict (match_id, user_id) do update set version = excluded.version, view = excluded.view;
$$;

create function create_match(p_squad uuid, p_state jsonb, p_views jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform 1 from squads where id = p_squad for update;
  if exists (select 1 from matches where squad_id = p_squad and not (state->'match'->>'finished')::boolean) then
    raise exception 'A match is already running';
  end if;
  delete from matches where squad_id = p_squad; -- keeps the database small
  delete from invites where squad_id = p_squad;
  insert into matches (squad_id, state) values (p_squad, p_state) returning id into v_id;
  perform save_views(v_id, 0, p_views);
  update squads set status = 'playing', updated_at = now() where id = p_squad;
  return v_id;
end $$;

-- Saves only if nobody else saved since we read (stops double moves).
create function commit_match(p_match uuid, p_version int, p_state jsonb, p_views jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update matches set state = p_state, version = version + 1 where id = p_match and version = p_version;
  if not found then return false; end if;
  perform save_views(p_match, p_version + 1, p_views);
  return true;
end $$;

create function bot_takeover(p_squad uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_seat int;
begin
  select seat into v_seat from squad_members where squad_id = p_squad and user_id = p_user;
  if v_seat is null then return; end if;
  perform drop_member(p_user);
  if exists (select 1 from squads where id = p_squad) then
    insert into squad_members (squad_id, seat, is_bot, ready) values (p_squad, v_seat, true, true);
  end if;
end $$;

------------------------------------------------------------------ permissions
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function is_member(uuid), create_profile(text, text), heartbeat(), search_players(text),
  send_friend_request(uuid), respond_friend_request(uuid, boolean), remove_friend(uuid), create_squad(),
  set_options(int, text), add_bot(int), remove_seat(int), set_ready(boolean), invite_friend(uuid),
  respond_invite(uuid, boolean), leave_squad(), back_to_lobby() to authenticated;
grant execute on all functions in schema public to service_role;

------------------------------------------------------------------ realtime
alter publication supabase_realtime add table match_views, invites, friendships, squads, squad_members;
