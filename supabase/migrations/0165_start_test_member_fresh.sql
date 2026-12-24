-- 0165 F395 "Start as a new member" (owner, 16 Dec 2026: "I will need Start as a new member feature in Crispy Curves
-- admin panel which resets the member and removes the member from gym database ... along side 'Remove this test member'
-- button"). APPLIED LIVE 17 Dec 2026 (owner yes in the change's Gate; docs/release/live-db.json). Re-runnable. Apply after 0125, 0134 and 0151 (all live).
-- Test: supabase/tests/0165_start_test_member_fresh.sql. Design: openspec/changes/start-as-new-member/design.md.
-- Undo: drop function public.owner_start_test_member_fresh(text, text, uuid, text); drop function public._test_account_reset(uuid);
--
-- WHAT: on the owner's TEST gym only: owner_remove_test_member (0134, unchanged) PLUS each MettleUp app account of that
-- person goes the way "Delete my account" goes (0125: the saved copy is kept 7 days for support), so the same Google
-- account or number signs in again as a brand-new member. Accounts are found BEFORE the removal deletes the links:
-- the sign-in link of each of their app rows here (0151), and the NEWEST phone sign-in account of each number this gym
-- holds as PROVEN for them (an older one can belong to a past owner of the number). Never a number only typed on the
-- list. KEPT, never touched, first match: STAFF (owner or trainer profile, or a proven number that is a live staff
-- number anywhere), PLUS (a Plus purchase), REAL_GYM (a link, profile gym or checked number at a gym that is neither a
-- test gym nor a demo gym), OTHER_MEMBER (linked to another gym member), OLDER (made more than 1 day before the
-- person first joined this gym: a personal or older account). A repeat call within 30 minutes of a finished reset of
-- the same target returns the stored answer (the panel gives up after 15 seconds; the server may have finished).

set lock_timeout = '3s';

create or replace function public._test_account_reset(p_uid uuid) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare
  -- Build (CI 49992301087, test c19): 0124's Plus clean-up fires at trigger depth 1 for the auth.users cascade too
  -- (foreign-key cascades fire their AFTER triggers when the outer statement ends). With an empty account it would
  -- take the signed-in caller's own Plus rows. Nobody is signed in while the test account goes; then it is put back.
  c_sub text := coalesce(current_setting('request.jwt.claim.sub', true), '');
  c_all text := coalesce(current_setting('request.jwt.claims', true), '');
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  perform public.member_copy_trash_purge(now());
  insert into public.member_copy_trash (member_id, who, kind, item_id, v, data, edited_at, trashed_at)
  select m.member_id, (select public._copy_trash_who(au.email) from auth.users au where au.id = p_uid),
         m.kind, m.item_id, m.v, m.data, m.edited_at, now()
    from public.member_items m
   where m.member_id = p_uid and m.data is not null
  on conflict do nothing;
  perform set_config('mettleup.copy_trash_keep', '1', true);
  -- Only when there are rows: an empty delete would let 0124's Plus clean-up take a signed-in caller's own Plus rows.
  if exists (select 1 from public.member_items where member_id = p_uid) then
    delete from public.member_items where member_id = p_uid;
  end if;
  delete from public.member_summary where member_id = p_uid;
  delete from public.phone_gym_checks where user_id = p_uid;
  delete from public.profiles where id = p_uid;
  delete from auth.users where id = p_uid;
  perform set_config('mettleup.copy_trash_keep', '', true);
  perform set_config('request.jwt.claim.sub', c_sub, true);
  perform set_config('request.jwt.claims', c_all, true);
end $$;
revoke all on function public._test_account_reset(uuid) from public, anon, authenticated;

create or replace function public.owner_start_test_member_fresh(p_key text, p_member text default null,
                                                                p_app_member uuid default null, p_enquiry text default null)
  returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  gr public.gyms;
  l public.crm_records;
  a0 public.gym_members;
  e0 public.crm_records;
  target text := coalesce(p_member, p_app_member::text, p_enquiry);
  apps uuid[];
  nums text[];
  uids uuid[];
  t0 timestamptz;
  psecret text;
  r jsonb;
  done jsonb;
  u uuid;
  why text;
  n_reset int := 0;
  kept text[] := '{}';
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'OWNER_ONLY'; end if;
  if num_nonnulls(p_member, p_app_member, p_enquiry) <> 1 then raise exception 'INVALID'; end if;
  select * into gr from public.gyms where gym_id = g;
  if gr.status = 'suspended' then raise exception 'SUSPENDED'; end if;
  if not coalesce(gr.owner_test_gym, false) then raise exception 'NOT_TEST_GYM'; end if;
  -- Second lock (owner, 17 Dec 2026: "ensure this is only crispy curves"): only the Crispy Curves gym, whatever flag
  -- any other gym ever gets.
  if g is distinct from '7990a942-57f3-4154-bbaf-935bab0aa342'::uuid then raise exception 'NOT_TEST_GYM'; end if;

  -- Who: as 0134 (an app member or enquiry that points at a list person means that whole list person).
  if p_member is not null then
    select * into l from public.crm_records where gym_id = g and kind = 'member' and id = p_member and not deleted;
  elsif p_app_member is not null then
    select * into a0 from public.gym_members where gym_id = g and member_id = p_app_member;
    if a0.roster_id is not null then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = a0.roster_id and not deleted;
    end if;
  else
    select * into e0 from public.crm_records where gym_id = g and kind = 'enquiry' and id = p_enquiry and not deleted;
    if coalesce(e0.data->>'memberId', '') <> '' then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = e0.data->>'memberId' and not deleted;
    end if;
  end if;

  -- Their app rows: 0134's rule, copied (only the one named and those remembered for the list person; never by number).
  select coalesce(array_agg(m.member_id), '{}') into apps
    from public.gym_members m
   where m.gym_id = g
     and (m.member_id = a0.member_id
          or (l.id is not null and (m.roster_id = l.id
                                    or m.member_id::text = l.data->>'appUserId'
                                    or exists (select 1 from public.gym_phone_links pl
                                                where pl.gym_id = g and pl.app_member = m.member_id and pl.roster_id = l.id))));

  -- When the person first joined this gym (the OLDER rule).
  select min(m.joined_at) into t0 from public.gym_members m where m.gym_id = g and m.member_id = any(apps);

  select coalesce(array_agg(distinct public._norm_phone(m.checkin_phone))
                    filter (where public._norm_phone(m.checkin_phone) is not null), '{}')
    into nums
    from public.gym_members m
   where m.gym_id = g and m.member_id = any(apps) and m.phone_checked_at is not null;

  -- 1. The accounts, found before the removal deletes the links: each app row's sign-in link ...
  select coalesce(array_agg(distinct s.user_id), '{}') into uids
    from public.gym_member_signins s where s.member_id = any(apps);
  -- ... and the NEWEST phone sign-in account of each proven number (never an older one).
  select s.secret into psecret from public.phone_code_settings s where s.id;
  if psecret is not null and cardinality(nums) > 0 then
    uids := uids || coalesce((
      select array_agg(z.id) from (
        select distinct on (c.code) au.id
          from unnest(nums) as x(num)
          cross join lateral (select substr(encode(hmac('account:' || x.num, psecret, 'sha256'), 'hex'), 1, 40) as code) c
          join auth.users au
            on au.raw_app_meta_data->>'via' = 'phone'
           and (au.email = 'm-' || c.code || '@phone.mettleup.fit'
                or au.email ~ ('^m-' || c.code || '-[0-9]+@phone\.mettleup\.fit$'))
         order by c.code, au.created_at desc) z), '{}');
  end if;
  select coalesce(array_agg(distinct x), '{}') into uids from unnest(uids) as x;

  -- 2. The gym side: exactly "Remove test member". A repeat tap after a finished reset gets the stored answer.
  begin
    r := public.owner_remove_test_member(p_key, p_member, p_app_member, p_enquiry);
  exception when raise_exception then
    if sqlerrm <> 'NOT_FOUND' then raise; end if;
    select a.detail->'answer' into done
      from public.hq_audit a
     where a.action = 'start_test_member_fresh' and a.gym_id = g and a.detail->>'target' = target
       and a.at > now() - interval '30 minutes'
     order by a.at desc
     limit 1;
    if done is null then raise; end if;
    return done || jsonb_build_object('again', true);
  end;

  -- 3. Each account: kept (first reason that matches), or reset like "Delete my account".
  foreach u in array uids loop
    why := case
      when exists (select 1 from public.profiles p where p.id = u and p.role in ('owner', 'trainer'))
        or exists (select 1 from public.gym_staff s where s.removed_at is null and s.phone = any(nums)) then 'STAFF'
      when exists (select 1 from public.plus_purchases pp where pp.user_id = u) then 'PLUS'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.profiles p join public.gyms x on x.gym_id = p.gym_id
                    where p.id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.gym_members m join public.gyms x on x.gym_id = m.gym_id
                    where not x.owner_test_gym and not x.is_demo and m.phone_checked_at is not null
                      and public._norm_phone(m.checkin_phone) = any(nums)) then 'REAL_GYM'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not (s.member_id = any(apps)) and not x.is_demo) then 'OTHER_MEMBER'
      when t0 is null or (select au.created_at from auth.users au where au.id = u) < t0 - interval '1 day' then 'OLDER'
      else null end;
    if why is null then
      perform public._test_account_reset(u);
      n_reset := n_reset + 1;
    elsif not (why = any(kept)) then
      kept := kept || why;
    end if;
  end loop;

  done := jsonb_build_object('ok', true, 'version', r->'version', 'removed', r->'removed',
                             'accounts', jsonb_build_object('reset', n_reset, 'kept', to_jsonb(kept)));

  -- 4. One audit row: the target id, the list id and the answer (counts and codes); never a name, number or e-mail.
  insert into public.hq_audit(actor, action, gym_id, gym_name, detail)
  values (left(coalesce(st.name, 'Owner (old owner key)'), 200), 'start_test_member_fresh', g, gr.name,
          jsonb_build_object('target', target, 'listId', l.id, 'answer', done));

  return done;
end $$;

revoke all on function public.owner_start_test_member_fresh(text, text, uuid, text) from public;
grant execute on function public.owner_start_test_member_fresh(text, text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
