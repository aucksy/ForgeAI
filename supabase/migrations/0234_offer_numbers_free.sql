-- R-1422 (F662): the owner sets the workout offer as the gym wants. 0025 allowed 4 to 30 workouts, 7 to 60 days and
-- 1 to 7 extra days. Now: 2 to 60 workouts, 2 to 90 days, 1 to 30 extra days.
-- WHY THESE: every member app from 0.80.0 to 0.89.0 reads an offer up to 60 / 90 / 30 (apps/mobile/src/shop/offer.ts);
-- above that the member sees no offer. Below 2 the app writes "Train 1 times". Go higher only when the phones can.
-- Three column checks and ONE line of owner_save_offer change. No row changes: a running offer keeps its numbers.
-- Apply after 0025 (owner_save_offer is defined only there). Then the panel: an older panel keeps its smaller range.
set lock_timeout = '3s';

alter table public.gym_offers
  drop constraint if exists gym_offers_workouts_check,
  add constraint gym_offers_workouts_check check (workouts between 2 and 60),
  drop constraint if exists gym_offers_window_days_check,
  add constraint gym_offers_window_days_check check (window_days between 2 and 90),
  drop constraint if exists gym_offers_reward_days_check,
  add constraint gym_offers_reward_days_check check (reward_days between 1 and 30);

create or replace function public.owner_save_offer(p_key text, p_offer jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  by_name text := coalesce(st.name, 'Owner (old owner key)');
  today date := public._ist_today();
  o public.gym_offers;
  t text; w int; wd int; rd int; ju date; app_ok boolean; auto boolean;
begin
  if jsonb_typeof(p_offer) is distinct from 'object' then raise exception 'INVALID'; end if;
  if p_offer ? 'autoGive' and jsonb_typeof(p_offer->'autoGive') not in ('boolean', 'null') then raise exception 'INVALID'; end if;
  if p_offer ? 'id' and jsonb_typeof(p_offer->'id') not in ('string', 'null') then raise exception 'INVALID'; end if;
  perform 1 from public.gyms where gym_id = g for update;
  perform public._offer_tidy(g);
  auto := (p_offer->>'autoGive')::boolean;
  ju := public._iso_day(p_offer->>'joinUntil');

  if jsonb_typeof(p_offer->'id') = 'string' then
    select * into o from public.gym_offers
     where offer_id::text = p_offer->>'id' and gym_id = g for update;
    if o.offer_id is null or o.stopped_at is not null then raise exception 'GONE'; end if;
    -- Only how the days are given, and the last day to join (never earlier than today).
    auto := coalesce(auto, o.auto_give);
    if p_offer->>'joinUntil' is null then ju := o.join_until;
    elsif ju is null or ju < greatest(o.starts_on, today) or ju > o.starts_on + 90 then raise exception 'INVALID'; end if;
    update public.gym_offers set auto_give = auto, join_until = ju where offer_id = o.offer_id returning * into o;
    insert into public.offer_log(gym_id, offer_id, event, by_staff, by_name, detail)
      values (g, o.offer_id, 'changed', st.staff_id, by_name, jsonb_build_object('autoGive', auto, 'joinUntil', ju));
    return public._offer_json(o);
  end if;

  t := btrim(coalesce(p_offer->>'title', ''));
  if length(t) not between 1 and 60 then raise exception 'INVALID'; end if;
  if coalesce(p_offer->>'workouts', '') !~ '^[0-9]{1,3}$' or coalesce(p_offer->>'windowDays', '') !~ '^[0-9]{1,3}$'
     or coalesce(p_offer->>'rewardDays', '') !~ '^[0-9]{1,3}$' then raise exception 'INVALID'; end if;
  w := (p_offer->>'workouts')::int; wd := (p_offer->>'windowDays')::int; rd := (p_offer->>'rewardDays')::int;
  if w not between 2 and 60 or wd not between 2 and 90 or rd not between 1 and 30 or w > wd then raise exception 'INVALID'; end if;
  if ju is null or ju < today or ju > today + 90 then raise exception 'INVALID'; end if;
  if jsonb_typeof(p_offer->'countAppCheckins') = 'boolean' then app_ok := (p_offer->>'countAppCheckins')::boolean;
  elsif p_offer ? 'countAppCheckins' and jsonb_typeof(p_offer->'countAppCheckins') <> 'null' then raise exception 'INVALID';
  else app_ok := true; end if;
  if exists (select 1 from public.gym_offers where gym_id = g and stopped_at is null) then raise exception 'ONE_RUNNING'; end if;
  insert into public.gym_offers(gym_id, title, workouts, window_days, reward_days, starts_on, join_until,
                                count_app_checkins, auto_give, created_by, created_by_name)
    values (g, t, w, wd, rd, today, ju, app_ok, coalesce(auto, false), st.staff_id, by_name)
    returning * into o;
  insert into public.offer_log(gym_id, offer_id, event, by_staff, by_name, detail)
    values (g, o.offer_id, 'started', st.staff_id, by_name, public._offer_json(o));
  return public._offer_json(o);
end $$;

notify pgrst, 'reload schema';
