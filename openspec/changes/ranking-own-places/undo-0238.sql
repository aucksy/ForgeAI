-- Undo of 0238: the texts of 0037 (_board_top) and 0040 (_mate_top), letter by letter. Equal numbers share a place again.
begin;
set local lock_timeout = '3s';
create or replace function public._board_top(p_gym uuid, p_measure text, p_me uuid, p_owner boolean)
  returns jsonb language plpgsql stable set search_path = public as $$
declare top jsonb; mine jsonb := null; mv numeric;
begin
  select coalesce(jsonb_agg(
      case when p_owner
        then jsonb_build_object('rank', q.rk, 'memberId', q.m_id::text, 'name', regexp_replace(btrim(q.m_name), '\s+', ' ', 'g'), 'phone', q.m_phone,
               'value', q.total, 'hidden', q.hidden)
        else jsonb_build_object('rank', q.rk, 'name', public._board_name(q.m_name, q.show_name),
               'value', q.total, 'me', q.m_id = p_me) end
      order by q.rk, q.joined_at, q.m_id), '[]'::jsonb)
    into top
    from (select * from (select x.*, rank() over (order by x.total desc) as rk
                           from public._board_rows(p_gym, p_measure) x
                          where p_owner or not x.hidden) w
           order by w.rk, w.joined_at, w.m_id limit 10) q;
  if p_me is not null then
    select x.total into mv from public._board_rows(p_gym, p_measure) x where x.m_id = p_me;
    if mv is not null then
      mine := jsonb_build_object(
        'rank', 1 + (select count(*) from public._board_rows(p_gym, p_measure) y where not y.hidden and y.total > mv),
        'value', mv);
    end if;
  end if;
  return jsonb_build_object('top', top, 'me', mine);
end $$;

create or replace function public._mate_top(p_gym uuid, p_measure text, p_me uuid) returns jsonb
  language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', q.rk,
           'name', public._board_name(q.m_name, q.show_name),
           'profile', case when q.m_id = p_me then null else public._mate_open_id(q.m_id)::text end)
         order by q.rk, q.joined_at, q.m_id), '[]'::jsonb)
    from (select * from (select x.*, rank() over (order by x.total desc) as rk
                           from public._board_rows(p_gym, p_measure) x
                          where not x.hidden) w
           order by w.rk, w.joined_at, w.m_id limit 10) q
$$;

drop function if exists public._board_order(uuid, text, boolean, uuid);
commit;
notify pgrst, 'reload schema';
