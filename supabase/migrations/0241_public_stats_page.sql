-- APPLIED LIVE 1 Jan 2027, about 15:10 IST, on the owner's yes.
--
-- 0241 R-1435 (F689): the numbers of ONE public stats page, mettleup.fit/@aucksy. Plan: openspec/changes/owner-stats-page.
-- WHAT:
--   public.public_stats_pages       at most one row: whose page it is, and the finished summary that is kept 6 hours. For the
--                                   server only. It goes with the login. No row = no page: the off switch.
--   public.public_stats_page()      anyone may call it. It has NO input, so nobody can ask for another account. It answers
--                                   {"state":"off"} | {"state":"busy"} | {"state":"ok", finished numbers}.
--   public._public_stats_make(uuid), public._public_stats_json(text)   its helpers, for the server only.
-- NEVER in the answer: email, phone, gym, body weight, photos, notes, a typed title or exercise name, a clock time, the id.
-- This file adds no page row and holds no account id (this repository is public): the live step adds the row.
-- It changes no table and no function that is there today. It can run again.
-- Test: supabase/tests/0241_public_stats_page.sql. The library list: apps/mobile/test/cloud/publicStatsCatalog.test.ts.
-- Undo: drop function public.public_stats_page();
--       drop function public._public_stats_make(uuid);
--       drop function public._public_stats_json(text);
--       drop table public.public_stats_pages;
--       delete from public.keep_rules where table_name = 'public_stats_pages';
set lock_timeout = '3s';

create table if not exists public.public_stats_pages (
  only_one  boolean primary key default true check (only_one),
  member_id uuid not null references auth.users(id) on delete cascade,
  made_at   timestamptz,
  data      jsonb
);
alter table public.public_stats_pages enable row level security;
revoke all on public.public_stats_pages from public, anon, authenticated;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('public_stats_pages', 'account', null, null, null, null)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- A saved text as jsonb; null when it is broken (the app skips such a record too, pack.ts).
create or replace function public._public_stats_json(p_text text) returns jsonb
  language plpgsql immutable set search_path = public as $$
begin
  return p_text::jsonb;
exception when others then
  return null;
end $$;

-- The count. Kilos = the app's barSetKg (tracker/engine/volume.ts): no warm-up set, never body weight, never below 0.
create or replace function public._public_stats_make(p_member uuid) returns jsonb
  language sql stable set search_path = public as $$
with lib(key, log_type, load_mode) as (values
    -- LIBRARY LIST: every library exercise that is not ('weight_reps', 'one')
    ('ab_wheel_rollout','reps','one'), ('air_bike','time_distance','one'), ('air_squat','reps','one'),
    ('alternating_dumbbell_curl','weight_reps','both'), ('alternating_hammer_curl','weight_reps','both'), ('archer_push_up','reps','one'),
    ('arnold_press','weight_reps','both'), ('assisted_chin_up','assisted','one'), ('assisted_dip','assisted','one'),
    ('assisted_pull_up','assisted','one'), ('back_extension','reps','one'), ('band_assisted_pull_up','assisted','one'),
    ('banded_lateral_walk','reps','one'), ('barbell_bulgarian_split_squat','weight_reps','side'), ('barbell_lunge','weight_reps','side'),
    ('barbell_reverse_lunge','weight_reps','side'), ('barbell_rollout','reps','one'), ('barbell_step_up','weight_reps','side'),
    ('battle_ropes','time','one'), ('behind_the_back_cable_curl','weight_reps','side'), ('bench_dip','reps','one'),
    ('bent_over_cable_rear_delt_raise','weight_reps','side'), ('bicycle_crunch','reps','one'), ('bird_dog','reps','one'),
    ('bodyweight_calf_raise','reps','one'), ('bodyweight_lunge','reps','one'), ('bodyweight_triceps_extension','reps','one'),
    ('box_jump','reps','one'), ('bulgarian_split_squat','weight_reps','both_side'), ('burpee','reps','one'),
    ('cable_concentration_curl','weight_reps','side'), ('cable_glute_kickback','weight_reps','side'), ('cable_hip_abduction','weight_reps','side'),
    ('cable_hip_adduction','weight_reps','side'), ('cable_triceps_kickback','weight_reps','side'), ('cable_woodchop','weight_reps','side'),
    ('captains_chair_knee_raise','reps','one'), ('captains_chair_leg_raise','reps','one'), ('chest_dip','reps','one'),
    ('chest_supported_dumbbell_row','weight_reps','both'), ('chest_supported_reverse_fly','weight_reps','both'), ('chin_up','reps','one'),
    ('clamshell','reps','one'), ('clap_push_up','reps','one'), ('close_grip_push_up','reps','one'), ('concentration_curl','weight_reps','side'),
    ('copenhagen_plank','time','one'), ('cross_body_cable_extension','weight_reps','side'), ('cross_body_crunch','reps','one'),
    ('cross_body_hammer_curl','weight_reps','both'), ('crunch','reps','one'), ('curtsy_lunge','weight_reps','both_side'), ('dead_bug','reps','one'),
    ('dead_hang','time','one'), ('decline_crunch','reps','one'), ('decline_dumbbell_fly','weight_reps','both'),
    ('decline_dumbbell_press','weight_reps','both'), ('decline_dumbbell_skull_crusher','weight_reps','both'), ('decline_leg_raise','reps','one'),
    ('decline_oblique_crunch','reps','one'), ('decline_push_up','reps','one'), ('decline_sit_up','reps','one'), ('deficit_push_up','reps','one'),
    ('diamond_push_up','reps','one'), ('donkey_kick','reps','one'), ('dumbbell_bench_press','weight_reps','both'),
    ('dumbbell_bent_over_row','weight_reps','both'), ('dumbbell_calf_raise','weight_reps','both'), ('dumbbell_curl','weight_reps','both'),
    ('dumbbell_deadlift','weight_reps','both'), ('dumbbell_floor_press','weight_reps','both'), ('dumbbell_fly','weight_reps','both'),
    ('dumbbell_front_raise','weight_reps','both'), ('dumbbell_lunge','weight_reps','both_side'), ('dumbbell_preacher_curl','weight_reps','both'),
    ('dumbbell_reverse_curl','weight_reps','both'), ('dumbbell_reverse_lunge','weight_reps','both_side'),
    ('dumbbell_romanian_deadlift','weight_reps','both'), ('dumbbell_shoulder_press','weight_reps','both'), ('dumbbell_shrug','weight_reps','both'),
    ('dumbbell_side_bend','weight_reps','side'), ('dumbbell_skull_crusher','weight_reps','both'), ('dumbbell_spider_curl','weight_reps','both'),
    ('dumbbell_split_squat','weight_reps','both_side'), ('dumbbell_squat','weight_reps','both'), ('dumbbell_squeeze_press','weight_reps','both'),
    ('dumbbell_step_up','weight_reps','both_side'), ('dumbbell_triceps_kickback','weight_reps','side'), ('dumbbell_upright_row','weight_reps','both'),
    ('dumbbell_wrist_curl','weight_reps','both'), ('elliptical','time_distance','one'), ('farmers_walk','time_distance','both'),
    ('fire_hydrant','reps','one'), ('flutter_kicks','time','one'), ('glute_bridge','reps','one'), ('glute_kickback_machine','weight_reps','side'),
    ('hammer_curl','weight_reps','both'), ('hand_gripper','weight_reps','side'), ('handstand_push_up','reps','one'),
    ('hanging_knee_raise','reps','one'), ('hanging_leg_raise','reps','one'), ('heel_touch','reps','one'), ('high_knees','time','one'),
    ('hiking','time_distance','one'), ('hindu_push_up','reps','one'), ('hollow_hold','time','one'),
    ('incline_bench_preacher_curl','weight_reps','side'), ('incline_dumbbell_curl','weight_reps','both'),
    ('incline_dumbbell_fly','weight_reps','both'), ('incline_dumbbell_press','weight_reps','both'),
    ('incline_dumbbell_skull_crusher','weight_reps','both'), ('incline_hammer_curl','weight_reps','both'),
    ('incline_neutral_grip_dumbbell_press','weight_reps','both'), ('incline_push_up','reps','one'), ('incline_treadmill_walk','time_distance','one'),
    ('incline_y_raise','weight_reps','both'), ('inverted_row','reps','one'), ('jump_rope','time','one'), ('jump_squat','reps','one'),
    ('jumping_jack','time','one'), ('jumping_lunge','reps','one'), ('kettlebell_clean_and_press','weight_reps','side'), ('knee_plank','time','one'),
    ('knee_push_up','reps','one'), ('l_sit','time','one'), ('landmine_press','weight_reps','side'), ('lateral_lunge','reps','one'),
    ('lateral_raise','weight_reps','both'), ('lying_leg_raise','reps','one'), ('meadows_row','weight_reps','side'), ('mountain_climber','time','one'),
    ('muscle_up','reps','one'), ('negative_pull_up','reps','one'), ('neutral_grip_dumbbell_press','weight_reps','both'),
    ('neutral_grip_pull_up','reps','one'), ('nordic_curl','reps','one'), ('one_arm_dumbbell_row','weight_reps','side'),
    ('outdoor_cycling','time_distance','one'), ('outdoor_run','time_distance','one'), ('pallof_press','weight_reps','side'),
    ('pike_push_up','reps','one'), ('pistol_squat','reps','one'), ('plank','time','one'), ('plank_shoulder_tap','reps','one'),
    ('plate_pinch','time','one'), ('preacher_hammer_curl','weight_reps','both'), ('pull_up','reps','one'), ('push_up','reps','one'),
    ('rear_delt_fly','weight_reps','both'), ('reverse_crunch','reps','one'), ('reverse_dumbbell_wrist_curl','weight_reps','both'),
    ('reverse_hyperextension','reps','one'), ('rkc_plank','time','one'), ('rotary_torso_machine','weight_reps','side'),
    ('rowing_machine','time_distance','one'), ('russian_twist','reps','one'), ('seated_dumbbell_calf_raise','weight_reps','side'),
    ('seated_dumbbell_curl','weight_reps','both'), ('seated_hammer_curl','weight_reps','both'), ('seated_knee_tuck','reps','one'),
    ('seated_lateral_raise','weight_reps','both'), ('seated_rear_delt_fly','weight_reps','both'), ('side_lying_leg_raise','reps','one'),
    ('side_plank','time','one'), ('single_arm_cable_curl','weight_reps','side'), ('single_arm_cable_fly','weight_reps','side'),
    ('single_arm_cable_front_raise','weight_reps','side'), ('single_arm_cable_hammer_curl','weight_reps','side'),
    ('single_arm_cable_lateral_raise','weight_reps','side'), ('single_arm_cable_preacher_curl','weight_reps','side'),
    ('single_arm_cable_pushdown','weight_reps','side'), ('single_arm_cable_reverse_fly','weight_reps','side'),
    ('single_arm_cable_row','weight_reps','side'), ('single_arm_dumbbell_bench_press','weight_reps','side'),
    ('single_arm_dumbbell_curl','weight_reps','side'), ('single_arm_dumbbell_lateral_raise','weight_reps','side'),
    ('single_arm_dumbbell_preacher_curl','weight_reps','side'), ('single_arm_dumbbell_shoulder_press','weight_reps','side'),
    ('single_arm_dumbbell_upright_row','weight_reps','side'), ('single_arm_dumbbell_wrist_curl','weight_reps','side'),
    ('single_arm_hammer_curl','weight_reps','side'), ('single_arm_high_cable_curl','weight_reps','side'),
    ('single_arm_lat_pulldown','weight_reps','side'), ('single_arm_lying_dumbbell_extension','weight_reps','side'),
    ('single_arm_overhead_cable_extension','weight_reps','side'), ('single_arm_overhead_dumbbell_extension','weight_reps','side'),
    ('single_arm_reverse_grip_pushdown','weight_reps','side'), ('single_leg_calf_raise','weight_reps','side'),
    ('single_leg_extension','weight_reps','side'), ('single_leg_glute_bridge','reps','one'), ('single_leg_hip_thrust','reps','one'),
    ('single_leg_press','weight_reps','side'), ('single_leg_romanian_deadlift','weight_reps','side'), ('sissy_squat','reps','one'),
    ('sit_up','reps','one'), ('sled_pull','distance','one'), ('sled_push','distance','one'), ('smith_machine_split_squat','weight_reps','side'),
    ('spiderman_push_up','reps','one'), ('stability_ball_back_extension','reps','one'), ('stability_ball_crunch','reps','one'),
    ('stability_ball_knee_tuck','reps','one'), ('stair_climber','time','one'), ('standing_dumbbell_shoulder_press','weight_reps','both'),
    ('standing_leg_curl','weight_reps','side'), ('stationary_bike','time_distance','one'), ('stomach_vacuum','time','one'),
    ('suitcase_carry','time_distance','side'), ('superman','reps','one'), ('swimming','time_distance','one'), ('swiss_ball_leg_curl','reps','one'),
    ('tate_press','weight_reps','both'), ('toe_touch_crunch','reps','one'), ('toes_to_bar','reps','one'), ('treadmill_run','time_distance','one'),
    ('triceps_dip','reps','one'), ('turkish_get_up','weight_reps','side'), ('two_arm_dumbbell_kickback','weight_reps','both'), ('v_up','reps','one'),
    ('walking','time_distance','one'), ('walking_lunge','weight_reps','both_side'), ('wall_sit','time','one'), ('weighted_chin_up','weighted','one'),
    ('weighted_dip','weighted','one'), ('weighted_pull_up','weighted','one'), ('weighted_push_up','weighted','one'),
    ('weighted_sissy_squat','weighted','one'), ('wide_grip_pull_up','reps','one'), ('wide_push_up','reps','one'),
    ('zottman_curl','weight_reps','both')
    -- END OF THE LIBRARY LIST
),
raw as materialized (
  select item_id, public._public_stats_json(data) as d
    from public.member_items where member_id = p_member and kind = 'w' and data is not null
),
-- What unpackWorkout (pack.ts) can read, on a real day.
shaped as materialized (
  select item_id, d->0 as groups, d->>1 as day, (d->>2)::numeric as started, d->>3 as kind,
         case jsonb_typeof(d->5) when 'number' then (d->>5)::numeric end as ended
    from raw
   where case when jsonb_typeof(d) = 'array' and jsonb_typeof(d->0) = 'array' and jsonb_typeof(d->1) = 'string'
                   and jsonb_typeof(d->2) = 'number' and jsonb_typeof(d->3) = 'string' and d->>3 <> ''
                   and d->>1 ~ '^(199[1-9]|20[0-9][0-9])-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
              then substr(d->>1, 9, 2)::int <= extract(day from make_date(substr(d->>1, 1, 4)::int, substr(d->>1, 6, 2)::int, 1)
                                                               + interval '1 month' - interval '1 day')
              else false end
),
w as materialized (
  select s.item_id, s.groups, s.day::date as day, s.started, s.kind,
         -- A length below 0 or over 1,000 hours is a wrong clock.
         case when s.ended - s.started between 0 and 3600000000 then round((s.ended - s.started) / 1000) else 0 end as seconds
    from shaped s
   where not exists (
     select 1 from jsonb_array_elements(s.groups) g
      where jsonb_typeof(g) <> 'array' or jsonb_typeof(g->0) is distinct from 'string' or jsonb_typeof(g->1) is distinct from 'array'
         or exists (select 1 from jsonb_array_elements(case jsonb_typeof(g->1) when 'array' then g->1 else '[]'::jsonb end) x
                     where jsonb_typeof(x) <> 'array' or jsonb_typeof(x->0) is distinct from 'number'))
),
-- How the account counts a library exercise (R-1330): [1, [changedAt, ref, loadMode, logType], ...]. The newest wins.
list as materialized (
  select public._public_stats_json(data) as d
    from public.member_items where member_id = p_member and kind = 'p' and item_id = 'count' and data is not null
),
mine as materialized (
  select distinct on (r->>1) r->>1 as ref, r->>2 as load_mode, r->>3 as log_type
    from list, jsonb_array_elements(case when jsonb_typeof(list.d) = 'array' and list.d->0 = '1'::jsonb then list.d else '[]'::jsonb end) r
   where jsonb_typeof(r) = 'array' and jsonb_typeof(r->0) = 'number' and r->>1 like 'c:_%'
   order by r->>1, case jsonb_typeof(r->0) when 'number' then (r->>0)::numeric end desc
),
own as materialized (
  select 'x:' || item_id as ref, d->>8 as load_mode, d->>7 as log_type
    from (select item_id, public._public_stats_json(data) as d
            from public.member_items where member_id = p_member and kind = 'x' and data is not null) o
   where jsonb_typeof(d) = 'array'
),
sets as materialized (
  select g->>0 as ref, x->>9 as load_mode,
         case jsonb_typeof(x->1) when 'number' then (x->>1)::numeric else 0 end as kg,
         case jsonb_typeof(x->2) when 'number' then (x->>2)::numeric else 0 end as reps
    from w, jsonb_array_elements(w.groups) g, jsonb_array_elements(g->1) x
   where case jsonb_typeof(x->3) when 'number' then (x->>3)::numeric else 0 end = 0
),
-- An unknown word falls to the next rule. A number of a million or more is no weight and no reps.
counted as materialized (
  select s.ref, s.kg, s.reps,
         case when s.load_mode in ('one', 'both', 'side', 'both_side') then s.load_mode
              when mine.load_mode in ('one', 'both', 'side', 'both_side') then mine.load_mode
              when own.load_mode in ('one', 'both', 'side', 'both_side') then own.load_mode
              else coalesce(lib.load_mode, 'one') end as load_mode,
         case when mine.log_type in ('weight_reps', 'reps', 'weighted', 'assisted', 'time', 'distance', 'time_distance') then mine.log_type
              when own.log_type in ('weight_reps', 'reps', 'weighted', 'assisted', 'time', 'distance', 'time_distance') then own.log_type
              else coalesce(lib.log_type, 'weight_reps') end as log_type
    from sets s
    left join mine on mine.ref = s.ref
    left join own on own.ref = s.ref
    left join lib on 'c:' || lib.key = s.ref
   where s.kg > 0 and s.kg < 1000000 and s.reps > 0 and s.reps < 1000000
),
best as (
  select distinct on (c.ref) substr(c.ref, 3) as key, round(c.kg, 2) as kg, c.reps::int as reps
    from counted c
   where c.load_mode = 'one' and c.kg < 2000 and round(c.kg, 2) > 0 and c.reps between 1 and 1000 and c.reps = trunc(c.reps)
     and c.ref in ('c:leg_press', 'c:machine_lat_pulldown', 'c:straight_bar_cable_row', 'c:sumo_deadlift', 'c:standing_calf_raise',
                   'c:barbell_bench_press')
   order by c.ref, c.kg desc, c.reps desc
),
-- Weeks in a row: the Mondays with a workout; a run without a gap has one and the same "run" day.
weeks as (
  select date_trunc('week', day::timestamp)::date as monday from w group by 1
),
runs as (
  select count(*) as n from (select monday - (7 * row_number() over (order by monday))::int as run from weeks) r group by run
)
select jsonb_build_object(
  'state', 'ok',
  'v', 1,
  'kg', (select coalesce(round(sum(kg * reps * case load_mode when 'both' then 2 when 'side' then 2 when 'both_side' then 4 else 1 end)), 0)
           from counted where log_type in ('weight_reps', 'reps', 'weighted', 'assisted')),
  'workouts', (select count(*) from w),
  'hours', (select coalesce(floor(sum(seconds) / 3600), 0) from w),
  'weeks', (select coalesce(max(n), 0) from runs),
  'since', (select to_char(min(day), 'YYYY-MM') from w),
  'years', (select coalesce(jsonb_agg(jsonb_build_array(y, n) order by y), '[]'::jsonb)
              from (select extract(year from day)::int as y, count(*) as n from w group by 1) t),
  'best', (select coalesce(jsonb_agg(jsonb_build_array(key, trim_scale(kg), reps) order by kg desc, reps desc, key), '[]'::jsonb) from best),
  'recent', (select coalesce(jsonb_agg(jsonb_build_array(to_char(day, 'YYYY-MM-DD'),
                      case when kind in ('push', 'pull', 'legs', 'upper', 'lower', 'full') then kind else 'other' end)
                      order by day desc, started desc, item_id), '[]'::jsonb)
               from (select * from w order by day desc, started desc, item_id limit 5) t),
  'updated', to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'))
$$;

create or replace function public.public_stats_page() returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare
  p public.public_stats_pages%rowtype;
  r jsonb;
begin
  select * into p from public.public_stats_pages where only_one;
  if not found then return '{"state":"off"}'::jsonb; end if;
  -- First of all: does the account still have a workout? (A delete that keeps the login, and "Start fresh", take them away.)
  if exists (select 1 from public.member_items where member_id = p.member_id and kind = 'w' and data is not null) then
    if p.data is not null and p.made_at > now() - interval '6 hours' then return p.data; end if;
    -- One caller counts. Who does not get the row gives the kept answer, or says busy.
    select * into p from public.public_stats_pages
     where only_one and (data is null or made_at is null or made_at <= now() - interval '6 hours') for update skip locked;
    if not found then
      select * into p from public.public_stats_pages where only_one;
      if not found then return '{"state":"off"}'::jsonb; end if;
      return coalesce(p.data, '{"state":"busy"}'::jsonb);
    end if;
    r := public._public_stats_make(p.member_id);
    if (r->>'workouts')::int > 0 then
      update public.public_stats_pages set data = r, made_at = now() where only_one;
      return r;
    end if;
  end if;
  -- No workout: no number of the account stays here.
  perform 1 from public.public_stats_pages where only_one and (data is not null or made_at is not null) for update skip locked;
  if found then update public.public_stats_pages set data = null, made_at = null where only_one; end if;
  return '{"state":"off"}'::jsonb;
end $$;

revoke all on function public._public_stats_json(text) from public, anon, authenticated;
revoke all on function public._public_stats_make(uuid) from public, anon, authenticated;
revoke all on function public.public_stats_page() from public;
grant execute on function public.public_stats_page() to anon, authenticated;
