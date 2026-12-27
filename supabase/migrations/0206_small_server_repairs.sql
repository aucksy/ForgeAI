-- 0206 (R-1265): small server repairs. NOT APPLIED until the owner's yes. Safe to run twice.
-- Needs 0031, 0097, 0136 and 0193. Do not run 0001, 0010, 0012, 0028, 0030, 0031, 0097 or 0136 again after this file:
-- they bring older rights, texts or rules back (if one was run, run this file again). Test: supabase/tests/0206_small_server_repairs.sql.
--
-- A. create_gym (0001) is closed: gym_create_online, demo_start_gym, owner_add_branch and hq_create_gym make gyms.
-- B. support_make_signin_code (0031), run by hand in the SQL editor, writes one line in hq_audit.
-- C. owner_hq_access: the gym's owner sees that line (a swap on the live text).
-- D. An old owner key ends in the night when the browser that held it has saved and used its new sign-in for more than a
--    day and the gym's details are online (keep_rules runs _old_owner_key_tidy for each gym after the nightly copy).
--
-- UNDO: A. grant execute on function public.create_gym(text) to authenticated;
--       B. run the block "create or replace function public.support_make_signin_code" of 0031 again (only that block).
--       C. nothing: a list that names a line nobody writes does no harm.
--       D. update public.keep_rules set kind = 'linked', run_fn = null where table_name = 'gym_owner_keys';
--          drop function public._old_owner_key_tidy(uuid);   (a key that has ended does not come back)

begin;
set lock_timeout = '3s';

do $$ begin
  if to_regprocedure('public.hq_restore_owner(text, uuid, uuid, text)') is null then raise exception '0206 needs 0193 first'; end if;
  if to_regclass('public.keep_rules') is null then raise exception '0206 needs 0136 first'; end if;
end $$;

-- ------------------------------------------------------------------ A. the old door
revoke all on function public.create_gym(text) from public, anon, authenticated;

-- ------------------------------------------------------------------ B. a code made by hand leaves a line
-- 0031's text. Changed: the insert into hq_audit. The code itself is never written.
create or replace function public.support_make_signin_code(p_phone text, p_gym uuid default null)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare st public.gym_staff; n int; groups int; made jsonb;
begin
  select count(*), count(distinct coalesce(g.group_id, g.gym_id)) into n, groups
    from public.gym_staff s join public.gyms g on g.gym_id = s.gym_id
   where s.phone = public._norm_phone(p_phone) and s.role = 'owner' and s.removed_at is null
     and (p_gym is null or s.gym_id = p_gym);
  if n = 0 then raise exception 'GONE'; end if;
  if groups > 1 then raise exception 'PICK_GYM'; end if;
  select s.* into st from public.gym_staff s join public.gyms g on g.gym_id = s.gym_id
   where s.phone = public._norm_phone(p_phone) and s.role = 'owner' and s.removed_at is null
     and (p_gym is null or s.gym_id = p_gym)
   order by coalesce(g.branch_no, 1), g.created_at, g.gym_id limit 1;
  made := public._make_code(st.staff_id);
  insert into public.hq_audit(actor, action, gym_id, gym_name, detail)
    values ('database', 'support_signin_code', st.gym_id, (select name from public.gyms where gym_id = st.gym_id),
            jsonb_build_object('ownerPhoneEnds', right(st.phone, 4)));
  return made;
end $$;
revoke all on function public.support_make_signin_code(text, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ C. the owner's list names it
do $$
declare d text; n int; v_from constant text := '''reset_owner_signin'','; v_to constant text := '''reset_owner_signin'', ''support_signin_code'',';
begin
  select pg_get_functiondef('public.owner_hq_access(text)'::regprocedure) into strict d;
  if position('''support_signin_code''' in d) > 0 then return; end if;
  n := (length(d) - length(replace(d, v_from, ''))) / length(v_from);
  if n <> 1 then raise exception '0206: owner_hq_access expected 1 hit, found %', n; end if;
  execute replace(d, v_from, v_to);
end $$;

-- ------------------------------------------------------------------ D. an old owner key ends in the night
-- "Put gym online" (owner_go_online) writes the owner and his sign-in in one step: the same created_at. When that sign-in
-- was used later, the browser has saved it over the old key. A sign-in from another phone is no proof: the answer of "Put
-- gym online" may be lost, and then the browser with all the members still needs the old key.
create or replace function public._old_owner_key_tidy(p_gym uuid) returns void
  language sql volatile security definer set search_path = public as $$
  delete from public.gym_owner_keys k
   where k.gym_id = p_gym
     and exists (select 1 from public.gym_staff s join public.gym_sessions x on x.staff_id = s.staff_id
                  where s.gym_id = p_gym and s.role = 'owner' and s.removed_at is null
                    and x.created_at = s.created_at and x.last_seen_at > x.created_at
                    and x.created_at < now() - interval '1 day')
     and exists (select 1 from public.crm_records r where r.gym_id = p_gym and r.kind = 'gym')
$$;
revoke all on function public._old_owner_key_tidy(uuid) from public, anon, authenticated;

do $$
declare n int;
begin
  update public.keep_rules set kind = 'gym_fn', run_fn = '_old_owner_key_tidy' where table_name = 'gym_owner_keys';
  get diagnostics n = row_count;
  if n <> 1 then raise exception '0206: the keep rule of gym_owner_keys was not found'; end if;
end $$;

commit;
