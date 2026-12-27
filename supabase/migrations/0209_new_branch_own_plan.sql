-- 0209 R-1310 (25 Dec 2026): a new branch has its own MettleUp plan.
-- NOT APPLIED LIVE. CI only until the owner says yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Additive and re-runnable: no table and no signature changes; no row changes.
-- Order: the panel first, then this file, on the same evening (the new panel has words for a server without it).
-- Test: supabase/tests/0209_new_branch_own_plan.sql (it always ends in an error and so changes nothing).
--
-- WHAT:
--   1. owner_add_branch (0031): the new branch gets the free trial of the first branch, and no MettleUp plan, billing or
--      paid-until day. When that trial is over, or ends in less than 7 days, the new branch has 7 days from now.
--   2. owner_branches (0031): an owner also gets newBranchTrialEndsAt, the last day of the free trial that a branch made
--      now would have. The sheet "Add a branch" shows it before the tap.
-- Branches that exist keep what they have.
--
-- RE-RUNNING 0031 puts back its own owner_add_branch and owner_branches (a new branch then gets the plan for free again):
-- always run this file again after 0031.
--
-- Undo: run again owner_add_branch and owner_branches of 0031, then drop function public._new_branch_trial_end(uuid).

set lock_timeout = '3s';

-- The end of the free trial of a branch that is made now. p_first: the first branch of the business.
create or replace function public._new_branch_trial_end(p_first uuid) returns timestamptz
  language sql stable security definer set search_path = public as $$
  select greatest(coalesce((select trial_ends_at from public.gyms where gym_id = p_first), now() + interval '3 months'),
                  now() + interval '7 days')
$$;
revoke all on function public._new_branch_trial_end(uuid) from public, anon, authenticated;

create or replace function public.owner_branches(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); st public.gym_staff := public._staff(p_key); gr public.gyms; grp public.gym_groups;
begin
  select * into gr from public.gyms where gym_id = g;
  select * into grp from public.gym_groups where group_id = gr.group_id;
  return jsonb_build_object(
    'groupId', grp.group_id,
    'groupName', coalesce(grp.name, gr.name),
    'canOpen', st.staff_id is not null and st.role = 'owner',
    'newBranchTrialEndsAt', case when st.staff_id is not null and st.role = 'owner'
      then public._new_branch_trial_end((public._branch_ids(g))[1]) end,
    'branches', (select jsonb_agg(public._branch_json(x, g) order by coalesce(x.branch_no, 1), x.created_at, x.gym_id)
                   from public.gyms x where x.gym_id = any(public._branch_ids(g))));
end $$;

create or replace function public.owner_add_branch(p_key text, p_name text, p_copy_plans boolean default true, p_device text default null)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  st public.gym_staff := public._branch_owner(p_key);
  me public.gyms; first public.gyms; ng public.gyms; mine public.gym_staff; grp uuid;
  nm text := left(btrim(coalesce(p_name, '')), 60);
  ids uuid[]; px text; i int; tries int := 0; ms bigint := public._now_ms(); copied int := 0; gst text;
begin
  if nm = '' then raise exception 'EMPTY'; end if;
  perform public._branch_lock(st.gym_id);
  -- After the lock: the caller may have been removed meanwhile.
  st := public._branch_owner(p_key);
  select * into me from public.gyms where gym_id = st.gym_id for update;
  if me.status = 'suspended' then raise exception 'SUSPENDED'; end if;
  grp := me.group_id;
  if grp is null then
    insert into public.gym_groups(name) values (left(btrim(me.name), 60)) returning group_id into grp;
    update public.gyms set group_id = grp, branch_no = 1 where gym_id = me.gym_id;
  end if;
  -- The business's own lock too (the first one may have been the gym's, before it had a group).
  perform pg_advisory_xact_lock(hashtextextended('branches:' || grp::text, 0));
  ids := public._branch_ids(me.gym_id);
  if array_length(ids, 1) >= 10 then raise exception 'TOO_MANY'; end if;
  if exists (select 1 from public.gyms where gym_id = any(ids) and lower(btrim(name)) = lower(nm)) then
    raise exception 'NAME_TAKEN';
  end if;
  -- One business, one free trial: the first branch's HQ status and trial dates. Never its MettleUp plan.
  select * into first from public.gyms where gym_id = ids[1];
  -- The highest number + 1, never a free number in between: a new branch never stands before an older one.
  select greatest(coalesce(max(branch_no), 1), 1) + 1 into i from public.gyms where group_id = grp;
  loop
    px := 'B' || i;
    exit when not exists (select 1 from public.gyms where group_id = grp and receipt_prefix = px);
    i := i + 1;
  end loop;
  loop
    begin
      insert into public.gyms(name, join_code, group_id, receipt_prefix, branch_no,
                              brand_accent, brand_bg, brand_logo_url, brand_heading,
                              status, trial_starts_at, trial_ends_at)
        values (nm, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)), grp, px, i,
                me.brand_accent, me.brand_bg, me.brand_logo_url, coalesce(me.brand_heading, 'normal'),
                coalesce(first.status, 'trial'), coalesce(first.trial_starts_at, now()),
                public._new_branch_trial_end(ids[1]))
        returning * into ng;
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries >= 5 then raise; end if;
    end;
  end loop;
  -- Every owner of the business is an owner here too (one row per mobile).
  insert into public.gym_staff(gym_id, name, phone, role)
    select distinct on (s.phone) ng.gym_id, s.name, s.phone, 'owner'
      from public.gym_staff s
     where s.gym_id = any(ids) and s.role = 'owner' and s.removed_at is null
     order by s.phone, s.created_at;
  -- The branch's own details: its receipt prefix (the trigger adds it) and, as a starting value the
  -- owner can change in Settings, the first branch's GST number.
  select nullif(btrim(data->>'gstin'), '') into gst from public.crm_records
   where gym_id = ids[1] and kind = 'gym' and id = 'gym' and not deleted;
  insert into public.crm_records(gym_id, kind, id, data, version)
    values (ng.gym_id, 'gym', 'gym', jsonb_build_object('name', nm, 'phone', null, 'address', null, 'gstin', gst), 1);
  -- The plans of the branch this was pressed in (live ones; never an import mark).
  if coalesce(p_copy_plans, true) then
    insert into public.crm_records(gym_id, kind, id, data, version)
      select ng.gym_id, 'plan', n.nid,
             (r.data - 'importId') || jsonb_build_object('id', n.nid, 'gymId', ng.gym_id::text, 'createdAt', ms, 'updatedAt', ms),
             1
        from public.crm_records r
        cross join lateral (select gen_random_uuid()::text as nid) n
       where r.gym_id = me.gym_id and r.kind = 'plan' and not r.deleted
         and coalesce(r.data->>'active', 'true') <> 'false';
    get diagnostics copied = row_count;
  end if;
  update public.gyms set crm_version = 1 where gym_id = ng.gym_id;
  select * into mine from public.gym_staff where gym_id = ng.gym_id and phone = st.phone and removed_at is null;
  return public._signed_in_json(mine, public._new_session(mine.staff_id, p_device))
         || jsonb_build_object('receiptPrefix', px, 'plansCopied', copied, 'groupId', grp);
end $$;

revoke all on function public.owner_branches(text)                        from public;
revoke all on function public.owner_add_branch(text, text, boolean, text) from public;
grant execute on function public.owner_branches(text)                        to anon, authenticated;
grant execute on function public.owner_add_branch(text, text, boolean, text) to anon, authenticated;

notify pgrst, 'reload schema';
