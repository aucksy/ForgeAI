-- Way back for 0235 (R-1424, F664): the three functions of 0155 again, word for word. No table and no row changes.
-- A gym that skipped the step keeps the mark in its row until its next save; the older function leaves it out at the read.
set lock_timeout = '3s';

create or replace function public._setup_state_json(p jsonb) returns jsonb
  language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'ticked', coalesce((select jsonb_agg(t order by t) from (
                select distinct t from jsonb_array_elements_text(
                  case when jsonb_typeof(p->'ticked') = 'array' then p->'ticked' else '[]'::jsonb end) t
                 where t in ('brand', 'staff', 'timings', 'poster')) x), '[]'::jsonb),
    'linkShared', coalesce(p->>'linkShared', '') = 'true',
    'hidden', coalesce(p->>'hidden', '') = 'true',
    'hiddenAt', case when jsonb_typeof(p->'hiddenAt') = 'number' then least(greatest((p->>'hiddenAt')::numeric, 0), 9e15)::bigint else 0 end,
    'pageNotNow', coalesce(p->>'pageNotNow', '') = 'true',
    'pageNotNowAt', case when jsonb_typeof(p->'pageNotNowAt') = 'number' then least(greatest((p->>'pageNotNowAt')::numeric, 0), 9e15)::bigint else 0 end)
$$;

create or replace function public.owner_setup_state(p_key text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); s jsonb;
begin
  select setup_state into s from public.gyms where gym_id = g;
  return public._setup_state_json(coalesce(s, '{}'::jsonb));
end $$;

create or replace function public.owner_save_setup_state(p_key text, p_state jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);      -- raises BAD_KEY, or OWNER_ONLY for a desk key
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  inp jsonb := case when jsonb_typeof(p_state) = 'object' then p_state else '{}'::jsonb end;
  sent jsonb := public._setup_state_json(inp);
  kept jsonb;
  out jsonb;
  sent_hidden_at bigint := least(case when jsonb_typeof(inp->'hiddenAt') = 'number' then (sent->>'hiddenAt')::bigint else 0 end, now_ms);
  sent_page_at bigint := least(case when jsonb_typeof(inp->'pageNotNowAt') = 'number' then (sent->>'pageNotNowAt')::bigint else 0 end, now_ms);
begin
  select public._setup_state_json(setup_state) into kept from public.gyms where gym_id = g for update;
  out := jsonb_build_object(
    'ticked', (select coalesce(jsonb_agg(t order by t), '[]'::jsonb) from (
                 select jsonb_array_elements_text(kept->'ticked') t union select jsonb_array_elements_text(sent->'ticked')) x),
    'linkShared', (kept->>'linkShared')::boolean or (sent->>'linkShared')::boolean,
    'hidden', case when sent_hidden_at > 0 and sent_hidden_at > (kept->>'hiddenAt')::bigint
                   then (sent->>'hidden')::boolean else (kept->>'hidden')::boolean end,
    'hiddenAt', greatest((kept->>'hiddenAt')::bigint, sent_hidden_at),
    'pageNotNow', case when sent_page_at > 0 and sent_page_at > (kept->>'pageNotNowAt')::bigint
                       then (sent->>'pageNotNow')::boolean else (kept->>'pageNotNow')::boolean end,
    'pageNotNowAt', greatest((kept->>'pageNotNowAt')::bigint, sent_page_at));
  update public.gyms set setup_state = out where gym_id = g;
  return out;
end $$;

revoke all on function public._setup_state_json(jsonb) from public, anon, authenticated;
revoke all on function public.owner_setup_state(text) from public;
revoke all on function public.owner_save_setup_state(text, jsonb) from public;
grant execute on function public.owner_setup_state(text) to anon, authenticated;
grant execute on function public.owner_save_setup_state(text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
