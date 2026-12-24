-- F463 stopgap (0170): the nightly copy call is cut at 8 s again, so it can never run long enough to use up the
-- live server's memory (21 Dec 2026: a 71.7 s call, then the whole server restarted).
-- Runs in CI after every migration (scripts/ci/db_checks.sh). It ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)" - everything worked;
--   "RESULT FAIL: ..."        - the checks that failed.
-- Before 0170 check 1 fails (the copy call carries 0169's 55 s).
do $$
declare
  fails  text := '';
  checks int := 0;
  cfg    text[];
begin
  -- 1. The copy call carries exactly 8 s, and keeps its search_path.
  select proconfig into cfg from pg_proc where oid = 'public.hq_backup_snapshot()'::regprocedure;
  checks := checks + 2;
  if not ('statement_timeout=8s' = any(coalesce(cfg, '{}'))) then fails := fails || ' 1:copy call not 8 s ' || coalesce(cfg::text, 'null'); end if;
  if not ('search_path=public' = any(coalesce(cfg, '{}'))) then fails := fails || ' 2:search_path lost ' || coalesce(cfg::text, 'null'); end if;

  -- 3. The keep-for clean-up keeps 0169's 55 s; the build has no limit of its own.
  select proconfig into cfg from pg_proc where oid = 'public.hq_keep_rules_run(timestamptz)'::regprocedure;
  checks := checks + 1;
  if not ('statement_timeout=55s' = any(coalesce(cfg, '{}'))) then fails := fails || ' 3:keep rules limit changed ' || coalesce(cfg::text, 'null'); end if;
  select proconfig into cfg from pg_proc where oid = 'public._hq_backup_build()'::regprocedure;
  checks := checks + 1;
  if exists (select 1 from unnest(coalesce(cfg, '{}')) c where c like 'statement_timeout=%') then fails := fails || ' 4:limit on the build'; end if;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
