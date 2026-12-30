with want(name, args, before, after, anon_may) as (values
  ('_setup_state_json', 'jsonb', 'bafdac5f976b', 'b569492e8f85', false),
  ('owner_setup_state', 'text', 'e9e1d907e04d', 'cc8d81b688d8', true),
  ('owner_save_setup_state', 'text, jsonb', '1ed672da91b4', '2d1827b517a8', true)
), f as (
  select w.*, p.oid as o, left(md5(replace(p.prosrc, chr(13), '')), 12) as h
    from want w left join pg_proc p on p.oid = to_regprocedure('public.' || w.name || '(' || w.args || ')')::oid
), said as (
  select '1 ' || name || ': ' || case when o is null then 'STOP, not there' when h = after then 'AFTER' when h = before then 'BEFORE, ready' else 'STOP, other text ' || h end
    || case when o is null then '' when has_function_privilege('anon', o, 'execute') = anon_may then ', rights right' else ', RIGHTS WRONG' end as line from f
  union all select '2 gyms with a saved setup state: ' || count(*) from public.gyms where setup_state is not null
)
select string_agg(line, chr(10) order by line) as look from said;
