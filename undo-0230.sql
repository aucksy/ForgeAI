-- UNDO of 0230 (the daily alert "a member stopped coming"). Only with Aakash's own yes. SQL Editor -> paste -> Run.
-- Tested in the cloud only (run 52587480742, 29 Dec): never run on the live database. It takes away the time line, the alerts and the setting. No member record is touched.
-- Stay behind and do no harm: the tables gym_stopped_told and gym_stopped_runs, two columns in gym_alert_settings, the kind
-- 'stopped_coming' in the check of gym_alerts, _alert_needs, two rows in keep_rules, and the functions nobody calls.
-- The words in What's new and the help article go with the next panel deploy.
begin;
set local lock_timeout = '3s';
select cron.unschedule('mettleup-stopped-coming');
delete from public.gym_alerts where kind = 'stopped_coming';
-- "Just added" on the list goes away too.
delete from public.gym_stopped_told;
-- The text of 0197: Settings has no line for this alert any more.
create or replace function public.owner_alert_settings(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  s public.gym_alert_settings;
begin
  select * into s from public.gym_alert_settings where gym_id = g;
  return jsonb_build_object('ok', true, 'mode', coalesce(s.mode, 'daily'), 'minute', coalesce(s.minute, 660),
    'weekday', coalesce(s.weekday, 1), 'canEdit', st.staff_id is null or st.role = 'owner',
    'devices', (select count(*) from public.gym_web_push w where w.gym_id = g and public._web_push_live(w)),
    'mine', (select count(*) from public.gym_web_push w where w.gym_id = g and public._web_push_live(w)
              and w.staff_id is not distinct from st.staff_id
              and (w.staff_id is null or exists (select 1 from public.gym_sessions x
                    where x.key_hash = w.key_hash and x.last_seen_at > now() - interval '30 days'))));
end $$;
commit;
