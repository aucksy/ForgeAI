-- 0171 F395 the owner's own test numbers (owner, 22 Dec 2026, after his phone test: "whenever I restart these, members
-- on my admin panel, the whole thing should go away. I should not see this when I'm testing the app with any of these
-- numbers, the mine that I shared with you and these two. So if I restart them from the admin app, they're good to go
-- as a completely fresh member.").
-- Re-runnable. Apply after 0166 and 0164 (both live). Tests: supabase/tests/0164_member_number_taken.sql (part 12) and
-- 0165_start_test_member_fresh.sql (c21, c22).
-- Undo: re-run 0164 and 0166; alter table public.phone_code_settings drop column owner_test_codes;
--
-- WHAT:
--   phone_code_settings.owner_test_codes: the coded test numbers (the same code as phone_backups.code). Set live by hand,
--     never in git, never a number. Empty (every other server, CI) = everything works as before 0171.
--   member_number_taken: a listed number is never "on another account".
--   owner_start_test_member_fresh (Crispy Curves only, as before): STAFF and REAL_GYM no longer keep a Google or Apple
--     account only because its proven number is a listed test number. A PHONE sign-in account keeps all its guards: the
--     owner's real account is a phone account of a number that is also a staff number. PLUS, OTHER_MEMBER, an owner or
--     trainer profile, and a sign-in at a real gym keep any account, as before.

set lock_timeout = '3s';

alter table public.phone_code_settings add column if not exists owner_test_codes text[] not null default '{}';

create or replace function public.member_number_taken(p_proof text) returns jsonb
  language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid(); ph text; k text; v_code text;
begin
  if uid is null then return jsonb_build_object('error', 'SIGN_IN'); end if;
  ph := public._phone_proof(p_proof, 'member', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  select secret into k from public.phone_code_settings where id;
  if k is null then return jsonb_build_object('error', 'NO_SECRET'); end if;
  v_code := substr(encode(hmac('account:' || ph, k, 'sha256'), 'hex'), 1, 40);
  -- 0171: the owner's own test numbers never stop a join.
  if exists (select 1 from public.phone_code_settings s where s.id and v_code = any(s.owner_test_codes)) then
    return jsonb_build_object('ok', true, 'taken', false);
  end if;
  perform public._phone_backups_tidy(v_code);
  return jsonb_build_object('ok', true, 'taken', exists (
    select 1 from public.phone_backups b
     where b.code = v_code and b.via = 'number' and b.retired_at is null
       and b.user_id is not null and b.user_id <> uid
       and b.last_proved_at > now() - interval '90 days'));
end $$;

revoke all on function public.member_number_taken(text) from public, anon;
grant execute on function public.member_number_taken(text) to authenticated, service_role;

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
  rnums text[];             -- 0171: the proven numbers that are NOT the owner's own test numbers
  isphone boolean;
  uids uuid[];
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

  select coalesce(array_agg(distinct public._norm_phone(m.checkin_phone))
                    filter (where public._norm_phone(m.checkin_phone) is not null), '{}')
    into nums
    from public.gym_members m
   where m.gym_id = g and m.member_id = any(apps) and m.phone_checked_at is not null;

  -- 0171: the owner's own test numbers (codes in phone_code_settings.owner_test_codes) do not protect a Google or Apple
  -- account by NUMBER. A phone sign-in account of such a number keeps every number guard (it can be his real account).
  select coalesce(array_agg(x.num), '{}') into rnums
    from unnest(nums) as x(num)
   where not exists (select 1 from public.phone_code_settings s
                      where s.id and substr(encode(hmac('account:' || x.num, s.secret, 'sha256'), 'hex'), 1, 40) = any(s.owner_test_codes));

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
    select coalesce(au.raw_app_meta_data->>'via', '') = 'phone' or au.email like '%@phone.mettleup.fit' into isphone
      from auth.users au where au.id = u;
    why := case
      when exists (select 1 from public.profiles p where p.id = u and p.role in ('owner', 'trainer'))
        or exists (select 1 from public.gym_staff s where s.removed_at is null and s.phone = any(case when coalesce(isphone, true) then nums else rnums end)) then 'STAFF'
      when exists (select 1 from public.plus_purchases pp where pp.user_id = u) then 'PLUS'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.profiles p join public.gyms x on x.gym_id = p.gym_id
                    where p.id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.gym_members m join public.gyms x on x.gym_id = m.gym_id
                    where not x.owner_test_gym and not x.is_demo and m.phone_checked_at is not null
                      and public._norm_phone(m.checkin_phone) = any(case when coalesce(isphone, true) then nums else rnums end)) then 'REAL_GYM'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not (s.member_id = any(apps)) and not x.is_demo) then 'OTHER_MEMBER'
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
