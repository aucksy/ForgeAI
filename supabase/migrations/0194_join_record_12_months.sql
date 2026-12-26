-- 0194 R-1244 (24 Dec 2026): the record of an online join request ends after 12 months.
-- Plan: openspec/changes/child-at-the-desk-and-join-record (design B).
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after: 0192.
-- Test: supabase/tests/0194_join_record_12_months.sql.
--
-- WHY: public.gym_self_joins holds the mobile number, the gym and the day of each request from a gym's online join page,
--   and it had no end while the gym uses MettleUp. The daily limits need it for one day only. A free trial needs it for
--   longer: each number gets one free trial at a gym.
--
-- WHAT:
--   1. public._trial_code(gym, number): a coded form of a number. The gym is in the code, so one number has another code
--      at another gym. Null when the secret (phone_code_settings) is not set.
--   2. public._self_join_tidy(gym): after 365 days a join request is deleted. A free trial keeps only the coded number,
--      the gym and the day (no plain number, no enquiry, no time of day).
--   3. The check on gym_self_joins.phone lets a free trial hold a coded number.
--   4. self_join_send looks for an earlier free trial by the number and by its code. One line is swapped inside the
--      function as it is now, so no other line of it can change. The swap must find its old text exactly once, or the
--      whole file stops.
--   5. keep_rules: only the nightly clean-up (hq_keep_rules_run, after a good backup) calls the tidy.
--
-- ACCEPTED:
--   - When the secret of phone_code_settings changes, the coded trials are forgotten: such a number can get one more trial.
--   - "Remove test member" finds a trial row by its enquiry or its plain number. After 12 months such a row of a test gym
--     stays. It holds only the coded number of a test gym.
--
-- Undo:
--   update public.keep_rules set kind = 'linked', run_fn = null, notice_line = null where table_name = 'gym_self_joins';
--   run the swap in part 4 backwards (web_new -> web_old);
--   drop function public._self_join_tidy(uuid); drop function public._trial_code(uuid, text);
--   The new check may stay. Deleted rows and plain numbers come back only from the nightly backup.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ 1. the coded number
create or replace function public._trial_code(p_gym uuid, p_phone text) returns text
  language sql stable security definer set search_path = public, extensions as $$
  select 'c' || substr(encode(hmac('trial:' || p_gym::text || ':' || p_phone, s.secret, 'sha256'), 'hex'), 1, 40)
    from public.phone_code_settings s where s.id
$$;
revoke all on function public._trial_code(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. the check on the number (0077), before any coded row
alter table public.gym_self_joins drop constraint if exists gym_self_joins_phone_check;
alter table public.gym_self_joins add constraint gym_self_joins_phone_check
  check (phone ~ '^[6-9][0-9]{9}$' or (trial and phone ~ '^c[0-9a-f]{40}$'));

-- ------------------------------------------------------------------ 3. the tidy, for one gym
-- Answers how many rows it changed; a second run answers 0.
create or replace function public._self_join_tidy(p_gym uuid) returns integer
  language plpgsql volatile security definer set search_path = public as $$
declare gone int; coded int;
begin
  delete from public.gym_self_joins
   where gym_id = p_gym and not trial and created_at < now() - interval '365 days';
  get diagnostics gone = row_count;

  -- With no secret there is no code: the row stays as it is until the next night.
  update public.gym_self_joins
     set phone = public._trial_code(p_gym, phone),
         enquiry_id = '-',
         created_at = date_trunc('day', created_at at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
   where gym_id = p_gym and trial and created_at < now() - interval '365 days' and phone !~ '^c'
     and public._trial_code(p_gym, phone) is not null;
  get diagnostics coded = row_count;
  return gone + coded;
end $$;
revoke all on function public._self_join_tidy(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. one free trial for each number, also after 12 months
do $mig$
declare
  d text; f oid; n int;
  web_old constant text := 'where gym_id = g.gym_id and phone = ph and trial)';
  web_new constant text := 'where gym_id = g.gym_id and phone in (ph, public._trial_code(g.gym_id, ph)) and trial)';
begin
  -- self_join_send has 3 forms; only the 10-value one knows a free trial.
  f := 'public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position(web_new in d) = 0 then
    n := (length(d) - length(replace(d, web_old, ''))) / length(web_old);
    if n <> 1 then raise exception '0194: free trial line expected 1 match, found %', n; end if;
    execute replace(d, web_old, web_new);
  end if;
end $mig$;

-- ------------------------------------------------------------------ 5. the nightly rule
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_self_joins', 'gym_fn', null, null, '_self_join_tidy', 'The join record: 12 months.')
  on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
    keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;
