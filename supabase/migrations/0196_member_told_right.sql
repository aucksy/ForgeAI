-- 0196 R-1199 (24 Dec 2026): the member and the desk are told the right thing.
-- Plan: openspec/changes/member-told-right (design.md, D1).
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run, at a quiet hour, and not near the nightly jobs: hq_purge_qa_gyms and hq_delete_gym
-- write gyms first and crm_records after it, the other way round than this file. Re-runnable: when it stops at the
-- 3 seconds, or says "deadlock detected", nothing was changed. Run it again.
-- Needs no part of 0191 or 0192. Apply after 0167 (the newest text of member_membership) and 0178.
-- 0198 (R-1251) also changes _message_quiet. Order: 0196 first, then 0198. If this file ever runs again after 0198, run 0198 again.
-- Test: supabase/tests/0196_member_told_right.sql, and 0023, 0029, 0042, 0055, 0074, 0121, 0136, 0161, 0167 unchanged.
--
-- WHY:
--   1. The app showed a training pack as the member's plan when the pack ends after the gym plan, with the wrong last
--      day; and a pack booked inside the plan stopped the "plan ends" reminder.
--   2. "Gym closed" made no phone ring as the third message of the day, and two notes to two single members used up the
--      day for everybody.
--   3. Nobody at the desk could see that somebody else already opened WhatsApp for a member.
--
-- WHAT:
--   1. member_membership (four counted text swaps, never a new body: seven older swaps are in it). The running gym plan
--      is the current plan, not an extra pack (a pack sold while a gym plan ran). A plan with training in it that was the
--      member's plan when it started competes as before: the one that ends last. Beside a running gym plan, a pack is the next plan
--      when it ends after the gym plan's last day. The sessions of the running pack stand with the current plan.
--      The answer keeps its shape; `packStartsOn` in `current` is new.
--   2. _message_quiet: the kinds in `always_rings` ring while fewer than 10 messages stand on that day, and a note to one member does not count for the others.
--   3. gym_message_marks: who opened WhatsApp for which member, with which ready message and when. No number, no words,
--      no amount. Shown for 3 days, deleted after 7 (keep_rules), and at once when the member is deleted.
--      desk_mark_message writes a line, desk_message_marks reads the newest one of each member.
--
-- Undo, in this order. Nothing else reads these parts, and the panel without them is as before.
--   a) the four swaps the other way round:
--      do $undo$
--      declare d text; p record;
--      begin
--        select pg_get_functiondef(f.oid) into d from pg_proc f join pg_namespace s on s.oid = f.pronamespace
--         where s.nspname = 'public' and f.proname = 'member_membership';
--        for p in select * from (values
--          ($n$order by public._is_extra_pack(g.gym_id, roster.id, day, r.data), r.data->>'endsOn' desc$n$, $o$order by r.data->>'endsOn' desc$o$),
--          ($n$and case when cur is null or public._is_pack(cur) or not public._is_pack(r.data) then r.data->>'startsOn' > day else r.data->>'endsOn' > cur->>'endsOn' end$n$, $o$and r.data->>'startsOn' > day$o$),
--          ($n$order by case when cur is null or public._is_pack(cur) or not public._is_pack(r.data) then null else r.data->>'endsOn' end desc nulls first, r.data->>'startsOn'$n$, $o$order by r.data->>'startsOn'$o$),
--          ($n$if nxt->>'startsOn' <= day and public._iso_day(cur->>'endsOn') is not null then nxt := nxt || jsonb_build_object('startsOn', to_char(public._iso_day(cur->>'endsOn') + 1, 'YYYY-MM-DD')); end if; cur := public._with_running_pack(g.gym_id, roster.id, day, cur); pass := public._pass_company(roster.data);$n$, $o$pass := public._pass_company(roster.data);$o$)
--        ) as v(new_text, old_text) loop
--          if (length(d) - length(replace(d, p.new_text, ''))) / length(p.new_text) <> 1 then
--            raise exception '0196 undo: expected 1 match of: %', p.new_text;
--          end if;
--          d := replace(d, p.new_text, p.old_text);
--        end loop;
--        execute d;
--      end $undo$;
--   b) 0042's _message_quiet again (only that function).
--   c) drop trigger if exists crm_member_gone_marks_upd on public.crm_records;
--      drop trigger if exists crm_member_gone_marks_del on public.crm_records;
--      drop function if exists public._message_marks_member_gone();
--      drop function if exists public.desk_mark_message(text, text, text, text, int);
--      drop function if exists public.desk_message_marks(text);
--      drop table if exists public.gym_message_marks;
--      delete from public.keep_rules where table_name = 'gym_message_marks';
--   d) drop function if exists public._with_running_pack(uuid, text, text, jsonb);
--      drop function if exists public._is_extra_pack(uuid, text, text, jsonb);
--      drop function if exists public._is_pack(jsonb);
--   e) notify pgrst, 'reload schema';

begin;
set local lock_timeout = '3s';
-- A desk save takes crm_records before gyms. The new table's link takes gyms, so crm_records comes first here too, in the
-- mode that "create or replace trigger" needs. Saves wait until the end of this file; reading goes on for every desk and
-- phone ("drop trigger" would block reading too).
lock table public.crm_records in share row exclusive mode;

-- ------------------------------------------------------------------ 1. who opened WhatsApp for a member
create table if not exists public.gym_message_marks (
  mark_id   bigint generated always as identity primary key,
  gym_id    uuid not null references public.gyms(gym_id) on delete cascade,
  member_id text not null check (length(member_id) between 1 and 64),
  kind      text not null check (kind in ('fees','ending','ended','birthday','welcome','away','anniversary','other')),
  by_name   text check (length(by_name) <= 40),
  once      text not null check (once ~ '^[A-Za-z0-9_-]{8,64}$'),
  at        timestamptz not null default now(),  -- when WhatsApp was opened
  made_at   timestamptz not null default now(),  -- when this line was written; the limit and the clean-up count on it
  unique (gym_id, once)
);
create index if not exists gym_message_marks_gym on public.gym_message_marks(gym_id, at desc);
create index if not exists gym_message_marks_member on public.gym_message_marks(gym_id, member_id);
create index if not exists gym_message_marks_made on public.gym_message_marks(gym_id, made_at);
alter table public.gym_message_marks enable row level security;
revoke all on public.gym_message_marks from public, anon, authenticated;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_message_marks', 'age', 'made_at', 7, null, null)
  on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column, keep_days = excluded.keep_days;

-- ------------------------------------------------------------------ 2. a deleted member takes the lines too
create or replace function public._message_marks_member_gone() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.gym_message_marks where gym_id = old.gym_id and member_id = old.id;
  return null;
end $$;
revoke all on function public._message_marks_member_gone() from public, anon, authenticated;

create or replace trigger crm_member_gone_marks_upd after update on public.crm_records
  for each row when (new.kind = 'member' and new.deleted and not old.deleted)
  execute function public._message_marks_member_gone();
create or replace trigger crm_member_gone_marks_del after delete on public.crm_records
  for each row when (old.kind = 'member')
  execute function public._message_marks_member_gone();

-- Any live key of the gym (owner, desk, trainer, the old owner key). {"ok": false}: the member is not on this gym's
-- list, or the gym wrote 3000 lines in 24 hours (counted on made_at, which the caller cannot choose).
create or replace function public.desk_mark_message(p_key text, p_member text, p_kind text, p_once text, p_ago_s int default 0)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
begin
  if p_kind is null or p_kind not in ('fees','ending','ended','birthday','welcome','away','anniversary','other')
     or p_once is null or p_once !~ '^[A-Za-z0-9_-]{8,64}$' then
    raise exception 'INVALID';
  end if;
  if not exists (select 1 from public.crm_records r
                  where r.gym_id = g and r.kind = 'member' and r.id = p_member and not r.deleted)
     or (select count(*) from public.gym_message_marks where gym_id = g and made_at > now() - interval '24 hours') >= 3000 then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.gym_message_marks(gym_id, member_id, kind, by_name, once, at)
    values (g, p_member, p_kind, left(btrim((public._staff(p_key)).name), 40), p_once,
            now() - make_interval(secs => least(greatest(coalesce(p_ago_s, 0), 0), 259200)))
    on conflict (gym_id, once) do nothing;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.desk_mark_message(text, text, text, text, int) from public;
grant execute on function public.desk_mark_message(text, text, text, text, int) to anon, authenticated;

-- The newest line of each member in the last 3 days, for this gym only.
create or replace function public.desk_message_marks(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('memberId', x.member_id, 'kind', x.kind,
                                        'at', floor(extract(epoch from x.at) * 1000)::bigint, 'byName', x.by_name)
                     order by x.at desc, x.mark_id desc)
      from (select distinct on (k.member_id) k.member_id, k.kind, k.at, k.by_name, k.mark_id
              from public.gym_message_marks k
             where k.gym_id = g and k.at > now() - interval '3 days'
             order by k.member_id, k.at desc, k.mark_id desc) x), '[]'::jsonb);
end $$;
revoke all on function public.desk_message_marks(text) from public;
grant execute on function public.desk_message_marks(text) to anon, authenticated;

-- ------------------------------------------------------------------ 3. the calm rule
-- 0042's, changed: the kinds in always_rings are quiet only when 10 messages stand on that day already (timed ones of
-- earlier days can add up to that), and a note to one single member does not count toward
-- "quiet after two" for the others (the note itself goes by the count of all messages, as before).
-- `recipients` is written with the message, before the names of the group, so it is right here.
create or replace function public._message_quiet() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  -- The kinds that ring up to the 10th message of the day. The panel's ALWAYS_RINGS (shop/messages.ts) says the same.
  always_rings constant text[] := array['closed'];
  day_start timestamptz := date_trunc('day', coalesce(new.send_at, new.created_at, now()) at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  n_all int;
  n_wide int;
begin
  select count(*), count(*) filter (where not (to_group and recipients = 1)) into n_all, n_wide
    from public.gym_messages
   where gym_id = new.gym_id and withdrawn_at is null
     and coalesce(send_at, created_at) >= day_start and coalesce(send_at, created_at) < day_start + interval '1 day';
  new.quiet := case when new.kind = any (always_rings) then n_all >= 10
                    when new.to_group and new.recipients = 1 then n_all >= 2
                    else n_wide >= 2 end;
  return new;
end $$;
revoke all on function public._message_quiet() from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. the plan in the member's answer
-- A sale with training sessions in it is a pack (the panel's isPtMembership).
create or replace function public._is_pack(p_data jsonb) returns boolean
  language sql immutable set search_path = public as $$
  select coalesce(p_data->>'ptSessions', '') ~ '^0*[1-9][0-9]{0,3}$'
$$;
revoke all on function public._is_pack(jsonb) from public, anon, authenticated;

-- An extra pack: a gym plan without training runs today, and one also ran on the pack's first day, so the pack was sold on
-- top of a plan. A plan with training in it that started with no gym plan running ("Annual + PT 48") was the member's own
-- plan: it is no extra, and a small gym plan sold on top of it later does not hide it. p_day: today.
-- Accepted: "Quarterly + PT" that started a few days before the old gym plan ended counts as an extra, so a small gym plan
-- sold later stands before it until that one ends (design.md D1a).
create or replace function public._is_extra_pack(p_gym uuid, p_roster text, p_day text, p_data jsonb) returns boolean
  language sql stable security definer set search_path = public as $$
  select public._is_pack(p_data) and coalesce((
    select bool_or(r.data->>'startsOn' <= p_day and r.data->>'endsOn' >= p_day)
       and bool_or(r.data->>'startsOn' <= p_data->>'startsOn' and r.data->>'endsOn' >= p_data->>'startsOn')
      from public.crm_records r
     where r.gym_id = p_gym and r.kind = 'membership' and not r.deleted
       and r.data->>'memberId' = p_roster
       and coalesce(r.data->>'cancelled', 'false') <> 'true'
       and not public._is_pack(r.data)), false)
$$;
revoke all on function public._is_extra_pack(uuid, text, text, jsonb) from public, anon, authenticated;

-- The sessions of the running pack, beside a running gym plan. The oldest pack with sessions left; else the newest.
create or replace function public._with_running_pack(p_gym uuid, p_roster text, p_day text, p_cur jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare pk jsonb;
begin
  if p_cur is null or public._is_pack(p_cur) then return p_cur; end if;
  select jsonb_build_object('ptSessions', x.total, 'ptUsed', x.used, 'trainer', x.trainer, 'packStartsOn', x.starts) into pk
    from (select case when public._is_pack(r.data) then (r.data->>'ptSessions')::int end as total,
                 case when jsonb_typeof(r.data->'ptLog') = 'array' then jsonb_array_length(r.data->'ptLog') else 0 end as used,
                 nullif(btrim(coalesce(r.data->>'trainer', '')), '') as trainer,
                 r.data->>'startsOn' as starts
            from public.crm_records r
           where r.gym_id = p_gym and r.kind = 'membership' and not r.deleted
             and r.data->>'memberId' = p_roster
             and coalesce(r.data->>'cancelled', 'false') <> 'true'
             and public._is_pack(r.data)
             and r.data->>'startsOn' <= p_day and r.data->>'endsOn' >= p_day) x
   order by (x.used < x.total) desc, case when x.used < x.total then x.starts end asc, x.starts desc
   limit 1;
  return p_cur || coalesce(pk, '{}'::jsonb);
end $$;
revoke all on function public._with_running_pack(uuid, text, text, jsonb) from public, anon, authenticated;

-- member_membership: four exact text swaps, each counted (0167's way). Skipped when already done.
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0196: % expected % match(es) of the old text, found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_membership';
  if d is null then raise exception '0196: member_membership is not there. Nothing was changed.'; end if;
  if position('_with_running_pack' in d) = 0 then
    -- The current plan: a gym plan goes ahead of an extra pack; else the one that ends last, as before.
    d := pg_temp.swap(d,
      $o$order by r.data->>'endsOn' desc$o$,
      $n$order by public._is_extra_pack(g.gym_id, roster.id, day, r.data), r.data->>'endsOn' desc$n$,
      1, 'current plan order');
    -- The next plan: beside a running gym plan, a pack only when it ends after that plan's last day (running or booked).
    d := pg_temp.swap(d,
      $o$and r.data->>'startsOn' > day$o$,
      $n$and case when cur is null or public._is_pack(cur) or not public._is_pack(r.data) then r.data->>'startsOn' > day else r.data->>'endsOn' > cur->>'endsOn' end$n$,
      1, 'next plan rule');
    -- A booked gym plan goes ahead of a pack; of two packs, the one that ends last. No gym plan runs: the first to start.
    d := pg_temp.swap(d,
      $o$order by r.data->>'startsOn'$o$,
      $n$order by case when cur is null or public._is_pack(cur) or not public._is_pack(r.data) then null else r.data->>'endsOn' end desc nulls first, r.data->>'startsOn'$n$,
      1, 'next plan order');
    -- A pack that runs already is "next" from the day after the gym plan; the running pack's sessions join the plan.
    d := pg_temp.swap(d,
      $o$pass := public._pass_company(roster.data);$o$,
      $n$if nxt->>'startsOn' <= day and public._iso_day(cur->>'endsOn') is not null then nxt := nxt || jsonb_build_object('startsOn', to_char(public._iso_day(cur->>'endsOn') + 1, 'YYYY-MM-DD')); end if; cur := public._with_running_pack(g.gym_id, roster.id, day, cur); pass := public._pass_company(roster.data);$n$,
      1, 'pack beside the plan');
    execute d;
  end if;
end $mig$;

notify pgrst, 'reload schema';
commit;
