-- Host-defined round lengths and in-match text/reaction messages.
alter table public.squads drop constraint if exists squads_total_rounds_check;
alter table public.squads add constraint squads_total_rounds_check check (total_rounds between 1 and 100);
create table if not exists public.match_messages (
 id bigint generated always as identity primary key,
 match_id uuid not null references public.matches(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 username text not null check (char_length(username) between 1 and 32),
 kind text not null check (kind in ('message','reaction','callout')),
 body text not null check (char_length(body) between 1 and 240),
 created_at timestamptz not null default now()
);
create index if not exists match_messages_match_created_idx on public.match_messages(match_id,created_at desc);
alter table public.match_messages enable row level security;
revoke all on public.match_messages from anon;
grant select,insert on public.match_messages to authenticated;
grant usage,select on sequence public.match_messages_id_seq to authenticated;
drop policy if exists match_messages_read_member on public.match_messages;
create policy match_messages_read_member on public.match_messages for select to authenticated using (
 exists(select 1 from public.matches g join public.squad_members m on m.squad_id=g.squad_id
 where g.id=match_messages.match_id and m.user_id=auth.uid()));
drop policy if exists match_messages_insert_member on public.match_messages;
create policy match_messages_insert_member on public.match_messages for insert to authenticated with check (
 user_id=auth.uid() and exists(select 1 from public.matches g join public.squad_members m on m.squad_id=g.squad_id
 where g.id=match_messages.match_id and m.user_id=auth.uid()));
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='match_messages') then
  alter publication supabase_realtime add table public.match_messages;
 end if;
end $$;