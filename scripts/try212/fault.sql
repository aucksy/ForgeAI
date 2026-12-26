select coalesce(string_agg(p.proname, ', ' order by p.proname), 'none') as hides_an_error
  from pg_proc p join pg_language l on l.oid = p.prolang
 where p.pronamespace = 'public'::regnamespace and l.lanname = 'plpgsql'
   and regexp_count(p.prosrc, 'raise warning') <> regexp_count(p.prosrc, 'perform public\._fault\([^;]*, sqlstate\); raise warning')
   and p.proname <> 'hq_door_punch_purge';
