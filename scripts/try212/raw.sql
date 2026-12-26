with f(name) as (values ('public._r1317_welcome(uuid,text)'),('public._r1317_not_theirs(uuid,text,text,uuid,text)'),('public._r1317_let_in(uuid,text,text)'),('public._r1317_plan_came(uuid,text)'),('public._r1317_saved()'),('public._r950_joined()'),('public._r1082_number_set()'),('public._r1082_ask_closed()'))
select 'function' as kind, name, case when o is null then 'not there' else md5(replace(pg_get_functiondef(o::oid), E'\r', '')) end as is_now,
       case when o is null then '-' else case when has_function_privilege('anon', o::oid, 'execute') then 'open' else 'closed' end || case when has_function_privilege('authenticated', o::oid, 'execute') then '/open' else '/closed' end end as open_now
  from (select name, to_regprocedure(name) as o from f) x
union all
select 'trigger', n, coalesce((select md5(pg_get_triggerdef(t.oid)) || case when t.tgenabled = 'O' then '' else ' OFF' end from pg_trigger t where t.tgname = n and t.tgrelid = 'public.crm_records'::regclass), 'not there'), '-'
  from (values ('crm_records_r1317_added'),('crm_records_r1317_changed')) v(n)
order by 1, 2;
