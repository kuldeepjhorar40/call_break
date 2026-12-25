-- Atomic per-user rate limiting for the authenticated game Edge Function.
-- Only the Edge Function's service role can access this table or RPC.

create table if not exists public.game_api_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.game_api_rate_limits enable row level security;
revoke all on table public.game_api_rate_limits from anon, authenticated;
grant select, insert, update, delete on table public.game_api_rate_limits to service_role;

create or replace function public.consume_game_api_rate_limit(
  p_user_id uuid,
  p_limit integer default 180,
  p_window_seconds integer default 60
)
returns table (allowed boolean, retry_after_seconds integer, remaining integer)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_window_started_at timestamptz;
  v_request_count integer;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  if p_user_id is null
     or p_limit is null or p_limit < 1 or p_limit > 1000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.game_api_rate_limits (user_id, window_started_at, request_count)
  values (p_user_id, v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case
          when public.game_api_rate_limits.window_started_at
               + pg_catalog.make_interval(secs => p_window_seconds) <= v_now
          then v_now
          else public.game_api_rate_limits.window_started_at
        end,
        request_count = case
          when public.game_api_rate_limits.window_started_at
               + pg_catalog.make_interval(secs => p_window_seconds) <= v_now
          then 1
          else public.game_api_rate_limits.request_count + 1
        end
  returning public.game_api_rate_limits.window_started_at,
            public.game_api_rate_limits.request_count
       into v_window_started_at, v_request_count;

  return query
    select
      v_request_count <= p_limit,
      case when v_request_count <= p_limit then 0
           else greatest(
             1,
             ceil(extract(epoch from (
               v_window_started_at
               + pg_catalog.make_interval(secs => p_window_seconds)
               - v_now
             )))::integer
           )
      end,
      greatest(0, p_limit - v_request_count);
end;
$function$;

revoke all on function public.consume_game_api_rate_limit(uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_game_api_rate_limit(uuid, integer, integer)
  to service_role;
