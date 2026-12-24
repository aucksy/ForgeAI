# Tasks: f463-backup-in-time

Areas: supabase (one migration, one test), scripts (one CI check), .github (one step), deploy/hq (backup log words,
watch limit, tests), docs. Nothing heavy on the laptop: CI runs the database job, the HQ Worker tests and the drill.

## 1. Database (supabase)

- [x] 1.1 supabase/migrations/0169_backup_in_time.sql: `_hq_backup_build()` rebuilt per design D2 (same body as 0135
  except the two arrays and the three `jsonb_object_agg` at the end); `alter function public.hq_backup_snapshot() set
  statement_timeout = '55s'` (D1); `alter function public.hq_keep_rules_run(timestamptz) set statement_timeout = '55s'`
  (D7); grants as 0135; `notify pgrst, 'reload schema'`. Proof: 1.2 and 1.3 in CI.
- [x] 1.2 supabase/tests/0169_backup_in_time.sql: checks 1a-1d (own 55 s on the door and the keep rules, none on the
  build; 1a and 1c fail before 0169), 2a-2e (same copy as 0135's body as value and text), 3a-3b (no per-table
  rewrite; 3a fails before 0169), 4a-4d (STABLE, door, grants, audit row), 5 (at least 3x faster with a 5 MB table
  first; fails before 0169, where both are the same build). Proof: CI database job prints
  `ok supabase/tests/0169_backup_in_time.sql: RESULT PASS (... build 0135 N ms, 0169 M ms)`.
- [x] 1.3 scripts/backup/ci_timeout_check.sh + ci.yml step "Backup call time limit over the Data API" (database job,
  after the feature tests, before the drill): service_role 2 s; plain 3 s call -> 500 57014; same call with its own
  55 s -> 200; hq_backup_snapshot held 3 s by a lock -> 200 with a whole copy (fails before 0169). Removes all it adds.
  Proof: CI prints `RESULT PASS: the backup call ran ...`.

## 2. HQ Worker (deploy/hq)

- [x] 2.1 deploy/hq/backup.js: exported pure `dbWhy(text)` (D3); `copyGym` reads the refusal whole (64 KB) and puts
  `dbWhy` after the status. Header comment names 0169 and the no-hand-run rule.
- [x] 2.2 deploy/hq/backup.test.mjs: 'F463: a refused copy says the database reason ...' (long details first) and
  'F463: dbWhy reads ...' (cut-off JSON, gateway title, style and script). On main both are red because backup.js has
  no dbWhy export (the module import fails), and the first would be red anyway: main's error is only "gym server
  answered 500". Proof: `node --test deploy/hq/backup.test.mjs` 15 of 15 on the laptop (one small file, 21 Dec), and CI
  "HQ Worker tests".
- [x] 2.3 deploy/hq/backupWatch.js `DEFAULT_STMT_MS = 55000` (D4) + comment; deploy/hq/wrangler.jsonc comment.
  backupWatch.test.mjs: the two time rows use 35 s and 48 s of 55 s, plus the 18 Dec row (10.5 s, no line). Proof: CI.

## 3. Docs and map

- [x] 3.1 docs/BACKUP-RESTORE.md: the 0169 limit, the one-pass build, the CI check, the no-hand-run rule.
- [x] 3.2 docs/system-map/features.json: F-server-421 lists 0135 and 0169; F-server-227 lists backupWatch.js.
- [x] 3.3 Tracker row F463 (docs/OWNER-INBOX.md): cause, fix, land branch, what waits for his yes.
- [x] 3.4 Gap register rows GROWTH-UNTESTED and ALARM-WITH-NO-READER (D:/Brain/Dev-Framework/gap-register.md); the two
  stage fixes on his morning yes list (D:/Brain/Dev-Framework/misses-log.md).

## 4. Land

- [x] 4.1 DONE 21 Dec 2026: landed on main as 951297683 (robot, 15:09 UTC). CI 50827286969 green on every job. From
  the database job of CI 50822210845 (same code): `0169_backup_in_time.sql: RESULT PASS (16 checks; build 0135 1010 ms,
  0169 187 ms)`; time check: plain 3 s call "HTTP 500 after 2.01s ({"code":"57014",...,"message":"canceling statement
  due to statement timeout"})", own-limit twin "200 after 3.00s", "RESULT PASS: the backup call ran 3.03s, past the 2 s
  limit, and answered a whole copy"; 0052, 0135, 0136, 0167 tests PASS; restore drill identical (125 checked). The first
  run (50822210845) was red only on the card check (no R- id in the subject): card R-1122 added. Was: Rebase on origin/main; push land/f463-backup-in-time; read the CI result (database job: 0169 test PASS with
  both times, 0135/0052/0026/0136/0167 PASS, the time limit check PASS, the restore drill PASS; HQ Worker tests
  green). The robot lands it on main.

## 5. Live (each step only after his yes naming it, in this order)

- [x] 5.0 (a) DONE 21 Dec 2026 ~15:05 UTC, his personal Chrome window, Supabase Logs -> Postgres, 20 Dec 21:25-21:40
  UTC: one ERROR at "21 Dec 26 03:00:25" IST (20 Dec 21:30:25 UTC), event_message "canceling statement due to statement
  timeout", query "WITH pgrst_source AS (SELECT pgrst_call.pgrst_scalar FROM (SELECT "public"."hq_b..." (the Data API's
  call of hq_backup_snapshot; the run began 21:30:13 UTC). Cause PROVEN: 57014. (b) PostgREST version not read; the
  0169 apply itself is the test (task 5.3), and CI's Data API proved the mechanism. Was: Read only, before asking: (a) the Supabase Postgres log (Logs, his personal Chrome window) around 21:30 UTC
  on 18-20 Dec for the error of the backup call; (b) the live Data API (PostgREST) version, Settings -> API / the
  service versions, 12.2 or later. If (a) shows anything but 57014, or (b) is older than 12.2: stop and re-plan.
  If the window is not reachable: ask him to switch the browse extension on in that window.
- [x] 5.1 DONE 21 Dec 2026 20:53 IST: his yes "Yes, 0169 live" (20:24 IST) and "do it here"; loaded from main
  4cb7eca80 (sha256 7a13c317d7edf052, LF) in his SQL editor, he clicked Run ("ran it"). Catalog read 15:24 UTC:
  hq_backup_snapshot() and hq_keep_rules_run(timestamptz) {search_path=public,statement_timeout=55s};
  _hq_backup_build() {search_path=public}, one_pass true. Recorded in live-db-changes.txt and live-db.json. Was: His yes naming supabase/migrations/0169_backup_in_time.sql. Load it in the Supabase SQL editor in his
  personal Chrome window; he clicks Run (release playbook: the safety check blocks my Run click). Read-only proof right
  after: `select oid::regprocedure, proconfig from pg_proc where proname in ('hq_backup_snapshot','hq_keep_rules_run','_hq_backup_build')`
  shows statement_timeout=55s on the first two only; `select prosrc ~ 'jsonb_object_agg' from pg_proc where proname = '_hq_backup_build'`
  is true. Add the line to docs/qa/live-db-changes.txt and "0169" to docs/release/live-db.json the same hour, straight
  to main.
- [x] 5.2 DONE 21 Dec 2026 ~21:06 IST (15:36 UTC): his yes "Yes, HQ deploy too" (20:32 IST). From main 851f3c58a,
  deploy/hq `npx wrangler@4.172.1 deploy`: gate PASS, tag deploy-hq-20261221T153553Z, forgeai-hq version
  d50514e1-924b-44dd-a058-fa17047b148a (only HQ code change since 13 Dec: this one; shared help-article words ride along).
  Live read 15:37 UTC of /backup/status: {"setUp":true,"lastRunOk":false,"lastGoodAt":"2026-12-17T21:30:14.511Z","fresh":false}
  (tonight decides). Was: Only after 5.1: his yes for the HQ deploy. From a fresh worktree of origin/main with this change landed,
  deploy/hq: `npx wrangler deploy` (the deploy gate tags it). Proof: the version id.
- [x] 5.3 GOOD NIGHT (22 Dec 2026 21:30 UTC, 03:00 IST 23 Dec): /backup/status fresh and lastRunOk true; KV status
  lastGoodAt 2026-12-22T21:30:14.134Z, 4,628,770 bytes, readMs 4,056 of 8,000, store r2, web ok (21 tables, 1,029 rows,
  370,370 bytes). hq_audit: backup 9,522 rows / 123 tables / 13 accounts; clean-up and keep-rules ran after it, no errors.
  The live server did not restart. The build alone took 1,824 ms at 181 gyms. The night before:
  FAILED, and SERIOUS: read 21 Dec 2026 ~21:50 UTC (03:20 IST 22 Dec). /backup/status {"lastRunOk":false}; KV status
  {"at":"2026-12-21T21:30:14.110Z","error":"gym server answered 520 (error code: 520)"}. Supabase edge log: POST
  /rest/v1/rpc/hq_backup_snapshot 520, origin_time 71677 ms (the 55 s limit did not stop it). Metrics (1 min): swap
  50% -> 73% at 21:31, RAM 64-66% of the Nano's 0.5 GB. 21:30:57 PostgREST "Thread killed by timeout manager";
  21:31:30 PostgREST and Postgres restarted ("database system was not properly shut down; automatic recovery").
  Other calls in that minute answered 520/521 (hq_panel_push_instant, hq_nightly_cleanup, hq_push_next,
  hq_push_direct_next); back at 21:32. No restart in the log before it (logs keep 1 day). Very likely out of memory.
  Data read the same hour (counts only): 3,031 gyms, 438 made in the last day, about 3,000 named "QA ..." (robot
  tests), is_test marked on 0 of them; hq_purge_qa_gyms deleted 0 every night 17-20 Dec (hq_audit). Database 57 MB.
  Keep-for clean-up skipped again; hq_nightly_cleanup got 521. Supabase keeps NO backups of its own (Free plan,
  backups []): snap/2026-12-18 in R2 is the only copy, deleted after about 23 Dec 21:30 UTC.
  Re-plan: section 6. Was: Tonight's 03:00 IST run (21:30 UTC). Never a hand run after 18:30 UTC (bucket lock). Live read of
  https://hq.mettleup.fit/backup/status after 21:31 UTC: lastRunOk true, lastGoodAt from that run; KV status readMs and
  bytes; R2 meta for the new day; the HQ log line "[hq-cron] keep-for clean-up done". If it still fails, the status
  error now names the reason: back to design with it.
- [x] 5.4 DONE 22 Dec 2026 21:43-21:59 UTC on snap/2026-12-23: staging emptied and brought to migration 0173 (155 files,
  123 tables, same as the copy); copy md5 c2a8fad6360d038130eed6947f7aa1ff the same after the load; restore.mjs SQL ran in
  3 s; 123 of 123 tables and 9,522 rows identical, 13 accounts, 13 identities; web copy 20 of 20 tables, 1,020 rows
  identical in a throw-away D1. Real gap found: the written steps stop at rows the migrations add; docs/BACKUP-RESTORE.md
  step 4 fixes it. Not tried: a real sign-in on the restored server. Staging wiped, D1 and files deleted. Was: Restore drill (docs/BACKUP-RESTORE.md, rules G2): staging mettleup-staging (Mumbai), senders off
  (`select cron.unschedule(jobid) from cron.job;`), `node scripts/backup/restore.mjs --r2 <day> <private folder>` with
  the four BACKUP_R2_* values in the environment, `node scripts/backup/restore.mjs <parts> -o restore.sql`, run it on
  staging (psql, session pooler string), RESTORE OK with matching counts; wipe staging, delete the files. Fill the drill
  table; from deploy/hq: `npx wrangler kv key put --binding BACKUP --remote drill/last '{"at":"<ISO time>","ok":true}'`.
- [x] 5.5 DONE: the watch (run 51181152311) closed issue #1 at 03:31 IST 23 Dec 2026; dated comment added. The outage watch closes issue #1 by itself once /backup/status is fresh (scripts/watch/outage.mjs): check it
  closed, and add a comment with the dated reads of 5.3 and 5.4 (close it by hand only if the watch did not).
- [x] 5.7 (found by 5.6, 23 Dec 2026) HQ's backup watch still compared the read time with 55 s after 0170 put the limit
  back to 8 s, so it would not have warned: DEFAULT_STMT_MS 8000, tests first. DONE: his yes "okay do all that" (23 Dec, about
  08:00 IST); deployed 08:06 IST from 66fa30674, tag deploy-hq-20261223T023557Z, version 142a7350-31f0-41e1-9a41-2c343765985e.
  Live read after: /backup/status good, /api/needs 200 with no backupAlert (read time 4.1 s of 8 s).
- [x] 5.8 (DONE 23 Dec 2026: CI 51230644920 all green, on main as 737285e8a; found by the second 5.6 pass) Row 5 was not proven: no test showed a call's OWN limit stopping it.
  scripts/backup/ci_timeout_check.sh step 3b: a 3 s call with its own 1 s limit is stopped at 1 s, HTTP 500, 57014. Same push:
  /backup/status after a failed night (backup.test.mjs) and the backup.js header (the Worker never deletes a copy).
  Record: KV drill/last read 23 Dec 2026: {"at":"2026-12-22T21:59:34Z","ok":true}.
- [x] 5.6 DONE 23 Dec 2026, third pass by a fresh agent: 18 of 18 PASS (verify.md). First pass done 23 Dec 2026 (verify.md: 12 PASS, 4 FAIL, 1 NOT PROVEN; the four were spec wording left from 0169
  plus the 55 s watch). Re-verify after 5.7 is deployed, then archive. A fresh agent runs openspec-verify-change and writes verify.md (one row per scenario, live rows with the
  dated reads); then archive.

## 6. Re-plan after night 1 (22 Dec 2026): the copy took the live server down

Cause chain: about 3,000 unmarked robot-test gyms (data doubled since 18 Dec) + a copy built in memory as one answer
+ 0169's 55 s = the Nano server ran out of memory. 0169's speed fix was right; 55 s removed the guard that freed the
memory at 8 s.
- OWNER YES for 6.1: "Yes, 0170 live" (22 Dec 2026 08:16 IST, managing chat). Given; do not ask again. The F463
  OpenCode chat does the live step (load, his Run click, catalog read, records). 0170 not live yet at 08:16 IST.
- [x] 6.1 (live 22 Dec 2026 10:16 IST; catalog read 04:47:33 UTC: hq_backup_snapshot statement_timeout=8s) Stopgap BEFORE 22 Dec 21:30 UTC (03:00 IST 23 Dec), his yes naming 0170: supabase/migrations/0170_backup_fail_fast.sql
  (copy call back to 8 s; tests supabase/tests/0170 + 0169 1a relaxed). Land via land/f463-fail-fast, then his Run click,
  catalog read (statement_timeout=8s on hq_backup_snapshot), live-db-changes.txt + live-db.json. Effect: the copy keeps
  failing, but the server cannot restart from it. HQ's room warning still divides by 55 s (env BACKUP_STMT_LIMIT_MS
  unset): fine until 6.3.
- [x] 6.2 Remove the robot-test gyms (his yes; Full lane; plan + critic first): which ones are robot-made (owner
  accounts, made by demo_start_gym, never paid, not the real gym / Crispy Curves / any real gym), delete in small batches.
  With them gone the copy is small and fits inside 8 s; the next good night replaces snap/2026-12-18.
  Plan: design D8 (22 Dec 2026). Steps:
  - [x] 6.2a supabase/migrations/0172_remove_robot_gyms.sql per D8 (function, grants service_role only, notify pgrst).
  - [x] 6.2b supabase/tests/0172_remove_robot_gyms.sql: makes one gym per D8 neighbour row plus 3 robot gyms (one with
    members, terms row, access-log rows, staff phone stored as '+91-98765-00001'; one with no staff; one suspended);
    proves dry deletes nothing and counts right; real with limit 2 deletes the 2 oldest robot gyms and their members,
    terms and access-log rows; every neighbour stays (real-phone "QA Fitness", paid, demo, owner test gym, the real gym,
    3A9DE2, a gym_member_signins row, a profiles row, used after day 1, branch of a real group, made 10 minutes ago);
    one audit row with no names; anon and authenticated refused; p_limit 0 and 501 refused. Prints
    "0172_remove_robot_gyms.sql: RESULT PASS".
  - [x] 6.2c land/f463-robot-gyms, CI database job green.
  - [x] 6.2d His yes (given 22 Dec about 10:16 IST: "yes to 0171", now numbered 0172) -> read-only checks (D8 order step 2) -> his Run -> dry count -> his Runs (100, 250,
    500...) -> his vacuum Run -> counts after -> records (live-db-changes.txt, live-db.json "0172"). Before 18:30 UTC.
  - 6.2 result (22 Dec 2026, 06:10 UTC): 0172 live; 3,053 robot gyms deleted in 8 Runs (longest measured in the first three 4.9 s),
    then the 20 idle gyms by exact code (his words: "Only keep CripyCurves and [the real gym]"). the real gym + 3A9DE2: 454
    rows before and after. 18 new robot gyms were left (under 1 hour old or not matching); about 440 a day until 6.3.
    Night copy build timed live 3 times under an 8 s limit, as text: 1,169 / 825 / 1,044 ms, 3.2 MB (18 Dec: 15.2 MB).
    The whole job (HQ -> Data API -> R2) is proven only by the 22 Dec 21:30 UTC run. Last night's web copy reached R2.
    Left outside the database: 180 blank D1 pay_gyms rows; pay_link_holds not counted. List of removed gyms: D:/Brain/Projects.
  - [x] 6.2e DONE (5.3 and 5.4 above). 23 Dec: /backup/status good, then 5.4 drill on that copy. If the night failed: D8 fallback run.
- 6.3 MOVED to its own change, openspec/changes/f467-robot-gyms-go (tracker F467; not part of this change): why robot gyms carry no test mark (scripts/ci/test_test_gym_mark.py passes, yet live has 0 marked),
  mark them where they are made, raise the nightly limit above the daily make rate (438/day now).
- 6.4 MOVED OUT (later work, named in tracker row F463; not part of this change): a copy that never has to fit in memory in one piece (page by page), so real growth after
  launch cannot repeat this. Plan with a memory test at real size on a Nano-sized server.

## Open from build

## Resume note (21 Dec 2026 ~21:20 IST, OpenCode chat, before a compact)

- Owner rule for this work: this OpenCode chat owns ALL of F463 ("do it here", 21 Dec). Worktree D:/Apps/ForgeAI/wt-f463-backup (detached at origin/main; never edit D:/Apps/ForgeAI/Codebase). Card R-1122 (gates G0-G6 done with evidence; G7 after the live night and the drill).
- Cause PROVEN (Supabase Postgres log, 20 Dec 21:30:25 UTC: 57014 on the Data API call of hq_backup_snapshot). Fix landed 951297683 (CI 50827286969 green).
- LIVE: 0169 applied 20:53 IST (he clicked Run; catalog read 15:24 UTC; recorded in docs/qa/live-db-changes.txt and docs/release/live-db.json). HQ deployed 15:36 UTC, version d50514e1, tag deploy-hq-20261221T153553Z.
- Waiting: tonight's run 21 Dec 21:30 UTC (03:00 IST 22 Dec). OpenCode automation aut_2993fff22001U0Judpn6JEoxIo reads https://hq.mettleup.fit/backup/status at 21:40 UTC and sends the result to this chat. Never run a copy by hand after 18:30 UTC (bucket lock).
- Next on a good night: 5.3 (KV status via `npx.cmd -y wrangler@4.172.1 kv key get --binding BACKUP --remote status` from deploy/hq; R2 meta via a node script with BACKUP_R2_* from D:/Brain/tools/keys/key-drop.ps1 -Get, never printed; HQ log line "[hq-cron] keep-for clean-up done"), then 5.4 restore drill (staging mettleup-staging, Mumbai; psql is NOT installed on the laptop), 5.5 issue #1 (the watch closes it; add a comment), 5.6 fresh verify + archive, card G7, tracker F463 to Done.
- Browser: his personal Chrome window is browser "chrome-this-computer-2" (pahuja.aakash108); simpleapps108 is "chrome-this-computer". Supabase SQL editor: open /sql/new?content=<urlencoded SQL> (typing into the editor hangs the tab); he clicks Run for any change; a read-only SELECT I may run.
- DECIDED 21 Dec (his "A"): the test-gym clean-up (100 a night, gyms 1,108 -> 1,452 in two nights) is backlog row F467 (Planned), started only after F463 is proven. Notes save: no add-on (his "A"). Morning yes list (misses-log.md): critic "cost at real size" question; session-start hook lists open "Outage:" issues. Follow-ups: B1 test (/backup/status after a failed night with error text).