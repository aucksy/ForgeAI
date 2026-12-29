with want(fn, aft, bef, app) as (values
  ('_alert_needs(text, text)', '6d066c891e2a', 'd5705dc229a4', false),
  ('owner_alert_settings(text)', '58342723c9a6', '567d71a9b4d6', true),
  ('owner_save_stopped_alert(text, text)', '6ab17919a6ec', '', true),
  ('owner_stopped_new(text)', '040f6d059460', '', true),
  ('stopped_alerts_run(timestamptz)', '11284771d2a4', '', false),
  ('_stopped_members(uuid, date)', 'e19dcb3d55a5', '', false),
  ('_stopped_freezes(jsonb)', 'f54d6de31f38', '', false),
  ('_stopped_cover_start(date[], date[], date)', '90372cba0134', '', false),
  ('_stopped_cover_end(date[], date[], date)', '2dbc9bb6008e', '', false),
  ('_stopped_tidy(uuid)', 'caafd51895cf', '', false)
), got as (
  select w.*, p.oid as o, left(md5(replace(p.prosrc, chr(13), '')), 12) as h
    from want w left join pg_proc p on p.oid = to_regprocedure('public.' || w.fn)::oid
), said as (
  select '1 ' || fn || ': ' || case when o is null then case when bef = '' then 'BEFORE, ready (not there yet)' else 'STOP, it is not there' end
      when h = aft then 'AFTER' when h = bef then 'BEFORE, ready' else 'STOP, other text ' || h end
    || case when o is null then '' when has_function_privilege('anon', o, 'execute') = app then ', rights right' else ', RIGHTS WRONG' end as line from got
  union all select '2 new tables (0 before, 2 after): ' || count(*) || ', closed to outside: ' || count(*) filter (where relrowsecurity
      and not has_table_privilege('anon', oid, 'select, insert, update, delete') and not has_table_privilege('authenticated', oid, 'select, insert, update, delete'))
      from pg_class where oid in (to_regclass('public.gym_stopped_told'), to_regclass('public.gym_stopped_runs'))
  union all select '3 new columns of the alert settings (0 before, 2 after): ' || count(*) from pg_attribute
      where attrelid = 'public.gym_alert_settings'::regclass and attname in ('stopped', 'stopped_from') and not attisdropped
  union all select '4 kind check of the alerts (1 before, 1 after): ' || count(*) || ', it knows stopped_coming (0 before, 1 after): '
      || count(*) filter (where pg_get_constraintdef(oid) like '%stopped_coming%') || ', kinds in it: '
      || coalesce(max(length(pg_get_constraintdef(oid)) - length(replace(pg_get_constraintdef(oid), '::text', ''))) / 6, 0)
      from pg_constraint where conrelid = 'public.gym_alerts'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%trainer_question%'
  union all select '5 keep rules (0 before, 2 after): ' || count(*) from public.keep_rules where table_name in ('gym_stopped_told', 'gym_stopped_runs')
  union all select '6 time line (0 before, 1 after): ' || count(*) || ', on: ' || count(*) filter (where active) || ', when: ' || coalesce(max(schedule), 'none')
      || ', mark of its text: ' || coalesce(max(left(md5(command), 12)), 'none') from cron.job where jobname = 'mettleup-stopped-coming'
  union all select '7 all time lines: ' || count(*) from cron.job
)
select string_agg(line, chr(10) order by line) as look from said;
