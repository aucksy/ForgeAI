-- It only reads. Right answer: two rows, both "yes".
select p.proname as function, case when pg_get_functiondef(p.oid) like '%_board_new_phone%' then 'yes' else 'NO: STOP' end as new_phone_rule
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('_member_fresh_install', '_member_join_into')
order by 1;
