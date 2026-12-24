# Design: f467-robot-gyms-go

## Evidence (read only, counts only; how it was before this change)

- Live, 23 Dec 2026 02:45 UTC: 91 gyms, all but 2 named "QA ..."; 0 is_test, 0 is_demo. Every "QA ..." gym over 1 hour old
  matched `_robot_gym_ids()`; 27 were younger. The rules took 11 ms.
- Live, 23 Dec 02:52 UTC: 96 gyms, 0 robot gyms over 7 hours old. Busiest hour: 32 new robot gyms. About 320 a day that day; 438 in the day before 22 Dec; 3,212 removed since 3 Dec, so about 160 a day on average.
- hq_audit: 2,821 rows, 664,836 bytes; a remove_robot_gyms row is 278 bytes; append-only, kept 2 years, in the copy.
- Copy: 4,628,770 bytes read in 4,056 ms of 8,000 (22 Dec 21:30 UTC). About 7 KB per robot gym.
- Longest robot job: 330 to 360 minutes (workflow timeouts), so 7 hours never takes a gym from a running test.
- pg_cron is live (0125): mettleup-copy-trash-purge, mettleup-fee-due-alerts.
- `hq_gyms` on live returns, per gym, `public._hq_gym_counts(g.gym_id) || jsonb_build_object('isTest', g.is_test, 'isDemo',
  g.is_demo)`. HQ hides a gym when isTest or isDemo is true (apps/hq/public/logic.js testKind), in the list (app.js) and in
  "new gyms to check" (newGymsToCheck).
- Gym makers in .github/workflows/ios.yml (8 places) and apps/mobile/qa all use names and owner numbers the rules know,
  except the unused default "QA Journey Gym" in xj_server.py `new-gym`.

## Decisions

- D1 One rule list. `_robot_gym_ids` stays the only place that says what a robot gym is, now
  `_robot_gym_ids(p_age interval default interval '1 hour')`. Body = the 0172 body with these changes:
  - `g.created_at < now() - interval '1 hour'` becomes `g.created_at < now() - p_age` (a null age matches nothing);
  - after `g.paid_until is null`: `and g.plan is null and g.billing is null` (a lifetime plan has no end date);
  - a maker, added: `and (exists (select 1 from public.gym_staff s where s.gym_id = g.gym_id) or exists (select 1 from
    public.gym_owner_keys k where k.gym_id = g.gym_id))`. The kept staff rule already says every staff phone is a robot's.
    Real sign-up always writes a staff row. A gym with an owner key and no staff row comes from demo_start_gym: our tests,
    the website demo, or the panel's "turn on the shop" (startDemoGym). See "Risk taken" below;
  - staff rule, added: a `phone_waiting` that is not one of the 6 robot numbers also refuses the gym;
  - no real number anywhere. "Robot number" for people = last 10 digits match `^(987650|900000)`, the two made-up ranges the
    tests use. It replaces `not like '987650%'` for gym_members.phone and checkin_phone, and is added, as one `not exists`
    each, for: crm_records of any kind with a non-empty `data->>'phone'`; member_pending_phones.phone; join_tickets.phone;
    gym_self_joins.phone; gym_phone_links.phone; gym_page_asks.phone.
  - The three "touched over a day after it was made" lines stay. They only matter for a gym older than a day, so they do not
    protect anything in the timed job and are not promised to the owner.
  Live read 23 Dec 03:09 UTC: all 103 "QA ..." gyms pass every added rule (52 with robot staff, 51 with a key only).
- D2 The tool gets the same age: `hq_remove_robot_gyms(p_limit int default 100, p_dry boolean default true, p_age interval
  default interval '1 hour')`, with `set lock_timeout = '3s'` on the function. New first check after LIMIT: `if p_age is
  null or p_age < interval '1 hour' then raise exception 'AGE'; end if;`. Both calls of the rules inside pass p_age. The
  audit row keeps its actor and action and gets: `reason` = `'Deleted ' || n_gyms || case when n_gyms = 1 then ' fake gym' else
  ' fake gyms' end || ' made by our test robots'` (HQ's log page shows the reason), and `detail` = deleted, accessLogDeleted,
  codes (every deleted join code, comma separated, read before the delete in list order). firstCode and lastCode stay in the
  answer and leave the detail. The old versions are dropped first (`drop function if exists
  public.hq_remove_robot_gyms(int, boolean); drop function if exists public._robot_gym_ids();`): two versions with defaults
  would make a plain call ambiguous. The header of 0172 gets one line: "REPLACED BY 0174. Do not run this file again."
- D3 The timed job: pg_cron job `mettleup-robot-gyms`, schedule `20 3,9,15,21 * * *` (UTC), command
  `select public.hq_remove_robot_gyms(300, false, interval '7 hours')`. 21:20 UTC is 10 minutes before the nightly copy
  (21:30). Unschedule-then-schedule block as at the end of 0125, strict (no pg_cron, no migration).
  - Why 4 times a day: an hourly job gives the copy the same size, because the 21:20 run is the one that counts, and
    writes 6 times more audit rows. With the codes the log grows about 1.2 MB a year at 320 gyms a day, 0.7 MB at 160, in a
    copy that must stay under about 9 MB.
  - Why 300: the busiest hour seen (32) times 6 is 192. A bigger backlog goes over the next runs.
  - A run that finds nothing writes no audit row (0172 returns first). A run that fails (CHANGED, MISMATCH, a lock over
    3 s) undoes itself and the next one tries again. pg_cron never starts a second run of a job that is still running.
- D4 HQ hides robot gyms at read time, for their first 14 hours. In `hq_gyms`, `'isTest', g.is_test,` becomes `'isTest',
  (g.is_test or (g.created_at > now() - interval '14 hours' and g.gym_id = any((select public._robot_gym_ids(interval
  '0'))::uuid[]))),`. A working clean-up takes every robot gym by 13 hours (7 + 6), so one that shows on HQ means the clean-up
  stopped: no new warning is needed and hiding never covers up a breakdown. The inner select runs once per call, not once per gym. No
  HQ deploy, no write, no stored mark. A gym that stops matching (it pays, a real person joins) shows again on the next
  load. Patched on the live text with the 0120 `pg_temp.swap` way: exactly 1 hit, else the whole file stops; skipped when
  the text already holds `_robot_gym_ids`.
- D5 A test cannot make a gym the server does not know.
  1. At run time: `ROBOT_GYM_NAMES` (the 12 names) in xj_server.py. `new-gym` there and `make` in qa_gyms.py print "NOT A ROBOT
     GYM NAME: '<name>'. Add it to _robot_gym_ids (0174) first." and return 1 before calling the server. uat_gym.py goes
     through `new-gym`, so it is covered.
  2. scripts/ci/test_test_gym_mark.py is rewritten. It reads the 12 names and 6 staff numbers from the newest migration that
     defines `_robot_gym_ids`, and checks: ROBOT_GYM_NAMES holds the same names; `OWNER_PHONE` (xj_server.py), every number
     in `TRAINERS` (uat_gym.py) and every literal `p_phone` at a gym maker is one of the 6; every literal p_gym_name or p_name at a maker
     is one of the 12.
  3. Every quoted text in apps/mobile/qa/*.py, *.sh and .github/workflows/*.yml that is, as a whole, `QA [A-Za-z -]*(Gym|GYM)( [A-Z])?`
     must be one of the 12. One exemption by file and text: "QA Gym" in run-device-qa.sh, a push title. (Run on the repo 23 Dec: the
     only other miss is xj_server.py's unused default "QA Journey Gym", fixed in 3.1.)
  4. A maker with no literal name is allowed only in qa_gyms.py and xj_server.py, where rule 1 holds; any other file fails.
     So does a line that names a maker outside a plain call. Subfolders of apps/mobile/qa and .js/.mjs files are read too.
  5. One exemption: "Iron Temple Fitness" in run-store-shots.sh, which must be renamed by `owner_rename_gym` to one of the 12
     names later in the same file (D10).
  6. HQ's logic.js, hq_purge_qa_gyms and qa_gyms.py still hold no name pattern.
- D6 No phone test step changes. The marking calls stay (they do nothing without the key). qa_gyms.py and xj_server.py get the
  name refusal, words and one default name; run-store-shots.sh gets the rename of D10.
- D7 A robot gym lives at most about 13 hours. Anyone who needs a test gym for longer uses Crispy Curves or a gym with
  another name; the docstring of qa_gyms.py says so.
- D8 Undo on live, written in full in 0174's header: `select cron.unschedule('mettleup-robot-gyms');` stops the deletes at
  once; the swap block with its two texts exchanged shows robot gyms again. If a real gym is ever hidden by mistake: unschedule
  first, then add its join code to the kept codes in `_robot_gym_ids` by a new migration. Giving the gym another name also
  takes it out of the rules at once. Deleted gyms are not brought back; the audit codes say whether this job took a gym.
- D10 Store pictures: run-store-shots.sh makes "Iron Temple Fitness" because the picture shows that name, and the website demo
  uses it too, so the rules must not know it. After `run_flow store-d` the script calls `owner_rename_gym` with the `ownerKey`
  it got and the name "QA Test Gym" (key masked, never printed). The clean-up then takes it. This replaces the `qa_gyms.py mark` line. A run
  that dies before the rename leaves one gym on HQ's list, where it is seen.
- D9 Industry practice: short-lived test data on a shared server is removed by a server-side job with an age limit, so a
  crashed or old test client cannot leave it behind.

## Risk taken

A gym made by the panel's "turn on the shop" is deleted after 7 hours when its name is exactly one of
the 12 robot names and no real phone is in the places the rules read. The rules do not read the phones on shop orders
or in gym_challenge_hits. Such a name ("QA UAT Gym") is not one a real gym picks, so no rule is added for it.

The website demo does not carry this risk: its name is fixed (Iron Temple Fitness) and the rules skip a gym marked as a demo.

## Impact map

| touched part | also used by | still-works scenario | test or flow that proves it |
|---|---|---|---|
| `_robot_gym_ids` (0174) | `hq_remove_robot_gyms`, `hq_gyms` | still works: a plain call of the robot-gym tool keeps its 1 hour age and every neighbour gym | supabase/tests/0172_remove_robot_gyms.sql (hq_remove_robot_gyms, 21 neighbours) and 0174 checks (hq_gyms) |
| `hq_remove_robot_gyms` (0174) | the hand-run deletion SQL in docs/qa/live-db-changes.txt | still works: a plain call of the robot-gym tool keeps its 1 hour age and every neighbour gym | supabase/tests/0172 calls, the same SQL shape run by hand |
| HQ System page (not changed) | HQ gym list | still works: HQ's list and counts for real, demo and marked gyms; System counts every gym as today | supabase/tests/0026 (hq_system counts) |
| run-store-shots.sh | store pictures flow store-d | still works: the store pictures show Iron Temple Fitness and that gym is cleaned up later | scripts/ci/test_test_gym_mark.py (store-shots rename after store-d); next store picture run |
| `hq_gyms` (0174) | HQ gym list, HQ "Needs you" new gyms count, deploy/hq/api.js | still works: HQ's list and counts for real, demo and marked gyms | supabase/tests/0120, 0026, 0030; apps/hq/test/logic.test.mjs; deploy/hq/hq.test.mjs (gyms list, needs count, api) |
| pg_cron jobs (0174) | mettleup-copy-trash-purge, mettleup-fee-due-alerts | still works: the two older timed jobs keep their times (copy-trash-purge, fee-due-alerts) | supabase/tests/0174 check on cron.job; live read in task 4.4 |
| The nightly copy at 21:30 UTC | HQ backup watch, restore drill | still works: the nightly copy after a clean-up is good (backup watch and restore unchanged) | CI restore drill; live /backup/status read in task 4.5 |
| `hq_purge_qa_gyms` (not changed) | HQ nightly clean-up | still works: the nightly clean-up deletes only marked gyms | supabase/tests/0120 checks 4 |
| scripts/ci/test_test_gym_mark.py, its ci.yml step | every push's quick checks, pre-push step list | still works: the quick step runs on every push and names what it reads | scripts/ci/test_step_reads.py |
| qa_gyms.py, xj_server.py words | run-device-qa.sh, run-journeys.sh, run-conditions.sh, uat_gym.py | still works: test runs make and list their gyms as before (device-qa, journeys, conditions, uat_gym) | scripts/ci/test_test_gym_mark.py (it runs uat_gym.py setup, qa_gyms.py make and cleanup, and reads the list); the CI journeys jobs of the landing run |

## Who sees what

| Role | Sees | Can do |
|---|---|---|
| Owner on HQ | Real gyms only; robot gyms after "Show test and demo gyms" | Same as today |
| Gym owners, staff, trainers | Nothing new | Nothing new |
| Members | Nothing new | Nothing new |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| A robot makes a gym | Nobody | HQ hides it on the next load | none needed | at once |
| The timed job deletes robot gyms | The owner, if he looks | HQ log, Reason: "Deleted 80 fake gyms made by our test robots" (What says "remove_robot_gyms" until the next HQ deploy brings the words of task 3.3) | none needed | same minute |
| The clean-up stops working | The owner and Claude | HQ gym list and "new gyms to check" show robot gyms again; later the backup line at 60% and 80% | existing HQ count and line | 14 hours after a gym was made |

## Source of truth and refresh

What a robot gym is: `_robot_gym_ids` in the database, read live on each HQ load and each clean-up. Android and iPhone:
not involved.
