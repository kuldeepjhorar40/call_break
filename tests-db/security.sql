\set QUIET on
\pset tuples_only on
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1,4) n;

create function public.must_fail(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok - %', label; return; end;
  raise exception 'NOT OK - %', label;
end $$;
create function public.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'NOT OK - %', label; end if;
  raise notice 'ok - %', label;
end $$;
grant execute on function public.must_fail(text,text), public.ok(boolean,text) to authenticated, service_role;

\set a '00000000-0000-0000-0000-000000000001'
\set b '00000000-0000-0000-0000-000000000002'
\set c '00000000-0000-0000-0000-000000000003'
set role authenticated;
set test.uid = :'a'; select create_profile('alice');
set test.uid = :'b'; select create_profile('bobby');
select must_fail($$select create_profile('x')$$, 'bad username rejected');
set test.uid = :'c'; select create_profile('carol');
select must_fail($$insert into profiles values (gen_random_uuid(),'hack','X','y')$$, 'no direct writes');

set test.uid = :'a';
select heartbeat() is not null;
select ok((select count(*) from search_players('bob')) = 1, 'search by username');
select send_friend_request(:'b');
select must_fail(format('select send_friend_request(%L)', :'b'), 'duplicate friend request');
select create_squad();
select must_fail(format('select invite_friend(%L)', :'b'), 'cannot invite before friendship');

set test.uid = :'b';
select respond_friend_request(:'a', true);
select heartbeat() is not null;
select ok(heartbeat()->'friends'->0->>'online' = 'true', 'friend shown online');

set test.uid = :'a';
select add_bot(1); select add_bot(2); select add_bot(3);
select invite_friend(:'b');
select must_fail(format('select invite_friend(%L)', :'b'), 'duplicate invitation');

set test.uid = :'c';
select ok((select count(*) from invites) = 0, 'others cannot see the invitation');
select ok((select count(*) from squad_members) = 0, 'others cannot see the squad');

set test.uid = :'b';
select respond_invite((select id from invites), true);
select ok((select seat from squad_members where user_id = auth.uid()) = 1, 'friend replaced a bot');
select ok((select count(*) from squad_members) = 4, 'exactly four seats');
select must_fail($$select add_bot(2)$$, 'only the host manages seats');
select set_ready(true);
select must_fail($$select * from matches$$, 'clients cannot read full game state');
select must_fail($$select * from presence$$, 'clients cannot read presence table');
select must_fail($$select commit_match(gen_random_uuid(), 0, '{}', '{}')$$, 'clients cannot commit moves');
select must_fail($$select bot_takeover(gen_random_uuid(), gen_random_uuid())$$, 'clients cannot force bots');
select must_fail($$select drop_member(gen_random_uuid())$$, 'clients cannot remove others');

reset role; set role service_role;
select create_match((select id from squads),
  '{"match":{"finished":false}}',
  '{"00000000-0000-0000-0000-000000000001":{"hand":"A"},"00000000-0000-0000-0000-000000000002":{"hand":"B"}}');
select must_fail(format('select create_match(%L, %L, %L)', (select id from squads), '{"match":{"finished":false}}', '{}'), 'duplicate start');
select ok(commit_match((select id from matches), 0, '{"match":{"finished":false}}', '{"00000000-0000-0000-0000-000000000001":{},"00000000-0000-0000-0000-000000000002":{"hand":"B2"}}'), 'first commit wins');
select ok(not commit_match((select id from matches), 0, '{}', '{}'), 'stale commit refused');

reset role; set role authenticated; set test.uid = :'b';
select ok((select count(*) from match_views) = 1 and (select view->>'hand' from match_views) = 'B2', 'player sees only own view');
select must_fail($$select leave_squad()$$, 'cannot silently leave a running match');
set test.uid = :'c';
select ok((select count(*) from match_views) = 0, 'outsider sees no views');

-- host goes offline: the other player becomes host
reset role; update presence set last_seen = now() - interval '5 minutes' where user_id = :'a';
set role authenticated; set test.uid = :'b';
select heartbeat() is not null;
select ok((select host_id from squads) = auth.uid(), 'host moves when host disconnects');

reset role; set role service_role;
select bot_takeover((select id from squads), :'a');
select ok((select count(*) from squad_members where is_bot) = 3, 'leaver replaced by a bot');

reset role;
insert into invites (squad_id, from_id, to_id, expires_at) select id, :'b', :'c', now() - interval '1 second' from squads;
set role authenticated; set test.uid = :'c';
select must_fail($$select respond_invite((select id from invites), true)$$, 'expired invitation refused');
