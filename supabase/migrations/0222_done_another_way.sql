-- 0222 (27 Dec 2026, R-1369, done-another-way). NOT APPLIED until the owner's yes. SQL Editor -> paste this file -> Run.
-- Safe to run twice. Needs 0025, 0048, 0053 and 0167. Test: supabase/tests/0222_done_another_way.sql.
--
-- Things that wait for the desk close when the desk did them another way (audit D-10):
--   A. staff_reward_by_hand: a workout offer's reward that the desk gave by hand ("Freeze / extra days") is marked as given. No
--      day is added. The member's app then says "given" with the plan's last day. p_undo (owner only) takes only such a mark
--      back; after that only the owner gives the reward, as after each take-back (0025).
--   B. owner_challenge_prize_by_hand: the same mark for a gym challenge winner who stands as "give by hand". Owner only.
--   C. The alert of a member's question that nobody answered in 14 days closes when "Member questions" is opened: that page no
--      longer shows the question.
--   D. An alert that was done with "Call later" opens again only when a person at the gym moves the day. A new join request or
--      a new web page message writes its own alert, so the old one stays closed.
--   E. _offer_give: an offer that gives by itself waits for a tap when somebody gave the member days by hand since they joined it
--      (BY_HAND, quiet like BY_LOCATION of 0208), so the days are not given two times.
-- C, D and E are swaps on the live text. No row of a member is deleted, no plan changes, no money moves.
--
-- UNDO: drop function if exists public.staff_reward_by_hand(text, uuid, text, int, boolean);
--       drop function if exists public.owner_challenge_prize_by_hand(text, uuid, uuid, boolean);
--       then run the block owner_questions of 0053, _alert_done_enquiry of 0167 and _offer_give of 0208 (0025 when 0208 is not
--       live) again. Marks that were made stay.

begin;
set lock_timeout = '3s';

-- ------------------------------------------------------------------ A. the reward of a workout offer
-- Raises BAD_KEY, GONE, NOT_EARNED, NO_PLAN, TAKEN_BACK (the desk, after the owner took it back), OWNER_ONLY and NOT_BY_HAND (undo).
create or replace function public.staff_reward_by_hand(p_key text, p_offer uuid, p_roster text, p_days int, p_undo boolean default false)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key);
  is_owner boolean := st.staff_id is null or st.role = 'owner';
  by_name text := coalesce(st.name, 'Owner (old owner key)');
  om public.offer_members; ms public.crm_records; ends date;
begin
  -- The gym's row first, then the line: the order of _offer_give.
  perform 1 from public.gyms where gym_id = g for update;
  select * into om from public.offer_members where offer_id = p_offer and roster_id = p_roster and gym_id = g for update;
  if om.offer_id is null then raise exception 'GONE'; end if;

  if coalesce(p_undo, false) then
    if not is_owner then raise exception 'OWNER_ONLY'; end if;
    if om.given_at is null or om.given_membership_id is not null then raise exception 'NOT_BY_HAND'; end if;
    update public.offer_members
       set given_at = null, given_by = null, given_by_name = null, given_auto = null, given_days = null, new_end = null,
           undone_at = now(), undone_by_name = by_name
     where offer_id = p_offer and roster_id = p_roster;
    insert into public.offer_log(gym_id, offer_id, roster_id, event, by_staff, by_name, detail)
      values (g, p_offer, p_roster, 'taken back', st.staff_id, by_name, '{"byHand": true}');
    return jsonb_build_object('ok', true, 'byHand', false);
  end if;

  if om.given_at is not null then return jsonb_build_object('ok', true, 'byHand', om.given_membership_id is null, 'alreadyGiven', true); end if;
  if om.earned_at is null then raise exception 'NOT_EARNED'; end if;
  if om.undone_at is not null and not is_owner then raise exception 'TAKEN_BACK'; end if;
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'INVALID'; end if;
  -- Also a plan that ended already: the days were on it. The app needs a day to say "given".
  ms := public._offer_plan(g, p_roster, date '2000-01-01', false);
  if ms.id is null then raise exception 'NO_PLAN'; end if;
  ends := public._iso_day(ms.data->>'endsOn');
  update public.offer_members
     set given_at = now(), given_by = st.staff_id, given_by_name = by_name, given_auto = false, given_membership_id = null,
         given_days = p_days, old_end = null, new_end = ends, undone_at = null, undone_by_name = null
   where offer_id = p_offer and roster_id = p_roster;
  insert into public.offer_log(gym_id, offer_id, roster_id, event, by_staff, by_name, detail)
    values (g, p_offer, p_roster, 'given', st.staff_id, by_name, jsonb_build_object('days', p_days, 'byHand', true));
  return jsonb_build_object('ok', true, 'byHand', true, 'newEnd', to_char(ends, 'YYYY-MM-DD'));
end $$;
revoke all on function public.staff_reward_by_hand(text, uuid, text, int, boolean) from public, anon, authenticated;
grant execute on function public.staff_reward_by_hand(text, uuid, text, int, boolean) to anon, authenticated;

-- ------------------------------------------------------------------ B. the prize of a gym challenge
-- The reason ("no plan", "not matched") stays on the line: it tells a mark by hand from days that the server added.
-- Raises BAD_KEY, NOT_OWNER, GONE. A line in another state answers its state and does not change.
create or replace function public.owner_challenge_prize_by_hand(p_key text, p_challenge uuid, p_member uuid, p_undo boolean default false)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key); c public.gym_challenges; h public.gym_challenge_hits;
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'NOT_OWNER'; end if;
  select * into c from public.gym_challenges where id = p_challenge and gym_id = g;
  if c.id is null then raise exception 'GONE'; end if;
  perform 1 from public.gyms where gym_id = g for update;
  select * into h from public.gym_challenge_hits where challenge_id = c.id and member_id = p_member for update;
  if h.challenge_id is null then raise exception 'GONE'; end if;
  if coalesce(p_undo, false) then
    if h.reward_state = 'added' and h.given_membership_id is null and h.reward_reason in ('no_plan', 'no_match', 'left') then
      update public.gym_challenge_hits set reward_state = 'by_hand', given_at = null where challenge_id = c.id and member_id = p_member returning * into h;
    end if;
  elsif h.reward_state = 'by_hand' then
    update public.gym_challenge_hits set reward_state = 'added', given_at = now() where challenge_id = c.id and member_id = p_member returning * into h;
  end if;
  return jsonb_build_object('state', h.reward_state, 'reason', h.reward_reason,
    'days', coalesce(h.reward_days, c.prize_days), 'newEnd', to_char(h.new_end, 'YYYY-MM-DD'));
end $$;
revoke all on function public.owner_challenge_prize_by_hand(text, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.owner_challenge_prize_by_hand(text, uuid, uuid, boolean) to anon, authenticated;

-- ------------------------------------------------------------------ C, D and E. three swaps on the live text
do $$
declare
  d text; n int; i int;
  v_fn text[] := array['public.owner_questions(text)', 'public._alert_done_enquiry()', 'public._offer_give(uuid, text, uuid, text, boolean, boolean)'];
  v_from text[] := array[
    'delete from public.trainer_questions where gym_id = g and asked_at < now() - interval ''180 days'';',
    'elsif was_later and not later then',
    'ms := public._offer_plan(o.gym_id, p_roster, today, false);'];
  v_to text[] := array[
    'delete from public.trainer_questions where gym_id = g and asked_at < now() - interval ''180 days'';'
      || E'\n  -- 0222: this page shows no question older than 14 days as open, so its alert does not wait either.'
      || E'\n  perform public._alert_handle(g, array[''trainer_question''], q.question_id::text, null, ''gone'')'
      || E'\n     from public.trainer_questions q where q.gym_id = g and q.answer is null and q.withdrawn_at is null and q.asked_at <= now() - interval ''14 days'''
      || E'\n      and exists (select 1 from public.gym_alerts a where a.gym_id = g and a.ref_id = q.question_id::text and a.kind = ''trainer_question'' and a.handled_at is null);',
    'elsif was_later and not later'
      || E'\n        -- 0222: only when a person moved the day. A new request or message comes with its own alert.'
      || E'\n        and new.data->''selfJoin'' is not distinct from old.data->''selfJoin'''
      || E'\n        and new.data->''pageChat'' is not distinct from old.data->''pageChat'' then',
    '-- 0222: somebody gave days by hand since they joined: the desk looks and taps. The same days as logic/workoutOffer.ts handDaysFor.'
      || E'\n  if p_auto and exists (select 1 from public.crm_records r, regexp_split_to_table(coalesce(r.data->>''notes'', ''''), E''\\n'') l'
      || E'\n      where r.gym_id = o.gym_id and r.kind = ''membership'' and not r.deleted and r.data->>''memberId'' = p_roster'
      || E'\n        and coalesce(r.data->>''cancelled'', ''false'') <> ''true'' and r.data->>''extraDaysAt'' ~ ''^[0-9]{10,15}$'''
      || E'\n        and (r.data->>''extraDaysAt'')::numeric / 1000 >= extract(epoch from (om.joined_on::timestamp at time zone ''Asia/Kolkata''))'
      || E'\n        and l ~ (''^\\+'' || coalesce(r.data->>''extraDays'', ''[0-9]+'') || '' days \\('')'
      || E'\n        and l !~ ''^\\+[0-9]+ days \\((Freeze( - (medical|travel))?\\): |Reward - (Workout offer|Gym challenge|Bring a friend))'' and l !~ ''app #'') then'
      || E'\n    raise exception ''BY_HAND'';'
      || E'\n  end if;'
      || E'\n  ms := public._offer_plan(o.gym_id, p_roster, today, false);'];
begin
  for i in 1..3 loop
    select pg_get_functiondef(v_fn[i]::regprocedure) into strict d;
    if position('0222:' in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, v_from[i], ''))) / length(v_from[i]);
    if n <> 1 then raise exception '0222: part % expected 1 hit, found %', i, n; end if;
    execute replace(d, v_from[i], v_to[i]);
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
