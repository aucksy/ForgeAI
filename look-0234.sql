with f as (
  select p.oid as o, left(md5(replace(p.prosrc, chr(13), '')), 12) as h from pg_proc p where p.oid = to_regprocedure('public.owner_save_offer(text, jsonb)')::oid
), said as (
  select '1 the function that starts an offer: ' || case h when 'e308b935de0b' then 'AFTER' when 'ac8ddd0684fb' then 'BEFORE, ready' else 'STOP, other text ' || h end
    || case when has_function_privilege('anon', o, 'execute') then ', rights right' else ', RIGHTS WRONG' end as line from f
  union all select '2 the function is there (1): ' || count(*) from f
  union all select '3 ' || c.conname || ': ' || case
      when pg_get_constraintdef(c.oid) in ('CHECK (((workouts >= 2) AND (workouts <= 60)))', 'CHECK (((window_days >= 2) AND (window_days <= 90)))', 'CHECK (((reward_days >= 1) AND (reward_days <= 30)))') then 'AFTER'
      when pg_get_constraintdef(c.oid) in ('CHECK (((workouts >= 4) AND (workouts <= 30)))', 'CHECK (((window_days >= 7) AND (window_days <= 60)))', 'CHECK (((reward_days >= 1) AND (reward_days <= 7)))') then 'BEFORE, ready'
      else 'STOP, ' || pg_get_constraintdef(c.oid) end
    from pg_constraint c where c.conrelid = 'public.gym_offers'::regclass and c.contype = 'c' and c.conname in ('gym_offers_workouts_check', 'gym_offers_window_days_check', 'gym_offers_reward_days_check')
  union all select '4 checks of the three numbers (3): ' || count(*) from pg_constraint c where c.conrelid = 'public.gym_offers'::regclass and c.contype = 'c'
    and (pg_get_constraintdef(c.oid) like '%workouts%' or pg_get_constraintdef(c.oid) like '%window_days%' or pg_get_constraintdef(c.oid) like '%reward_days%')
)
select string_agg(line, chr(10) order by line) as look from said;
