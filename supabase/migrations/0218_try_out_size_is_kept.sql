-- 0218 (27 Dec 2026): the size of a try-out gym is kept, not added up again at each save. NOT APPLIED until the owner's yes that names this file.
-- Test: supabase/tests/0218_try_out_size_is_kept.sql (it always ends in an error, so it changes nothing).
--
-- WHY: 0202 gives a demo or new gym a size. At each save it added up all records of that gym. With 28 such gyms busy at one time on
--   the small server, 5.1 % of the calls took over 1 second (1.0 % without 0202), and one save took 3 times longer.
-- HOW: the first save of a day counts as before and keeps the number (table try_out_counts, what = 'size_desk' or 'size_member',
--   who = 'gym:<id>', slot = the hour of the count). Later saves add what they wrote. The number is never the reason for a "no":
--   only when it is over the limit, or not there, the records are added up as in 0202, and that true count decides.
--   A number is used for 24 hours, then it is counted again; the nightly job of 0136 deletes old ones (0202: kept 1 day).
-- WHAT IT CAN MISS: rows that another door writes are seen at the next count, at most 24 hours later. The limit is for misuse, so
--   that is good enough. The limits by address are not changed.
-- CHANGED: _try_out_used, _try_out_ok, _try_out_ask, _try_out_done (whole bodies from 0202; added lines say 0218).
-- NEW: _try_out_total, _try_out_count_of, _try_out_kept. No app role may call them.
-- NOT TOUCHED: who has a limit, the limits, every code and word that a person sees, the 14 functions of 0202, a gym that we know.
-- LOCKS: the kept number is written first of the counts, always in the order of the gym ids, so two saves cannot block each other.
-- UNDO: run the 4 bodies of 0202 again (or the whole file 0202), then
--   delete from public.try_out_counts where what like 'size_%'; drop the 3 new functions.
-- Safe to run twice. When it stops at the 3 seconds, nothing was changed: run it again.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._try_out_used(uuid, text)') is null then raise exception '0218: run 0202 first'; end if;
end $$;

alter table public.try_out_counts drop constraint if exists try_out_counts_what_check;
alter table public.try_out_counts add constraint try_out_counts_what_check check (what ~ '^[a-z_]{3,20}$');

create or replace function public._try_out_total(p_kind text) returns bigint
  language sql immutable set search_path = public as $$
  select case when p_kind = 'demo' then 5000000 else 30000000 end::bigint
$$;

-- The true count of these gyms (the body of _try_out_used of 0202).
create or replace function public._try_out_count_of(ids uuid[], p_side text) returns bigint
  language plpgsql stable security definer set search_path = public as $$
declare n bigint;
begin
  if p_side = 'desk' then
    select coalesce((select sum(pg_column_size(r.data) + 200) from public.crm_records r where r.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(d.meals) + pg_column_size(d.assign) + coalesce(pg_column_size(d.notes), 0) + 400)
                       from public.gym_diet_plans d where d.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(s.options) + pg_column_size(s.description) + 400)
                       from public.shop_products s where s.gym_id = any(ids)), 0)
      into n;
  else
    select coalesce((select sum(pg_column_size(p.summary) + coalesce(pg_column_size(p.recent), 0) + 300)
                       from public.gym_progress_summaries p where p.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(w.exercises) + 200) from public.gym_mate_workouts w where w.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(f.csv) + 300)
                       from public.gym_report_requests q join public.gym_report_files f on f.request_id = q.request_id
                      where q.gym_id = any(ids)), 0)
      into n;
  end if;
  return n;
end $$;

create or replace function public._try_out_used(p_gym uuid, p_side text) returns bigint
  language sql stable security definer set search_path = public as $$
  select public._try_out_count_of(public._branch_ids(p_gym), p_side)
$$;

-- The kept number of a gym and its branches; null when one of them has none that is younger than 24 hours.
create or replace function public._try_out_kept(p_gym uuid, p_side text) returns bigint
  language sql stable security definer set search_path = public as $$
  select case when count(*) = count(k.n) then sum(k.n)::bigint end
    from unnest(public._branch_ids(p_gym)) b(gym)
    left join lateral (select c.n from public.try_out_counts c
                        where c.what = 'size_' || p_side and c.who = 'gym:' || b.gym::text
                          and c.slot > date_trunc('hour', now()) - interval '24 hours'
                        order by c.slot desc limit 1) k on true
$$;

create or replace function public._try_out_ok(p_gym uuid, p_kind text, p_side text, p_grow bigint, p_wrote bigint) returns text
  language plpgsql stable security definer set search_path = public as $$
declare
  w text := public._try_out_who(p_gym);
  times int := public._try_out_times(w);
  total bigint := public._try_out_total(p_kind);  -- 0218
  over_it boolean;
begin
  if p_wrote = 0 then return 'yes'; end if;
  -- Sent in one clock hour from one address: five whole uploads of a full new gym.
  over_it := public._try_out_sum('written', w, 1) + p_wrote > 150000000::bigint * times;
  -- Added in 24 hours from one address, over all its demo and new gyms: two full new gyms.
  if not over_it and p_grow > 0 then
    over_it := public._try_out_sum('bytes', w, 24) + p_grow > 60000000::bigint * times;
  end if;
  -- 0218: the kept number first. Only when it is not there or over the limit, the records are added up.
  if not over_it and p_grow > 0 and coalesce(public._try_out_kept(p_gym, p_side) + p_grow > total, true) then
    over_it := public._try_out_used(p_gym, p_side) + p_grow > total;
  end if;
  if not over_it then return 'yes'; end if;
  if p_side = 'desk' and p_wrote <= 100000
     and public._try_out_sum('small', 'gym:' || p_gym::text, 24) + p_wrote <= 1000000 then
    return 'small';
  end if;
  return 'no';
end $$;

create or replace function public._try_out_ask(p_gym uuid, p_side text, p_new bigint, p_old bigint, p_cap bigint default null) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare k text := public._try_out(p_gym); grow bigint := greatest(0, p_new - p_old); ok text;
begin
  if k is null then return null; end if;
  if p_cap is not null and p_new > p_cap and grow > 0 then
    ok := 'no';
  else
    ok := public._try_out_ok(p_gym, k, p_side, grow, p_new);
  end if;
  return jsonb_build_object('ok', ok, 'grow', grow, 'wrote', p_new,
    'side', p_side, 'total', public._try_out_total(k));  -- 0218
end $$;

create or replace function public._try_out_done(p_gym uuid, p_room jsonb) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare w text; grow bigint; wrote bigint; side text; b uuid; at_ timestamptz; hour_ timestamptz := date_trunc('hour', now());
begin
  if p_room is null then return; end if;
  w := public._try_out_who(p_gym); grow := (p_room->>'grow')::bigint; wrote := (p_room->>'wrote')::bigint;
  -- 0218: keep the size. No number yet: count now (the rows of this save are in already). Else add what this save added.
  -- Over the limit: count again, at most once in a clock hour, so that a gym that deleted a lot is fast again.
  side := p_room->>'side';
  if side is not null and grow > 0 then
    for b in select x from unnest(public._branch_ids(p_gym)) x order by x loop
      at_ := (select max(c.slot) from public.try_out_counts c
               where c.what = 'size_' || side and c.who = 'gym:' || b::text and c.slot > hour_ - interval '24 hours');
      if at_ is not null and b = p_gym then
        update public.try_out_counts c set n = c.n + grow
         where c.what = 'size_' || side and c.who = 'gym:' || b::text and c.slot = at_;
      end if;
      if at_ is null or (at_ < hour_ and public._try_out_kept(p_gym, side) > (p_room->>'total')::bigint) then
        insert into public.try_out_counts(what, who, slot, n)
          values ('size_' || side, 'gym:' || b::text, hour_, public._try_out_count_of(array[b], side))
        on conflict (what, who, slot) do nothing;
      end if;
    end loop;
  end if;
  if wrote > 0 then perform public._try_out_add('written', w, wrote); end if;
  if grow > 0 then perform public._try_out_add('bytes', w, grow); end if;
  if p_room->>'ok' = 'small' then perform public._try_out_add('small', 'gym:' || p_gym::text, wrote); end if;
end $$;

revoke all on function public._try_out_total(text), public._try_out_count_of(uuid[], text), public._try_out_kept(uuid, text)
  from public, anon, authenticated;
