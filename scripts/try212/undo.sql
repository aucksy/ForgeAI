-- UNDO of 0212 (R-1317). Use it only when something goes wrong after 0212. Safe to run twice. It changes no row.
begin;
set local lock_timeout = '3s';
drop trigger if exists crm_records_r1317_added on public.crm_records;
drop trigger if exists crm_records_r1317_changed on public.crm_records;
do $mig$
declare d text; f record; k int; cut text;
begin
  for f in select * from (values
      ('_r950_joined', 'if public._sure_roster(new.gym_id, ph, am.name, true) is distinct from r.id then continue; end if;',
       'if public._r1317_not_theirs(new.gym_id, r.id, ph, am.member_id, null) then continue; end if;'),
      ('_r1082_number_set', 'if public._sure_roster(new.gym_id, ph, am.name, true) is distinct from new.id then continue; end if;',
       'if public._r1317_not_theirs(new.gym_id, new.id, ph, am.member_id, oldph) then continue; end if;')) as x(fn, old_text, more) loop
    d := pg_get_functiondef(to_regprocedure('public.' || f.fn || '()'));
    if position('_r1317_not_theirs' in d) = 0 then continue; end if;
    cut := E'\n      ' || f.more;
    k := (length(d) - length(replace(d, cut, ''))) / length(cut);
    if k <> 1 then raise exception 'undo 0212: % has the line % times, not once', f.fn, k; end if;
    execute replace(d, cut, '');
  end loop;
end $mig$;
create or replace function public._r1082_ask_closed() returns trigger
  language plpgsql security definer set search_path = public as $$
declare am text; gname text;
begin
  if new.deleted or coalesce(old.data->>'status', 'open') <> 'open' or new.data->>'status' is distinct from 'lost' then
    return null;
  end if;
  if jsonb_typeof(new.data->'deskAsk') is distinct from 'object' or jsonb_typeof(new.data->'declined') is distinct from 'object'
     or jsonb_typeof(new.data->'selfJoin') = 'object' then
    return null;
  end if;
  am := new.data->'deskAsk'->>'appMember';
  if am is null or am !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  select name into gname from public.gyms where gym_id = new.gym_id;
  -- _push_note: nothing for a member who left (0054); never raises.
  perform public._push_note(new.gym_id, am::uuid, 'desk_ask', am::uuid, 'desk_ask:' || new.id,
    format('%s could not find your membership. Open the app to see what to do next.', coalesce(nullif(btrim(gname), ''), 'Your gym')),
    '/shop');
  return null;
exception when others then
  perform public._fault('_r1082_ask_closed', sqlstate); raise warning 'R-1082 declined note: %', sqlerrm;
  return null;
end $$;
revoke all on function public._r1082_ask_closed() from public, anon, authenticated;
drop function if exists public._r1317_saved();
drop function if exists public._r1317_let_in(uuid, text, text);
drop function if exists public._r1317_plan_came(uuid, text);
drop function if exists public._r1317_welcome(uuid, text);
drop function if exists public._r1317_not_theirs(uuid, text, text, uuid, text);
notify pgrst, 'reload schema';
commit;
