-- 0197 R-1200 (24 Dec 2026): how many phones and computers of the gym get alerts.
-- Plan: openspec/changes/desk-alerts-reach-someone (design.md, D5).
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run, at a quiet hour. Re-runnable: when it stops at the 3 seconds, run it again.
-- Apply after 0076 and 0178.
-- Test: supabase/tests/0197_alert_devices.sql, and 0076 (its line "3default" leaves the two new numbers out).
--
-- WHY: when no phone or computer of a gym has alerts on, a question from its web page reaches nobody, and nothing on
-- Today says so.
--
-- WHAT: owner_alert_settings (0076) also answers two numbers, and owner_save_alert_settings, which returns it, too:
--   devices: the browsers of this gym that get alerts now;
--   mine: those of the person who asks, whose sign-in was used in the last 30 days.
-- Numbers only: no person and no device name. The panel without `devices` shows no line, so both orders of deploy
-- (panel first, or this file first) are safe.
--
-- Undo: run again ONLY the function owner_alert_settings of 0076_panel_web_push.sql (never the whole file).

set lock_timeout = '3s';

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

revoke all on function public.owner_alert_settings(text) from public;
grant execute on function public.owner_alert_settings(text) to anon, authenticated;

notify pgrst, 'reload schema';
