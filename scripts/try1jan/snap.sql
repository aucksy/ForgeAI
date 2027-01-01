with snap(obj, mark) as (
  select 'function ' || p.oid::regprocedure::text, left(md5(replace(p.prosrc, chr(13), '')), 12) || ' open to:'
      || case when has_function_privilege('anon', p.oid, 'execute') then ' app' else '' end
      || case when has_function_privilege('authenticated', p.oid, 'execute') then ' signed-in' else '' end
      || case when has_function_privilege('service_role', p.oid, 'execute') then ' server' else '' end
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  union all
  select 'table ' || c.relname, (select left(md5(string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || ' ' || a.attnotnull, ',' order by a.attname)), 12)
      from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped)
      || ' closed by rules: ' || c.relrowsecurity || case when has_table_privilege('anon', c.oid, 'select, insert, update, delete') then ' OPEN TO THE APP' else '' end
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  union all
  select 'check ' || conrelid::regclass::text || ' ' || conname, left(md5(pg_get_constraintdef(oid)), 12) from pg_constraint where connamespace = 'public'::regnamespace and contype = 'c'
  union all
  select 'trigger ' || tgrelid::regclass::text || ' ' || tgname, left(md5(pg_get_triggerdef(oid)), 12) from pg_trigger where not tgisinternal and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)
  union all
  select 'index ' || indexname, left(md5(indexdef), 12) from pg_indexes where schemaname = 'public'
  union all
  select 'time line ' || jobname, schedule || ' ' || active || ' ' || left(md5(replace(command, chr(13), '')), 12) from cron.job
  union all
  select 'keep rule ' || table_name, 'there' from public.keep_rules
)
