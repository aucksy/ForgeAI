# Landing train (F406 change 11): no false reds, no waiting for re-runs, no sleeping robot, no unnamed cancels

## Mentor view

- **Right problem? Yes.** The preview-builds change (F408) waited 17 hours to reach main (it landed at 03:35 UTC on
  18 Dec). The code was not the slow part. A phone-test rule counted the app's normal "server did not answer" line as
  a crash. On 17 Dec that turned 4 phone jobs red on 3 branches, and each red cost a 2 to 6 hour re-run that waited
  for a person to start it. Then the robot slept 1 h 31 m with the branch green, because nothing woke it. Someone
  also cancelled an owner-phone run at 19:44 with no name. That cost about 1 h 13 m.
- **What the replay changed (18 Dec 2026).** A replay of the 17-18 Dec jobs at 40 jobs and 5 Macs showed that
  machines are no longer the brake: jobs waited for a machine under 15 minutes in all, all day. The brake is the wait
  for a person to re-run a red. Checking ready branches together (decision A) would make the median landing 7 to 10
  hours instead of about 1 hour. Holding the rebase while phone tests run (decision B) saves about 13 machine-hours a
  day but lands F408 20 to 40 minutes later. Both are dropped. A red Android phone run on a land/ branch that is not
  an app bug now re-runs once by itself (decision G). iPhone runs and journeys keep today's rule.
- **Who gains?** Every change now lands through the robot, so every future change gains. Members see nothing.
- **Simpler way?** This is now the simple way: five small fixes in one push. The exact allow rule, the once-only
  re-run, the self-wake, the named cancel, and the missing fault row.
- **Not building:** checking ready branches together, or holding the rebase while phone tests run (the replay numbers
  are in "Cloud wait"). A paid or keyed timer (free self-wake first). Any excuse for the "database call rejected"
  line (it may be a real app bug). A re-run by itself of a red labelled an app bug (a crash that passes once is
  still a bug).
- **Risks and guards:**
  - The allow rule could hide a real outage. Guard: exact text, only our two addresses, only "no answer", only in
    parts that passed, at most 2 events per test piece. A 3rd event fails the piece. Lines that end "Fetch request
    has been canceled" are allowed but never counted toward the 2 (all 8 real 17 Dec lines end that way).
  - The re-run could let a flaky test or a rare real bug through. Guard: an app-bug red never re-runs by itself; a
    run re-runs by itself once at most; the first red stays in the record; the fix list lists every red that turned
    green (cloud-machine pieces left out); a faulty-test red still gets its time-lost row; the release gate's whole
    phone run on both profiles stays the final proof.
  - A re-run costs phone machine time (about 2 h 10 m per part). At 40 jobs machines are not the brake (replay), and
    a run with a newer run on its branch is never re-run.
  - The machine-wait change (change 10) changes the same robot and phone-run files. Build on top of it. The design
    reads its full design first.
- **Serious find in the same family:** GitHub's timers in this repo fire about 4% of the time. The robot's timer
  started 24 runs ever (about 600 were due). The outage alarm started 6 of 180 due on 17-18 Dec. This change stops
  the robot needing its timer. The outage alarm still needs one, and it guards members. Its repair (F442) is in his
  backlog by his choice; no rule of this change relies on the outage alarm firing.
- **What it saves (estimate from the run records and the replay, not proven yet):** the allow rule removes the
  fallback reds (on 17 Dec, 4 red jobs on 3 branches and 1 helped: 8 to 24 hours of phone machine time). The
  self-wake removes sleeps like F408's 1 h 31 m, which the replay leaves out. The once-only re-run is worth at most
  what the replay shows when every red re-runs 15 minutes after it: F408 from 10 h 09 m to 6 h 52 m. That is a
  ceiling, not a forecast: F408's own final red (the "database call rejected" line) is labelled an app bug, so it
  would still wait for a fix or a hand re-run. The replay's median landing does not improve (53 to 73 minutes); the
  critic finds out why before any saving is promised.
- **My recommendation:** build it as decided, in one push: C, D, E, F and G. Revisit batching if the wait for a
  machine returns.

## Owner summary

**What you asked (17 Dec 2026, 18:29 IST):** "Man, I need this testing framework ready as soon as possible, so you
don't have to wait for me to start builds and all. Just do it. Just get it done."

**What went wrong:** the preview-builds change took 17 hours to reach main. Two faulty test rules, red runs waiting
hours for someone to re-run them, and a sleeping robot caused most of it, not the code.

**My view:**
- Right problem: false red runs, reds waiting hours for a re-run, a sleeping robot and a cancel with no name.
- Five small fixes, in one push.
- Dropped after a replay of a busy day at 40 jobs at once: checking ready branches together (most changes would land
  7 to 10 hours after their push instead of about 1 hour), and holding re-checks while phone tests run (it saves
  machine time but lands a change 20 to 40 minutes later).
- Not built: a paid timer, any excuse for the "database call rejected" line, or a re-run by itself of a red that is
  an app bug.

**What changes:**
- For you: test builds and releases reach you sooner. A phone run goes red only for a real problem. A red Android
  phone test run that is not an app bug runs once more by itself within 15 minutes; if it then passes, it is listed
  as flaky on the fix list. iPhone runs and journey runs keep today's rule: they re-run by themselves only when a
  cloud machine failed. Every cancelled robot phone run shows who cancelled it and why.
- For build chats: a red Android phone test run that is not an app bug re-runs once by itself; an app-bug red waits
  for a fix. The robot wakes itself while a branch waits, and stops with a warning after 6 sweeps in a row that did
  not finish. A robot phone run is cancelled only with the named cancel command.
- Members, gym owners, staff, trainers and HQ: nothing changes in any app.

**Who sees what**

| Who | What they see | What they can do |
|---|---|---|
| You | Fewer false red runs. A "server fallbacks" count on each phone run. A red Android phone test run that is not an app bug re-runs once by itself (iPhone and journey runs: as today); one that then passes is listed as flaky on the fix list. The name and reason on every cancelled robot phone run. | Nothing new. A cancel on the GitHub website still works; the robot logs it as "cancelled with no name given" so it stands out. |
| Build chat, branch waiting for its phone tests | The robot's waiting line, as now, and "Next sweep armed for (time)". | Cancel a robot phone run only with the named cancel command. |
| Build chat, branch with a red Android phone test run (qa-device.yml) that is not an app bug | "Re-running its red jobs by itself (attempt 2)". | Nothing. If the re-run is red too, fix and push. |
| Build chat, branch with a red iPhone or journey run | The red and its label, as now. A re-run by itself only when every red row is a cloud-machine fault, as now. | Fix and push, or re-run by hand, as now. |
| Build chat, branch with an app-bug red | The red and its "app bug" label, as now. No re-run by itself. | Fix and push. A hand re-run still works, as now. |
| Members, gym owners, staff, trainers, HQ | Nothing changes. | Nothing changes. |

**Other side**

| When this happens | Who must know | What they see | How they are told | How fast |
|---|---|---|---|---|
| An Android phone test run (qa-device.yml) of a branch waiting to land ends red, and no red is an app bug | The branch's build chat; the robot | "Re-running its red jobs by itself (attempt 2)" | The run's own page and the robot log | The re-run starts within 900 s of the red |
| That re-run passes | You; the branch's build chat | The part listed as flaky on the fix list; the branch goes on to land | Fix list and robot log | Robot: the run's end wakes it. Fix list: at its next run |
| A red is labelled an app bug | The branch's build chat | The red and its label; no re-run | Phone-run summary, red label and robot log | At run end |
| A test part logs the normal fallback line and passes | Whoever reads the run | Part green; "Server fallbacks: 1" | Phone-run summary | At run end |
| A test piece logs a 3rd counted fallback event ("Fetch request has been canceled" lines are listed, not counted) | Whoever reads the run | Piece red: "Server or network down?", with what to check next | Phone-run summary and red label | At run end |
| A failed part also logged the fallback line | Whoever reads the run | An extra row "INFO: server fallback line in a failed part (not the cause)"; never WRONG TEST, never a time-lost row, never a reason to re-run | Phone-run summary | At run end |
| A robot sweep ends in an error | The robot; the branch's build chat | The sweep counts as "did not finish"; the next sweep is armed; after 6 in a row the robot stops with a warning | Robot log | Within 1,800 s |
| A robot phone run is cancelled with the named command | The robot; the branch's build chat | Who cancelled it and why | The cancel's record and the robot log | Record within 60 s; robot log at its next sweep |
| A plain cancel is tried | The chat that tried | A refusal that names the cancel command | Guard message on this laptop | At once |
| A branch waits and nothing will wake the robot | The robot | "Next sweep armed for (time)" | Robot log | Within 1,800 s |

**Before and after words (no new design):**
- Phone test, before: red, "CAUGHT ERROR ... our server address ... failed (no answer)". After: green, and the summary
  says "Server fallbacks: 1 (the app moved to its next address)."
- Test report, before: a red "UNKNOWN ... the screen shows nothing readable" row for an information-only check.
  After: "INFO (information only, never fails the run)".
- Robot, before: a red Android phone test run waits until someone re-runs it. After: "(branch item): re-running its
  red jobs by itself (attempt 2)". iPhone and journey runs: no change.
- Robot, before: nothing says when it will look again. After: "Next sweep armed for (time) UTC".

**Cost:** no money, no new service, no key. The robot holds at most one waiting job to wake itself. A red Android
phone test run that is not an app bug costs one more phone run, started at once instead of hours later.

**Proven?** Not yet. Each fix gets a test built from the real 17 Dec lines and runs. It fails before the fix and
passes after, with a wrong-case test beside it. Then a live proof on GitHub: a forced Android phone red that is not
an app bug re-runs once by itself within 15 minutes, a forced app-bug red does not, a named cancel shows its record, and the
robot wakes itself with nothing running.

**Your answer (18 Dec 2026): "yes go with A".** This was option A of the cancel-guard question, not the dropped
decision A. The cancel guard on this laptop is built switched on. It refuses a plain cancel of a robot phone run and
points the chat to the named cancel command, which records who cancelled and why. (The question was: on 17 Dec
someone cancelled the owner-phone run of the preview-builds change at 19:44 with no name; the re-run cost about
1 h 13 m. Option A added the guard; option B kept only the command.)

## Why

The robot and the test rules, not the code, are the slow step when many build chats push land/ branches at once.
Evidence (research note c11-research.md and replay note c11-replay.md, both 18 Dec 2026; run data from gh, times
UTC):
- F408 (land/preview-phone-builds) took 17 h to land. Its phone runs ran 10:57 to 23:06. Its code checks ran 9 times
  (8 h 43 m in all): runs 50048124274, 50058268032, 50134522015, 50150241060, 50159412425, 50170251243 and
  50177752971 started while the phones still ran; 50199734073 and 50216878887 were needed because main moved. The
  replay shows these re-checks cost machine time, not landing time, at 40 jobs (decision B dropped).
- The app's designed fallback line "[ForgeErr] our server address ... failed (no answer)" is counted as a crash. On
  17 Dec it alone turned 4 phone jobs red (runs 50012002281, 50036724269, 50056730557 twice) and helped turn a 5th red
  (50036727912). An info-only check (the R-688 "L1F forced sideways" check) shows as a red UNKNOWN row.
- The re-run robot (R-884) re-runs a red by itself only when every red row is a cloud-machine fault. Any other red
  waits for a person. At 40 jobs and 5 Macs (replay), F408 would take about 10 hours, mostly the wait before someone
  re-ran its two red phone parts. Jobs waited for a machine under 15 minutes in all, all day.
- The robot's 15-minute timer almost never fires (24 runs ever, about 600 due). Nothing woke the robot from 23:43:40
  (F408 green) to 01:14:15.
- Attempt 2 of run 50036727912 (owner phone) was cancelled at 19:44:00 by an unknown chat or person. GitHub keeps no
  record of who cancels in a personal repo.
- The time-lost rule was broken: the F408 and land/start-as-new-member reds have no rows, and TF-124 (the first red
  of this class) is labelled a cloud-machine fault, only on land/flaky-fence.

## Root cause

G1 to G5 number the gaps. They are not decision G.

### G1. Re-checks while the phone tests ran
- **What he saw:** F408 waited 17 h. The robot ran its code checks 9 times; 7 started while the phone tests still
  ran, and each was made stale by the next landing on main.
- **Stage that should have caught it:** the user-state matrix of the plan that made landing wait for the phone tests
  (phones-before-landing, 16 Dec).
- **Why it missed:** that plan held the two decisions that land ("land", "rebase_land") but never decided "rebase".
  Why: its matrix listed member-style states, not every robot decision against every phone verdict. Why: no rule asks
  a robot or gate plan for a full decision-by-verdict table. Process cause: no rule.
- **Gap type:** an automated actor's decision-by-state pairs are not all listed, so one pair is never decided on
  purpose.
- **Register:** check D:/Brain/Dev-Framework/gap-register.md for this type, then add a row naming landing-train.
- **Fix to the stage:** every robot or gate plan carries a table of every decision against every verdict, with the
  expected result and one unit test per cell. This change carries one for each robot decision it touches.
- **Re-run on the old plan:** the table gets a "rebase while phones wait" cell, so the pair is decided on purpose.
  This change decides it from the 40-job replay: keep rebasing. Holding would save 19 code-check runs (about 13
  machine-hours) on a day like 17 Dec, but F408 would land 20 to 40 minutes later, and at 40 jobs machines are no
  longer the brake.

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
- **Fix to the stage:** decision F adds the row in this push. The labeller matches a red's evidence line against the
  fault log's known faulty lines and says "known faulty test: TF-(n)".
- **Re-run on the old plan:** had the first red's row carried its exact line, the 17 Dec reds after it would have
  read "known faulty test: TF-(n)", and their rows would have been added that day.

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

One land/ push (see "Delivery order"). Letters follow decision 39 as changed on 18 Dec 2026: A (batching) and B (no
rebase while phone tests run) were dropped, and G was added (see Gate).

**C. Exact allow rule for the app's normal "server did not answer" line.**
1. In the crash scan (apps/mobile/qa/qa_report.py), checked after the expected-error rule and before the tagged-line
   rules: a line is a server fallback, not a finding, only when all three hold:
   - (a) Exact text: our server address `https://app.mettleup.fit/sb` or `https://forgeai.aakashpahuja.in/sb` failed
     `(no answer)` or `(no answer in 10 s)`, and the next target is the other address or "Supabase's own", "for 10
     minutes". "answer (n) without the gym server's stamp" still fails (a real Worker or Cloudflare fault).
   - (b) It is in the log of a part that passed. In a failed part it is its own row kind, "INFO: server fallback
     line in a failed part (not the cause)": never WRONG TEST, never a time-lost row, never a reason to re-run.
   - (c) At most 2 counted fallback events per test piece; lines within 5 s of each other are one event. A 3rd
     counted event fails the piece as "Server or network down?". Lines ending "Fetch request has been canceled" are
     allowed but not counted; the count line lists them. Test: the 8 real 17 Dec lines give 0 counted events; 3
     other events red the piece.
2. The final phone log: a line is excused only when the same text (without the time head) was already excused in a
   part's own log (an expected offline line or an allowed fallback), and the line itself matches that excuse's
   pattern (so a different error with the same time head never slips through). Every other final-log line still
   fails. Crashes,
   native crashes and ANRs are never excused.
3. Every excused line stays in scan.txt and the run summary, with a count: "Server fallbacks: n".
4. The labeller (scripts/ci/qa_label.py) skips info-only folders (info-*). They show as INFO, never red.
5. Root-cause fix for G4: the labeller matches a red's evidence line against the fault log's known faulty lines and
   says "known faulty test: TF-(n)". Rows from failed parts' fallback lines are skipped by this match (they are
   the INFO row kind in C.1(b)).
6. The labeller labels a "Server or network down?" finding UNKNOWN and says what to do next: check
   app.mettleup.fit, then re-run the failed jobs.
7. Unit tests from the 6 real cases in the research table, plus wrong-case tests: the stamp line fails; an unknown
   address fails; the "database call rejected" line fails; a 3rd counted event fails; a fallback in a failed part
   shows as the INFO row kind; a different error in the same millisecond is not excused. The existing expected-error test keeps passing; only its header and the scan's own description change.
- The real outage watch stays where it is (the outage alarm and the panel timers), not in the phone test. No rule
  here relies on the outage alarm firing; its repair (F442) is in his backlog.
- iPhone: the simulator-log check reads only crashes, so the iPhone runs need no change.

**F. The missing fault row (in the same push, right after C's commits).**
1. One new faulty-test row (WRONG_TEST) in the fault log for the whole server-fallback class, dated 17 Dec 2026, on
   the Android phone-run workflow, with all 5 runs:
   - 49940420957 (land/flaky-fence, 2-gym-backup, attempts 1 and 2): 12 offline lines leaked into its final phone log.
   - 50012002281 (land/flaky-fence, 2-gym-backup, part INV): the first red of the class, labelled a cloud-machine
     fault there as TF-124.
   - 50036724269 attempt 1 (F408, default phone, 4-workout, part UATR630SHORT, 14:55): the only cause.
   - 50036727912 attempt 1 (F408, owner phone, 8-uat-e, part UATF203, 2 lines repeated in the final phone log): one
     of two causes. The other, the "database call rejected" line in UATPICS, is not a faulty test.
   - 50056730557 attempt 1 (land/start-as-new-member, default phone, 4-workout parts UATGT and UATT74 (4 lines in
     0.5 s), 8-uat-e part UATR878D): the only cause.
2. Its cause is new: a phone-test scan rule failed a line the app writes by design. It carries the exact evidence-line
   pattern, so the labeller can name later reds of this class (C.5). Its id is one more than the highest fault id on
   main and every land/ branch when the task runs (main tops at TF-134 on 18 Dec). Its fix is C's code commit and its
   lock is the commit of C's tests, so it comes after both.
3. One time-lost row for it, added in the same commit.
4. The land/flaky-fence rows (TF-121, TF-124) are never touched. The flaky-fence change's owner chat is told that run
   50012002281 is in both TF-124 and the new row. (Design step, 18 Dec 2026: flaky-fence landed and its TF-124 is
   TF-136 on main; main tops at TF-137 after change 10 landed. The rule is the same; the design names the new ids.)
5. Raise one tracker row for the "database call rejected" line (NativeDatabase.prepareAsync rejected; 3 jobs on
   17 Dec: UATR438B on land/flaky-fence 49940420957, UATPICS on F408 50036727912, P2A on land/start-as-new-member
   50056730557) as a possible app bug. It is not excused and not fixed here.

**G. A red Android phone test run (qa-device.yml) on a land/ branch re-runs once by itself (widens R-884).**
1. Now (R-884, his words on 4 Dec 2026: "I just don't want time wasted in incorrect test cases"): the re-run robot
   (qa-cloud-retry.yml) re-runs a red run's failed jobs once, only when every red row is CLOUD MACHINE. It starts
   when the run ends or from the tell-robot job (change 7b, R-1077). Any other red waits for a person.
2. New, only for Android phone test runs (qa-device.yml) on land/ branches: it re-runs the failed jobs once when no
   red row is APP BUG (every red row is CLOUD MACHINE, WRONG TEST or UNKNOWN), the run is attempt 1 and ended in
   failure, no newer run of the same workflow exists on that branch, and the run comes from this repo. The re-run
   starts within 15 minutes of the red.
3. An app-bug red never re-runs by itself, on any branch: a crash that passes once is still a bug.
4. iPhone runs (ios.yml), journeys (qa-journeys.yml) and every run on other branches keep the rule as it is now
   (cloud-machine reds only).
5. Nothing is hidden: attempt 1 stays red in the record; the fix list already lists a part that is red and then
   green after a re-run as flaky (cloud-machine pieces left out); a faulty-test red still gets its time-lost row the
   same day.
6. The robot shows "(item): re-running its red jobs by itself (attempt (n))" while the newest run of an item is
   attempt 2 or later and still going.
7. The re-run robot's "No re-run" reasons and its header say the new rule.
8. Release runs are never seen by the re-run robot (they run inside the release workflow): unchanged.
9. Tests: a decision table of every red-label mix against workflow, branch kind, attempt, newer run and repo, one unit test
   per cell (G1's stage fix).

**D. Robot wake-up, free first.**
1. Keep: every workflow end wakes the robot (change 7b; every robot-started run ends with the tell-robot job, R-1077).
2. Add a self-re-arm: when a sweep ends and any land/ branch waits for something the robot can move on by itself,
   the robot makes sure one next sweep starts within 30 minutes. A sweep that does not finish re-arms too. A sweep
   that ends in a robot error saves no wait file and counts as "did not finish". The robot works out how many
   sweeps in a row did not finish from its previous runs' summaries (no input passed along) and stops with a warning
   after 6. The live proof never skips a sweep that ended in an error. One armed sweep at a time. A newer wake replaces it. Never two robot runs at once.
3. The GitHub timer stays as a last net. No plan relies on it (G2's stage fix).
4. Live proof for a day: every waiting branch gets a sweep at least every 30 minutes (counted from run records, with
   2 minutes allowed for start-up). If not, the fallback is a Cloudflare timer. That needs a GitHub key from him
   through the key box, so it is a separate yes.

**E. One named cancel command.**
1. One command cancels a robot phone run (Android phones, journeys and iPhone runs of a land/ branch). It needs who
   and why, cancels the run, and records both where the robot and the build chats read them.
2. The robot reads that record. A named cancel is not a red, and it is logged with its reason. A cancel with no
   record (for example on the GitHub website) is logged as "cancelled with no name given".
3. A guard on his laptop refuses a plain cancel (gh run cancel, or the REST cancel call) of those runs and names the
   command. Only a command whose program is python (or py) running scripts/ci/cancel_run.py counts as the named
   cancel; the name in a comment or an echo never does. It is built switched on: his yes by name, "yes go with A" (18 Dec 2026; his rule 9: a new hook changes
   how Claude works).

## Industry practice

- **Re-run only for chosen failure kinds** (GitLab CI, "retry:when": https://docs.gitlab.com/ci/yaml/#retry). GitLab
  re-runs a failed job by itself only for the failure kinds you choose, at most twice. What we take: a red re-runs by
  itself only when no red row is an app bug, and only once.
- **A pass on re-run means flaky** (Trunk Flaky Tests, "Pass-on-Retry": https://docs.trunk.io/flaky-tests/detection).
  Trunk flags a test that fails and then passes on the same commit as flaky. What we take: a red that passes on its
  re-run is listed as flaky on the fix list, never hidden.
- **Batched merge queue** (Trunk, "Batching": https://docs.trunk.io/merge-queue/batching) and **parallel coding
  agents** (CircleCI: https://circleci.com/blog/parallel-coding-agents/): considered and rejected at 40 jobs (see
  "Cloud wait"). Revisit if queue wait returns.

## Cloud wait from run records

Run records of 17-18 Dec (UTC) at the 20-job limit, then a replay of the same jobs at 40 jobs and 5 Macs.

| Where the time went | Run records (20 jobs) | After this change, at 40 jobs / 5 Mac |
|---|---|---|
| Code checks re-run while the phone tests ran | 7 runs, 7 h 6 m of check time (12:02 to 23:43) | Unchanged: the hold was dropped. At 40 jobs it would save 19 check runs (about 13 machine-hours) but land F408 20 to 40 minutes later (replay) |
| Re-checks after the phones passed, because main moved | run 8 (1 h 26 m), a 42 m gap, run 9 (11 m): 2 h 19 m | Unchanged: a branch is re-checked when main moves, as now; any robot sleep between checks is capped at 30 m |
| Robot asleep with the branch green | 1 h 31 m (23:43 to 01:14) | minutes: the run's end wakes it; the self-re-arm caps it at 30 m |
| Waiting for a machine | robot job 33 m; phone plan job 35 m; phone report job 1 h; phone parts 1 to 2 h after their build | under 15 minutes in all, all day (replay) |
| Waiting for someone to re-run a red | F408's two red phone parts waited for a hand re-run; only cloud-machine reds re-run by themselves now | a red Android phone test run with no app-bug row re-runs within 15 minutes (iPhone and journey reds: as now). At most 3 h 17 m on F408 (10 h 09 m to 6 h 52 m, replay); an app-bug red still waits for a fix or a hand re-run |
| Red re-runs from the fallback line | 4 red jobs on 3 branches (and 1 helped), each a 2 to 6 h re-run: 8 to 24 h of phone machine time | 0, unless a test piece logs a 3rd fallback event (then it is a real outage signal) |
| A cancelled run with no name | 45 m of run lost, plus 28 m before the re-run | a cancel still costs its run, but it has a name and a reason; a plain cancel is refused |
| Mac jobs (iPhone runs) | no Mac wait in these records | all 5 Macs busy at the peak; machine waits under 15 minutes in all (replay) |
| F408, end to end | 17 h 07 m | replay: 10 h 09 m the way it works now; 6 h 52 m if every re-run started 15 minutes after its red (G's ceiling, see below) |

### Replay at 40 jobs / 5 Mac

Source: replay note c11-replay.md (F406 planning chat, 18 Dec 2026): 378 runs from 17 Dec 10:01 to 18 Dec 02:13,
replayed with their real job lengths at 40 jobs at once, of which 5 Macs. The same replay at 20 jobs gives F408
16 h 58 m against the real 17 h 07 m, so the model is close.

Re-run waits as they really happened:

| | 1 As now (one at a time) | 2 No rebase during phones | 3 Batches (up to 6, every 30 min) |
|---|---|---|---|
| Code checks, median minutes (land branches) | 38.8 | 36.2 | 37.3 |
| Code checks, worst minutes (land branches) | 47.1 | 47.1 | 47.1 |
| Code check runs for landing | 65 | 46 | 6 |
| Phone runs, median minutes (land branches) | 52.8 | 52.8 | 198.8 (one run per batch) |
| F408 push to landed | 10 h 09 m | 10 h 28 m | 8 h 51 m |
| Median push-to-landed, all landings | 53 min | 89 min | 10 h 10 m |
| Final landing of the day's work | 18 Dec 03:06 | 18 Dec 03:25 | 18 Dec 07:52 |
| Machine-hours, all jobs (Mac part) | 308 (16.7) | 296 (16.7) | 200 (8.7) |
| Peak jobs at once (Macs) | 40 (5) | 38 (5) | 30 (3) |

Every phone re-run starting 15 minutes after its red (as if a robot re-ran it):

| | 1 As now | 2 No rebase during phones | 3 Batches |
|---|---|---|---|
| Code checks, median / worst minutes | 38.8 / 50.2 | 35.8 / 48.5 | 37.0 / 38.8 |
| Phone runs, median minutes | 52.8 | 52.8 | 84.5 |
| F408 push to landed | 6 h 52 m | 7 h 30 m | 6 h 11 m |
| Median push-to-landed, all landings | 73 min | 73 min | 6 h 57 m |
| Final landing | 18 Dec 03:06 | 18 Dec 03:25 | 18 Dec 05:22 |
| Machine-hours (Mac) | 306 (16.7) | 292 (16.7) | 227 (13.0) |
| Peak jobs (Macs) | 40 (5) | 40 (5) | 33 (3) |

What the replay says:
- At 40 jobs, machines are no longer the brake: jobs waited for a machine under 15 minutes in all, all day.
- **Batching: considered, rejected at 40 jobs; revisit if queue wait returns.** It saves the most machine time
  (308 to 200 machine-hours with real re-run waits), because pushes replaced before their batch never run phones.
  But a batch is as slow as its slowest member, and one red member sends the other five back to wait: the median
  landing goes from 53 minutes to 10 h 10 m (73 minutes to 6 h 57 m with 15-minute re-runs). Sources: the two tables
  above; Trunk, "Batching" (https://docs.trunk.io/merge-queue/batching); CircleCI, parallel coding agents
  (https://circleci.com/blog/parallel-coding-agents/).
- **The rebase hold: considered, rejected at 40 jobs.** It cuts landing code-check runs from 65 to 46 (about 13
  machine-hours), but F408 lands 19 to 38 minutes later, because its code check starts only after its phones finish,
  and the median landing goes from 53 to 89 minutes with real re-run waits.
- **G's ceiling, not a forecast.** The second table re-runs every red 15 minutes after it. G does that only for reds
  with no app-bug row. F408's owner-phone red carried the "database call rejected" line, which the labeller calls an
  app bug, so G would not re-run it; F408 itself would still wait for a fix or a hand re-run. The allow rule (C)
  removes F408's other red outright, which neither table models.
- **Not explained yet:** the median landing is 73 minutes with 15-minute re-runs against 53 with real waits. The
  replay note does not say why. The critic checks it before any landing-time saving from G is promised.
- Replay assumptions that matter here: push times, hand re-run clicks and every non-landing run stay at their real
  times; the robot's missed timer (1.5 h on F408) is not modelled; the owner-phone re-run of F408 that was cancelled
  from outside is left out; a push is red if any of its code checks or final phone runs was red in the data.

**Another model (change 10, machine wait).** Change 10's design models all runs at 40 machines: code check median
10.8 minutes (p90 11.3), whole phone run 53.6 minutes (p90 73.8). This replay models land/ branches with real waits
and re-runs. They measure different things and are not compared here; each number names its source.

## Agreed-behaviour lock

1. "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds
   and all. Just do it. Just get it done." (his words, 17 Dec 2026 18:29 IST, chat
   934d14cf-54bc-4a3a-b0ea-42336fae3446). The planning chat decides and builds; only his-say items wait for him.
2. Main moves only to a tested commit (his global rule 14). A branch lands only when its checks pass on the exact
   commit that lands, as now. A re-run checks the same commit again; it never lands a different one.
3. A red test must mean a real bug, labelled with evidence (his global rule 20). The allow rule, the labeller, and a
   re-run by itself only for reds with no app-bug row.
4. Time lost (his hard rule): a row the same day for every red caused by the test or its setup, and only those; real
   app bugs go to the tracker. Decision F; the "database call rejected" line goes to the tracker. A faulty-test red
   that passes on its re-run still gets its row.
5. "No cloud run ever goes red from a faulty test" (his hard goal, 17 Dec 2026). Decisions C and G.
6. Nothing heavy on his laptop (his global rule 15). The scan, the re-run and the re-arm run in GitHub Actions; the
   cancel guard only reads the command text.
7. Changes to how Claude works (hooks) need his yes by name (his global rule 9). The cancel guard has it: "yes go
   with A" (option A of the cancel-guard question, 18 Dec 2026, relayed by the planning chat).
8. His goals, in order: quality, faster releases, fewest tokens; keep the framework simple (F406 brief). Small fixes
   only; batching and the rebase hold were dropped on the replay's numbers.
9. Normal rules for this plan (F406): name the industry practice with a source link; show the cloud wait from run
   records at 40 jobs / 5 Mac.
10. Preview only when a change alters what a member sees or does in the Android app (his normal rule, 17 Dec 2026).
    Preview: no.
11. Decision 39 (planning chat, 18 Dec 2026, under item 1): A batched landing; B no rebase while phone tests run; C
    exact allow rule; D free wake first; E one named cancel command; F missing fault rows first.
12. Decision change (coordinator, 18 Dec 2026, from the 40-job replay): A and B dropped; G added; one push. F is one
    new faulty-test row for the whole fallback class (5 runs); the land/flaky-fence rows (TF-121, and TF-124, which
    is TF-136 since that change landed on 18 Dec 2026) are never touched.
13. His F406 yes (16 Dec 2026, about 22:30 IST, CLAUDE-NOTES line 139): "I just do not want to say that a cloud test
    run failed because of a faulty test ever again. That is the goal." Decisions C, F and G.
14. R-884 (his words, 4 Dec 2026): "I just don't want time wasted in incorrect test cases." The re-run robot re-runs
    only cloud-machine reds now; decision G widens it for Android phone test runs (qa-device.yml) on land/ branches
    to every red with no app-bug row. iPhone runs and journeys keep today's rule.

15. R-1050 (his release-speed change, Dec 2026): the automatic fix-me list of flaky tests. A part red and then green
    after a re-run, by a person or by the re-run robot, is listed flaky (spec "still works: the fix list").
16. R-956 (Dec 2026): an iPhone run whose app does not start gets one longer start-up wait and one retry inside the
    run, before any red. G does not touch it (spec "still works: the iPhone start-up retry").

Searched in the specs step (18 Dec 2026): CLAUDE-NOTES (status notes only, besides item 13). Searched in the tasks
step (18 Dec 2026): the change cards in docs/changes on main (R-884, R-1050, R-956 hold rules this change touches;
R-791, R-891, R-898, R-943, R-978, R-999, R-1023 only name them). Not searchable from a plan helper: R-1091's
questions on the tracker page (only on the tracker artifact; no copy in the repo or D:/Brain). The critic step reads
them with the project-tracker skill.

## Roles and surfaces

- **Roles touched:** the owner (as tester and release approver), build chats, the landing robot, the re-run robot,
  the release run.
- **Roles not touched:** member, gym owner, staff, trainer, HQ admin.
- **Surfaces touched:** GitHub Actions (the landing robot, the re-run robot, code checks, Android phone runs on both
  profiles, journeys, iPhone runs), the phone-test scan and labeller, the fault log and time-lost files, the tracker
  (R-1091 and the possible-app-bug row), a hook on his laptop (the cancel guard, his yes 18 Dec 2026),
  docs/system-map (a landing-robot row).
- **Surfaces not touched:** the member app (Android, iPhone, Wear OS, Apple Watch), the gym panel, HQ, Supabase,
  messages, the website and join links.

## Out of scope

- Batching (decision A) and the rebase hold (decision B): dropped 18 Dec 2026 on the replay's numbers. Revisit
  batching if queue wait returns.
- The "database call rejected" line: it stays red and gets its own tracker row (a possible app bug).
- A re-run by itself of a red with an app-bug row, on any branch.
- Widening the re-run rule on branches that are not land/ branches, or for iPhone runs and journeys.
- A Cloudflare timer for the robot: only if the free self-wake fails in live runs (it needs a GitHub key from him).
- The outage alarm's rare timer: its repair (F442) is in his backlog.
- The other GitHub timers that rarely fire (the 6-hour store read, the Monday system-map rebuild, nightly). The fix
  list's sweep is covered for iPhone runs: each iPhone run's end starts it with the run's id (design part H).
- Machine waits, job counts per run, partial re-run caps, the Device-server-died retry, fault-id renumbering:
  change 10.
- Any change to the member app, gym panel, HQ or database.

## Removals

Nothing members, gym owners, staff, trainers or HQ see goes away. In test reports, an info-only check shows as INFO
instead of a red UNKNOWN row. That is a label fix in a test report, not a removal.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `test-trust`: the phone-test scan allows the app's exact server fallback line in passed parts (at most 2 events per
  piece) and excuses repeated lines in the final phone log only when a part excused them. The labeller shows
  info-only checks as INFO and names known faulty lines. A red Android phone test run on a land/ branch with no app-bug row
  re-runs once by itself. The landing robot wakes itself when work waits and records every named cancel. One fault
  row covers the 17 Dec server-fallback reds.

## Impact

Impact map (from the system map's landing-robot rows, the research note and the specs step's code readings; the
impact scan runs in the design step):

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| Robot results for phone runs (land.py: the cancelled-run result, the re-run line, the re-arm) | Every land/ branch; land/system-map | still works: a branch with no phone tests lands after its code checks; a branch is rebased and re-checked when main moves while its phone tests run (decision B dropped); the "Stuck over 24 h" list still lists waiting branches | test_land.py (existing cases plus the decision tables) |
| Robot rebase and fault-log lock ids (do_rebase, follow_rebase, R-993) | Branches whose fault log names their own commit, the new fault row included | still works: the lock id is right after each rebase | test_land.py follow_rebase cases |
| Phone results kept by change key (change_key, a patch-id) | Android phones (default, owner), journeys, iPhone runs of land/ branches | still works: a clean rebase keeps the key, so passed phone runs still count; a re-run is the same run on the same commit; the robot cancels a phone run only when its key is stale | test_land.py change_key cases; J-F-server-613-05 |
| Release phone gate (phone_gate.py, release-apk.yml) | Every v* release | still works: a release still needs a passing whole API 34 run on both profiles on the tagged commit or its parent; the re-run robot never sees release runs | test_phone_gate.py; J-F-server-613-07, J-F-server-613-09 |
| Crash scan (qa_report.py: expected errors, RN_NATIVE_NOISE, JS_SWALLOWED) | Every phone run, the release gate's too | still works: every other tagged line still fails (the stamp line, unknown addresses, "database call rejected"); the offline parts' own excuses still work | qaServerFallback.test.ts (new: 6 real cases plus wrong cases); one phone run on the push |
| Expected-error test (qaExpectedErrors.test.ts, WP4b, 17 Oct 2026) | The scan's offline parts | still works: "the same line in the final logcat still fails" when no part log excused it; only its header line and the scan's description change | that test in CI |
| Scan callers (uat-wp4b.sh, run-device-qa.sh) | Every phone run | still works: they call the scan as before; scan.txt gains one count line | one phone run on the push |
| Check scope (ci_scope.py QA_READ_BY_CODE; ci.yml test jobs) | Which pushes run which tests | still works: a change to the scan or the labeller still runs their tests; the new test file is named in the scope comment | the push's own CI |
| Red labeller (qa_label.py) and its callers (qa-device.yml, ios.yml, qa-journeys.yml, qa-cloud-retry.yml) | Everyone who reads a red run | still works: real reds keep their labels ("APP BUG crash scan" and the rest) for every caller; the count line is never read as a finding | qa_label unit tests |
| Re-run robot (qa-cloud-retry.yml and its re-run rule) | Every red phone run on every branch | still works: on other branches, and for iPhone runs and journeys on every branch, only cloud-machine reds re-run, once; release runs are never seen; an app-bug red never re-runs | the re-run rule's decision-table tests; one forced red on a test land/ branch |
| Fix list of flaky tests (fix-me.yml, fix_me.py) | Android release, TestFlight upload and panel deploy checks | still works: a part that is red and then green after a re-run is listed as flaky, now also after re-runs the robot starts; cloud-machine pieces stay left out | existing fix_me tests |
| Code checks (ci.yml) | Every push; robot-started runs | still works: the same jobs run; every robot-started run still ends with the tell-robot job | J-F-server-602-01 |
| Robot wake paths (tell-robot, the workflow-end wake from change 7b, the timer, land.yml concurrency) and the robot workflow's shape (test_flows_gate.py) | Every sweep | still works: one robot run at a time; every wake still starts a sweep; the same triggers and the 30-minute limit | test_flows_gate.py; a day of live robot runs counted (sweep gaps) |
| Fault log and time-lost files (test_faults.py, time_lost_guard.py) | Monthly time-lost history | still works: the guard passes with the new row; fault ids stay unique; the land/flaky-fence rows are not touched | time_lost_guard.py; test_faults.py |
| Preview builds (preview/(id), preview.yml) | The preview flow (his normal rule, 17 Dec) | still works: the robot never takes a preview/ branch | test_land.py branch-filter case |
| System map upkeep (land/system-map; the Monday rebuild, system-map.yml) | J-F-server-622-01 step 4 | still works: it lands through the robot; an older map branch never lands over newer files; the rebuild runs as before | test_system_map.py; J-F-server-622-01 |
| Docs-only pushes to main | Every planning chat | still works: a docs push does not restart a running check | test_land.py "moved on by code" case |
| Nightly run (nightly.py) | The nightly checks | still works: it starts and reports as before | its first run after the push |
| Pre-push fast check (prepush_fast.py, direct checks) | Every push from a chat | still works: it runs the direct checks for the changed files, the new test file included | its own tests |
| Change 10 rules (at most 3 partial re-runs per phone; Device-server-died retry; fault-id renumber after a rebase) | All phone runs | still works: they apply as before; the design reads change 10 to see whether its cap counts G's re-run | change 10's tests run again |
| Cancels (gh run cancel by chats; the GitHub website) and the cloud-checks guard (test_cloud_checks_guard_main.py) | Him and build chats | still works: he can still cancel on the website (logged "cancelled with no name given"); the existing guard's refusals and allows stay the same | guard hook tests (negative: "gh run cancel 1 # cancel_run.py" and "echo cancel_run.py; gh run cancel 1" are refused); one live named cancel |
| Outage alarm (watch.yml) and the panel timers | The real outage watch, outside the phone test | still works: unchanged here; no rule, test or proof of this change relies on it firing (its repair, F442, is in his backlog) | none here |

Files: scripts/ci/land.py and test_land.py, .github/workflows/land.yml and a new land-rearm.yml,
apps/mobile/qa/qa_report.py and its tests (the qaExpectedErrors.test.ts header and a new qaServerFallback.test.ts),
scripts/ci/qa_label.py and its tests, scripts/ci/test_faults.py, the re-run rule, its "No re-run" reasons and the
header of .github/workflows/qa-cloud-retry.yml, the comment in scripts/ci/ci_scope.py, a new cancel command under
scripts/ci, a new sweep-gap count for the live proof, a guard hook on his laptop (switched on: his yes), the fault log
and docs/TIME-LOST files, docs/system-map. The landing robot has no system-map row of its own (it shows only as
entries of F-server-602), and the crash scan, the labeller and the fault log are not in the map; the archive step
adds them.

## Delivery order

- One land/ push, in this commit order: C (code, then its tests); F (the fault row and its time-lost row need C's two
  commits); G; D; E (the guard switched on: his yes, 18 Dec 2026). Tasks are written in the tasks step.
- The 17 Dec reds should have had their rows that day; G4 records why they did not.
- Change 10 (machine wait) changes the same files. Whichever lands second builds on top of the other. The design reads
  change 10's full design before the tasks are written.
- Not this change: the outage alarm's timer (F442, in his backlog).

## Gate

Lane: Standard (CI and test tools; no money, member data, login, workout logging, notifications, watch sync or app upgrade; the release gate's whole phone run on both profiles stays the final proof)
Chat: local_153621e5-bc1c-4403-a324-863b23bb5158 (F406 planning chat; this proposal written by its helpers, revised 18 Dec 2026 for the decision change)
Source: my find (F408 took 17 h to land, 17-18 Dec 2026)
Critic review: two goldfish-critic reviews in review.md; the second (18 Dec 2026, 9 findings) is answered there and in the plan. G is narrowed by it: Android phone test runs (qa-device.yml) on land/ branches only; iPhone runs and journeys keep today's rule.
Preview: no: CI and test tools only; nothing a member sees or does in the Android app changes
No new design: no new screen, card, pop-up or page; only robot and test-report words change (before and after words in the owner summary)
Owner yes: "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done." (17 Dec 2026 18:29 IST, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446)
Decision 39 (planning chat, 18 Dec 2026, under that yes): A batched landing; B no rebase while phone tests run; C exact allow rule for the server fallback line; D free wake first; E one named cancel command; F missing fault rows first.
Decision change (coordinator, 18 Dec 2026, from the 40-job replay in c11-replay.md): A and B dropped; G added: a red phone run on a land/ branch re-runs once by itself within 15 minutes when no red row is an app bug; app bugs never re-run; a red that turns green is listed as flaky. G widens R-884 (his words, 4 Dec 2026: "I just don't want time wasted in incorrect test cases"). One push. F is one new faulty-test row for the whole fallback class (5 runs); the land/flaky-fence rows (TF-121, TF-124) are never touched. G1's root cause stays; the replay showed the hold makes landing 20 to 40 minutes slower at 40 jobs.
Owner yes (cancel guard on his laptop, his rule 9): "yes go with A" (18 Dec 2026; option A of the cancel-guard question, not decision A; relayed to the plan helper by the planning chat, whose transcript holds the time). Built switched on.
Name: the change keeps the name landing-train (its folder and branch); batching itself was dropped.
Card: R-1091 (next free after R-1090, checked across all 64 origin branches and their commit messages, 18 Dec 2026)
