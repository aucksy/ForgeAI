-- 0170 F463 stopgap (22 Dec 2026): the nightly gym copy fails fast again instead of taking the live server down.
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- SQL Editor -> paste this file -> Run. Re-runnable. Apply after 0169. Test: supabase/tests/0170_backup_fail_fast.sql.
--
-- WHAT HAPPENED (read live 22 Dec 2026, Supabase logs and metrics): the first night with 0169 (21 Dec 21:30 UTC) the
-- copy call ran 71.7 s (edge log, origin_time 71677 ms) and answered 520. During it swap went 50% -> 73% on the
-- Nano server (0.5 GB), and at 21:31:30 UTC the whole server restarted: PostgREST "Starting PostgREST 14.5",
-- Postgres "database system was not properly shut down; automatic recovery in progress". Calls in that minute
-- answered 520/521 (hq_panel_push_instant, hq_nightly_cleanup, hq_push_next, hq_push_direct_next); back at 21:32.
-- Very likely out of memory: the copy is ONE answer built in memory, and the data has doubled since the last good
-- copy (3,031 gyms on 22 Dec, about 3,000 of them robot-test "QA ..." gyms that the night clean-up never removed:
-- none carries the test mark). With 0169's 55 s the call lived long enough to use up the server's memory.
--
-- THE STOPGAP: hq_backup_snapshot() goes back to the 8 s every other HQ call has. 18-20 Dec ran the copy with 8 s and
-- the server never restarted (a cancelled call frees its memory). The nightly copy keeps failing until the robot
-- gyms are gone and the copy no longer has to fit in memory in one piece (F463 re-plan, F467).
-- hq_keep_rules_run() keeps 0169's 55 s (the HQ night calls it only after a good copy). _hq_backup_build() is not
-- touched.
--
-- Undo (back to 0169): alter function public.hq_backup_snapshot() set statement_timeout = '55s'; notify pgrst, 'reload schema';
set lock_timeout = '3s';

alter function public.hq_backup_snapshot() set statement_timeout = '8s';

notify pgrst, 'reload schema';
