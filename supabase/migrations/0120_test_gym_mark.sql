-- 0120 R-653 C-01 (owner, 29 Nov 2026: "start fixing the most dangerous issues found ... let's start with that plan").
-- NOT APPLIED until it says so here. Re-runnable. Test: supabase/tests/0120_test_gym_mark.sql.
--
-- Seen in the audit: the night job deleted every gym whose NAME starts "QA " (0066), and HQ hid gyms by name
-- ("QA ", "T5 ", ...) or by owner number, so a real gym called "QA Fitness" could be deleted overnight with all its
-- members and money, and a real "T5 Gym" was hidden from HQ and never trial-checked.
--
-- Fix (the whole family: nothing recognises a test or demo gym by its name any more):
--  1. gyms.is_test and gyms.is_demo: marks set only when the gym is made, never later by a plain update.
--  2. qa_gym_key: one row, the SHA-256 fingerprint of the test runs' secret (GitHub secret QA_GYM_KEY). Set live by
--     hand, never in git. No app role can read it.
--  3. qa_mark_test_gym(join code, key): a test calls it right after it makes a gym. Marks it only with the right
--     key, within 30 minutes of the gym being made, and only if the gym never paid MettleUp. Audit row each time.
--  4. owner_mark_demo_gym(owner key): the panel's "Start demo" button marks the gym it just made as a demo gym
--     (not demo_start_gym itself: "Turn on the member app" for a REAL gym calls that too; code review 29 Nov).
--     Only a gym under 30 minutes old with nobody on Staff & sign-in and no payment. The mark comes off by itself
--     when the gym gets its first person (a demo taken online), so a real gym never stays hidden.
--  5. hq_purge_qa_gyms deletes only MARKED gyms over a day old (DAB8DE never, nor a gym with a payment to
--     MettleUp), whatever their name.
--  6. hq_unmark_test_gym: HQ takes a wrong mark off before the night job.
--  7. hq_gyms carries isTest and isDemo, so HQ hides by the mark (apps/hq/public/logic.js testKind).
-- Undo: re-run 0066 (purge) and 0026's hq_gyms; drop qa_mark_test_gym, owner_mark_demo_gym, hq_unmark_test_gym,
-- the triggers gyms_mark_guard and gym_staff_clears_demo and their functions, table qa_gym_key, columns
-- gyms.is_test / is_demo.

set lock_timeout = '3s';

alter table public.gyms add column if not exists is_test boolean not null default false;
alter table public.gyms add column if not exists is_demo boolean not null default false;

create table if not exists public.qa_gym_key (
  id boolean primary key default true check (id),
  key_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.qa_gym_key enable row level security;
revoke all on table public.qa_gym_key from public, anon, authenticated;

-- ------------------------------------------------------------------ the marks are set only by the two makers
create or replace function public._gyms_mark_guard()
  returns trigger language plpgsql set search_path = public as $$
declare allowed boolean := coalesce(current_setting('mettleup.gym_mark', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    if (new.is_test or new.is_demo) and not allowed then raise exception 'GYM_MARK'; end if;
  else
    -- Taking a mark off is allowed (HQ's unmark); putting one on only by qa_mark_test_gym / owner_mark_demo_gym.
    if ((new.is_test and not old.is_test) or (new.is_demo and not old.is_demo)) and not allowed then
      raise exception 'GYM_MARK';
    end if;
  end if;
  return new;
end $$;
revoke all on function public._gyms_mark_guard() from public, anon, authenticated;

drop trigger if exists gyms_mark_guard on public.gyms;
create trigger gyms_mark_guard
  before insert or update of is_test, is_demo on public.gyms
  for each row execute function public._gyms_mark_guard();

-- ------------------------------------------------------------------ a test run marks the gym it just made
create or replace function public.qa_mark_test_gym(p_code text, p_key text)
  returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare g public.gyms; want text;
begin
  select k.key_hash into want from public.qa_gym_key k where k.id;
  if want is null or p_key is null or length(p_key) < 24
     or encode(extensions.digest(p_key, 'sha256'), 'hex') <> want then
    return jsonb_build_object('error', 'BAD_KEY');
  end if;
  select * into g from public.gyms where join_code = upper(btrim(coalesce(p_code, ''))) for update;
  if g.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  if g.is_test then return jsonb_build_object('ok', true, 'already', true); end if;
  if g.created_at < now() - interval '30 minutes' then return jsonb_build_object('error', 'TOO_OLD'); end if;
  if g.paid_until is not null then return jsonb_build_object('error', 'PAID'); end if;
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set is_test = true where gym_id = g.gym_id;
  perform set_config('mettleup.gym_mark', 'off', true);
  insert into public.hq_audit(actor, action, gym_id, detail)
    values ('test-run', 'mark_test_gym', g.gym_id, jsonb_build_object('code', g.join_code, 'name', g.name));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.qa_mark_test_gym(text, text) from public;
grant execute on function public.qa_mark_test_gym(text, text) to anon, authenticated;

-- ------------------------------------------------------------------ the panel's "Start demo" marks its gym
create or replace function public.owner_mark_demo_gym(p_key text)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare g public.gyms;
begin
  select * into g from public.gyms where gym_id = public._owner_gym(p_key) for update;
  if g.gym_id is null then return jsonb_build_object('error', 'NO_GYM'); end if;
  if g.is_demo then return jsonb_build_object('ok', true, 'already', true); end if;
  if g.created_at < now() - interval '30 minutes' then return jsonb_build_object('error', 'TOO_OLD'); end if;
  if g.paid_until is not null
     or exists (select 1 from public.gym_staff s where s.gym_id = g.gym_id) then
    return jsonb_build_object('error', 'NOT_DEMO');
  end if;
  perform set_config('mettleup.gym_mark', 'on', true);
  update public.gyms set is_demo = true where gym_id = g.gym_id;
  perform set_config('mettleup.gym_mark', 'off', true);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.owner_mark_demo_gym(text) from public;
grant execute on function public.owner_mark_demo_gym(text) to anon, authenticated;

-- A demo gym that gets its first person on Staff & sign-in (taken online) is a real gym from then on.
create or replace function public._gym_staff_clears_demo()
  returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.gyms set is_demo = false where gym_id = new.gym_id and is_demo;
  return new;
end $$;
revoke all on function public._gym_staff_clears_demo() from public, anon, authenticated;
drop trigger if exists gym_staff_clears_demo on public.gym_staff;
create trigger gym_staff_clears_demo
  after insert on public.gym_staff
  for each row execute function public._gym_staff_clears_demo();

-- ------------------------------------------------------------------ HQ takes a wrong mark off
create or replace function public.hq_unmark_test_gym(p_actor text, p_gym uuid)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._hq_guard();
  if not exists (select 1 from public.gyms where gym_id = p_gym) then raise exception 'GONE'; end if;
  update public.gyms set is_test = false where gym_id = p_gym;
  insert into public.hq_audit(actor, action, gym_id, detail)
    values (coalesce(p_actor, 'hq'), 'unmark_test_gym', p_gym, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.hq_unmark_test_gym(text, uuid) from public, anon, authenticated;
grant execute on function public.hq_unmark_test_gym(text, uuid) to service_role;

-- ------------------------------------------------------------------ the night job: marked gyms only
create or replace function public.hq_purge_qa_gyms()
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare gone jsonb; n int;
begin
  perform public._hq_guard();
  perform set_config('lock_timeout', '3s', true);
  with victims as (
    select gym_id from public.gyms
     where is_test
       and join_code <> 'DAB8DE'
       and created_at < now() - interval '1 day'
       -- G2 promises 8: never a gym with any payment to MettleUp (the delete would take the payment with it).
       and not exists (select 1 from public.mettleup_payments mp where mp.gym_id = gyms.gym_id)
     order by created_at
     limit 100
  ), del as (
    delete from public.gyms g using victims v where g.gym_id = v.gym_id
    returning g.join_code, g.name
  )
  select coalesce(jsonb_agg(jsonb_build_object('code', join_code, 'name', name)), '[]'::jsonb), count(*)
    into gone, n from del;
  insert into public.hq_audit(actor, action, detail)
    values ('nightly-cleanup', 'purge_qa_gyms', jsonb_build_object('deleted', n, 'gyms', gone, 'rule', 'marked'));
  return jsonb_build_object('deleted', n, 'gyms', gone);
end $$;
revoke all on function public.hq_purge_qa_gyms() from public, anon, authenticated;
grant execute on function public.hq_purge_qa_gyms() to service_role;

-- ------------------------------------------------------------------ swaps on the LIVE text (exact hit counts)
create or replace function pg_temp.swap(p_def text, p_from text, p_to text, p_times int, p_what text)
  returns text language plpgsql as $$
declare n int := (length(p_def) - length(replace(p_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if n <> p_times then
    raise exception '0120: % expected % hit(s), found %', p_what, p_times, n;
  end if;
  return replace(p_def, p_from, p_to);
end $$;

do $mig$
declare d text;
begin
  -- hq_gyms: each row carries the two marks.
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'hq_gyms';
  if position('isTest' in d) = 0 then
    d := pg_temp.swap(d, 'jsonb_agg(public._hq_gym_counts(g.gym_id) order by',
         'jsonb_agg((public._hq_gym_counts(g.gym_id) || jsonb_build_object(''isTest'', g.is_test, ''isDemo'', g.is_demo)) order by',
         1, 'hq_gyms marks');
    execute d;
  end if;
end $mig$;
