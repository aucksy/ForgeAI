-- 0204 R-1259 (25 Dec 2026): the alert for a number typed at the check-in poster names both people when the names differ.
-- Plan: openspec/changes/numbers-to-confirm-names.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0023, 0048 and 0075.
-- Test: supabase/tests/0204_poster_alert_names.sql (red before this file, green after it).
--
-- WHAT: public._alert_phone_link() (0075) writes the line of the bell and of the phone alert.
--   "Sonu typed Rahul's number at the check-in poster. Confirm it on Today."   when the first name in the app is not the
--      first name of the member who has the number;
--   "Rahul typed their number at the check-in poster. Confirm it on Today."    in every other case, as before: the same
--      first name, no name in the app, no name on the list, a name in Hindi letters beside one in English letters (they
--      cannot be compared), or another member with this number and that first name (a family).
--   The rule is the one of the card on Today (apps/dashboard/src/crm/logic/phoneLinks.ts, linkOtherName).
--   Who gets the alert, when, and the page that it opens do not change. Alerts that are there already keep their line.
--
-- Undo: run "create or replace function public._alert_phone_link()" of 0075 again, and
--   drop function public._poster_other_name(uuid, text, uuid, text).

set lock_timeout = '3s';

-- The app user's first name when it is not the first name of a member with this number, else null.
create or replace function public._poster_other_name(p_gym uuid, p_roster text, p_app uuid, p_phone text) returns text
  language plpgsql stable security definer set search_path = public as $$
declare
  app_name text := (select m.name from public.gym_members m where m.member_id = p_app);
  app_key  text := public._first_name_key(app_name);
  latin    boolean := app_key ~ '^[a-z]+$';
  n text; k text;
begin
  if app_key is null then return null; end if;
  if not exists (select 1 from public.crm_records r where r.gym_id = p_gym and r.kind = 'member' and r.id = p_roster
                    and not r.deleted and nullif(btrim(r.data->>'fullName'), '') is not null) then return null; end if;
  for n in select r.data->>'fullName' from public.crm_records r
            where r.gym_id = p_gym and r.kind = 'member' and not r.deleted
              and (r.id = p_roster or (r.data->>'phone' = p_phone and coalesce(r.data->>'archived', 'false') <> 'true')) loop
    k := public._first_name_key(n);
    if k is null or k = app_key or (k ~ '^[a-z]+$') <> latin then return null; end if;
  end loop;
  return public._alert_first_name(app_name);
end $$;
revoke all on function public._poster_other_name(uuid, text, uuid, text) from public, anon, authenticated;

-- A number typed at the check-in poster, waiting for the desk (0048). Instant: the member is at the door.
create or replace function public._alert_phone_link() returns trigger
  language plpgsql security definer set search_path = public as $$
declare who text; other text;
begin
  if new.status <> 'pending' then return new; end if;
  who := public._alert_member_name(new.gym_id, new.roster_id, new.app_member);
  other := public._poster_other_name(new.gym_id, new.roster_id, new.app_member, new.phone);
  perform public._alert(new.gym_id, 'phone_link', new.link_id::text, 'phone_link:' || new.link_id, 'all', true,
    case when other is null then format('%s typed their number at the check-in poster. Confirm it on Today.', who)
         else format('%s typed %s''s number at the check-in poster. Confirm it on Today.', other, who) end,
    '/');
  return new;
exception when others then
  perform public._fault('_alert_phone_link', sqlstate);
  raise warning 'alert for check-in number % not made: %', new.link_id, sqlerrm;
  return new;
end $$;
revoke all on function public._alert_phone_link() from public, anon, authenticated;
