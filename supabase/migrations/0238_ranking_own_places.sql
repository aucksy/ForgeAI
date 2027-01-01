-- 0238 (31 Dec 2026, F670). NOT APPLIED until the owner's yes. SQL Editor -> paste this file -> Run. Safe to run twice.
-- Needs 0037, 0040, 0225. Test: supabase/tests/0238_ranking_own_places.sql. Plan: openspec/changes/ranking-own-places.
--
-- EACH PERSON HAS AN OWN PLACE IN THE GYM'S RANKING.
-- Before: people with the same number shared a place, so three members in a row all read "3rd".
-- Now the order is: the number of this list; then the other number (more kg, or more workouts); then who joined the gym first.
-- The member's list, the owner's list, the member's own place and the list of shared workouts take their order from ONE function,
-- so they always agree. The form of each answer stays the same, so every old app reads it.
-- No row changes. UNDO: openspec/changes/ranking-own-places/undo-0238.sql (the two texts of 0037 and 0040).

begin;
set local lock_timeout = '3s';

-- Stop, and change nothing, when the live functions are not the ones this file was written for.
do $$
declare f text; d text;
begin
  if to_regprocedure('public._board_for(public.gym_members, jsonb)') is null then raise exception 'NEEDS_0225'; end if;
  foreach f in array array['public._board_top(uuid, text, uuid, boolean)', 'public._mate_top(uuid, text, uuid)'] loop
    if to_regprocedure(f) is null then raise exception '0238: % is missing. Nothing was changed.', f; end if;
    d := pg_get_functiondef(f::regprocedure);
    if position('_board_order(' in d) = 0 and position('rank() over (order by x.total desc)' in d) = 0 then
      raise exception '0238: % is not the text this file knows. Nothing was changed.', f;
    end if;
  end loop;
end $$;

-- The people of one list, in order, each with an own place. p_all: everybody (the owner's list). Else: without the people the
-- gym hid, but with the person p_with, who then stands at the own place.
-- _board_rows gives no row to a person with 0 in a measure, so the other number is 0 there: 5 workouts with 0 kg stand under 5 with kg.
create or replace function public._board_order(p_gym uuid, p_measure text, p_all boolean, p_with uuid)
  returns table(m_id uuid, m_name text, m_phone text, joined_at timestamptz, show_name boolean, hidden boolean, total numeric, place bigint)
  language sql stable set search_path = public as $$
  select x.m_id, x.m_name, x.m_phone, x.joined_at, x.show_name, x.hidden, x.total,
         row_number() over (order by x.total desc, coalesce(o.total, 0) desc, x.joined_at, x.m_id)
    from public._board_rows(p_gym, p_measure) x
    left join public._board_rows(p_gym, case when p_measure = 'kg' then 'workouts' else 'kg' end) o on o.m_id = x.m_id
   where p_all or not x.hidden or x.m_id = p_with
$$;

-- 0037's list. Changed: the order and the place (0238).
create or replace function public._board_top(p_gym uuid, p_measure text, p_me uuid, p_owner boolean)
  returns jsonb language plpgsql stable set search_path = public as $$
declare top jsonb; mine jsonb := null;
begin
  select coalesce(jsonb_agg(
      case when p_owner
        then jsonb_build_object('rank', q.place, 'memberId', q.m_id::text, 'name', regexp_replace(btrim(q.m_name), '\s+', ' ', 'g'), 'phone', q.m_phone,
               'value', q.total, 'hidden', q.hidden)
        else jsonb_build_object('rank', q.place, 'name', public._board_name(q.m_name, q.show_name),
               'value', q.total, 'me', q.m_id = p_me) end
      order by q.place), '[]'::jsonb)
    into top
    from (select * from public._board_order(p_gym, p_measure, p_owner, null) x order by x.place limit 10) q;
  if p_me is not null then
    select jsonb_build_object('rank', x.place, 'value', x.total) into mine
      from public._board_order(p_gym, p_measure, false, p_me) x where x.m_id = p_me;
  end if;
  return jsonb_build_object('top', top, 'me', mine);
end $$;

-- 0040's list of shared workouts: the same people in the same order as the member's list.
create or replace function public._mate_top(p_gym uuid, p_measure text, p_me uuid) returns jsonb
  language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', q.place,
           'name', public._board_name(q.m_name, q.show_name),
           'profile', case when q.m_id = p_me then null else public._mate_open_id(q.m_id)::text end)
         order by q.place), '[]'::jsonb)
    from (select * from public._board_order(p_gym, p_measure, false, null) x order by x.place limit 10) q
$$;

revoke all on function public._board_order(uuid, text, boolean, uuid) from public, anon, authenticated;
revoke all on function public._board_top(uuid, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public._mate_top(uuid, text, uuid) from public, anon, authenticated;
commit;
notify pgrst, 'reload schema';
