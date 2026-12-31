-- offer-keeps-count: prints the UNDO of 0240, made from the four functions as they are NOW. It only reads.
-- On the live evening: run it AFTER 0236 and BEFORE 0240, save the answer as undo-0240.sql, and read the file back.
-- To go back: paste the saved text in the SQL Editor and run it. 0240 goes back BEFORE 0236. The column new_phone_at stays: the functions
-- of before do not read it. It refuses to print when 0240 is already there, or when 0236 is not there yet.
with want(fn) as (values
  ('public._member_fresh_install(uuid)'), ('public._member_join_into(uuid, uuid)'),
  ('public.member_offers(text)'), ('public.member_join_offer(text, uuid, text)')),
now_(fn, id) as (select fn, fn::regprocedure::oid from want),
part(o, line) as (
  select 1, E'begin;\nset local lock_timeout = ''3s'';\nset local check_function_bodies = off;'
  union all
  select 2, pg_get_functiondef(id) || E';\nrevoke all on function ' || fn || ' from public, anon, authenticated, service_role;'
      || coalesce((select string_agg(E'\ngrant execute on function ' || fn || ' to ' || case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end || ';', '' order by a.grantee)
                     from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                    where p.oid = id and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner), '')
    from now_
  union all
  select 3, E'notify pgrst, ''reload schema'';\ncommit;')
select case when exists (select 1 from now_ join pg_proc p on p.oid = id where position('-- 0240' in p.prosrc) > 0)
            then '0240 is already there: too late for this file.'
            when not exists (select 1 from now_ join pg_proc p on p.oid = id where position('0236 new phone' in p.prosrc) > 0)
            then '0236 is not there yet: too early for this file.' else string_agg(line, E'\n\n' order by o, line) end as undo from part;
