# Landing code on main (R-929, 6 Dec 2026)

Main moves only to a commit whose CI already passed with current main inside it.

**Code** (anything that is not paperwork): push it to a land branch, never to main.

    git fetch origin && git rebase origin/main
    git push origin HEAD:land/<short-topic>

CI runs on the branch. The robot (`.github/workflows/land.yml`, rules in `scripts/ci/land.py`) then:
- green and main inside: fast-forwards main to that exact commit and deletes the branch;
- green but main moved on: rebases the branch and runs CI again (main moved only by paperwork: lands at once);
- red: leaves main alone and keeps the branch; fix it and push to the same branch again;
- conflict: stops; rebase it yourself and push with `--force-with-lease`.

Check a branch (plain script, no waiting helper needed): `python scripts/ci/land.py status land/<short-topic>`.
After the robot rebased your branch, `git pull --rebase` before pushing to it again.

**Paperwork** may still go straight to main: `docs/**` (not the docs code reads), `openspec/**` (plans, R-1076), `*.md`, cards in `docs/changes/`
(they must pass the card check), and the release bump (only the `"version"` line of `apps/mobile/app.json`).
v* tags are pushed as before.

**Release pause:** after his release approval, the release chat pushes `docs/LAND-PAUSED.md` (one line: which
version) straight to main, so nothing else lands before the tag; it deletes the file after the tag. The version
bump itself goes to `land/release-<version>`, which still lands while paused. A bump that changes only the `"version"`
line and `PROGRESS.md` may go straight to main; one that also changes code (for example the What's new date in
`whatsNew.ts`) lands through `land/release-<version>`, and the robot then starts the phone round (qa-autostart).

**Emergency only:** every code commit of a direct push carries a line `Direct to main because: <reason>`.
The laptop hook (`red_main_guard.py`) refuses any other direct code push to main.

**Before every push (R-993, 11 Dec 2026):** git runs `scripts/githooks/pre-push` (rules: `scripts/ci/prepush_fast.py`).
It refuses code pushed straight to main (the same rule as `land.py direct-check`), runs every quick step of ci.yml's
check job on the pushed commit (read from ci.yml, so a new quick lint runs here the day it is added), and runs each new
or changed test file alone. When this check itself crashes (a full laptop), a push to main is refused with
"run it again"; a push to another branch goes on with a line that says so, because land CI runs every check before main
moves (R-1222). Turn it on once per clone: `git config core.hooksPath scripts/githooks` (the ForgeAI
checkout on the laptop has it; every worktree of it shares it). Never push with `--no-verify`.

**The quick checks in the cloud (F614, 24 Dec 2026, a trial):** `python scripts/ci/quick_check.py <topic>` sends your
commit to `check/<topic>`. Only the quick checks run there, on a cloud machine: the same ones as before a push to land/. No
phone, no Mac and no build starts. Run it in the background. It prints PASS and the push command, or what failed. After a
PASS, the same commit goes to land/ without a second check on the laptop. For another branch say so first: `--to try`,
`--to build` or `--to lab` (a few checks are stricter there). Since 27 Dec 2026 a PASS also names what it did not run: the app's whole unit test set, the unchanged browser
tests, the phone tests and the builds. Changed browser test files (up to 5) run alone there,
and all server tests of the panel and HQ (25 seconds). The app's typecheck runs when an app file changed. A changed commit, or main joined in, needs a new check. Without a green check the push still works: the checks then run on the laptop, as before. A
push to main and a release branch always run them on the laptop. `check/` is public: a fix that must stay secret until it
is live does not go there. To run the big check on a `check/` branch too, add `--then ci.yml` (or `--then ci.yml,wear-build.yml`):
it starts only after a PASS, on the same commit (TF-526). Do not start it by hand beside the quick check. The minutes of each upload: `python scripts/ci/quick_check.py --report`.

**Send with `--no-thin` (F614, 24 Dec 2026, a trial):** `git push --no-thin origin HEAD:<branch>`. In a measured push on 24 Dec,
385 of 407 seconds were git's search for old objects, because the shared store on the laptop is a shallow copy. The flag
leaves that search out. It skips no check and no guard. Changed files go whole, so a push of large files sends more. If a push
with it behaves oddly, push without it. First real upload with it: try/apple-watch-pictures, 24 Dec, 20:05:22 to 20:15:09,
9 minutes 47 seconds with the checks on the laptop. The sending alone was not timed, so the gain is not proven yet.

**Owed locks expire (R-993, owner 11 Dec 2026):** every row of `docs/qa/test-faults.jsonl` whose lock is `owed:` is
due 7 days after its date (rows from before 11 Dec: 7 days after 11 Dec). Once one is overdue, the robot holds each
land branch whose own files touch that lock's area ("held: ... TF-nnn ..."; wait-guard, 17 Dec 2026): a phone test
fault holds branches that change app code or phone tests (apps/mobile/src/, apps/dashboard/src/,
apps/dashboard/e2e-live/, apps/mobile/qa/, .maestro/); another test fault, branches that change apps/, deploy/,
packages/, supabase/ or a .test/.spec file; a card fault, branches that change docs/changes/; a checker fault,
branches that change checks; any other cause, every branch. It holds them until a branch builds that lock (the
check, plus its commit as the row's lock). Release branches and a tip that says `Fixes red: <run>` still land. See
what is due:
`python scripts/ci/test_faults.py report` (each OWED line shows its due day) or `test_faults.py overdue`.

## Phone tests before landing (R-1067, 16 Dec 2026)

A land/ branch that changes app screens (apps/mobile/src, apps/dashboard/src) or phone tests (apps/mobile/qa,
.maestro/ios) lands only after the phone tests it touches pass on the branch:

- Android: the parts flows_to_check.py names, on both phones (default and owner), API 34. A change that reaches most
  screens, or more than 12 parts, runs the whole round on both phones.
- iPhone: the trials flows_to_check.py names (ios-r950 and ios-r1014 alone; never ios-store-shots).
- Journeys: when the change reaches one (one journeys run at a time on the whole repo).

The robot starts them at once, at the same time as the build check, with the branch's change key in each run's name
("[land <key>]"). A clean rebase keeps the key and the results. A new push changes the key. When it changes the app or a
phone tool, the robot cancels the old runs and starts new ones. When it changes only phone-test flows (R-1293), each
part that passed on the same app with the same flows keeps its pass, the runs that go on finish and count, and only the
red, changed or unproven parts start; the robot's log names what is kept and what runs again. What you do:

- PHONES RED in the robot log: open the named run. An app bug: fix the app. A wrong test: fix the test in the same
  branch. Then push; the robot runs the tests again.
- A runner fault with no file change (no Mac, a lost emulator): `gh run rerun <id> --failed`; the robot reads the new
  result.
- Waiting: the robot log names each item and its run.
- A change the phone tests cannot pass before it deploys (a new server function the journeys or gym flows call): put a
  line `Phones-skip: <the reason>` in the branch's newest commit message; the robot lands it without phone runs and
  writes the reason in its log. A `Fixes red:` line does the same for a fix of a red main.
- The desk's money code (R-1378): `scripts/ci/money_files.py` names the files. A branch that changes one always runs
  the desk-and-phone test (J1 to J8) and lands only when it is green, also with `Phones-skip:` or `Fixes red:`.
  That test talks to the live server. Money code that needs a new server function goes in two steps: first land the
  database file and put it live (it needs the owner's yes), then land the desk or phone part.
- Do not start iPhone trials by hand on a land/ branch: ios.yml cancels an older trial with the same names on the
  same branch, so a hand trial and the robot's trial cancel each other.

Release branches (land/release-*) and branches without app or phone-test files land as before.

## Faster build check (R-1068, 17 Dec 2026)

- The build check runs as parallel jobs: `check` (quick lints), `mobile`, `mobile-zones`, `panel`, `journeys (1 of 4)`
  to `journeys (4 of 4)`; the last part to end joins their pictures into one download. It takes about 8 to 10
  minutes. A RED line from the robot names the job.
- On a land/ branch a newer push stops the older build check of that branch. Push again freely; only the newest
  commit can land.
- The build check lists the journeys a change reaches and stops no push for them (R-1294): the robot runs them on the
  land branch before it lands (phone tests before landing, above), and every night runs them on main.
- The pre-push check always runs a quick step when the push changes a file that step reads (the fault log, the
  tracker, the cards, the fixed-dates allow list), however long it took on the laptop before, up to 2 minutes.
- The robot reports its GitHub API calls. Under 300 calls left in the hour, a branch with no push for 3 days is
  "parked": only the robot's timer runs (set to every 15 minutes) read it. Under 100 calls left, the robot starts no
  phone run until a later run; it still cancels phone runs that test an older push.

## A clash in the fault log's numbers (machine-wait, 18 Dec 2026)

Each fault in docs/qa/test-faults.jsonl has its own number, and a new number is 1 more than the highest on main
and on every land/ branch. A push whose fault log uses a number main holds for another fault stops with "the fault
log's numbers clash with main's". A rebase conflict in docs/qa/test-faults.jsonl:
keep both sides' lines, finish the rebase, run python3 scripts/ci/test_faults.py renumber, commit, push. renumber
prints every number it changed and every line it rewrote; commit messages keep their old numbers.

## Landing train (F406 change 11, 18 Dec 2026)

- An Android phone run (qa-device.yml) on a land/ branch that ends red with no APP BUG row re-runs its failed jobs
  once by itself, within 15 minutes; an app bug never re-runs, and iPhone and journeys runs keep the old rule (they
  re-run only when every red is a cloud machine fault). Attempt 1 stays red in the record, and a part that turns
  green is listed flaky.
- While work waits, every robot run arms the next one 28 minutes later (land-rearm.yml), so a waiting branch is
  looked at at least every 30 minutes. Deleting docs/LAND-PAUSED.md on main wakes the robot at once.
- Cancel a robot phone run only with python scripts/ci/cancel_run.py <run id> --who <your chat session id or owner>
  --why "<reason>". It writes who and why on the run's commit; the robot then waits for a new push or a re-run
  instead of starting the run again. A guard on his laptop refuses a plain gh run cancel of such a run.
- The crash scan allows the app's own server-fallback line in a part that passed (at most 2 events a test piece; a
  canceled fetch is listed but never counted) and lists each one under "Server fallbacks" in scan.txt.

## The release check (R-1099 faster-release-check, 23 Dec 2026; his hard rule: small failures never block a release)

- **What blocks a release:** a red or unproven name of `scripts/ci/must_pass.json` (sign-up, joining a gym, the workout,
  saved data, paying, member and gym desk, gym privacy, app updates), a crash, or a fault in an item that this release
  ships. Nothing else blocks by itself.
- **What he decides:** `scripts/ci/not_working.py` prints the list of everything else that does not work. Show him the list
  in plain words, with the pick and the why of each line, before any tag. Android and iPhone each have a list: show both
  in one message and ask once. His words go into the tag message, one line for each list, exactly as the check prints it:
  `Go with known problems <version> [<code>]: "<his words>" (date time)`. A new problem changes the code: ask again.
- **What must run again:** the check starts from the newest whole night round and asks only for the parts that the changes
  since then touch. Panel server code asks for sign-in, joining, paying and the journeys. The database, native code,
  packages and shared screens ask for whole rounds.
- **A red needs its row** in `docs/qa/test-faults.jsonl` before the check accepts a later green.
- **A red gate on a tag:** repair or get his go, then "Re-run failed jobs" within one day (the signed build is kept one day).
- `TOUCH LOST` and `TOOL DIED` in an iPhone log: Apple's test tool failed, the phone log proves it, and the test ran once
  more by itself (after a lost touch at most twice, each time only with that proof). No row is needed when that run is green.
- **Every issue, at any stage,** goes through `D:\Brain\Dev-Framework\self-improving-protocol.md`: which stage missed it,
  and what changes in that stage.
