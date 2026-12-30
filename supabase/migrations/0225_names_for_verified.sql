-- 0225. PRIVATE until live. The gym leaderboard and a gym mate's workouts: only for a verified person.
-- Before: each person who joined with the gym's code or poster could read them. Now a person sees names and shared
-- workouts only when the number was verified with WhatsApp (phone_checked_at) or the gym's list holds them (roster_id).
-- That is the same rule as 0121 and 0208. A person who is not verified still gets an answer that each old app reads:
--   member_board         the own row and the own place only; the challenge as before
--   member_mate_board    two empty lists
--   member_mate_profile  NOT_SHARED (the app says "This member is not sharing their workouts right now.")
-- Nothing is written, no row changes. Safe to run twice. Swaps on the live text, so 0223 and 0216 stay as they are.
-- UNDO: 0225_undo.sql. TEST: supabase/tests/0225_names_for_verified.sql.
begin;
set local lock_timeout = '3s';

create or replace function public._sees_gym_mates(p_m public.gym_members) returns boolean
  language sql immutable set search_path = public as $$
  select p_m.phone_checked_at is not null or p_m.roster_id is not null
$$;

-- One list of _board_top, as this member may see it.
create or replace function public._board_for(p_m public.gym_members, p_list jsonb) returns jsonb
  language sql immutable set search_path = public as $$
  select case when public._sees_gym_mates(p_m) then p_list
    else jsonb_set(p_list, '{top}', coalesce((select jsonb_agg(e.v order by e.n)
           from jsonb_array_elements(p_list->'top') with ordinality e(v, n) where (e.v->>'me')::boolean), '[]'::jsonb)) end
$$;

do $mig$
declare d text; n int; r record;
begin
  for r in select * from (values
    (1, 'public.member_board(text)', 'public._board_for(m, public._board_top(m.gym_id, ''workouts''',
$a$'workouts', public._board_top(m.gym_id, 'workouts', m.member_id, false),$a$,
$b$'workouts', public._board_for(m, public._board_top(m.gym_id, 'workouts', m.member_id, false)),$b$),
    (2, 'public.member_board(text)', 'public._board_for(m, public._board_top(m.gym_id, ''kg''',
$a$'kg', public._board_top(m.gym_id, 'kg', m.member_id, false),$a$,
$b$'kg', public._board_for(m, public._board_top(m.gym_id, 'kg', m.member_id, false)),$b$),
    (3, 'public.member_mate_board(text)', '_sees_gym_mates(m)',
$a$  return jsonb_build_object('ok', true,
    'workouts', public._mate_top($a$,
$b$  if not public._sees_gym_mates(m) then return jsonb_build_object('ok', true, 'workouts', '[]'::jsonb, 'kg', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true,
    'workouts', public._mate_top($b$),
    (4, 'public.member_mate_profile(text, uuid)', '_sees_gym_mates(m)',
$a$if p_profile is null then raise exception 'NOT_SHARED'; end if;$a$,
$b$if p_profile is null or not public._sees_gym_mates(m) then raise exception 'NOT_SHARED'; end if;$b$)
  ) v(part, fn, mark, had, put) order by part loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    r.had := replace(r.had, chr(13), ''); r.put := replace(r.put, chr(13), '');
    if position(r.mark in d) > 0 then continue; end if;
    n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
    if n <> 1 then raise exception '0225: part % expected 1 hit, found %. Nothing was changed.', r.part, n; end if;
    execute replace(d, r.had, r.put);
  end loop;
end $mig$;

revoke all on function public._sees_gym_mates(public.gym_members) from public, anon, authenticated;
revoke all on function public._board_for(public.gym_members, jsonb) from public, anon, authenticated;
commit;
notify pgrst, 'reload schema';
