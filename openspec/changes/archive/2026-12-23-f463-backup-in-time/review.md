# Review: f463-backup-in-time (goldfish-critic, 21 Dec 2026)

Read-only review. I read proposal.md, design.md, specs/nightly-backup/spec.md and tasks.md, plus the code and its neighbours: 0169, 0135 and 0052 (the migrations and their tests), ci_drill.sh, db_checks.sh, the ci.yml database job, deploy/hq backup.js, backupWatch.js and their tests, worker.js (nightly and scheduled), api.js, wrangler.jsonc, apps/hq logic.js backupLine, apps/dashboard e2e hq-backup-uat, scripts/watch/outage.mjs, docs/BACKUP-RESTORE.md, features.json, OWNER-INBOX and live-db.json. I also checked external sources: Supabase "Timeouts", the PostgREST 12.2 hoisting notes, the Cloudflare Workers limits, and a November 2026 measurement on PostgREST 13.

Classes: **A** = hurts a person or would break, fix now. **B** = wording or tidy-up. **C** = a later change.

## SERIOUS FIND

**S1 (A). Nothing in this change proves the mechanism that saves tonight. The 120 s limit is also above Supabase's own documented cap for API calls.**
- Tonight's fix rests entirely on D1. In D1, PostgREST hoists `hq_backup_snapshot`'s `statement_timeout` in place of the 8 s limit. The CI test only checks that `proconfig` contains `statement_timeout=120s` (supabase/tests/0169_backup_in_time.sql:26-28). It never calls the function through the Data API. Task 5.1 also never reads the live PostgREST version. Hoisting exists only from 12.2 onwards, and an outside group measured it working on PostgREST 13 in November 2026. If the live project runs an older PostgREST, or its `db-hoisted-tx-settings` is changed, 0169 goes live, tonight fails again with 57014, and one try is gone. Only about two nightly tries remain before the 18 Dec copy is deleted (about 23 Dec 21:30 UTC).
- Supabase "Timeouts" says: "Dashboard and Client queries have a max-configurable timeout of 60 seconds." The design claims "about 125 s, measured" (design.md:34). That figure matches the Supabase knowledge-base article about the **Management API** behind Cloudflare, not the Data API. Nothing in the repo shows a measurement for the Data API.
- Tonight is not at risk from the 60 s cap, because the build takes about 10-15 s. The watch is the problem: at 120 s it warns at 72 s (60%) and 96 s (80%). If the real ceiling is 60 s, both warnings come **after** nights have already started failing. Gap 2 of this change exists because the alarms did not protect the copy. The spec scenario "a copy that takes 10 to 100 seconds … finishes" (spec.md:39-40) is not proven either.
- Fix:
  - (a) Use `statement_timeout = '55s'` (or 60s), `DEFAULT_STMT_MS = 55000` (or 60000), and change the spec scenario to "10 to 50 seconds". The 18 Dec copy is still only about 19% of that.
  - (b) Add a CI proof through the real local Data API. ci.yml:868 does not exclude `rest` or `kong`, so PostgREST runs at 127.0.0.1:54321. In ci_drill.sh or a new small step:
    - Set `alter role authenticator set statement_timeout = '2s'; notify pgrst, 'reload config';`.
    - Create a throwaway `public._t169_probe()` with `set statement_timeout = '55s'` and `pg_sleep(3)`, granted to service_role.
    - Call `curl -s -o /dev/null -w '%{http_code}' -X POST $API/rest/v1/rpc/_t169_probe -H "apikey: $SERVICE_ROLE_KEY"` and expect 200. The key comes from `supabase status -o env` and is a local, non-secret key.
    - Run the same call against a twin function without the setting and expect 500 with 57014. This proves the 500 → 57014 mapping and the hoisting.
    - Then call `rpc/hq_backup_snapshot` the same way and check that the copy ends in `}`.
  - (c) Task 5.1: also read the live PostgREST version. Use the dashboard (Settings → Infrastructure, his personal window) and write it in the gate. If it is below 12.2, stop and go back to the design.

## A: fix now

**A1. The privacy promise "never details" can break.** In backup.js:192 the body is cut to 400 characters **before** `JSON.parse`. PostgREST writes error keys in the order `code, details, hint, message`, so `details` comes before `message`. If the body is over 400 characters (long details), the parse fails. The fallback at backup.js:174 then keeps the first 80 raw characters, which are `{"code":"…","details":"<row values>…`. Those characters go into the Worker log and the KV status. The test (backup.test.mjs:130) uses a short body, so it never reaches this path. Fix:
- Parse the full text, capped at about 64 KB, not at 400 characters.
- In the fallback, if the text starts with `{`, pull only `"code"` and `"message"` with a regex, or return `''`.
- Add a test with `details: 'x'.repeat(600) + 'Asha'` that asserts "Asha" never appears.

**A2. The cause is inferred, but the plan calls it proven.** design.md:27 says "Proven: the copy failed at the 8 s line … every other cause ruled out". That is not proven, because the database log was not read (design.md:24-25). Other causes also return HTTP 500 through the Data API. Examples are 53200 out of memory (0135 rebuilds the whole copy as an in-memory tree for each of the 121 tables, on a small instance) and 54000. Fix:
- Add task 5.0, read-only: the Supabase Logs Explorer postgres log for 18-20 Dec 21:29-21:32 UTC, filtered on ERROR. It should show 57014 on `select … hq_backup_snapshot`. This is one read in his personal window, and it belongs before the live yes.
- Until that read is done, change "Proven" to "very likely (the database log is not read yet)" in design.md, the proposal owner summary ("the database stopped it") and OWNER-INBOX ("so from 18 Dec every night went over 8 s and was stopped").
- If the log shows something other than 57014, 0169 alone will not save tonight.

**A3. The "square of the size" root cause is wrong.** This affects the owner summary, Gap 1, the 0169 header and the "three weeks" claim.
- `tabs := tabs || jsonb_build_object(…)` (0135:59) walks the copy built so far once per table. The total work is about (number of tables) × (copy size), which is **linear** in the data size for a fixed 121 tables, with a big constant: the big `gym_*` tables sort early, so roughly 100 later tables re-walk them. It is quadratic in the number of tables, not in the data.
- The numbers agree: +27% size (11.9 → 15.2 MB) against +36% read time, and that read time includes the download.
- So "time grows with the square of the size" (0169:11-12, proposal.md:10, :16, :47-48; test 0169:6) and "a raised limit alone would be used up in about three weeks" (proposal.md:47-48) do not follow. At linear growth, 120 s would last about 60 days at 2.5 MB/day, and 55 s about 25 days.
- The one-pass rebuild is still right, because it removes most of the walking. Its benefit is a constant factor that grows with the table count, and it has never been measured.
- Fix: correct the words (B in size, but the owner reads them, so before the summary goes to him). Also see A4.

**A4. The performance claim for part 2 has no proof, which breaks the change's own new rule.** Gap 1 proposes a new critic item: "give its time at today's live size and at 10x". This change gives no timing for the new build at any size. The CI database has a few rows, so the 0169 test proves equal output, not speed. Fix: add a CI timing check, either in the 0169 test or as a separate CI-only script:
- Fill one bytea-free test table with about 15 MB of jsonb rows and about 30 small tables that sort after it.
- Time `pg_temp.build_0135()` against `_hq_backup_build()` with `clock_timestamp()`.
- Print both times in the RESULT line. Assert the new one is not slower and is at least, say, 3× faster.
- Doing this at 10× (about 150 MB) also shows the memory headroom (see C2).

**A5. The keep-for catch-up on the first good night has an 8 s limit and four nights of backlog. "It catches up by itself" is unproven.**
- worker.js:231-243 runs `hq_keep_rules_run` only after a good backup. Its own `set_config('statement_timeout','120s', true)` (0167:617) has no effect: the statement's timer is already set, and PostgREST hoists only `proconfig`. So it still has the 8 s limit.
- A 57014 is a query cancel, which plpgsql `when others` does **not** catch. That means the whole call fails, not one rule.
- After nights 18-21 Dec were skipped, the first run deletes four nights of rows at once. This is privacy, because data is kept past the notice's limits, and it sits in the same Full lane.
- The proposal itself says the identical one-line fix applies (proposal.md:59-60). Fix, either:
  - (a) add `alter function public.hq_keep_rules_run(timestamptz) set statement_timeout = '55s';` to 0169, plus a test check (one line, same mechanism, same proof, same live yes), or
  - (b) at minimum, add to task 5.3: read the HQ log line "[hq-cron] keep-for clean-up done" or "failed" for that night, and give it a tracker row if it failed.

## B: words and tidy-up

- **B1.** The deadline dates disagree. design.md:15 says the copy "goes from about 23 Dec 21:30 UTC". OWNER-INBOX F463 says "after about 21:30 UTC on 24 Dec" and its title says "expires about 25 Dec". Use one date everywhere: the 6-day lifecycle from 17 Dec 21:30 UTC gives about 23 Dec 21:30 UTC.
- **B2.** "10.5 s of 8 s" (proposal.md:98) and "grew past that (10.5 s on 17 Dec)" (BACKUP-RESTORE.md:32) read as if a copy over 8 s succeeded. readMs includes the download (backup.js:209), so the database's own time on 17 Dec was under 8 s. Say "10.5 s including the download; the database part was under 8 s".
- **B3.** Task ordering is a hard rule here. Deploy HQ (5.2) **only after** 0169 is live (5.1). The new 120 s/55 s default turns off the time warning, so deploying before 0169 hides a real 8 s risk. Write this in 5.2.
- **B4.** The R2 bucket lock refuses overwrites for 6 days. Add to tasks: never use "Trigger scheduled event" or a manual run after 18:30 UTC (00:00 IST) on the day of the night run. Such a run writes `snap/<tomorrow's day>/part/0`. The 21:30 UTC run then cannot overwrite it ("copy cut short or not stored"), and an unfinished manual copy with no meta would block the night.
- **B5.** Task 5.5, "Close GitHub issue #1": outage.mjs:173/211-213 closes it by itself once /backup/status is fresh. Change the task to "check that the watch closed it, and add a comment with the dated reads", so there is no race or double close.
- **B6.** Test 0169 check 2a compares jsonb with `is distinct from`, which treats 1.50 and 1.5 as equal. Also compare `new_c::text is distinct from old_c::text`, which proves the bytes are identical. That is what "the same copy" promises to restore.mjs and to the size numbers.
- **B7.** The spec scenario "negative: the limit is only on the backup call" (spec.md:42-44) has no check. Add a check that `_hq_backup_build`'s `proconfig` has no `statement_timeout`, and that no other `hq_*` function gained one. Also fix the spec words "equal apart from nothing (takenAt is the same moment)" to read "equal, including takenAt (same transaction)".
- **B8.** The "fails on main" proof for the dbWhy tests (task 2.2) is an import error that reddens the whole file. That is acceptable, but say so. The meaningful red is the error words.
- **B9.** `dbWhy` on a real Cloudflare 5xx HTML page: removing tags leaves the `<style>` and `<script>` text first, so the 80 characters may be CSS. Before removing tags, drop `<style>…</style>` and `<script>…</script>` and prefer the `<title>`.
- **B10.** The worktree is one commit behind origin/main (cad85052d, R-1099). `git diff origin/main` shows .gitattributes, land.yml and faultlog_merge.py as deleted. Rebase onto origin/main before pushing land/ so the push never reverts R-1099.
- **B11.** The Postgres `message` could itself carry a value in rare errors (for example `invalid input syntax for type …: "<value>"`). This is unlikely for a read-only build, and the KV status and Worker log are private (`/backup/status` shows no error text, backup.js:315-320, and apps/hq backupLine never shows it). The design should say this rather than implying `message` is always free of values.
- **B12.** Task 5.4 says "set KV drill/last". Name the exact command (wrangler kv key put on the HQ BACKUP namespace) and the value shape `{at, ok, day}`, so a medium builder does not have to decide.

## C: later changes

- **C1.** `streamParts` checks every byte for white space. The HQ comment says a run has 10 ms of CPU, which is the free plan. CPU per copied MB was never measured against the 10 ms limit at 10× size.
- **C2.** Memory at 10×: both builds materialise the whole copy as jsonb inside the database, and the new one briefly holds the arrays, the aggregate state and the result together. At a 150-200 MB answer, which the watch allows up to 200 MB, a small instance may run out of memory before the time limit is reached. A streaming or per-table design (one call per table group inside one snapshot via `pg_export_snapshot`) is the long-term route.
- **C3.** The test-gym clean-up (100 a night) is falling behind the growth. This is already listed as its own row. Agreed.

## Checked and fine (with evidence)

- **plpgsql semantics:**
  - `unnest(names, vals) as u(n, v)` is a multi-argument unnest in FROM (PG 9.4+) and zips by position. The two arrays are always the same length (0169:64-65), and so are bnames and bvals (0169:60-61).
  - `array_append` on a `jsonb[]` local is in place (an expanded array) in plpgsql.
  - `names` is an unreserved keyword and is fine as a variable.
- **STABLE kept** (0169:29). EXECUTE inside a non-volatile plpgsql function uses the caller's snapshot, as 0135 did. The door (0135:72-85) is unchanged. `alter function … set` keeps `search_path=public` (test 1b checks this). security.sql:204 still passes because `search_path=` is still in `proconfig`.
- **Same copy as 0135:**
  - Keys: format, takenAt, counts, b64, authUsers, authIdentities, tables.
  - Empty tables give `[]` and count 0. No bytea tables gives `b64` `{}`. Zero tables give `{}` for all three through `coalesce(jsonb_object_agg …, '{}')`, which matches 0135's `'{}'` start values.
  - Relation names are unique within `public`, so there are no duplicate keys, and jsonb sorts keys, so order never mattered.
  - The audit row's tables and rows are unchanged.
  - restore.mjs and ci_drill.sh read the same document.
- **Regex 3a** `'\m(\w+)\s*:=\s*\1\s*\|\|\s*jsonb_build_object'`: Postgres AREs support `\m` and back-references `\1`. It matches 0135's `tabs   := tabs   ||` (0135:59) and does not match the new body.
- **`supabase db lint --level error`** (ci.yml:871): no unused variables, no ambiguous names, valid static SQL. The test file is not linted.
- **The tests fail before and pass after:**
  - 0169 test: 1a and 3a fail before. 2a, 2b-d and 4a-d pass on both, so check 2 can only prove equal output.
  - backupWatch.test: the 75 s, 105 s and 10.5 s rows fail with an 8000 default (937%, 1313% and 131% all give 80).
  - backup.test: the F463 tests fail on import before and pass after. The old `/answered 500/` test (backup.test.mjs:104) still passes, because `dbWhy('oops')` gives "gym server answered 500 (oops)".
- **No other test or page asserts the old 8000 default or the old error words.** I grepped apps/hq, apps/dashboard/e2e and scripts/watch. hq-backup-uat stubs the lines, apps/hq/test/logic.test.mjs:463 tests only the wording, and watch.test.mjs reads only `/backup/status`.
- **Cloudflare Cron wall time is 15 minutes** (Workers limits page). No fetch timeout is set in copyGym, so a 55-120 s call is not cut off by the Worker.
- **Agreed-behaviour lock** (one moment, 7 days, the Worker never deletes, 03:00 IST, the drill): nothing breaks it. ADDED requirements are correct, because there is no main `nightly-backup` spec in openspec/specs. 0135 is live (live-db.json:42), so 0169's "apply after 0135" holds.
- **Privacy of `/backup/status`:** unchanged (backup.js:315-320).
- **Migration number 0169 is free.** origin/main ends at 0168, and no remote branch has a `0169_*` file (I checked every ref under refs/remotes).

## Answers (planning chat, 21 Dec 2026)

- S1 fixed: 55 s (not 120 s) on the door and DEFAULT_STMT_MS 55000; new CI check scripts/backup/ci_timeout_check.sh
  (ci.yml database job): service_role 2 s, plain 3 s call -> 500 57014, own-limit twin -> 200, real hq_backup_snapshot
  held 3 s by a lock -> 200 whole copy. Task 5.0 reads the live PostgREST version before the yes.
- A1 fixed: the refusal is read whole (64 KB); cut-off JSON gives only code and message by name; tests with 700-char
  details first, cut-off JSON, and "Asha" never kept.
- A2 fixed: "very likely" in proposal, design, migration header, tracker; task 5.0 reads the Postgres log first.
- A3 fixed: wording is now "about (tables) x (copy size)"; the "three weeks" claim removed.
- A4 fixed: test check 5 times 0135's body against 0169's with a 5 MB table first; at least 3x.
- A5 fixed: hq_keep_rules_run gets the same 55 s in 0169 (test 1c); task 5.3 reads its log line.
- B1 23 Dec 21:30 UTC everywhere. B2 "download included" said. B3 order 5.1 then 5.2 (and in backupWatch.js comment).
  B4 no hand run after 18:30 UTC (backup.js header, BACKUP-RESTORE.md, task 5.3). B5 task 5.5 checks the watch closed it.
  B6 text compare (2b). B7 spec words fixed; "no limit on the build" checked (1d); "only these two" dropped as a test
  (a future migration may rightly add one). B8 said in task 2.2. B9 title, style and script handled. B10 rebase in 4.1.
  B11 said in design D3 and BACKUP-RESTORE.md. B12 exact command in 5.4.
- C1-C3: out of scope, listed in the proposal (test-gym clean-up row; CPU and memory for a later change).

## D8 critic (22 Dec 2026, goldfish, task 6.2)

11 finds, all folded into design D8: 4 serious (function time limit ignored in the SQL editor -> each Run sets it; the kept-gym count check would always fail -> fixed id list + snapshot check; no-phone members could be real Google sign-ins -> no signins, no profiles, short-lived rule; empty staff passed the staff check -> short-lived rule covers no-staff gyms), 6 should-fix (branches, batch size 100/250/500 and unindexed keys read, D1 and Storage leftovers, vacuum, fallback only if the 23 Dec folder is empty and two HQ deploys with his yes, kept-gym counts before and after), 1 minor (triggers do not block; set forgeai.hq anyway).
