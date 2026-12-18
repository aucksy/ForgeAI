# Landing train (F406 change 11): land ready branches together, stop wasted re-checks and false reds

## Mentor view

- **Right problem? Yes.** The preview-builds change (F408) waited 17 hours to reach main (it landed at 03:35 UTC on
  18 Dec). The code was not the slow part. The robot re-ran the code checks 9 times. Seven of them started
  while the phone tests still ran, so they bought nothing. Then the robot slept 1 h 31 m with the branch green,
  because nothing woke it. A phone-test rule counted the app's normal "server did not answer" line as a crash. On
  17 Dec that turned 4 phone jobs red on 3 branches, and each red cost a 2 to 6 hour re-run. Someone also cancelled
  an owner-phone run at 19:44 with no name. That cost about 1 h 13 m.
- **Who gains?** Every change now lands through the robot, so every future change gains. Members see nothing.
- **Simpler way?** Five of the six fixes are small: hold the rebase while phones run, the exact allow rule, the
  self-wake, the named cancel, and the missing fault rows. Batching is the one big piece. Build the small ones first
  and land them. Build batching on top.
- **Not building:** a paid or keyed timer (free self-wake first). Any excuse for the "database call rejected" line
  (it may be a real app bug). Testing a second batch on top of a running one (one batch at a time keeps it simple).
- **Risks and guards:**
  - A red batch is split, and each split costs one more check run. With phone tests in it, that is hours. Guard: a
    branch joins a batch only after its own phone tests pass, so a batch red should be a real clash. My
    recommendation: re-run only the failed check once before splitting, so a flaky test never splits good branches.
  - A lone ready branch may wait up to 30 minutes for company. That is the price of fewer runs.
  - The allow rule could hide a real outage. Guard: exact text, only our two addresses, only "no answer", only in
    parts that passed, at most 2 events per test piece. A 3rd event fails the piece.
  - The machine-wait change (change 10) changes the same robot and phone-run files. Build on top of it. The design
    reads its full design first.
- **Serious find in the same family:** GitHub's timers in this repo fire about 4% of the time. The robot's timer
  started 24 runs ever (about 600 were due). The outage alarm started 6 of 180 due on 17-18 Dec. This change stops
  the robot needing its timer. The outage alarm still needs one, and it guards members. My recommendation: a linked
  change next that runs the outage check from a timer that fires (Cloudflare's).
- **What it saves (estimate from the run records, not proven yet):** about 3 of the 17 hours at once (the 1 h 31 m
  sleep, and 1.5 to 2 hours of serial re-checks after the phones passed). Seven code-check runs per long branch. And
  8 to 24 hours of phone machine time on a day like 17 Dec. Most of the rest was the phone tests themselves (the
  machine-wait change's area) and the "database call rejected" red (a possible app bug).
- **My recommendation:** build it as decided, in two pushes: the five small fixes first, batching second.

## Owner summary

**What you asked (17 Dec 2026, 18:29 IST):** "Man, I need this testing framework ready as soon as possible, so you
don't have to wait for me to start builds and all. Just do it. Just get it done."

**What went wrong:** the preview-builds change took 17 hours to reach main. The robot and two faulty test rules caused
most of it, not the code.

**My view:**
- Right problem: wasted re-checks, a sleeping robot, false red runs and a cancel with no name.
- Five small fixes land first. Checking up to 6 ready branches together lands second.
- Not built: a paid timer, or any excuse for the "database call rejected" line.

**What changes:**
- For you: test builds and releases reach you sooner. A phone run goes red only for a real problem. Every cancelled
  robot phone run shows who cancelled it and why.
- For build chats: a branch is not re-checked while its phone tests run. A clash with main is reported early. Up to 6
  ready branches land together, at most every 30 minutes. A red batch is split to find the branch that broke it, and
  the others land.
- Members, gym owners, staff, trainers and HQ: nothing changes in any app.

**Who sees what**

| Who | What they see | What they can do |
|---|---|---|
| You | Fewer false red runs. A "server fallbacks" count on each phone run. The name and reason on every cancelled robot phone run. | Nothing new. A cancel on the GitHub website still works; the robot logs it as "no name given" so it stands out. |
| Build chat, branch waiting for its phone tests | "Waiting for phone tests: no rebase until they pass." A clash with main within 30 minutes. | Fix a clash early. Cancel a robot phone run only with the named cancel command. |
| Build chat, branch ready to land | "In batch 12 with 3 other branches", then "Landed in batch 12". | Nothing. |
| Build chat, branch broke a batch | "Batch 12 was red. Your branch broke the code checks. The other branches landed." | Fix and push. The branch joins a later batch. |
| Members, gym owners, staff, trainers, HQ | Nothing changes. | Nothing changes. |

**Other side**

| When this happens | Who must know | What they see | How they are told | How fast |
|---|---|---|---|---|
| A batch lands | Each branch's build chat; you | Which branches landed, and main's new commit | Robot run summary and log | Within 300 s of the last check |
| A batch is red | Each branch's build chat | "Splitting batch 12", then which branch broke it | Robot run summary and log | One check run per split; at most 3 splits for 6 branches |
| A clash with main is found | That branch's build chat | "Clash with main: rebase by hand. Nothing was pushed." | Robot run summary and log | Within 1,800 s |
| A test part logs the normal fallback line and passes | Whoever reads the run | Part green; "Server fallbacks: 1" | Phone-run summary | At run end |
| A test piece logs a 3rd fallback event | Whoever reads the run | Piece red: "Server or network down?" | Phone-run summary and red label | At run end |
| A robot phone run is cancelled with the named command | The robot; the branch's build chat | "Cancelled by (who): (why)" | The cancel's record and the robot log | Within 60 s |
| A plain cancel is tried (after your yes) | The chat that tried | A refusal that names the cancel command | Guard message on this laptop | At once |
| A branch waits and nothing will wake the robot | The robot | "Next sweep armed for (time)" | Robot log | Within 1,800 s |

**Before and after words (no new design):**
- Phone test, before: red, "CAUGHT ERROR ... our server address ... failed (no answer)". After: green, and the summary
  says "Server fallbacks: 1 (the app moved to its next address)."
- Test report, before: a red "UNKNOWN ... the screen shows nothing readable" row for an information-only check.
  After: "INFO: information only, never fails the run."
- Robot, before: it rebases and re-checks a branch every time main moves. After: "Waiting for phone tests: no rebase
  until they pass."

**Cost:** no money, no new service, no key. The robot holds at most one waiting job to wake itself.

**Proven?** Not yet. Each fix gets a test built from the real 17 Dec lines and runs. It fails before the fix and
passes after, with a wrong-case test beside it. Then a live proof on GitHub: a batch of test branches lands, a forced
red splits, a named cancel shows its record, and the robot wakes itself with nothing running.

**One question:**
1. **A cancel guard on this laptop.** What it is: a check that refuses a plain cancel of a robot phone run and points
   the chat to the named cancel command, which records who cancelled and why. Why now: on 17 Dec someone cancelled
   the owner-phone run of the preview-builds change at 19:44 with no name. The re-run cost about 1 h 13 m, and nobody
   can tell who did it. Option A: add the guard. It changes how Claude chats work, so it needs your yes by name. It
   costs nothing. Option B: no guard. The named command still exists, but a chat can still cancel without a record.
   My pick: A, because the command alone does not stop the next silent cancel. It is built either way and stays
   switched off until your yes.

## Why

The robot, not the code, is the slow step when many build chats push land/ branches at once. Evidence (research note
c11-research.md, 18 Dec 2026; run data from gh, times UTC):
- F408 (land/preview-phone-builds) took 17 h to land. Its phone runs ran 10:57 to 23:06. Its code checks ran 9 times
  (8 h 43 m in all): runs 50048124274, 50058268032, 50134522015, 50150241060, 50159412425, 50170251243 and
  50177752971 started while the phones still ran; 50199734073 and 50216878887 were needed because main moved.
- The app's designed fallback line "[ForgeErr] our server address ... failed (no answer)" is counted as a crash. On
  17 Dec it alone turned 4 phone jobs red (runs 50012002281, 50036724269, 50056730557 twice) and helped turn a 5th red
  (50036727912). An info-only check (the R-688 "L1F forced sideways" check) shows as a red UNKNOWN row.
- The robot's 15-minute timer almost never fires (24 runs ever, about 600 due). Nothing woke the robot from 23:43:40
  (F408 green) to 01:14:15.
- Attempt 2 of run 50036727912 (owner phone) was cancelled at 19:44:00 by an unknown chat or person. GitHub keeps no
  record of who cancels in a personal repo.
- The time-lost rule was broken: the F408 and land/start-as-new-member reds have no rows, and TF-124 (the first red
  of this class) is labelled a cloud-machine fault, only on land/flaky-fence.

## Root cause

### G1. Re-checks while the phone tests ran
- **What he saw:** F408 waited 17 h. The robot ran its code checks 9 times; 7 started while the phone tests still
  ran, and each was made stale by the next landing on main.
- **Stage that should have caught it:** the user-state matrix of the plan that made landing wait for the phone tests
  (phones-before-landing, 16 Dec).
- **Why it missed:** that plan held the two decisions that land ("land", "rebase_land") but not "rebase". Why: its
  matrix listed member-style states, not every robot decision against every phone verdict. Why: no rule asks a robot
  or gate plan for a full decision-by-verdict table. Process cause: no rule.
- **Gap type:** an automated actor's decision-by-state pairs are not all listed, so one pair keeps doing what the plan
  meant to hold.
- **Register:** check D:/Brain/Dev-Framework/gap-register.md for this type, then add a row naming landing-train.
- **Fix to the stage:** every robot or gate plan carries a table of every decision against every verdict, with the
  expected result and one unit test per cell.
- **Re-run on the old plan:** the table gets a "rebase while phones wait" cell. Its expected "hold" fails against the
  old code, so the gap shows before any build.

### G2. A timer that almost never fires
- **What he saw:** F408 was green at 23:43 and nothing landed until after 01:14.
- **Stage that should have caught it:** the wake design and the verify step of the plans that leaned on the 15-minute
  timer as the safety sweep (the timer change R-1068, 17 Dec; change 7b, robot-starts-after-phones).
- **Why it missed:** they assumed GitHub starts scheduled runs on time. Why: nobody counted runs fired against runs
  due. Why: no rule asks a plan to prove a platform promise from run records. Process cause: no rule (tool blind).
- **Gap type:** a platform promise (a timer or an event) is assumed and never measured.
- **Register:** check, then add a row.
- **Fix to the stage:** a plan that relies on a timer or an event shows its fired-against-due count from run records,
  and verify counts it again after landing.
- **Re-run on the old plan:** the timer plan would show 24 timer runs ever against about 600 due, so the gap shows.

### G3. The app's normal fallback line counted as a crash; an info-only check shown red
- **What he saw:** on 17 Dec phone runs on 3 branches went red with "CAUGHT ERROR" for a line the app writes by
  design when one server address does not answer. Each needed a 2 to 6 h re-run. A red "UNKNOWN ... nothing
  readable" row sent readers after an info-only check.
- **Stage that should have caught it:** tests (the crash scan's rules) and the red labeller.
- **Why it missed:** the scan treats every tagged app line as a crash, and the app uses the same tag for its designed
  fallback. Excuses exist only for parts that go offline on purpose. The final phone log is never excused. The
  labeller reads info-only folders. Why: when the address fallback was added to the app, no rule asked for a matching
  exact allow line and its test. Process cause: no rule.
- **Gap type:** a test treats designed app behaviour as a failure; a report shows info-only output as red.
- **Register:** check both types, then add rows.
- **Fix to the stage:** the exact allow rule and the INFO label (this change). Plan rule: a change that adds a
  designed warning line to the app adds its exact allow line and its test in the same change.
- **Re-run on the old plan:** on the change that added the fallback line, the rule asks for its allow line, so the
  gap shows before any phone run.

### G4. Fault rows missing for the 17 Dec reds
- **What he saw (in the files):** no time-lost rows for the fallback reds on F408 and land/start-as-new-member.
  TF-124 says "cloud machine", on one branch only.
- **Stage that should have caught it:** red-test labelling after each red (his time-lost rule).
- **Why it missed:** the first red of this class was labelled a cloud fault. The labeller called the later ones "APP
  BUG crash scan". Nobody matched them to the first. Why: labels were guessed, not matched by the exact line. Process
  cause: tool blind (the labeller does not know the faulty-test lines already in the fault log).
- **Gap type:** a red labelled by guess, so a faulty-test class repeats without rows.
- **Register:** check, then add a row.
- **Fix to the stage:** the first task adds the rows (decision F). The labeller matches a red's evidence line against
  the fault log's known faulty lines and says "known faulty test: TF-(n)".
- **Re-run on the old plan:** the 17 Dec reds would read "known faulty test: TF-124", so their rows get added that day.

### G5. A cancel with no name
- **What he saw:** the owner-phone re-run of F408 was cancelled at 19:44. The next re-run started 20:12 and passed
  23:06. Nobody knows who cancelled it or why.
- **Stage that should have caught it:** how chats work with shared robot runs (no rule existed).
- **Why it missed:** any chat can cancel any run with one plain command, and GitHub keeps no record of who cancels in
  a personal repo. Process cause: no rule (tool blind).
- **Gap type:** a manual action on shared automation leaves no record.
- **Register:** check, then add a row.
- **Fix to the stage:** one named cancel command and a guard (decision E).
- **Re-run on the old plan:** the 19:44 cancel would be refused (plain) or recorded with a name and a reason.

## What Changes

Two land/ pushes, each lands on its own (see "Delivery order"). Letters follow decision 39.

### Push 1

**F. Missing fault rows (first task, the same day).**
1. Add a fault-log row and a time-lost row for each 17 Dec red caused by the server fallback line:
   - F408 (land/preview-phone-builds), run 50036724269 attempt 1, default phone, piece 4-workout, part UATR630SHORT
     (14:55). The only cause.
   - F408, run 50036727912 attempt 1, owner phone, piece 8-uat-e, part UATF203 (2 lines, repeated in the final phone
     log). One of two causes. The other, the "database call rejected" line in UATPICS, is not a faulty test.
   - land/start-as-new-member, run 50056730557 attempt 1, default phone, pieces 4-workout (UATGT; UATT74, 4 lines in
     0.5 s) and 8-uat-e (UATR878D). The only cause.
2. Relabel TF-124 (land/flaky-fence, run 50012002281, piece 2-gym-backup, part INV) from a cloud-machine fault to a
   faulty test (the server fallback line), wherever TF-124 lives when the task runs.
3. Run 49940420957 (land/flaky-fence, 2-gym-backup, attempts 1 and 2) also leaked 12 offline lines into its final
   phone log. Add the leak to that red's row, or give it a row if none exists.
4. Raise one tracker row for the "database call rejected" line (NativeDatabase.prepareAsync rejected; 3 jobs on
   17 Dec: UATR438B on land/flaky-fence 49940420957, UATPICS on F408 50036727912, P2A on land/start-as-new-member
   50056730557) as a possible app bug. It is not excused and not fixed here.

**C. Exact allow rule for the app's normal "server did not answer" line.**
1. In the crash scan (apps/mobile/qa/qa_report.py), checked before the general tagged-line rule (JS_SWALLOWED), like
   RN_NATIVE_NOISE: a line is a server fallback, not a finding, only when all three hold:
   - (a) Exact text: our server address `https://app.mettleup.fit/sb` or `https://forgeai.aakashpahuja.in/sb` failed
     `(no answer)` or `(no answer in 10 s)`, and the next target is the other address or "Supabase's own", "for 10
     minutes". "answer (n) without the gym server's stamp" still fails (a real Worker or Cloudflare fault).
   - (b) It is in the log of a part that passed. In a failed part it stays a finding, as a hint for the failure.
   - (c) At most 2 fallback events per test piece; lines within 5 s of each other are one event. A 3rd event fails
     the piece as "Server or network down?".
2. The final phone log: a line is excused only when the same text (without the time head) was already excused in a
   part's own log (an expected offline line or an allowed fallback). Every other final-log line still fails.
3. Every excused line stays in scan.txt and the run summary, with a count: "Server fallbacks: n".
4. The labeller (scripts/ci/qa_label.py) skips info-only folders (info-*). They show as INFO, never red.
5. Root-cause fix for G4: the labeller matches a red's evidence line against the fault log's known faulty lines and
   says "known faulty test: TF-(n)".
6. Unit tests from the 6 real cases in the research table, plus wrong-case tests: the stamp line fails; an unknown
   address fails; the "database call rejected" line fails; a 3rd event fails; a fallback in a failed part stays a
   finding.
- The real outage watch stays where it is (the outage alarm and the panel timers), not in the phone test.

**B. No rebase while a branch's phone tests run.**
1. The robot (scripts/ci/land.py, gate_phones) turns "rebase" into "phones_wait" while the phone verdict is wait
   (running, queued, missing or to retry), as it already does for "land" and "rebase_land". Pass: one rebase and one
   code check, then landing (in push 2, through a batch). Fail: "phones_red", as now.
2. Clash news stays early: each sweep tests the rebase inside the robot's own cloud run (git merge-tree --write-tree
   main head) and pushes nothing. A clash is reported at once.
3. Branches with no phone tests are unchanged.
4. Tests: a table of every robot decision against every phone verdict (G1's stage fix), including
   gate_phones("rebase", "wait") == "phones_wait", gate_phones("rebase", "pass") == "rebase" and
   gate_phones("rebase", "fail") == "phones_red". hold_for_main() and after_move() pass "phones_wait" through, and
   the "Stuck over 24 h" list still includes it.

**D. Robot wake-up, free first.**
1. Keep: every workflow end wakes the robot (change 7b; every robot-started run ends with the tell-robot job, R-1077).
2. Add a self-re-arm: when a sweep ends and any land/ branch is waiting, the robot makes sure one next sweep starts
   within 30 minutes. One armed sweep at a time. A newer wake replaces it. Never two robot runs at once.
3. The GitHub timer stays as a last net. No plan relies on it (G2's stage fix).
4. Live proof for a day: every waiting branch gets a sweep at least every 30 minutes (counted from run records). If
   not, the fallback is a Cloudflare timer. That needs a GitHub key from him through the key box, so it is a separate
   yes.

**E. One named cancel command.**
1. One command cancels a robot phone run (Android phones, journeys and iPhone runs of a land/ branch). It needs who
   and why, cancels the run, and records both where the robot and the build chats read them.
2. The robot reads that record. A named cancel is not a red, and it is logged with its reason. A cancel with no
   record (for example on the GitHub website) is logged as "cancelled with no name given".
3. A guard on his laptop refuses a plain cancel (gh run cancel, or the REST cancel call) of those runs and names the
   command. It is built behind a switch and turned on only after his yes (his rule 9: a new hook changes how Claude
   works).

### Push 2

**A. Batched landing (the landing train).**
1. Ready means: code checks green, own phone tests passed (or none needed), and no clash with main.
2. At most every 30 minutes, or at once when 6 are ready, the robot takes all ready branches, oldest first, at most
   6. It builds one combined copy on main: each branch rebased on top of the ones before it. A branch that clashes
   with an earlier one is left out and told.
3. On the combined copy, once: the code checks, and the phone tests the batch touches. How this plan reads decision
   A: a phone part that only one branch touches keeps that branch's passed result (its change key still matches); a
   part that 2 or more branches touch runs once on the combined copy; a batch of one reuses its own results, as now.
   The release gate's whole phone run on both profiles stays the final proof before any release.
4. Green: main moves to the combined copy. Every branch in it lands. Each build chat is told.
5. Red: the robot first re-runs only the failed check once (the mentor view's recommendation: a flaky test must not
   split good branches). Still red: split in halves, order kept, and check each half. A green half lands. Keep
   splitting the red half until one branch is left, and mark it red with the failing check.
6. One batch at a time. A docs-only push to main during a batch does not restart it (as now, only a code move does).
7. The fault-log lock ids follow the batch's one rebase (R-993): at most one robot commit per batch.

## Industry practice

- **Batched merge queue** (Trunk, "Batching": https://docs.trunk.io/merge-queue/batching). What we take: ready
  changes are tested together as one; all land when the batch is green; a red batch is split to find the change that
  broke it, and the rest land; a batch size cap (6) and a longest wait (30 minutes).
- **Parallel coding agents** (CircleCI: https://circleci.com/blog/parallel-coding-agents/). What we take: with many
  agent branches at once, checking and merging becomes the slow step; one queue that checks branches together keeps
  main green without re-checking every branch each time main moves.
- Left out for now: testing a second batch on top of a running one. It keeps the robot simple.

## Cloud wait from run records

Run records of 17-18 Dec (UTC), measured at the 20-job limit. The right column is an estimate until the design
replays these jobs at 40 jobs and 5 Macs at once.

| Where the time went | Run records (20 jobs) | After this change, at 40 jobs / 5 Mac |
|---|---|---|
| Code checks re-run while the phone tests ran | 7 runs, 7 h 6 m of check time (12:02 to 23:43) | 0 runs: held until the phone tests pass |
| Re-checks after the phones passed, because main moved | run 8 (1 h 26 m), a 42 m gap, run 9 (11 m): 2 h 19 m | one check of the batch: 11 m to 2 h 12 m in these records (median 49 m), after at most a 30 m wait for the batch |
| Robot asleep with the branch green | 1 h 31 m (23:43 to 01:14) | minutes: the run's end wakes it; the self-re-arm caps it at 30 m |
| Waiting for a machine | robot job 33 m; phone plan job 35 m; phone report job 1 h; phone parts 1 to 2 h after their build | lower: 7 fewer check runs, fewer red re-runs, twice the job slots. Estimate only; the design replays these jobs at 40 jobs / 5 Mac for the number |
| Red re-runs from the fallback line | 4 red jobs on 3 branches (and 1 helped), each a 2 to 6 h re-run: 8 to 24 h of phone machine time | 0, unless a test piece logs a 3rd fallback event (then it is a real outage signal) |
| A cancelled run with no name | 45 m of run lost, plus 28 m before the re-run | a cancel still costs its run, but it has a name and a reason; a plain cancel is refused |
| Mac jobs (iPhone runs) | no Mac wait in these records | a batch's iPhone parts run at most 5 at once; the design counts them |
| F408, end to end | 17 h | about 14 h from these fixes alone (estimate); most of the rest is the phone tests (change 10) and the "database call rejected" red |

## Agreed-behaviour lock

1. "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds
   and all. Just do it. Just get it done." (his words, 17 Dec 2026 18:29 IST, chat
   934d14cf-54bc-4a3a-b0ea-42336fae3446). The planning chat decides and builds; only his-say items wait for him.
2. Main moves only to a tested commit (his global rule 14). A batch lands only when its checks pass on the exact
   combined commit.
3. A red test must mean a real bug, labelled with evidence (his global rule 20). The allow rule and the labeller.
4. Time lost (his hard rule): a row the same day for every red caused by the test or its setup, and only those; real
   app bugs go to the tracker. Decision F; the "database call rejected" line goes to the tracker.
5. "No cloud run ever goes red from a faulty test" (his hard goal, 17 Dec 2026). Decision C.
6. Nothing heavy on his laptop (his global rule 15). The clash check runs inside the robot's cloud run.
7. Changes to how Claude works (hooks) need his yes by name (his global rule 9). The cancel guard waits for his yes.
8. His goals, in order: quality, faster releases, fewest tokens; keep the framework simple (F406 brief). Small fixes
   first; one batch at a time.
9. Normal rules for this plan (F406): name the industry practice with a source link; show the cloud wait from run
   records at 40 jobs / 5 Mac.
10. Preview only when a change alters what a member sees or does in the Android app (his normal rule, 17 Dec 2026).
    Preview: no.
11. Decision 39 (planning chat, 18 Dec 2026, under item 1): A batched landing; B no rebase while phone tests run; C
    exact allow rule; D free wake first; E one named cancel command; F missing fault rows first.

Not searched yet (left for the specs step): CLAUDE-NOTES and its archive, the tracker row's questions, the old change
cards in docs/changes. This proposal used only the research note, openspec/config.yaml and the system map's
landing-robot rows.

## Roles and surfaces

- **Roles touched:** the owner (as tester and release approver), build chats, the landing robot, the release run.
- **Roles not touched:** member, gym owner, staff, trainer, HQ admin.
- **Surfaces touched:** GitHub Actions (the robot, code checks, Android phone runs on both profiles, journeys, iPhone
  runs, watch checks when touched), the phone-test scan and labeller, the fault log and time-lost files, the tracker
  (R-1091 and the possible-app-bug row), a hook on his laptop (the cancel guard, after his yes), docs/system-map (a
  landing-robot row).
- **Surfaces not touched:** the member app (Android, iPhone, Wear OS, Apple Watch), the gym panel, HQ, Supabase,
  messages, the website and join links.

## Out of scope

- The "database call rejected" line: it stays red and gets its own tracker row (a possible app bug).
- A Cloudflare timer for the robot: only if the free self-wake fails in live runs (it needs a GitHub key from him).
- The other GitHub timers that rarely fire (the outage alarm, the fix list's 2-hour sweep, the 6-hour store read,
  the Monday system-map rebuild, nightly): a linked change, outage alarm first.
- Machine waits, job counts per run, partial re-run caps, the Device-server-died retry, fault-id renumbering:
  change 10.
- Testing several batches at once; priority lanes; more than 6 branches per batch.
- Any change to the member app, gym panel, HQ or database.

## Removals

Nothing members, gym owners, staff, trainers or HQ see goes away. In test reports, an info-only check shows as INFO
instead of a red UNKNOWN row. That is a label fix in a test report, not a removal.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `test-trust`: the landing robot holds the rebase while a branch's phone tests run, lands ready branches in
  batches of up to 6 and splits a red batch, wakes itself when work waits, and records every named cancel. The
  phone-test scan allows the app's exact server fallback line in passed parts (at most 2 events per piece) and
  excuses repeated lines in the final phone log. The labeller shows info-only checks as INFO and names known faulty
  lines.

## Impact

Impact map (from the system map's landing-robot rows and the research note; the impact scan runs in the design step):

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| Robot decisions (land.py: decide, gate_phones, hold_for_main, after_move) | Every land/ branch; land/system-map | still works: a branch with no phone tests lands after its code checks, as now; the "Stuck over 24 h" list still lists waiting branches | test_land.py (existing cases plus the decision-by-verdict table) |
| Robot rebase and fault-log lock ids (do_rebase, follow_rebase, R-993) | Branches whose fault log names their own commit | still works: the lock id is right after the one rebase (per branch in push 1, per batch in push 2) | test_land.py follow_rebase cases |
| Phone results kept by change key (change_key, a patch-id) | Android phones (default, owner), journeys, iPhone runs of land/ branches | still works: a clean rebase keeps the key, so passed phone runs still count; the robot cancels a phone run only when its key is stale | test_land.py change_key cases; J-F-server-613-05 |
| Release phone gate (phone_gate.py, release-apk.yml) | Every v* release | still works: a release still needs a passing whole API 34 run on both profiles on the tagged commit or its parent; a batch's partial run never counts as whole | test_phone_gate.py; J-F-server-613-07, J-F-server-613-09 |
| Crash scan (qa_report.py: JS_SWALLOWED, RN_NATIVE_NOISE, expected-errors.txt) | Every phone run, the release gate's too | still works: every other tagged line still fails (the stamp line, unknown addresses, "database call rejected"); the offline parts' own excuses still work | new qa_report unit tests (6 real cases plus wrong cases); one phone run on push 1 |
| Red labeller (qa_label.py) | Everyone who reads a red run | still works: real reds keep their labels ("APP BUG crash scan" and the rest) | qa_label unit tests |
| Code checks (ci.yml) | Every push; robot-started runs; the batch copy | still works: the same jobs run; every robot-started run still ends with the tell-robot job | J-F-server-602-01; the live batch run |
| Robot wake paths (tell-robot, the workflow-end wake from change 7b, the timer, land.yml concurrency) | Every sweep | still works: one robot run at a time; every wake still starts a sweep | land.yml concurrency check; a day of live robot runs counted |
| Fix list of flaky tests (fix-me.yml, fix_me.py) | Android release, TestFlight upload and panel deploy checks | still works: a part that passes only on its second try is still listed, batch runs included | existing fix_me tests |
| Fault log and time-lost files (test_faults.py, time_lost_guard.py) | Monthly time-lost history | still works: the guard passes with the new rows; fault ids stay unique | time_lost_guard.py; test_faults.py |
| Preview builds (preview/(id), preview.yml) | The preview flow (his normal rule, 17 Dec) | still works: the robot never takes a preview/ branch | test_land.py branch-filter case |
| System map upkeep (land/system-map) | J-F-server-622-01 step 4 | still works: it lands through the robot (in a batch in push 2); an older map branch never lands over newer files | test_system_map.py; J-F-server-622-01 |
| Docs-only pushes to main | Every planning chat | still works: a docs push does not restart a running check or batch | test_land.py "moved on by code" case |
| Watch checks (wear-build.yml) | Pushes that touch the watch | still works: a batch copy that touches the watch runs them once | F-server-620 journeys (live batch run) |
| Change 10 rules (at most 3 partial re-runs per phone; Device-server-died retry; fault-id renumber after a rebase) | All phone runs | still works: they apply to batch phone runs too | change 10's tests run again |
| Cancels (gh run cancel by chats; the GitHub website) | Him and build chats | still works: he can still cancel on the website; the robot logs it as "no name given" | guard hook tests; one live named cancel |
| Outage alarm (watch.yml) and the panel timers | The real outage watch the allow rule leans on | still works: unchanged here (its timer rarely fires: linked follow-up) | none here; the linked change |

Files: scripts/ci/land.py and test_land.py, .github/workflows/land.yml, apps/mobile/qa/qa_report.py and its tests,
scripts/ci/qa_label.py and its tests, run-device-qa.sh (only if the final-log excuse needs the part logs), a new
cancel command under scripts/ci, a guard hook on his laptop (behind his yes), the fault log and docs/TIME-LOST files,
docs/system-map. The landing robot has no system-map row of its own (it shows only as entries of F-server-602), and
the crash scan and labeller are not in the map; the archive step adds them.

## Delivery order

- About 33 tasks in two land/ pushes. Each lands on its own:
  1. Push 1: F (first, the same day), C, B, D, E (the guard switched off until his yes).
  2. Push 2: A, built after push 1 lands.
- Change 10 (machine wait) changes the same files. Whichever lands second builds on top of the other. The design reads
  change 10's full design before the tasks are written.
- Linked follow-up (not this change): the GitHub-timer family, outage alarm first.

## Gate

Lane: Standard (CI and test tools; no money, member data, login, workout logging, notifications, watch sync or app upgrade; the release gate's whole phone run on both profiles stays the final proof)
Chat: local_153621e5-bc1c-4403-a324-863b23bb5158 (F406 planning chat; this proposal written by its helper)
Source: my find (F408 took 17 h to land, 17-18 Dec 2026)
Critic review: pending (goldfish-critic, next step)
Preview: no: CI and test tools only; nothing a member sees or does in the Android app changes
No new design: no new screen, card, pop-up or page; only robot and test-report words change (before and after words in the owner summary)
Owner yes: "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done." (17 Dec 2026 18:29 IST, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446)
Decision 39 (planning chat, 18 Dec 2026, under that yes): A batched landing; B no rebase while phone tests run; C exact allow rule for the server fallback line; D free wake first; E one named cancel command; F missing fault rows first.
Waits for his yes by name: the cancel guard on his laptop (built behind a switch, off until his yes)
Card: R-1091 (next free after R-1090, checked across all 64 origin branches and their commit messages, 18 Dec 2026)
