# Design: one fix list, three kinds (fixlist-per-kind, F406 part 6)

## Context

- The fix list (docs/qa/fix-me.json, scripts/ci/fix_me.py, .github/workflows/fix-me.yml) records Android phone flows
  that passed only on their second try (R-1050, 13 Dec; reader fixed by change 5, R-1070, 17 Dec). The Android release
  (phone_gate.py nightly_path) reads it.
- Change 1 (R-1066, 16 Dec) gave iPhone flows (ios.yml) and admin panel tests (ci.yml) one second try. ios.yml prints
  `FLAKY <name>` (name = the flow file without .yaml) in each group job `checks (<group>)`, and, when every flow of the
  group passed, `Every flow ran and passed (second tries: N FLAKY lines)`. ci.yml's step "Panel tests that passed on
  the second try" (scripts/ci/playwright_flaky.py) prints `::warning::FLAKY <file> > <title> passed on its second
  try` (in the raw log `##[warning]FLAKY ...`) and `Panel tests that passed on the second try: N`. Nothing records
  either today.
- Change 4 (R-1069, release-gate-per-test, plan branch plan/c4-runner-parts) adds phone_gate.ios_groups_from_log (the
  groups a build job's log names), makes run_jobs read `filter=latest`, and rewrites ios_gate (the TestFlight upload
  check). This change uses all three, so it builds after change 4 lands.
- Change 3 (R-1068, faster-check) moves the admin journeys into three jobs "journeys (1 of 3)" to "(3 of 3)", each
  with the step "Admin journeys (phone, real forms)" and its own playwright_flaky step. This change reads both layouts.
- Change 7b (R-1077, robot-starts-after-phones, plan branch plan/c7b-robot-starts) adds an `attempt` input and a wait
  step to fix-me.yml's record job and raises its limit to 30 minutes; it starts fix-me.yml only for qa-device.yml runs.
  This change does not touch those lines (checked both orders, Appendix A).
- Facts measured 17 Dec 2026: 34 panel-test runs of ci.yml on main between 14 and 17 Dec, 8 of them started by the
  workflow key (github-actions[bot]); GitHub raises no workflow_run event for those. No iPhone FLAKY line exists on main
  yet (the wrapper landed 16 Dec 23:05 IST). One panel FLAKY line exists, on preview/f408-proof (run 50008469994).

## Goals / Non-goals

Goals: record iPhone and panel second-try passes on main and land/ branches; let each entry leave after 5 green days; each release check
reads only its own kind; a reader that cannot read stops loudly (R-1070 lesson).

Non-goals: cross-role journeys; changing which tests get a second try (IOS_NO_RETRY); reading preview/, plan/ or
pull-request runs; reading Android runs by the sweep; counting a run turned green by "Re-run failed jobs" as red then
green (follow-up); the TestFlight check inside ios-release.yml started by hand (follow-up).

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Each entry and protected red gets `"kind"` (`android`, `iphone`, `panel`); a row with no kind is `android`. A row matches only rows of its own kind. New android rows also get `"kind": "android"`. | One list keeps one set of rules; old rows need no rewrite. The same file name can exist on two platforms (plus-monthly). |
| D2 | An iPhone FLAKY flow is protected by the same area map as Android (release_scope.is_protected_flow, release_areas.json): protected goes to `protected_reds` (kind iphone), unprotected to `entries`. | The sketch assumed IOS_NO_RETRY holds every protected flow. Counted 17 Dec from flows_to_check.IOS_TRIAL: 44 iPhone flow files, all protected (no area = protected), 14 match IOS_NO_RETRY, 30 get a second try (for example ios-full-workout, ios-r942-backup, ios-r866-new-person, ios-store-a1). With D2 the 13 Dec rule (protected: red then green twice in 7 days blocks) holds on iPhone. |
| D3 | A panel FLAKY test always goes to `entries` (kind panel), never to `protected_reds`. Its key is `<file> > <title>`; `area` is null. | Change 1: protected panel specs run in a Playwright project with no retry, so a panel second try exists only for unprotected tests. |
| D4 | iPhone and panel runs are read by a new job `sweep` in fix-me.yml, every 2 hours (`41 */2 * * *`), on main and land/ branches (never a pull request, preview/ or plan/); `data["read"][kind]` keeps "<run id>.<try>" (the newest 1000 per kind). | A workflow_run trigger misses runs started by the workflow key (8 of 34 on main, 14 to 17 Dec). Main alone misses most second tries (critic A1): the robot's iPhone trials run only on land/ branches (10 flows run only in trials, ios.yml `trial_only`), and a branch that lands with no rebase gets no build check on main (land.py `followups`). A land/ run tests the exact commit that lands. Read-only replay 17 Dec: 69 runs (65 build checks, 4 iPhone runs), 0 failed reads. |
| D5 | Green days: a run on main that started after the entry's last FLAKY run, where the entry ran green on its first attempt, adds its UTC date once. iPhone: the entry's group job passed on attempt 1 with no FLAKY for it (whole runs and trials, so trial-only flows can leave too). Panel: every admin-journeys job passed on attempt 1 and none printed it. 5 green days: the entry leaves. A new FLAKY clears the green days; `first_seen` stays. | iPhone and panel have no nightly whole run like Android; a date counts once so a busy day cannot empty the list. |
| D6 | A reader that cannot read stops: a group that passed must print the verdict count, equal to its FLAKY names (critic B5); a panel job that passed must print its count, equal to its FLAKY lines; any log error names the job and run. Nothing is saved for that run; the sweep names it, keeps the rest, and ends red (exit 3). | R-1070: a check that cannot read never passes ("CHECKER-READS-NOTHING"). |
| D7 | Release checks: phone_gate.py nightly_path reads `android` only; ios_gate reads `iphone` only (prints each line with "iPhone: ", stops on a block even when the trial is green); deploy_gate.py reads `panel` only, from `origin/main:docs/qa/fix-me.json` after its own fetch, only for `panel`; hq and gate deploys never read it. `fix_me.py check` and `report` read every kind. | Each release is stopped only by its own tests (owner goal: least time; a flaky panel test never stops the app). |
| D8 | Build order: after change 4 lands on main (needs ios_groups_from_log and run_jobs `filter=latest`). Not after change 3 (both layouts read). Either order with change 7b. | Checked with each plan's edit script on scratch worktrees (Appendix A). |
| D9 | A group job that ended cancelled or timed_out with no step is skipped (no log). | Real run 49818635680 (16 Dec): 4 of 5 groups were cancelled before a Mac took them; their log answers 404. |
| D10 | The sweep never asks for runs created before 2026-12-17 (`SWEEP_FIRST_DAY`). | iPhone runs before the wrapper have no verdict count (real run 49818635680, group gym), so D6 would stop on them. |
| D12 | Every iPhone or panel block is printed once and followed by the way-out line `fix_me.FIX_STEPS` ("What to do: fix the test. When the fix is on main, delete its row from docs/qa/fix-me.json on main in a commit that names the fix (or wait for 5 green days), then run this check again."). The panel block stays a block (proposal question 1, my pick A). | Critic A2: the panel Worker also serves the app's server calls; a stop needs a way out that takes one commit, and a fixed test should not wait 5 days. A row deleted by hand is visible in git history with the fix named. |
| D13 | A run the sweep cannot read is kept under `data["unread"][kind]["<id>.<try>"]` with the reason; every report shows it ("Not read (iPhone): ..."); a later successful read removes it. | Critic B3: after 3 days the run leaves the sweep window; it must never drop quietly. |
| D14 | A run re-run with "Re-run failed jobs" is read once per try ("<id>.<try>"). Reading the same FLAKY run again never clears green days (only a new FLAKY run does). Green days still come only from first-try jobs. | Critic B1 (part): a re-run's new FLAKY lines are recorded. Counting red-then-green across tries is a follow-up. |
| D15 | The iPhone and panel parts of a report also show their protected reds of the last 7 days ("Protected iPhone flows red then green in the last 7 days (2 times blocks):"). | Critic B2: all 44 iPhone flows are protected today, so the iPhone entries list stays empty; the reds are what matters. |
| D11 | First fill: right after landing, the builder runs `fix_me.py sweep --since 2026-12-17` once and commits the list to main; then the scheduled sweep looks back 3 days. | The build may land more than 3 days after 17 Dec; this reads every run since the second tries began. |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| fix_me.add_flaky, record (phone runs) | fix-me.yml record job; change 7b's start of it | still works: the Android record after a phone-test run | test_fix_me.py (every class of change 5, unchanged) and PerKind.test_rows_written_before_this_change_are_android |
| fix_me.blockers, report_lines, listed | phone_gate.nightly_path (the Android release, release-apk.yml); fix_me.py check and report | still works: the Android words at the release | PerKind.test_the_android_words_stay_the_same; test_phone_gate.py (86 tests of change 4) and FixListKinds.test_the_android_release_reads_only_the_android_part |
| fix_me.night | the record of nightly whole phone runs | still works: Android nights | PerKind.test_phone_nights_never_touch_iphone_or_panel_rows |
| phone_gate.ios_gate | the TestFlight upload | still works: the TestFlight upload with no iPhone entry | FixListKinds.test_an_old_iphone_entry_stops_the_testflight_upload (first half) and change 4's IosRound tests |
| deploy_gate.main | wrangler build.command of deploy/panel, deploy/hq, deploy/gate (laptop deploys) | still works: hq and gate deploys | PanelFixList.test_only_the_panel_deploy_reads_the_fix_list_from_origin_main; DeployGate tests (4, unchanged) |
| .github/workflows/fix-me.yml | the record job; change 7b's edits | still works: change 7b's start of the record job | KindRecords.test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed; Appendix A (7b both orders) and task 1.5 |
| docs/qa/fix-me.json (format) | test_release_speed.py and test_phone_gate.py (they patch fix_me.load) | rows written before this change | test_release_speed.py run (task 1.3); PerKind.test_rows_written_before_this_change_are_android |
| sweep commits to main | land.py (landing robot) | still works: landing while the sweep commits | KindRecords.test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed (ci_scope.is_paper); test_land.py test_green_main_moved_by_paper_lands_after_rebase |
| ios.yml, ci.yml, playwright_flaky.py (read only) | iPhone runs, build checks | still works: the one-job layout of today | KindReaders.test_the_readers_still_fit_the_workflows, test_the_panel_reader_reads_what_playwright_flaky_prints; KindRecords.test_the_old_one_job_layout_is_read_too |
| release_scope, release_areas.json (read only) | Android protection, phone_gate scope | a protected iPhone flow passes on its second try | PerKind.test_an_iphone_flow_is_protected_by_the_same_area_map_as_android |
| docs/system-map/features.json | the system map | (new row only) | task 1.3 grep proof |
| ios-release.yml (TestFlight started by hand) | not changed: it runs ios_gate.py (the card check), not phone_gate.py --ios | none: a follow-up (proposal Mentor view) | none |

## Who sees what

| Role or state | What they see | What they can do |
|---|---|---|
| Owner, at an Android release | android blocks only, same words as today | fix the flow, or wait until it leaves |
| Owner, at a TestFlight upload | "iPhone: " lines from the iphone part; a block stops the upload | fix the flow |
| Claude chat, at a panel Worker deploy | panel lines; a block prints "FAIL: fix-me admin panel ..." once, then the way-out line, and stops | fix the test, delete its row in a commit that names the fix, deploy again |
| Claude chats, after a sweep | the fix-me job summary: each run read, each FLAKY recorded, each entry that left | read a run named "could not read" again by re-running the job |
| Members, gym owners, staff, trainers, HQ | nothing | nothing |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| An iPhone flow passes on its second try on main or a land/ branch | the next TestFlight upload | the entry, then a block after 7 days | the release run's log and summary | the next sweep: at most about 2 h 20 min after the run ends (the 2-hour schedule plus GitHub's start delay) |
| A panel test passes on its second try on main or a land/ branch | the next panel deploy | the entry, then a block after 7 days | deploy_gate.py output on the laptop | the next sweep (about 2 h 20 min at most) plus a git fetch |
| A protected iPhone flow is flaky twice in 7 days | the next TestFlight upload | "protected iPhone flow ... was red then green 2 times in 7 days" | the release run's log | the next sweep |
| The sweep cannot read a run | Claude chats | a red fix-me job naming the run | GitHub's red run | at once (the job ends red) |

Source of truth: docs/qa/fix-me.json on main. The release checks read it at release time (phone_gate.py from the
release checkout; deploy_gate.py from origin/main after a fetch). No screen refreshes.

Android and iPhone: the same rules; the Android part fills after each phone-test run (record job), the iPhone part
every 2 hours (sweep job). Android counts green nights (5 in a row); iPhone and panel count green days (5).

## The 6-point checklist (openspec/config.yaml)

1. Every state: a run on main or not; finished or not; already read; build failed; group passed, failed, cancelled
   with or without steps, timed out; verdict count present, missing, disagreeing; light build check; one job or three;
   count line missing or wrong; log error; old rows with no kind.
2. The other side: see "Other side".
3. Each control's feedback: the sweep's summary lines and red state; the release check's block lines.
4. Fresh data on retry: each sweep try reads main fresh (`git reset --hard origin/main`); a run that was not read
   stays unread; deploy_gate fetches origin/main before it reads.
5. Every platform: Android (record job, unchanged), iPhone (sweep, TestFlight), admin panel (sweep, panel deploy).
   Watches: no tests of their own make FLAKY lines.
6. Words: no member words change; the release-check words are in proposal.md "Before and after words".

## Risks

- A new block on TestFlight and the panel deploy. Each names the test and "fix the test"; it starts 7 days after the
  first FLAKY line.
- The sweep commits the list to main up to 12 times a day (critic B7). It is paperwork (ci_scope.is_paper): the robot
  lands a green branch after a rebase with no new branch run, then starts ci.yml on main for the landed commit
  (land.py). Main already moves by paperwork many times a day (the record job after each phone run, notes, cards), so
  most landings already take that path; the sweep adds little. If the owner sees more main CI runs, the fix is a
  longer cron, not a code change.
- A sweep on the laptop is slow (7.5 minutes for 69 runs through gh, 17 Dec); in GitHub Actions the reads are local to
  GitHub. The job limit is 20 minutes; the first fill (task 3.1) runs on the laptop, not in the job.
- Order: the sweep reads oldest first. A long run read after a newer green run can clear that green day; the error
  only keeps an entry longer, never removes it early.
- Dates are UTC days; "today" at the release check is the India day. A block can come up to 5.5 hours early. Same
  as the Android part today.
- ios.yml or playwright_flaky.py words change later: the pin tests in KindReaders go red in CI first; a live run that
  no longer fits stops the sweep (D6), never a quiet "nothing was flaky".
- GitHub list paging: at most 100 runs a page, read until a page has fewer than 100.

## Appendix A: the exact files (tested)

How it was proven (17 Dec 2026, scratch worktrees, nothing pushed):

- Base: origin/main 21702262f with change 4 applied by its own four edit scripts (release-gate-per-test design.md
  Appendix, branch plan/c4-runner-parts); test_phone_gate.py then ran 86 tests OK. The anchors of c6_edit.py are
  unchanged on origin/main 7ae8db8c7 (`git diff 21702262f origin/main -- scripts/ci .github/workflows
  docs/system-map/features.json` is empty).
- `python c6_edit.py . tests` on that base (old code): test_fix_me.py 71 tests, FAILED (failures=8, errors=22);
  test_phone_gate.py 89 tests, FAILED (failures=2, errors=1); test_deploy_gate.py 9 tests, FAILED (failures=1,
  errors=4). Every new test fails; every old test passes.
- `python c6_edit.py . code`: test_fix_me.py 71 OK, test_phone_gate.py 89 OK, test_deploy_gate.py 9 OK,
  test_release_speed.py 44 OK, test_land.py 61 OK, test_ci_scope.py 18 OK; fix-me.yml parses as YAML.
- Change 7b (plan branch plan/c7b-robot-starts abc159b44, its c7b_edit.py's three fix-me.yml edits: the `attempt`
  input, `timeout-minutes: 15` to 30, and the wait step before "Record the run on the fix-me list"): applied after
  this change, all three apply once and the sweep job keeps its 20-minute limit; applied before it, `c6_edit.py . code`
  still applies every edit and fix-me.yml parses with the jobs record and sweep.
- Live replay, read-only, into a scratch list (the final code, task 1.4's exact command): `sweep --since 2026-12-17`
  read 69 runs on main and land/ branches: 65 build checks (49 with admin journeys green on their first try, 1 not,
  15 light or cancelled) and 4 iPhone runs (2 builds that did not pass; 2 with groups cancelled before they started),
  with 0 "could not read" lines, "exit 0", in 7.5 minutes. No FLAKY line exists yet in those runs. Two fixes came
  from real runs: D9 (run 49818635680: 4 groups cancelled before start, log 404) and D10 (the same run's gym group has
  no verdict count).
- `c6_edit.py` stops with an AssertionError naming the text it cannot find (each old text must occur exactly once),
  keeps each file's line ends, compiles every edited .py file, and prints one "edited <file>" line per file.

### c6_edit.py (applies every edit: python c6_edit.py <repo root> tests, then code)

```python
#!/usr/bin/env python3
"""R-1075 fixlist-per-kind: every edit of the change, as exact text edits.

    python c6_edit.py <repo root> tests     the new tests only (they fail on the old code: the red proof)
    python c6_edit.py <repo root> code      the code, the workflow and the system map row

The blocks c6_fixme_block.py, c6_tests_fix_me.py, c6_tests_phone_gate.py and c6_tests_deploy_gate.py must be in the
same folder as this script. Each edit must find its old text exactly once, or the script stops with an
AssertionError naming it and writes nothing. Line ends are kept (CRLF in a Windows checkout, LF in the cloud).
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT, MODE = sys.argv[1], sys.argv[2]
assert MODE in ("tests", "code"), "mode: tests or code"


def block(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return f.read().replace("\r\n", "\n")


def read(rel):
    raw = open(os.path.join(ROOT, rel), "rb").read().decode("utf-8")
    return raw.replace("\r\n", "\n"), "\r\n" in raw


def sub1(text, old, new, rel):
    n = text.count(old)
    assert n == 1, f"{rel}: expected the old text once, found it {n} times:\n{old[:300]}"
    return text.replace(old, new)


OUT = {}


def edit(rel, pairs):
    text, crlf = OUT.get(rel) or read(rel)
    for old, new in pairs:
        text = sub1(text, old, new, rel)
    OUT[rel] = (text, crlf)


# ------------------------------------------------------------------------------------------------ tests
if MODE == "tests":
    edit("scripts/ci/test_fix_me.py", [(
        "\n\nclass ReleaseScope(unittest.TestCase):",
        "\n\n" + block("c6_tests_fix_me.py").rstrip("\n") + "\n\n\nclass ReleaseScope(unittest.TestCase):")])
    text, crlf = read("scripts/ci/test_phone_gate.py")
    OUT["scripts/ci/test_phone_gate.py"] = (text.rstrip("\n") + "\n\n\n" + block("c6_tests_phone_gate.py"), crlf)
    edit("scripts/ci/test_deploy_gate.py", [(
        '\n\nif __name__ == "__main__":',
        "\n\n" + block("c6_tests_deploy_gate.py").rstrip("\n") + '\n\n\nif __name__ == "__main__":')])

# ------------------------------------------------------------------------------------------------ code
if MODE == "code":
    # 1. fix_me.py: the header, the list's _about, kinds in add_flaky / night / blockers / listed / report_lines,
    #    record() hands iPhone and build-check runs to record_other(), the new block, the sweep command.
    edit("scripts/ci/fix_me.py", [
        ('"""The fix-me list of flaky phone tests (R-1050, owner 13 Dec 2026, plan part C).\n',
         '"""The fix-me list of flaky tests (R-1050, owner 13 Dec 2026, plan part C; one list per kind: R-1075, 17 Dec 2026).\n'
         '\n'
         'R-1075 (openspec/changes/fixlist-per-kind): every entry and protected red has a "kind": android (the phone tests,\n'
         'qa-device.yml; a row with no kind is android), iphone (the iPhone flows, ios.yml) or panel (the admin panel tests,\n'
         'ci.yml). Each release check reads only its own kind: the Android release (phone_gate.py) android, the TestFlight\n'
         'upload (phone_gate.py --ios) iphone, the admin panel deploy (deploy_gate.py panel) panel. A flaky panel test never\n'
         'blocks the app release. iPhone and panel runs are read on main only, by `sweep` (fix-me.yml, every 2 hours):\n'
         '  iphone  a "FLAKY <flow>" line of a group job (the second-try wrapper). A protected flow (release_areas.json, as on\n'
         '          Android) goes to protected_reds (red then green twice in 7 days blocks TestFlight); any other to entries.\n'
         '  panel   a "FLAKY <file> > <title>" line of a job that ran the admin journeys (playwright_flaky.py). Only\n'
         '          unprotected panel tests get a second try, so it always goes to entries.\n'
         '  An iPhone or panel entry leaves after 5 days with a green run that ran it (its iPhone group, or every admin\n'
         '  journeys job, passed on its first attempt) after its last FLAKY run; older than 7 days it blocks its own check.\n'),
        ("  python3 scripts/ci/fix_me.py backfill --since YYYY-MM-DD   record every finished run since that day, oldest first\n",
         "  python3 scripts/ci/fix_me.py backfill --since YYYY-MM-DD   record every finished run since that day, oldest first\n"
         "  python3 scripts/ci/fix_me.py sweep [--since YYYY-MM-DD]    record the iPhone and panel runs on main not read yet\n"
         "                                                             (default: the last 3 days; CI: fix-me.yml every 2 h)\n"),
        ('EMPTY = {"_about": "Flaky phone-test flows (R-1050). Written by scripts/ci/fix_me.py from finished qa-device runs; "\n'
         '                   "read by scripts/ci/phone_gate.py. Do not edit by hand except to remove a fixed entry.",\n'
         '         "entries": [], "protected_reds": [], "nights": []}\n',
         'EMPTY = {"_about": "Flaky tests by kind (R-1050, R-1075): android (phone tests, qa-device.yml), iphone (ios.yml) and "\n'
         '                   "panel (admin panel tests, ci.yml). Written by scripts/ci/fix_me.py; read by "\n'
         '                   "scripts/ci/phone_gate.py (android; --ios: iphone) and scripts/ci/deploy_gate.py panel (panel). "\n'
         '                   "Do not edit by hand except to remove a fixed entry.",\n'
         '         "entries": [], "protected_reds": [], "nights": [], "read": {}}\n'),
        ('def add_flaky(data, flow, part, run, date, sha, cfg, why="", red_run=None):\n'
         '    """PURE (mutates data). Red then green on the same commit. Returns \'protected\', \'added\' or \'updated\'.\n'
         '    red_run: the earlier run that was red, when it is not `run` itself. One red run counts once, however many green\n'
         '    runs on its commit read it again (R-1070 critic find 5)."""\n'
         '    import release_scope as rs\n'
         '    key = flow or f"part {part}"\n'
         '    red = red_run or run\n'
         '    if rs.is_protected_flow(key if flow else "", cfg):\n'
         '        reds = data.setdefault("protected_reds", [])\n'
         '        if any(r["flow"] == key and (r.get("red_run") or r["run"]) == red and r.get("green_after") for r in reds):\n'
         '            return "protected"\n'
         '        reds.append({"flow": key, "part": part, "date": date, "run": run, "red_run": red, "sha": sha,\n'
         '                     "green_after": True, "why": why[:200]})\n'
         '        return "protected"\n'
         '    for e in data.setdefault("entries", []):\n'
         '        if e["flow"] == key:\n'
         '            if run not in e["runs"]:\n'
         '                e["runs"].append(run)\n'
         '            e["last_seen"] = date\n'
         '            return "updated"\n'
         '    data["entries"].append({"flow": key, "part": part, "area": rs.flow_area(key, cfg), "first_seen": date,\n'
         '                            "last_seen": date, "runs": [run], "sha": sha, "why": why[:200], "green_nights": 0,\n'
         '                            "red_nights": 0})\n'
         '    return "added"\n',
         'def add_flaky(data, flow, part, run, date, sha, cfg, why="", red_run=None, kind="android", group=None, at=""):\n'
         '    """PURE (mutates data). Red then green on the same commit. Returns \'protected\', \'added\' or \'updated\'.\n'
         '    red_run: the earlier run that was red, when it is not `run` itself. One red run counts once, however many green\n'
         '    runs on its commit read it again (R-1070 critic find 5).\n'
         '    R-1075: kind android (default), iphone or panel; a row matches only rows of its own kind. Android and iPhone\n'
         '    flows are protected by the same area map (release_areas.json); a panel test with a second try never is\n'
         '    (Playwright\'s "protected" project never retries). An iPhone or panel entry keeps its group (iPhone), the start\n'
         '    time of its last FLAKY run (`at`) and the days it ran green since (green_dates); a new FLAKY clears them."""\n'
         '    import release_scope as rs\n'
         '    key = flow or f"part {part}"\n'
         '    red = red_run or run\n'
         '    if kind != "panel" and rs.is_protected_flow(key if flow else "", cfg):\n'
         '        reds = data.setdefault("protected_reds", [])\n'
         '        if any(kind_of(r) == kind and r["flow"] == key and (r.get("red_run") or r["run"]) == red\n'
         '               and r.get("green_after") for r in reds):\n'
         '            return "protected"\n'
         '        reds.append({"kind": kind, "flow": key, "part": part, "date": date, "run": run, "red_run": red, "sha": sha,\n'
         '                     "green_after": True, "why": why[:200]})\n'
         '        return "protected"\n'
         '    for e in data.setdefault("entries", []):\n'
         '        if kind_of(e) == kind and e["flow"] == key:\n'
         '            if run not in e["runs"]:\n'
         '                e["runs"].append(run)\n'
         '                if kind != "android":  # a new FLAKY run clears the green days; the same run read again does not\n'
         '                    e["green_dates"] = []\n'
         '                    e["last_flaky_at"] = max(e.get("last_flaky_at") or "", at)\n'
         '            e["last_seen"] = date\n'
         '            return "updated"\n'
         '    e = {"kind": kind, "flow": key, "part": part, "area": None if kind == "panel" else rs.flow_area(key, cfg),\n'
         '         "first_seen": date, "last_seen": date, "runs": [run], "sha": sha, "why": why[:200]}\n'
         '    if kind == "android":\n'
         '        e.update(green_nights=0, red_nights=0)\n'
         '    else:\n'
         '        e.update(group=group, green_dates=[], last_flaky_at=at)\n'
         '    data["entries"].append(e)\n'
         '    return "added"\n'),
        ('    ran = None if ran is None else {p.lower() for p in ran}\n'
         '    gone = []\n'
         '    for e in list(data.get("entries", [])):\n',
         '    ran = None if ran is None else {p.lower() for p in ran}\n'
         '    gone = []\n'
         '    for e in [x for x in data.get("entries", []) if kind_of(x) == "android"]:  # R-1075: phone nights count phone rows\n'),
        ('def blockers(data, today):\n'
         '    """PURE. Why the list blocks a release (empty = it does not)."""\n'
         '    out = []\n'
         '    for e in data.get("entries", []):\n'
         '        age = days_between(e.get("first_seen"), today)\n'
         '        if age > MAX_AGE_DAYS:\n'
         '            out.append(f"fix-me {e[\'flow\']} has been flaky for {age} days (more than {MAX_AGE_DAYS}): fix the test")\n',
         'def blockers(data, today, kind=None):\n'
         '    """PURE. Why the list blocks a release (empty = it does not). R-1075: kind = only that kind\'s entries and\n'
         '    protected reds (each release check reads its own kind); None = every kind (fix_me.py check)."""\n'
         '    out = []\n'
         '    for e in data.get("entries", []):\n'
         '        k = kind_of(e)\n'
         '        if kind and k != kind:\n'
         '            continue\n'
         '        age = days_between(e.get("first_seen"), today)\n'
         '        if age > MAX_AGE_DAYS:\n'
         '            out.append(f"fix-me {LABEL.get(k, k + \' \')}{e[\'flow\']} has been flaky for {age} days (more than "\n'
         '                       f"{MAX_AGE_DAYS}): fix the test")\n'),
        ('    by = {}\n'
         '    for r in data.get("protected_reds", []):\n'
         '        if r.get("green_after") and 0 <= days_between(r.get("date"), today) <= PROTECTED_REPEAT_DAYS:\n'
         '            by.setdefault(r["flow"], []).append(r["run"])\n'
         '    for f, runs in sorted(by.items()):\n'
         '        if len(runs) >= PROTECTED_REPEAT_BLOCK:\n'
         '            out.append(f"protected flow {f} was red then green {len(runs)} times in {PROTECTED_REPEAT_DAYS} days "\n',
         '    by = {}\n'
         '    for r in data.get("protected_reds", []):\n'
         '        k = kind_of(r)\n'
         '        if kind and k != kind:\n'
         '            continue\n'
         '        if r.get("green_after") and 0 <= days_between(r.get("date"), today) <= PROTECTED_REPEAT_DAYS:\n'
         '            by.setdefault((k, r["flow"]), []).append(r["run"])\n'
         '    for (k, f), runs in sorted(by.items()):\n'
         '        if len(runs) >= PROTECTED_REPEAT_BLOCK:\n'
         '            out.append(f"protected {LABEL.get(k, k + \' \')}flow {f} was red then green {len(runs)} times in "\n'
         '                       f"{PROTECTED_REPEAT_DAYS} days "\n'),
        ('def listed(data):\n'
         '    """PURE. flow -> entry for the fix-me flows (protected flows are never here)."""\n'
         '    return {e["flow"]: e for e in data.get("entries", [])}\n'
         '\n'
         '\n'
         'def report_lines(data, today):\n'
         '    out = []\n'
         '    es = data.get("entries", [])\n'
         '    if es:\n'
         '        out.append(f"Fix-me list ({len(es)} flaky flow(s); they do not block, they still run every night):")\n'
         '        for e in es:\n'
         '            out.append(f"  {e[\'flow\']} (part {e.get(\'part\') or \'?\'}, area {e.get(\'area\') or \'none\'}, since "\n'
         '                       f"{e.get(\'first_seen\')}, runs {\', \'.join(str(r) for r in e.get(\'runs\', [])[:4])}, green nights "\n'
         '                       f"{e.get(\'green_nights\', 0)}/{GREEN_NIGHTS_TO_LEAVE})")\n'
         '    else:\n'
         '        out.append("Fix-me list: empty.")\n'
         '    for b in blockers(data, today):\n'
         '        out.append("BLOCKS: " + b)\n'
         '    return out\n',
         'def listed(data, kind="android"):\n'
         '    """PURE. flow -> entry for the fix-me flows of one kind (protected flows are never here). R-1075: the Android\n'
         '    release asks for android only."""\n'
         '    return {e["flow"]: e for e in data.get("entries", []) if kind_of(e) == kind}\n'
         '\n'
         '\n'
         'def report_lines(data, today, kind=None):\n'
         '    """PURE. The list and what blocks, as plain lines. R-1075: kind = that kind only; None = every kind. For iPhone\n'
         '    and panel it also shows the protected reds of the last 7 days and the runs the sweep could not read."""\n'
         '    out = []\n'
         '    for k in ([kind] if kind else KINDS):\n'
         '        es = [e for e in data.get("entries", []) if kind_of(e) == k]\n'
         '        name = f" ({LABEL[k].strip()})" if LABEL[k] else ""\n'
         '        if es:\n'
         '            out.append(f"Fix-me list{name} ({len(es)} {NOUN[k]}; {HEAD[k]}):")\n'
         '        for e in es:\n'
         '            if k == "android":\n'
         '                out.append(f"  {e[\'flow\']} (part {e.get(\'part\') or \'?\'}, area {e.get(\'area\') or \'none\'}, since "\n'
         '                           f"{e.get(\'first_seen\')}, runs {\', \'.join(str(r) for r in e.get(\'runs\', [])[:4])}, green "\n'
         '                           f"nights {e.get(\'green_nights\', 0)}/{GREEN_NIGHTS_TO_LEAVE})")\n'
         '            else:\n'
         '                out.append(f"  {e[\'flow\']} (" + (f"group {e[\'group\']}, " if e.get("group") else "")\n'
         '                           + f"since {e.get(\'first_seen\')}, runs {\', \'.join(str(r) for r in e.get(\'runs\', [])[:4])}, "\n'
         '                           f"green days {len(e.get(\'green_dates\') or [])}/{GREEN_DAYS_TO_LEAVE})")\n'
         '        if k == "android":\n'
         '            continue\n'
         '        reds = {}\n'
         '        for r in data.get("protected_reds", []):\n'
         '            if kind_of(r) == k and r.get("green_after") and 0 <= days_between(r.get("date"), today) <= PROTECTED_REPEAT_DAYS:\n'
         '                reds.setdefault(r["flow"], []).append(r["run"])\n'
         '        if reds:\n'
         '            out.append(f"Protected {LABEL[k].strip()} flows red then green in the last {PROTECTED_REPEAT_DAYS} days "\n'
         '                       f"({PROTECTED_REPEAT_BLOCK} times blocks):")\n'
         '            for f, runs in sorted(reds.items()):\n'
         '                out.append(f"  {f}: {len(runs)} time(s), runs {\', \'.join(str(x) for x in runs[:4])}")\n'
         '        unread = (data.get("unread") or {}).get(k) or {}\n'
         '        if unread:\n'
         '            out.append(f"Not read{name}: {len(unread)} run(s) the sweep could not read; read them again with "\n'
         '                       "fix_me.py sweep --since <their day>:")\n'
         '            for key, why in sorted(unread.items()):\n'
         '                out.append(f"  run {key}: {why}")\n'
         '    if not out:\n'
         '        out.append(f"Fix-me list ({LABEL[kind].strip()}): empty." if kind and LABEL.get(kind) else "Fix-me list: empty.")\n'
         '    for b in blockers(data, today, kind):\n'
         '        out.append("BLOCKS: " + b)\n'
         '    return out\n'),
        ('def save(data, path=LIST_PATH):\n'
         '    with open(path, "w", encoding="utf-8") as f:\n',
         'def save(data, path=LIST_PATH):\n'
         '    data["_about"] = EMPTY["_about"]  # R-1075: the file says which kinds it holds and who reads each\n'
         '    with open(path, "w", encoding="utf-8") as f:\n'),
        ('def record(run_id, path=LIST_PATH):\n'
         '    """Read a finished qa-device run and update the list. Returns plain lines for the log."""\n'
         '    import release_scope as rs\n'
         '    pg = _gh()\n'
         '    cfg = rs.load_areas()\n'
         '    run = pg.api(f"/repos/{pg.REPO}/actions/runs/{run_id}")\n'
         '    data = load(path)\n',
         'def record(run_id, path=LIST_PATH):\n'
         '    """Read a finished run and update the list. Returns plain lines for the log. R-1075: an iPhone run (ios.yml)\n'
         '    or a build check (ci.yml) goes to record_other (main only); a phone-test run (qa-device.yml) is read here."""\n'
         '    import release_scope as rs\n'
         '    pg = _gh()\n'
         '    cfg = rs.load_areas()\n'
         '    run = pg.api(f"/repos/{pg.REPO}/actions/runs/{run_id}")\n'
         '    kind = run_kind(run)\n'
         '    if kind != "android":\n'
         '        return record_other(pg, run, kind, cfg, path)\n'
         '    data = load(path)\n'),
        ('\n\ndef main(argv=None):\n',
         '\n\n' + block("c6_fixme_block.py").rstrip("\n") + '\n\n\ndef main(argv=None):\n'),
        ('    ap.add_argument("cmd", choices=["record", "backfill", "report", "check"])\n',
         '    ap.add_argument("cmd", choices=["record", "backfill", "sweep", "report", "check"])\n'),
        ('    if a.cmd in ("record", "backfill"):\n'
         '        if not (a.run if a.cmd == "record" else a.since):\n'
         '            raise SystemExit("record needs --run, backfill needs --since")\n',
         '    if a.cmd in ("record", "backfill", "sweep"):\n'
         '        if a.cmd != "sweep" and not (a.run if a.cmd == "record" else a.since):\n'
         '            raise SystemExit("record needs --run, backfill needs --since")\n'),
        ('            lines = record(int(a.run), a.file) if a.cmd == "record" else backfill(a.since, a.file)\n',
         '            lines = (record(int(a.run), a.file) if a.cmd == "record" else backfill(a.since, a.file)\n'
         '                     if a.cmd == "backfill" else sweep(a.since or days_ago(SWEEP_DAYS), a.file))\n'),
    ])

    # 2. phone_gate.py: the Android release reads the android kind; the TestFlight upload reads the iphone kind.
    edit("scripts/ci/phone_gate.py", [
        ('    for l in fix_me.report_lines(data, fix_me.today_ist()):\n'
         '        say(l)\n'
         '    FIXME_BLOCK.extend(fix_me.blockers(data, fix_me.today_ist()))\n',
         '    # R-1075: the Android release reads only the android part of the fix list (iPhone: ios_gate; panel: deploy_gate).\n'
         '    for l in fix_me.report_lines(data, fix_me.today_ist(), "android"):\n'
         '        say(l)\n'
         '    FIXME_BLOCK.extend(fix_me.blockers(data, fix_me.today_ist(), "android"))\n'),
        ('    fixme = fix_me.listed(data)\n',
         '    fixme = fix_me.listed(data, "android")\n'),
        ('\n\ndef ios_gate(sha):\n',
         '\n\ndef ios_fixme_blocks():\n'
         '    """R-1075: the iPhone part of the fix list (kind iphone): its lines are printed and its blockers stop the\n'
         '    TestFlight upload (an iPhone entry older than 7 days; a protected iPhone flow red then green twice in 7 days).\n'
         '    The Android and panel parts never block TestFlight."""\n'
         '    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))\n'
         '    import fix_me\n'
         '    data = fix_me.load()\n'
         '    today = fix_me.today_ist()\n'
         '    for l in fix_me.report_lines(data, today, "iphone"):\n'
         '        if not l.startswith("BLOCKS: "):  # each block is said once, as the error line below\n'
         '            say("iPhone: " + l)\n'
         '    out = fix_me.blockers(data, today, "iphone")\n'
         '    for b in out:\n'
         '        say("::error::iPhone: " + b)\n'
         '    if out:\n'
         '        say("iPhone: " + fix_me.FIX_STEPS)\n'
         '    return out\n'
         '\n'
         '\n'
         'def ios_gate(sha):\n'),
        ('    import flows_to_check as ftc\n'
         '    import nightly\n'
         '    runs = []\n',
         '    import flows_to_check as ftc\n'
         '    import nightly\n'
         '    blocks = ios_fixme_blocks()  # R-1075: printed first; they block whatever the runs below say\n'
         '    runs = []\n'),
        ('    ok, why = ios_cover(sc, heads, runs, ios_trials(heads), red)\n'
         '    say(("" if ok else "::error::") + why)\n'
         '    return 0 if ok else 1\n',
         '    ok, why = ios_cover(sc, heads, runs, ios_trials(heads), red)\n'
         '    say(("" if ok else "::error::") + why)\n'
         '    return 0 if ok and not blocks else 1\n'),
    ])

    # 3. deploy_gate.py: a panel deploy reads the panel part of origin/main's fix list.
    edit("scripts/ci/deploy_gate.py", [
        ('import io\nimport contextlib\nimport datetime\n',
         'import io\nimport contextlib\nimport datetime\nimport json\n'),
        ('  3. on PASS tags HEAD deploy-<name>-<UTC time> and pushes the tag: the next deploy judges only newer commits.\n',
         '  3. on PASS tags HEAD deploy-<name>-<UTC time> and pushes the tag: the next deploy judges only newer commits.\n'
         'R-1075 (fixlist-per-kind): a panel deploy also reads the admin panel part (kind panel) of docs/qa/fix-me.json on\n'
         'origin/main: a flaky panel test listed for more than 7 days stops it (fix the test). The phone and iPhone parts\n'
         'never stop a deploy, and a flaky panel test never stops the app release.\n'),
        ('\n\ndef main(argv: list[str]) -> int:\n',
         '\n\ndef fixme_problems(text: str, today: str) -> tuple[list[str], list[str]]:\n'
         '    """PURE. R-1075: (lines to print, problems that stop the deploy) from the text of docs/qa/fix-me.json: its admin\n'
         '    panel part (kind panel) only. A list it cannot read stops the deploy (a check that cannot read never passes)."""\n'
         '    import fix_me\n'
         '    try:\n'
         '        data = json.loads(text)\n'
         '        if not isinstance(data, dict):\n'
         '            raise ValueError("not a JSON object")\n'
         '    except ValueError as e:\n'
         '        return [], [f"could not read docs/qa/fix-me.json on origin/main ({e}): run git fetch and deploy again"]\n'
         '    shown = [l for l in fix_me.report_lines(data, today, "panel") if not l.startswith("BLOCKS: ")]\n'
         '    blocks = fix_me.blockers(data, today, "panel")\n'
         '    if blocks:  # each block is printed once, as a FAIL line; then the way out\n'
         '        shown.append(fix_me.FIX_STEPS)\n'
         '    return shown, blocks\n'
         '\n'
         '\n'
         'def main(argv: list[str]) -> int:\n'),
        ('    problems = tree_problems(dirty, on_main, head)\n'
         '    for p in problems:\n'
         '        print(f"FAIL: {p}")\n'
         '    if problems:\n'
         '        return 1\n',
         '    problems = tree_problems(dirty, on_main, head)\n'
         '    for p in problems:\n'
         '        print(f"FAIL: {p}")\n'
         '    if problems:\n'
         '        return 1\n'
         '    if name == "panel":  # R-1075: the admin panel part of the fix list (never the phone or iPhone parts)\n'
         '        import fix_me\n'
         '        code, text = git("show", "origin/main:docs/qa/fix-me.json")\n'
         '        shown, blocks = fixme_problems(text if code == 0 else "", fix_me.today_ist())\n'
         '        for line in shown:\n'
         '            print(line)\n'
         '        for b in blocks:\n'
         '            print(f"FAIL: {b}")\n'
         '        if blocks:\n'
         '            return 1\n'),
    ])

    # 4. fix-me.yml: the iPhone and panel sweep every 2 hours (its own job; the record job is unchanged).
    edit(".github/workflows/fix-me.yml", [
        ("# The list is paperwork (docs/), so this job commits it straight to main (docs/LANDING.md), like store-truth.yml.\n",
         "# The list is paperwork (docs/), so this job commits it straight to main (docs/LANDING.md), like store-truth.yml.\n"
         "# R-1075 (fixlist-per-kind): job `sweep` records the iPhone runs (ios.yml) and the build checks with admin panel\n"
         "# tests (ci.yml) that finished on main, every 2 hours (kinds iphone and panel). A sweep, not workflow_run: GitHub\n"
         "# raises no workflow_run event for a run the workflow key started (8 of 34 panel-test runs on main, 14-17 Dec\n"
         "# 2026), and ci.yml runs on every branch. Each release check reads only its own kind.\n"),
        ("on:\n  workflow_run:\n",
         "on:\n  schedule:\n    - cron: '41 */2 * * *'  # R-1075: job `sweep` only\n  workflow_run:\n"),
    ])
    text, crlf = OUT[".github/workflows/fix-me.yml"]
    assert "\n  sweep:\n" not in text, "fix-me.yml already has a sweep job"
    text = text.rstrip("\n") + "\n" + (
        "\n"
        "  # R-1075: the iPhone runs and the build checks on main of the last 3 days that the list has not read yet\n"
        "  # (docs/qa/fix-me.json \"read\"), oldest first. A read that failed is named, the rest is kept, the job ends red,\n"
        "  # and the next sweep reads that run again.\n"
        "  sweep:\n"
        "    if: github.event_name == 'schedule'\n"
        "    runs-on: ubuntu-latest\n"
        "    timeout-minutes: 20\n"
        "    steps:\n"
        "      - uses: actions/checkout@v4\n"
        "        with:\n"
        "          ref: main\n"
        "      - name: Sweep the iPhone and panel runs onto the fix-me list\n"
        "        env:\n"
        "          GITHUB_TOKEN: ${{ github.token }}\n"
        "        run: |\n"
        "          set -o pipefail\n"
        "          git config user.name \"github-actions[bot]\"\n"
        "          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n"
        "          for i in 1 2 3 4 5; do\n"
        "            git fetch -q origin main && git reset -q --hard origin/main\n"
        "            # rc 0 = read; 3 = saved, but a run could not be read (named in the log; the next sweep tries it again).\n"
        "            rc=0\n"
        "            python3 scripts/ci/fix_me.py sweep | tee -a \"$GITHUB_STEP_SUMMARY\" || rc=$?\n"
        "            python3 scripts/ci/fix_me.py report >> \"$GITHUB_STEP_SUMMARY\" || true\n"
        "            git diff --quiet -- docs/qa/fix-me.json && exit $rc\n"
        "            git add docs/qa/fix-me.json\n"
        "            git commit -q -m \"R-1075: fix-me list after the iPhone and panel sweep\"\n"
        "            if git push -q origin HEAD:main; then exit $rc; fi\n"
        "            sleep $((RANDOM % 20 + 5))\n"
        "          done\n"
        "          echo \"::error::Could not push the fix-me list after the sweep (5 tries).\"\n"
        "          exit 1\n")
    OUT[".github/workflows/fix-me.yml"] = (text, crlf)

    # 5. docs/system-map/features.json: one new feature row after F-server-613 (the map did not know the fix list).
    rel = "docs/system-map/features.json"
    text, crlf = read(rel)
    assert "scripts/ci/fix_me.py" not in text, "features.json already names fix_me.py"
    nums = [int(n) for n in re.findall(r'"id":\s*"F-server-(\d+)"', text)]
    lines = text.split("\n")
    at = [i for i, l in enumerate(lines) if re.search(r'"id":\s*"F-server-613"', l)]
    assert len(at) == 1, f"{rel}: F-server-613 found {len(at)} times"
    assert lines[at[0]].rstrip().endswith("},"), f"{rel}: the F-server-613 line is not followed by another row"

    def line_of(path, pattern):
        src = OUT.get(path, read(path))[0].split("\n")
        hit = [i + 1 for i, l in enumerate(src) if l.startswith(pattern)]
        assert len(hit) == 1, f"{path}: '{pattern}' found {len(hit)} times"
        return f"{path}:{hit[0]}"

    row = {"kind": "feature", "id": f"F-server-{max(nums) + 1}", "surface": "server", "area": "server/ci-workflows",
           "name": "Fix list of flaky tests, one part per kind (phone tests, iPhone flows, admin panel tests): records "
                   "tests that passed only on their second try (after every phone-test run; every 2 hours for iPhone "
                   "runs and build checks on main); each release check reads only its own kind: the Android release, "
                   "the TestFlight upload and the admin panel deploy",
           "roles": ["system"], "switch": "none", "tier": "free",
           "entry": [line_of(".github/workflows/fix-me.yml", "on:"), line_of("scripts/ci/fix_me.py", "def sweep("),
                     line_of("scripts/ci/phone_gate.py", "def ios_fixme_blocks("),
                     line_of("scripts/ci/deploy_gate.py", "def fixme_problems(")],
           "status": "live", "sources": ["file#.github/workflows/fix-me.yml", "file#scripts/ci/fix_me.py"],
           "wi": "A2-server-ci-workflows"}
    lines.insert(at[0] + 1, json.dumps(row, ensure_ascii=False, separators=(",", ":")) + ",")
    text = "\n".join(lines)
    json.loads(text)  # still valid JSON
    OUT[rel] = (text, crlf)

for rel, (text, crlf) in OUT.items():
    if rel.endswith(".py"):
        compile(text, rel, "exec")  # every Python file still parses
    with open(os.path.join(ROOT, rel), "wb") as f:
        f.write((text.replace("\n", "\r\n") if crlf else text).encode("utf-8"))
    print(f"edited {rel}")
```

### c6_fixme_block.py (the new part of scripts/ci/fix_me.py; c6_edit.py inserts it before `def main`)

```python
# ---------------------------------------------------------------- R-1075: one list, three kinds (fixlist-per-kind)
# Owner, 16 Dec 2026: "I just do not want to say that a cloud test run failed because of a faulty test ever again".
# Each entry and protected red has a kind; each release check reads only its own (blockers(kind), report_lines(kind)).
# The iPhone and panel runs are read on main and land/ branches, by `sweep` (fix-me.yml, every 2 hours): GitHub raises
# no workflow_run event for a run the workflow key started, and the robot's iPhone trials run only on land/ branches.

KINDS = ("android", "iphone", "panel")
LABEL = {"android": "", "iphone": "iPhone ", "panel": "admin panel "}
NOUN = {"android": "flaky flow(s)", "iphone": "flaky flow(s)", "panel": "flaky test(s)"}
HEAD = {"android": "they do not block, they still run every night",
        "iphone": "they block TestFlight only when older than 7 days; protected iPhone flows are never listed here",
        "panel": "they block a panel deploy only when older than 7 days; they never block the app release"}
WORKFLOW_KIND = {"qa-device.yml": "android", "ios.yml": "iphone", "ci.yml": "panel"}
IOS_WORKFLOW = "ios.yml"
CI_WORKFLOW = "ci.yml"
GREEN_DAYS_TO_LEAVE = 5
SWEEP_DAYS = 3
# At most this many runs of each kind per sweep, oldest first (the rest the next sweep): a sweep stays far inside its
# 20-minute job limit (69 runs took 7.5 minutes on a laptop, 17 Dec 2026) and pushes what it read (critic C7).
SWEEP_MAX = 60
# The first day the sweep reads: ios.yml printed no second-try lines before 16 Dec 2026 23:05 IST (17:35 UTC), so
# an older iPhone run cannot be read (run 49818635680: no verdict count). The query day is a UTC day.
SWEEP_FIRST_DAY = "2026-12-17"
READ_KEEP = 1000
# Said under every iPhone or panel block (critic A2: the stop line needs a way out).
FIX_STEPS = ("What to do: fix the test. When the fix is on main, delete its row from docs/qa/fix-me.json on main in a "
             "commit that names the fix (or wait for 5 green days), then run this check again.")
STAMP = re.compile(r"^\d{4}-\d\d-\d\dT[\d:.]+Z ")
# ios.yml's second-try wrapper: `echo "FLAKY $name"` (name = the flow file without .yaml); the group's verdict prints
# those lines again and, when every flow passed, "Every flow ran and passed (second tries: N FLAKY lines)".
IOS_FLAKY = re.compile(r"^FLAKY ([A-Za-z0-9_.-]+)$")
IOS_SECOND_TRIES = re.compile(r"^Every flow ran and passed \(second tries: (\d+) FLAKY lines\)$")
# ci.yml: the job that runs this step runs the admin journeys; playwright_flaky.py prints in the same job
# "::warning::FLAKY <file> > <title> passed on its second try" (in the log "##[warning]FLAKY ...") and the count.
PANEL_STEP = "Admin journeys (phone, real forms)"
PANEL_FLAKY = re.compile(r"##\[warning\]FLAKY (.+) passed on its second try$")
PANEL_COUNT = re.compile(r"^Panel tests that passed on the second try: (\d+)$")


def kind_of(item):
    """PURE. The kind of an entry or a protected red: android when it has none (every row written before R-1075)."""
    return item.get("kind") or "android"


def run_kind(run):
    """PURE. The kind a finished run records: android (qa-device.yml), iphone (ios.yml), panel (ci.yml); None for any
    other workflow. A run with no workflow path is android (before R-1075 only phone-test runs were recorded)."""
    name = (run.get("path") or "").rsplit("/", 1)[-1]
    return WORKFLOW_KIND.get(name) if name else "android"


def branch_read(run):
    """PURE. True for a run the iPhone and panel lists read: on main or a land/ branch (the robot tests there the exact
    commit that lands, and its iPhone trials run only there); never a pull request, preview/ or any other branch."""
    b = run.get("head_branch") or ""
    return run.get("event") != "pull_request" and (b == "main" or b.startswith("land/"))


def run_key(run):
    """PURE. "<run id>.<try>": a run re-run with "Re-run failed jobs" is read again for its new FLAKY lines."""
    return f"{run.get('id')}.{run.get('run_attempt') or 1}"


def green_run(data, kind, date, at, ran_green):
    """PURE (mutates). One finished iPhone or panel run on main: each entry of `kind` that ran green in it
    (ran_green(entry)) and was not flaky in it gets `date` as a green day, but only when the run started (`at`) after
    the entry's last FLAKY run. GREEN_DAYS_TO_LEAVE green days: the entry leaves. Returns the flows that left."""
    gone = []
    for e in [x for x in data.get("entries", []) if kind_of(x) == kind]:
        if not ran_green(e) or at <= (e.get("last_flaky_at") or ""):
            continue
        days = e.setdefault("green_dates", [])
        if date not in days:
            days.append(date)
        if len(days) >= GREEN_DAYS_TO_LEAVE:
            data["entries"].remove(e)
            gone.append(e["flow"])
    return gone


def ios_flaky_names(log):
    """PURE. The flows a group job's log printed as "FLAKY <name>" (ios.yml's second-try wrapper), once each."""
    out = []
    for raw in (log or "").splitlines():
        m = IOS_FLAKY.match(STAMP.sub("", raw.strip()))
        if m and m.group(1) not in out:
            out.append(m.group(1))
    return out


def ios_second_tries(log):
    """PURE. N of the verdict line "Every flow ran and passed (second tries: N FLAKY lines)", or None."""
    for raw in (log or "").splitlines():
        m = IOS_SECOND_TRIES.match(STAMP.sub("", raw.strip()))
        if m:
            return int(m.group(1))
    return None


def panel_step(job):
    """PURE. The conclusion of a job's admin journeys step; None when the job has no such step."""
    for s in job.get("steps") or []:
        if s.get("name") == PANEL_STEP:
            return s.get("conclusion")
    return None


def panel_flaky_tests(log):
    """PURE. (the tests a job's log names as FLAKY, once each; how many FLAKY lines it has; the count line's N or
    None) for one job that ran the admin journeys."""
    keys, lines, count = [], 0, None
    for raw in (log or "").splitlines():
        line = STAMP.sub("", raw.strip())
        m = PANEL_FLAKY.search(line)
        if m:
            lines += 1
            if m.group(1) not in keys:
                keys.append(m.group(1))
        c = PANEL_COUNT.match(line)
        if c:
            count = int(c.group(1))
    return keys, lines, count


def job_text(pg, job, rid):
    """The log of one job; a log it cannot read raises RuntimeError naming the run (never "nothing was flaky")."""
    try:
        return pg.job_log(job["id"])
    except Exception as e:  # noqa: BLE001 R-1070 lesson: a reader that cannot read must say so
        raise RuntimeError(f"could not read the log of job '{job.get('name')}' of run {rid}: {type(e).__name__}: {e}")


def ios_record(pg, run, jobs, data, cfg):
    """One finished iPhone run on main (whole run or trial). Each "FLAKY <name>" of a group job is recorded as kind
    iphone (protected by the same area map as Android: protected_reds, else entries). Each entry whose group passed on
    its first attempt in this run, with no FLAKY for it, gets a green day. Returns plain lines."""
    import flows_to_check as ftc
    rid, at, sha = run["id"], run.get("created_at") or "", run.get("head_sha", "")
    date = at[:10] or today_ist()
    by = {j.get("name"): j for j in jobs}
    build = by.get("build") or {}
    if build.get("conclusion") != "success":
        return [f"iPhone run {rid}: its build job did not pass, so no flow ran"]
    groups = pg.ios_groups_from_log(job_text(pg, build, rid))
    if not groups:
        raise RuntimeError(f"iPhone run {rid}: its build job's log shows no check groups (the 'Check groups' lines)")
    said, ok = [], set()
    for g, names in groups.items():
        j = by.get(f"checks ({g})") or {}
        c = j.get("conclusion")
        if c not in ("success", "failure", "cancelled", "timed_out"):
            said.append(f"iPhone run {rid}: group {g} " + (f"ended '{c}'" if c else "has no job") + ": not read")
            continue
        if c in ("cancelled", "timed_out") and not j.get("steps"):
            # No Mac took the job (run 49818635680, 16 Dec 2026: 4 of 5 groups): it has no log and ran no flow.
            said.append(f"iPhone run {rid}: group {g} was {c} before it started (no log): not read")
            continue
        log = job_text(pg, j, rid)
        flaky = ios_flaky_names(log)
        if c == "success":
            n = ios_second_tries(log)
            if n is None or n != len(flaky):
                raise RuntimeError(f"iPhone run {rid}: group {g} passed, but its verdict line says {n} second tries "
                                   f"and its log shows {len(flaky)} FLAKY name(s): the reader no longer fits ios.yml")
            if int(j.get("run_attempt") or 1) == 1:
                ok.add(g)
        for name in flaky:
            flow = name + ".yaml"
            what = add_flaky(data, flow, ftc.ios_trial_name(flow), rid, date, sha, cfg, f"FLAKY {name} (group {g})",
                             None, "iphone", g, at)
            said.append(f"iPhone {flow}: {what}")

    def ran_green(e):
        part = e.get("part")
        g = next((x for x, ns in groups.items() if part in ns), None) if part else e.get("group")
        return g in ok

    gone = green_run(data, "iphone", date, at, ran_green)
    said.append(f"iPhone run {rid}: groups green on their first try: {', '.join(sorted(ok)) or 'none'}; left the "
                f"list after {GREEN_DAYS_TO_LEAVE} green days: {', '.join(gone) or 'none'}")
    return said


def panel_record(pg, run, jobs, data, cfg):
    """One finished build check (ci.yml) on main. Each FLAKY panel test of a job that ran the admin journeys is recorded
    as kind panel. When every such job's admin journeys passed on its first attempt, every other panel entry gets a
    green day. A light run (no admin journeys) is read and changes nothing. Returns plain lines."""
    rid, at, sha = run["id"], run.get("created_at") or "", run.get("head_sha", "")
    date = at[:10] or today_ist()
    pj = [j for j in jobs if panel_step(j) is not None]
    ran = [j for j in pj if panel_step(j) in ("success", "failure")]
    if not ran:
        return [f"build check {rid}: no admin journeys ran to the end (a light run, or they were cancelled)"]
    said, flaky = [], []
    for j in ran:
        keys, lines, count = panel_flaky_tests(job_text(pg, j, rid))
        if count is None:
            if panel_step(j) == "success":
                raise RuntimeError(f"build check {rid}: job '{j.get('name')}' passed its admin journeys but printed no "
                                   "'Panel tests that passed on the second try' line: the reader no longer fits ci.yml")
            said.append(f"build check {rid}: job '{j.get('name')}' has no panel report (its admin journeys failed "
                        "before the report)")
        elif count != lines:
            raise RuntimeError(f"build check {rid}: job '{j.get('name')}' says {count} second-try pass(es) but its log "
                               f"shows {lines} FLAKY line(s): the reader no longer fits playwright_flaky.py")
        flaky += [k for k in keys if k not in flaky]
    for k in flaky:
        what = add_flaky(data, k, None, rid, date, sha, cfg, "FLAKY " + k, None, "panel", None, at)
        said.append(f"panel {k}: {what}")
    green = len(ran) == len(pj) and all(panel_step(j) == "success" and int(j.get("run_attempt") or 1) == 1 for j in pj)
    gone = green_run(data, "panel", date, at, lambda e: True) if green else []
    said.append(f"build check {rid}: admin journeys " + ("green on their first try" if green else
                "not all green on their first try (no green day)") + f" in {len(ran)} job(s); left the list after "
                f"{GREEN_DAYS_TO_LEAVE} green days: {', '.join(gone) or 'none'}")
    return said


def record_other(pg, run, kind, cfg, path=LIST_PATH):
    """R-1075. Record one finished iPhone run (kind iphone) or build check (kind panel) on main, once (data['read']).
    Raises RuntimeError naming the run when it cannot read what it needs: nothing is saved, and the next sweep reads
    the run again."""
    rid = run.get("id")
    if kind is None:
        return [f"run {rid} ({run.get('path') or '?'}) is not a phone, iPhone or build-check run: nothing recorded"]
    if not branch_read(run):
        return [f"{kind} run {rid} is on {run.get('head_branch')} ({run.get('event')}): the iPhone and panel lists read "
                "main and land/ branches only"]
    if run.get("status") != "completed":
        return [f"{kind} run {rid} has not finished: nothing recorded"]
    data = load(path)
    key = run_key(run)
    read = data.setdefault("read", {}).setdefault(kind, [])
    if key in read:
        return [f"{kind} run {key}: already read"]
    try:
        jobs = pg.run_jobs(rid)
        said = (ios_record if kind == "iphone" else panel_record)(pg, run, jobs, data, cfg)
    except RuntimeError:
        raise
    except Exception as e:  # noqa: BLE001 a read that failed names the run; never "nothing was flaky"
        raise RuntimeError(f"could not read {kind} run {rid}: {type(e).__name__}: {e}")
    data["read"][kind] = (read + [key])[-READ_KEEP:]
    (data.get("unread") or {}).get(kind, {}).pop(key, None)
    save(data, path)
    return said


def sweep(since, path=LIST_PATH):
    """R-1075: record every finished iPhone run (ios.yml) and build check (ci.yml) on main or a land/ branch created
    since `since` (YYYY-MM-DD, never before SWEEP_FIRST_DAY) that the list has not read yet (per run and try), oldest
    first. A run it cannot read is named, kept under "unread" (every report shows it) and tried again by the next
    sweep. fix-me.yml runs it every 2 hours."""
    import release_scope as rs
    pg = _gh()
    cfg = rs.load_areas()
    said = []
    since = max(since, SWEEP_FIRST_DAY)
    for kind, wf in (("iphone", IOS_WORKFLOW), ("panel", CI_WORKFLOW)):
        runs, page = [], 1
        while True:
            d = pg.api(f"/repos/{pg.REPO}/actions/workflows/{wf}/runs?status=completed"
                       f"&created=%3E%3D{since}&per_page=100&page={page}")
            got = d.get("workflow_runs", [])
            runs += [r for r in got if branch_read(r)]
            if len(got) < 100:
                break
            page += 1
        read = set(load(path).get("read", {}).get(kind, []))
        todo = sorted((r for r in runs if run_key(r) not in read), key=lambda r: r.get("created_at") or "")
        said.append(f"{kind}: {len(runs)} finished run(s) on main and land/ branches since {since}; {len(todo)} not "
                    "read yet" + (f"; reading the oldest {SWEEP_MAX} now" if len(todo) > SWEEP_MAX else ""))
        todo = todo[:SWEEP_MAX]
        for r in todo:
            try:
                said += record_other(pg, r, kind, cfg, path)
            except RuntimeError as e:
                data = load(path)
                data.setdefault("unread", {}).setdefault(kind, {})[run_key(r)] = str(e)[:200]
                save(data, path)
                said.append(f"could not read {kind} run {r.get('id')}: nothing recorded for it ({e})")
    return said


def days_ago(n):
    return (dt.date.fromisoformat(today_ist()) - dt.timedelta(days=n)).isoformat()
```

### c6_tests_fix_me.py (the new test classes for scripts/ci/test_fix_me.py)

```python
def screens_cfg(*globs):
    """A copy of the real area map where these flow globs are in the unprotected screens area (R-1075 tests: today every
    iPhone flow is protected by the map, so an unprotected iPhone entry needs a made-up map)."""
    import copy
    cfg = copy.deepcopy(CFG)
    cfg["areas"]["screens"]["flows"] = list(cfg["areas"]["screens"].get("flows", [])) + list(globs)
    return cfg


PANEL_KEY = ('r448-uat.spec.mjs > R448-3 Verify with WhatsApp: coming back to the page > phone: the message says to '
             'come back; back on the page "Checking your number…" and no send look; 20 s later what to do')
# Run 50008469994 (17 Dec 2026, branch preview/f408-proof), job "check": its real lines around the panel second try.
PANEL_LOG = ("2026-12-17T08:59:25.1492898Z   1 flaky\n"
             "2026-12-17T08:59:25.1525270Z ##[notice]  1 flaky\n"
             "2026-12-17T08:59:25.2030710Z ##[group]Run python3 scripts/ci/playwright_flaky.py "
             "apps/dashboard/e2e/.results/results.json\n"
             "2026-12-17T08:59:25.2363344Z ##[warning]FLAKY " + PANEL_KEY + " passed on its second try\n"
             "2026-12-17T08:59:25.2364961Z Panel tests that passed on the second try: 1\n")
PANEL_LOG_NONE = "2026-12-17T09:16:13.0108128Z Panel tests that passed on the second try: 0\n"
# ios.yml group logs: the wrapper's own lines (run 49966409343 job 154028212357 for the script echo and FAILED TWICE
# lines, 17 Dec 2026); no real FLAKY line exists yet, so the FLAKY lines are written in the wrapper's exact form
# (echo "FLAKY $name"; the verdict cats flaky-lines.txt again; ::warning:: shows as ##[warning]).
IOS_SCRIPT_ECHO = ('2026-12-17T04:00:18.5809160Z \x1b[36;1m    if [ $rc -eq 0 ]; then echo "FLAKY $name"; echo "FLAKY '
                   '$name" >> "$RUNNER_TEMP/flaky-lines.txt"; echo "::warning::FLAKY $name passed on its second try"'
                   '\x1b[0m\n')
IOS_LOG_FLAKY = (IOS_SCRIPT_ECHO +
                 "2026-12-17T05:10:12.4879360Z FLAKY ios-r942-backup\n"
                 "2026-12-17T05:10:12.5338720Z ##[warning]FLAKY ios-r942-backup passed on its second try\n"
                 "2026-12-17T05:23:47.3267580Z ### Verdict (every flow), group join\n"
                 "2026-12-17T05:23:47.3269450Z FLAKY ios-r942-backup\n"
                 "2026-12-17T05:23:47.3270000Z Every flow ran and passed (second tries: 1 FLAKY lines)\n")
IOS_LOG_GREEN = ("2026-12-17T05:23:47.3267580Z ### Verdict (every flow), group join\n"
                 "2026-12-17T05:23:47.3270000Z Every flow ran and passed (second tries: 0 FLAKY lines)\n")
IOS_LOG_TWICE = (IOS_SCRIPT_ECHO +
                 "2026-12-17T04:10:12.4879360Z FAILED TWICE ios-first-screens\n"
                 "2026-12-17T04:10:12.5338720Z ##[error]FAILED TWICE ios-first-screens\n"
                 "2026-12-17T04:23:47.3269450Z - FAILED: ios-first-screens (step first_screens), log maestro.log\n")
IOS_BUILD_LOG = ("2026-12-17T03:49:16.0375880Z launch ,ios-first-screens,ios-save-to-gallery,ios-rest-alert,\n"
                 "2026-12-17T03:49:16.0375990Z join ,ios-r942,ios-r951,ios-r866,\n")


class PerKind(unittest.TestCase):
    """R-1075 (fixlist-per-kind): one list, three kinds; each release check reads only its own."""

    def old_of_each_kind(self):
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-01", "s", CFG)
        d["entries"].append({"kind": "iphone", "flow": "ios-r985-whole-words.yaml", "part": "ios-r985", "group": "workout",
                             "first_seen": "2026-12-01", "last_seen": "2026-12-01", "runs": [2], "green_dates": [],
                             "last_flaky_at": "2026-12-01T03:00:00Z"})
        fm.add_flaky(d, PANEL_KEY, None, 3, "2026-12-01", "s", CFG, "FLAKY", None, "panel", None, "2026-12-01T05:00:00Z")
        return d

    def test_each_release_check_reads_only_its_own_kind(self):
        d = self.old_of_each_kind()
        self.assertEqual(len(fm.blockers(d, "2026-12-17")), 3, "fix_me.py check reads every kind")
        for kind, word in (("android", LOOK), ("iphone", "ios-r985-whole-words.yaml"), ("panel", "r448-uat.spec.mjs")):
            got = fm.blockers(d, "2026-12-17", kind)
            self.assertEqual(len(got), 1, (kind, got))
            self.assertIn(word, got[0])

    def test_a_flaky_panel_test_never_blocks_the_app_release(self):
        d = fm.blank()
        fm.add_flaky(d, PANEL_KEY, None, 3, "2026-11-01", "s", CFG, "FLAKY", None, "panel", None, "2026-11-01T05:00:00Z")
        self.assertEqual(fm.blockers(d, "2026-12-17", "android"), [])
        self.assertEqual(fm.blockers(d, "2026-12-17", "iphone"), [])
        self.assertEqual(fm.report_lines(d, "2026-12-17", "android"), ["Fix-me list: empty."])
        self.assertEqual(fm.listed(d), {})
        self.assertTrue(any("admin panel r448-uat.spec.mjs" in b and "flaky for 46 days" in b
                            for b in fm.blockers(d, "2026-12-17", "panel")))

    def test_rows_written_before_this_change_are_android(self):
        d = fm.blank()
        d["entries"].append({"flow": LOOK, "part": "ulook", "first_seen": "2026-12-13", "runs": [1], "green_nights": 0,
                             "red_nights": 0})
        d["protected_reds"] += [{"flow": PAY, "run": r, "red_run": r, "date": "2026-12-14", "green_after": True}
                                for r in (5, 6)]
        self.assertEqual(fm.kind_of(d["entries"][0]), "android")
        self.assertIn(LOOK, fm.listed(d))
        self.assertEqual(fm.listed(d, "iphone"), {})
        self.assertEqual(len(fm.blockers(d, "2026-12-15", "android")), 1)
        self.assertEqual(fm.blockers(d, "2026-12-15", "iphone"), [])

    def test_the_android_words_stay_the_same(self):
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-01", "s", CFG)
        for r in (5, 6):
            fm.add_flaky(d, PAY, None, r, "2026-12-08", "s", CFG)
        self.assertEqual(fm.blockers(d, "2026-12-09", "android"), [
            "fix-me uat-rel-look.yaml has been flaky for 8 days (more than 7): fix the test",
            "protected flow uat-rel-f79-pay.yaml was red then green 2 times in 7 days (runs 5, 6): find the cause "
            "before releasing"])
        self.assertTrue(fm.report_lines(d, "2026-12-09", "android")[0].startswith(
            "Fix-me list (1 flaky flow(s); they do not block, they still run every night):"))

    def test_an_iphone_flow_is_protected_by_the_same_area_map_as_android(self):
        d = fm.blank()
        self.assertEqual(fm.add_flaky(d, "ios-full-workout.yaml", "ios-full-workout", 7, "2026-12-16", "s", CFG,
                                      "FLAKY ios-full-workout (group workout)", None, "iphone", "workout",
                                      "2026-12-16T03:17:00Z"), "protected")
        self.assertEqual((d["entries"], fm.kind_of(d["protected_reds"][0])), ([], "iphone"))
        self.assertEqual(fm.blockers(d, "2026-12-17", "iphone"), [], "once is not a block")
        fm.add_flaky(d, "ios-full-workout.yaml", "ios-full-workout", 8, "2026-12-17", "s", CFG, "", None, "iphone",
                     "workout", "2026-12-17T03:17:00Z")
        got = fm.blockers(d, "2026-12-17", "iphone")
        self.assertEqual(len(got), 1)
        self.assertTrue(got[0].startswith("protected iPhone flow ios-full-workout.yaml was red then green 2 times"), got)
        self.assertEqual(fm.blockers(d, "2026-12-17", "android"), [], "an iPhone flake never blocks the Android release")

    def test_the_same_flow_file_on_two_platforms_counts_apart(self):
        d = fm.blank()
        fm.add_flaky(d, "plus-monthly.yaml", None, 1, "2026-12-16", "s", CFG)
        fm.add_flaky(d, "plus-monthly.yaml", "ios-r899-plus", 2, "2026-12-16", "s", CFG, "", None, "iphone", "plus",
                     "2026-12-16T03:17:00Z")
        self.assertEqual(fm.blockers(d, "2026-12-17"), [], "one flake on each platform is not twice on one")

    def test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days(self):
        cfg = screens_cfg("ios-r985*")
        d = fm.blank()
        self.assertEqual(fm.add_flaky(d, "ios-r985-whole-words.yaml", "ios-r985", 7, "2026-12-16", "s", cfg, "FLAKY",
                                      None, "iphone", "workout", "2026-12-16T03:17:00Z"), "added")
        self.assertEqual(fm.listed(d, "iphone")["ios-r985-whole-words.yaml"]["group"], "workout")
        yes = lambda e: True  # noqa: E731
        self.assertEqual(fm.green_run(d, "iphone", "2026-12-16", "2026-12-16T03:00:00Z", yes), [])
        self.assertEqual(fm.listed(d, "iphone")["ios-r985-whole-words.yaml"]["green_dates"], [],
                         "a run that started before the FLAKY run is not a green day")
        for day in ("2026-12-17", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"):
            self.assertEqual(fm.green_run(d, "iphone", day, day + "T03:17:00Z", yes), [])
        self.assertEqual(len(fm.listed(d, "iphone")["ios-r985-whole-words.yaml"]["green_dates"]), 4,
                         "two green runs on one day are one green day")
        self.assertEqual(fm.green_run(d, "iphone", "2026-12-21", "2026-12-21T03:17:00Z", yes),
                         ["ios-r985-whole-words.yaml"])
        self.assertEqual(d["entries"], [])

    def test_a_new_flaky_run_clears_the_green_days(self):
        d = fm.blank()
        fm.add_flaky(d, PANEL_KEY, None, 1, "2026-12-16", "s", CFG, "", None, "panel", None, "2026-12-16T01:00:00Z")
        for day in ("2026-12-17", "2026-12-18"):
            fm.green_run(d, "panel", day, day + "T01:00:00Z", lambda e: True)
        self.assertEqual(fm.add_flaky(d, PANEL_KEY, None, 9, "2026-12-19", "s", CFG, "", None, "panel", None,
                                      "2026-12-19T01:00:00Z"), "updated")
        e = fm.listed(d, "panel")[PANEL_KEY]
        self.assertEqual((e["green_dates"], e["runs"], e["first_seen"]), ([], [1, 9], "2026-12-16"))
        # Negative: a green run that did not run the entry's tests gives no green day.
        fm.green_run(d, "panel", "2026-12-20", "2026-12-20T01:00:00Z", lambda e: False)
        self.assertEqual(fm.listed(d, "panel")[PANEL_KEY]["green_dates"], [])
        # The same FLAKY run read again (a re-run of it is read per try) never clears the days earned since.
        fm.green_run(d, "panel", "2026-12-21", "2026-12-21T01:00:00Z", lambda e: True)
        fm.add_flaky(d, PANEL_KEY, None, 9, "2026-12-19", "s", CFG, "", None, "panel", None, "2026-12-19T01:00:00Z")
        self.assertEqual(fm.listed(d, "panel")[PANEL_KEY]["green_dates"], ["2026-12-21"])

    def test_phone_nights_never_touch_iphone_or_panel_rows(self):
        d = self.old_of_each_kind()
        before = [dict(e) for e in d["entries"] if fm.kind_of(e) != "android"]
        fm.night(d, 100, "2026-12-13", {"ios-r985-whole-words.yaml", PANEL_KEY}, "default", {"ulook"})
        self.assertEqual([e for e in d["entries"] if fm.kind_of(e) != "android"], before)

    def test_the_report_names_each_kind(self):
        d = self.old_of_each_kind()
        self.assertEqual(fm.report_lines(fm.blank(), "2026-12-17"), ["Fix-me list: empty."])
        self.assertEqual(fm.report_lines(fm.blank(), "2026-12-17", "iphone"), ["Fix-me list (iPhone): empty."])
        ios = fm.report_lines(d, "2026-12-17", "iphone")
        self.assertTrue(ios[0].startswith("Fix-me list (iPhone) (1 flaky flow(s);"), ios)
        self.assertIn("ios-r985-whole-words.yaml (group workout, since 2026-12-01, runs 2, green days 0/5)", ios[1])
        self.assertTrue(ios[-1].startswith("BLOCKS: fix-me iPhone ios-r985-whole-words.yaml has been flaky"), ios)
        every = "\n".join(fm.report_lines(d, "2026-12-17"))
        for word in ("Fix-me list (1 flaky flow(s)", "Fix-me list (iPhone)", "Fix-me list (admin panel) (1 flaky test(s)"):
            self.assertIn(word, every)

    def test_the_report_shows_protected_iphone_reds_and_runs_not_read(self):
        """Critic B2: every iPhone flow is protected today, so the iPhone part shows its protected reds of 7 days."""
        d = fm.blank()
        fm.add_flaky(d, "ios-full-workout.yaml", "ios-full-workout", 7, "2026-12-16", "s", CFG, "", None, "iphone",
                     "workout", "2026-12-16T03:17:00Z")
        d["unread"] = {"iphone": {"44.1": "could not read the log of job 'checks (gym)' of run 44: HTTPError"}}
        ios = fm.report_lines(d, "2026-12-17", "iphone")
        self.assertEqual(ios, ["Protected iPhone flows red then green in the last 7 days (2 times blocks):",
                               "  ios-full-workout.yaml: 1 time(s), runs 7",
                               "Not read (iPhone): 1 run(s) the sweep could not read; read them again with fix_me.py "
                               "sweep --since <their day>:",
                               "  run 44.1: could not read the log of job 'checks (gym)' of run 44: HTTPError"])
        self.assertEqual(fm.report_lines(d, "2026-12-30", "iphone")[0][:8], "Not read", "a red older than 7 days drops")
        self.assertEqual(fm.report_lines(d, "2026-12-17", "android"), ["Fix-me list: empty."])

    def test_the_list_file_says_which_kinds_it_holds(self):
        with tempfile.TemporaryDirectory() as t:
            p = os.path.join(t, "fix-me.json")
            fm.save({"_about": "old words", "entries": [], "protected_reds": [], "nights": []}, p)
            d = fm.load(p)
            self.assertIn("iphone", d["_about"])
            self.assertEqual(d["read"], {})


class KindReaders(unittest.TestCase):
    """R-1075: the readers of the iPhone and panel logs, on the lines the workflows really print."""

    def test_the_iphone_reader_reads_the_second_try_lines(self):
        self.assertEqual(fm.ios_flaky_names(IOS_LOG_FLAKY), ["ios-r942-backup"])
        self.assertEqual(fm.ios_second_tries(IOS_LOG_FLAKY), 1)
        self.assertEqual((fm.ios_flaky_names(IOS_LOG_GREEN), fm.ios_second_tries(IOS_LOG_GREEN)), ([], 0))
        # Negative: a flow red on both tries, the wrapper's own script lines and ::warning:: lines are no FLAKY flow.
        self.assertEqual((fm.ios_flaky_names(IOS_LOG_TWICE), fm.ios_second_tries(IOS_LOG_TWICE)), ([], None))

    def test_the_panel_reader_reads_the_real_lines(self):
        self.assertEqual(fm.panel_flaky_tests(PANEL_LOG), ([PANEL_KEY], 1, 1))
        self.assertEqual(fm.panel_flaky_tests(PANEL_LOG_NONE), ([], 0, 0))
        self.assertEqual(fm.panel_flaky_tests("2026-12-17T09:16:13Z No panel report\n"), ([], 0, None))

    def test_the_panel_reader_reads_what_playwright_flaky_prints(self):
        # Round trip: the real playwright_flaky.py prints, GitHub shows "::warning::" as "##[warning]", fix_me reads it.
        import contextlib
        import io
        import json
        import playwright_flaky
        report = {"suites": [{"title": "a.spec.mjs", "file": "a.spec.mjs", "specs": [
            {"title": "J1 sells a plan", "file": "a.spec.mjs", "tests": [{"status": "flaky"}]},
            {"title": "J2 stays", "file": "a.spec.mjs", "tests": [{"status": "expected"}]}]}]}
        with tempfile.TemporaryDirectory() as t:
            p = os.path.join(t, "results.json")
            with open(p, "w", encoding="utf-8") as f:
                json.dump(report, f)
            out = io.StringIO()
            saved = os.environ.pop("GITHUB_STEP_SUMMARY", None)
            try:
                with contextlib.redirect_stdout(out):
                    playwright_flaky.main(["x", p])
            finally:
                if saved is not None:
                    os.environ["GITHUB_STEP_SUMMARY"] = saved
        log = "".join(f"2026-12-17T09:16:13.0000000Z {l.replace('::warning::', '##[warning]')}\n"
                      for l in out.getvalue().splitlines())
        self.assertEqual(fm.panel_flaky_tests(log), (["a.spec.mjs > J1 sells a plan"], 1, 1))

    def test_each_run_is_read_by_its_workflow(self):
        self.assertEqual(fm.run_kind({"path": ".github/workflows/qa-device.yml"}), "android")
        self.assertEqual(fm.run_kind({"path": ".github/workflows/ios.yml"}), "iphone")
        self.assertEqual(fm.run_kind({"path": ".github/workflows/ci.yml"}), "panel")
        self.assertEqual(fm.run_kind({}), "android")
        self.assertIsNone(fm.run_kind({"path": ".github/workflows/qa-journeys.yml"}))

    def test_the_readers_still_fit_the_workflows(self):
        # A reworded line must turn this test red, never make the list read nothing (R-1070: CHECKER-READS-NOTHING).
        def src(*p):
            with open(os.path.join(fm.ROOT, *p), encoding="utf-8") as f:
                return f.read()
        ios, ci, pf = src(".github", "workflows", "ios.yml"), src(".github", "workflows", "ci.yml"), \
            src("scripts", "ci", "playwright_flaky.py")
        for word in ('echo "FLAKY $name"', 'Every flow ran and passed (second tries: $n FLAKY lines)',
                     "name: checks (${{ matrix.group }})", "\n  build:\n", "name: Check groups (R-963)"):
            self.assertIn(word, ios)
        self.assertIn(f"name: {fm.PANEL_STEP}\n", ci)
        self.assertIn("scripts/ci/playwright_flaky.py", ci)
        for word in ('f"FLAKY {file} > {title}"', 'passed on its second try', 'Panel tests that passed on the second try: '):
            self.assertIn(word, pf)


class KindRecords(unittest.TestCase):
    """R-1075: recording one iPhone run or build check on main (a fake GitHub; no network)."""

    def fake(self, run, jobs, logs):
        class Pg:
            REPO, TOKEN = "o/r", "t"
            import phone_gate as _pg
            ios_groups_from_log = staticmethod(_pg.ios_groups_from_log)
            run_jobs = staticmethod(lambda rid: jobs)

            @staticmethod
            def job_log(i):
                if isinstance(logs[i], Exception):
                    raise logs[i]
                return logs[i]

            @staticmethod
            def api(path):
                return run

        saved = (fm._gh, fm.labels)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "labels", saved[1])))
        fm._gh = lambda: Pg

        def no_labels(*a):
            raise AssertionError("an iPhone run or build check has no phone-test labels to read")
        fm.labels = no_labels
        return Pg, os.path.join(tempfile.mkdtemp(), "fix-me.json")

    IOS_RUN = {"id": 40, "path": ".github/workflows/ios.yml", "head_branch": "main", "event": "schedule",
               "status": "completed", "conclusion": "failure", "created_at": "2026-12-17T03:17:00Z", "head_sha": "abc",
               "display_title": "iPhone build (simulator)"}

    def ios_jobs(self, join="success", launch="failure"):
        return [{"id": 1, "name": "build", "conclusion": "success"},
                {"id": 2, "name": "checks (launch)", "conclusion": launch, "run_attempt": 1},
                {"id": 3, "name": "checks (join)", "conclusion": join, "run_attempt": 1}]

    def test_an_iphone_run_records_its_flaky_flow_and_counts_green_groups(self):
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: IOS_LOG_FLAKY})
        d = fm.blank()
        d["entries"].append({"kind": "iphone", "flow": "ios-r951-active.yaml", "part": "ios-r951", "group": "join",
                             "first_seen": "2026-12-16", "runs": [30], "green_dates": [],
                             "last_flaky_at": "2026-12-16T03:17:00Z"})
        d["entries"].append({"kind": "iphone", "flow": "ios-first-screens.yaml", "part": "ios-first-screens",
                             "group": "launch", "first_seen": "2026-12-16", "runs": [30], "green_dates": [],
                             "last_flaky_at": "2026-12-16T03:17:00Z"})
        fm.save(d, path)
        said = fm.record(40, path)
        self.assertIn("iPhone ios-r942-backup.yaml: protected", said)  # member data: protected, never the list
        d = fm.load(path)
        r = d["protected_reds"][0]
        self.assertEqual((r["kind"], r["flow"], r["part"], r["run"]), ("iphone", "ios-r942-backup.yaml", "ios-r942", 40))
        ios = fm.listed(d, "iphone")
        self.assertEqual(ios["ios-r951-active.yaml"]["green_dates"], ["2026-12-17"], "its group passed on its first try")
        self.assertEqual(ios["ios-first-screens.yaml"]["green_dates"], [], "its group was red")
        self.assertEqual(d["read"]["iphone"], ["40.1"])
        self.assertEqual(fm.record(40, path), ["iphone run 40.1: already read"])

    def test_a_group_whose_verdict_and_flaky_lines_disagree_stops_the_read(self):
        """Critic B5: the count must equal the FLAKY names, not only zero against not zero."""
        half = IOS_LOG_FLAKY.replace("second tries: 1", "second tries: 2")
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: half})
        with self.assertRaises(RuntimeError):
            fm.record(40, path)
        bad = IOS_LOG_GREEN.replace("second tries: 0", "second tries: 2")
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: bad})
        with self.assertRaises(RuntimeError) as cm:
            fm.record(40, path)
        self.assertIn("the reader no longer fits ios.yml", str(cm.exception))
        self.assertFalse(os.path.exists(path), "nothing is saved, so the next sweep reads the run again")

    def test_an_iphone_run_whose_build_failed_is_read_and_changes_nothing(self):
        jobs = [{"id": 1, "name": "build", "conclusion": "failure"}]
        pg, path = self.fake(self.IOS_RUN, jobs, {})
        self.assertEqual(fm.record(40, path), ["iPhone run 40: its build job did not pass, so no flow ran"])
        self.assertEqual(fm.load(path)["read"]["iphone"], ["40.1"])

    def test_a_group_cancelled_before_it_started_is_skipped(self):
        """Run 49818635680 (16 Dec 2026): 4 of 5 groups were cancelled with no step and no log (GitHub answers 404)."""
        jobs = self.ios_jobs(launch="cancelled")
        jobs[1]["steps"] = []
        pg, path = self.fake(self.IOS_RUN, jobs, {1: IOS_BUILD_LOG, 3: IOS_LOG_GREEN})  # no log 2: reading it fails
        d = fm.blank()
        d["entries"].append({"kind": "iphone", "flow": "ios-r951-active.yaml", "part": "ios-r951", "group": "join",
                             "first_seen": "2026-12-16", "runs": [30], "green_dates": [],
                             "last_flaky_at": "2026-12-16T03:17:00Z"})
        fm.save(d, path)
        said = fm.record(40, path)
        self.assertIn("iPhone run 40: group launch was cancelled before it started (no log): not read", said)
        self.assertEqual(fm.listed(fm.load(path), "iphone")["ios-r951-active.yaml"]["green_dates"], ["2026-12-17"])

    def test_a_log_it_cannot_read_names_the_run(self):
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE,
                                                             3: OSError("HTTP Error 500")})
        with self.assertRaises(RuntimeError) as cm:
            fm.record(40, path)
        self.assertIn("could not read the log of job 'checks (join)' of run 40", str(cm.exception))

    def test_only_main_and_land_branches_are_read(self):
        """Critic A1: the robot's iPhone trials run only on land/ branches, and a branch that lands without a rebase
        gets no build check on main. preview/, plan/ and pull-request runs are never read."""
        for branch, event in (("preview/x", "push"), ("plan/x", "push"), ("land/x", "pull_request")):
            pg, path = self.fake(dict(self.IOS_RUN, head_branch=branch, event=event), self.ios_jobs(), {})
            self.assertEqual(fm.record(40, path), [f"iphone run 40 is on {branch} ({event}): the iPhone and panel "
                                                   "lists read main and land/ branches only"])
            self.assertFalse(os.path.exists(path))
        pg, path = self.fake(dict(self.IOS_RUN, head_branch="land/x", event="workflow_dispatch", run_attempt=2),
                             self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: IOS_LOG_GREEN})
        fm.record(40, path)
        self.assertEqual(fm.load(path)["read"]["iphone"], ["40.2"], "each try of a run is read once")

    CI_RUN = {"id": 50, "path": ".github/workflows/ci.yml", "head_branch": "main", "event": "push",
              "status": "completed", "conclusion": "success", "created_at": "2026-12-17T08:40:00Z", "head_sha": "abc"}

    @staticmethod
    def panel_job(i, name, concl="success", attempt=1):
        return {"id": i, "name": name, "run_attempt": attempt,
                "steps": [{"name": "Build (dashboard/CRM)", "conclusion": "success"},
                          {"name": fm.PANEL_STEP, "conclusion": concl},
                          {"name": "Panel tests that passed on the second try", "conclusion": "success"}]}

    def test_a_build_check_in_three_parts_records_flaky_tests_and_green_days(self):
        # Change 3's layout: the admin journeys run in jobs "journeys (1 of 3)" .. "journeys (3 of 3)".
        jobs = [{"id": 9, "name": "scope", "steps": [{"name": "Full or light", "conclusion": "success"}]}] + [
            self.panel_job(i, f"journeys ({i} of 3)") for i in (1, 2, 3)]
        pg, path = self.fake(self.CI_RUN, jobs, {1: PANEL_LOG_NONE, 2: PANEL_LOG, 3: PANEL_LOG_NONE})
        d = fm.blank()
        fm.add_flaky(d, "b.spec.mjs > J7 freeze", None, 20, "2026-12-16", "s", CFG, "", None, "panel", None,
                     "2026-12-16T01:00:00Z")
        fm.save(d, path)
        said = fm.record(50, path)
        self.assertIn("panel " + PANEL_KEY + ": added", said)
        panel = fm.listed(fm.load(path), "panel")
        self.assertEqual(panel[PANEL_KEY]["runs"], [50])
        self.assertEqual(panel["b.spec.mjs > J7 freeze"]["green_dates"], ["2026-12-17"])
        self.assertEqual(panel[PANEL_KEY]["green_dates"], [], "flaky in this very run: no green day")
        self.assertEqual(fm.blockers(fm.load(path), "2026-12-17", "android"), [])

    def test_the_old_one_job_layout_is_read_too(self):
        pg, path = self.fake(self.CI_RUN, [self.panel_job(1, "check")], {1: PANEL_LOG})
        self.assertIn("panel " + PANEL_KEY + ": added", fm.record(50, path))

    def test_a_light_build_check_is_read_and_changes_nothing(self):
        jobs = [{"id": 1, "name": "check", "steps": [{"name": fm.PANEL_STEP, "conclusion": "skipped"}]},
                {"id": 2, "name": "journeys (1 of 3)", "conclusion": "skipped", "steps": []}]
        pg, path = self.fake(self.CI_RUN, jobs, {})
        self.assertEqual(fm.record(50, path), ["build check 50: no admin journeys ran to the end (a light run, or they "
                                               "were cancelled)"])
        self.assertEqual(fm.load(path)["read"]["panel"], ["50.1"])

    def test_red_or_rerun_admin_journeys_give_no_green_day(self):
        d = fm.blank()
        fm.add_flaky(d, "b.spec.mjs > J7 freeze", None, 20, "2026-12-16", "s", CFG, "", None, "panel", None,
                     "2026-12-16T01:00:00Z")
        for jobs in ([self.panel_job(1, "journeys (1 of 3)", "failure"), self.panel_job(2, "journeys (2 of 3)")],
                     [self.panel_job(1, "journeys (1 of 3)", attempt=2), self.panel_job(2, "journeys (2 of 3)")]):
            pg, path = self.fake(self.CI_RUN, jobs, {1: "x No panel report\n" if jobs[0]["steps"][1]["conclusion"]
                                                     == "failure" else PANEL_LOG_NONE, 2: PANEL_LOG_NONE})
            fm.save(d, path)
            said = fm.record(50, path)
            self.assertEqual(fm.listed(fm.load(path), "panel")["b.spec.mjs > J7 freeze"]["green_dates"], [], said)

    def test_a_panel_count_that_does_not_match_stops_the_read(self):
        bad = PANEL_LOG.replace("second try: 1", "second try: 2")
        pg, path = self.fake(self.CI_RUN, [self.panel_job(1, "check")], {1: bad})
        with self.assertRaises(RuntimeError) as cm:
            fm.record(50, path)
        self.assertIn("the reader no longer fits playwright_flaky.py", str(cm.exception))
        # A passed step with no count line at all: the step was renamed or dropped.
        pg, path = self.fake(self.CI_RUN, [self.panel_job(1, "check")], {1: "nothing here\n"})
        with self.assertRaises(RuntimeError):
            fm.record(50, path)

    def test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read(self):
        lists = {"ios.yml": [dict(self.IOS_RUN, id=42, created_at="2026-12-17T05:00:00Z"),
                             dict(self.IOS_RUN, id=41, created_at="2026-12-16T05:00:00Z")],
                 "ci.yml": [dict(self.CI_RUN, id=51), dict(self.CI_RUN, id=52),
                            dict(self.CI_RUN, id=53, head_branch="preview/x")]}
        asked = []

        class Pg:
            REPO, TOKEN = "o/r", "t"

            @staticmethod
            def api(path):
                asked.append(path)
                return {"workflow_runs": lists[path.split("/workflows/")[1].split("/")[0]]}

        saved = (fm._gh, fm.record_other)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "record_other", saved[1])))
        fm._gh = lambda: Pg
        seen = []

        def rec(pg, run, kind, cfg, path):
            seen.append((kind, run["id"]))
            if run["id"] == 52:
                raise RuntimeError("could not read panel run 52: HTTPError: 502")
            return [f"read {run['id']}"]

        fm.record_other = rec
        path = os.path.join(tempfile.mkdtemp(), "fix-me.json")
        d = fm.blank()
        d["read"] = {"panel": ["51.1"]}
        fm.save(d, path)
        import contextlib
        import io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = fm.main(["sweep", "--since", "2026-12-14", "--file", path])
        self.assertEqual(seen, [("iphone", 41), ("iphone", 42), ("panel", 52)])
        self.assertEqual(rc, 3)
        self.assertIn("::error::could not read panel run 52", out.getvalue())
        unread = fm.load(path)["unread"]["panel"]
        self.assertEqual(list(unread), ["52.1"], "a run it cannot read is kept, never dropped after 3 days")
        self.assertIn("Not read (admin panel): 1 run(s)", "\n".join(fm.report_lines(fm.load(path), "2026-12-17")))
        self.assertTrue(all("?status=completed&created=%3E%3D2026-12-17" in a for a in asked),
                        "never before SWEEP_FIRST_DAY: older iPhone runs have no second-try lines")
        asked.clear()
        with contextlib.redirect_stdout(io.StringIO()):
            fm.main(["sweep", "--since", "2026-12-19", "--file", path])
        self.assertTrue(asked and all("created=%3E%3D2026-12-19" in a for a in asked), asked)

    def test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed(self):
        with open(os.path.join(fm.ROOT, ".github", "workflows", "fix-me.yml"), encoding="utf-8") as f:
            wf = f.read()
        self.assertIn("cron: '41 */2 * * *'", wf)
        job = wf[wf.index("\n  sweep:\n"):]
        self.assertIn("if: github.event_name == 'schedule'", job)
        self.assertLess(job.index("set -o pipefail"), job.index("fix_me.py sweep"))
        line = next(l.strip() for l in job.splitlines() if "fix_me.py sweep" in l)
        self.assertTrue(line.endswith("|| rc=$?"), line)
        self.assertIn("exit $rc", job)
        loop = job[job.index("for i in 1 2 3 4 5; do"):]
        self.assertLess(loop.index("git reset -q --hard origin/main"), loop.index("fix_me.py sweep"),
                        "a push that lost the race reads main again and sweeps again")
        self.assertNotIn("\nconcurrency:", wf)
        rec = wf[wf.index("  record:"):wf.index("\n  sweep:\n")]
        self.assertIn("github.event_name == 'workflow_dispatch' || contains(", rec, "a schedule never starts the record job")
        import ci_scope
        self.assertTrue(ci_scope.is_paper("docs/qa/fix-me.json"),
                        "the sweep's push to main is paperwork: the landing robot never re-tests a land/ branch for it")
```

### c6_tests_phone_gate.py (the new test class for scripts/ci/test_phone_gate.py)

```python
class FixListKinds(unittest.TestCase):
    """R-1075 (fixlist-per-kind): the Android release reads only the android part of the fix list, the TestFlight
    upload only the iphone part. A test never reads the live list: each test hands fix_me.load its own data."""

    def list_with(self, *kinds):
        import fix_me
        d = fix_me.blank()
        for k in kinds:
            row = {"kind": k, "flow": f"old-{k}.yaml", "part": "p", "first_seen": "2026-11-01", "last_seen": "2026-11-01",
                   "runs": [1], "green_dates": [], "last_flaky_at": "2026-11-01T00:00:00Z"}
            if k == "android":
                row = {"flow": "uat-rel-look.yaml", "part": "ulook", "first_seen": "2026-11-01", "runs": [1],
                       "green_nights": 0, "red_nights": 0}  # a row written before R-1075: no kind = android
            d["entries"].append(row)
        saved = fix_me.load
        self.addCleanup(setattr, fix_me, "load", saved)
        fix_me.load = lambda path=None: d
        return d

    def fake_lanes(self):
        saved = {n: getattr(pg, n) for n in ("nightly_lane", "say")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(lambda: [x.clear() for x in (pg.NIGHT_LANES, pg.NIGHT_BLOCK, pg.FIXME_BLOCK)])
        got = []
        pg.nightly_lane = lambda sha, lane, fixme, cfg: (got.append(dict(fixme)), (True, {}))[1]
        said = []
        pg.say = said.append
        return got, said

    def test_the_android_release_reads_only_the_android_part(self):
        got, said = self.fake_lanes()
        self.list_with("iphone", "panel")
        self.assertTrue(pg.nightly_path("B"), "an old iPhone or panel entry never blocks the Android release")
        self.assertEqual(pg.FIXME_BLOCK, [])
        self.assertTrue(all(f == {} for f in got), got)
        self.assertNotIn("old-iphone.yaml", "\n".join(said))
        self.list_with("iphone", "panel", "android")
        self.assertFalse(pg.nightly_path("B"))
        self.assertEqual(len(pg.FIXME_BLOCK), 1)
        self.assertIn("uat-rel-look.yaml", pg.FIXME_BLOCK[0])
        self.assertEqual(sorted(got[-1]), ["uat-rel-look.yaml"])

    def test_testflight_reads_only_the_iphone_part(self):
        said = []
        saved = pg.say
        self.addCleanup(setattr, pg, "say", saved)
        pg.say = said.append
        self.list_with("android", "panel")
        self.assertEqual(pg.ios_fixme_blocks(), [])
        self.assertIn("iPhone: Fix-me list (iPhone): empty.", said)
        self.list_with("android", "panel", "iphone")
        blocks = pg.ios_fixme_blocks()
        self.assertEqual(len(blocks), 1)
        self.assertIn("old-iphone.yaml", blocks[0])
        self.assertTrue(any(s.startswith("::error::iPhone: fix-me iPhone old-iphone.yaml") for s in said), said)
        self.assertFalse(any(s.startswith("iPhone: BLOCKS:") for s in said), "each block is said once")
        import fix_me
        self.assertEqual(said[-1], "iPhone: " + fix_me.FIX_STEPS, "the stop line says the way out")

    def test_an_old_iphone_entry_stops_the_testflight_upload(self):
        names = ("api", "is_ancestor", "ios_reader", "paperwork_heads", "release_scope_of", "ios_trials", "say")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        run = {"id": 2, "head_sha": "B", "conclusion": "success", "run_attempt": 1, "status": "completed",
               "path": ".github/workflows/ios.yml", "display_title": "iPhone build (simulator)"}
        pg.api = lambda path: {"workflow_runs": [run]}
        pg.is_ancestor = lambda a, b: True
        pg.ios_reader = lambda r: ([], {}, {})
        pg.paperwork_heads = lambda sha: [sha]
        pg.release_scope_of = lambda base, sha: {"ios_whole": [], "ios": []}
        pg.ios_trials = lambda heads: []
        pg.say = lambda m: None
        self.list_with("android", "panel")
        self.assertEqual(pg.ios_gate("R"), 0, "a green newest run and no iPhone entry: TestFlight may go")
        self.list_with("iphone")
        self.assertEqual(pg.ios_gate("R"), 1)
```

### c6_tests_deploy_gate.py (the new test class for scripts/ci/test_deploy_gate.py)

```python
class PanelFixList(unittest.TestCase):
    """R-1075 (fixlist-per-kind): a panel deploy reads only the admin panel part of origin/main's fix list.
    Each test builds its own list text: no test reads the live docs/qa/fix-me.json."""

    TODAY = "2026-12-20"

    def list_text(self, *rows):
        import json
        import fix_me
        d = fix_me.blank()
        for kind, first in rows:
            d["entries"].append({"kind": kind, "flow": f"{kind}-test", "part": "p", "first_seen": first,
                                 "last_seen": first, "runs": [1], "green_dates": [], "last_flaky_at": first + "T00:00:00Z"})
        return json.dumps(d)

    def test_only_an_old_panel_entry_stops_the_panel_deploy(self):
        shown, blocks = G.fixme_problems(self.list_text(("panel", "2026-12-01")), self.TODAY)
        self.assertEqual(len(blocks), 1)
        self.assertIn("admin panel panel-test", blocks[0])
        self.assertTrue(any("panel-test" in s for s in shown), shown)
        import fix_me
        self.assertEqual(shown[-1], fix_me.FIX_STEPS, "critic A2: the stop says the way out")
        self.assertFalse(any(s.startswith("BLOCKS:") for s in shown), "each block is printed once, as a FAIL line")

    def test_a_new_panel_entry_shows_but_does_not_stop_the_deploy(self):
        shown, blocks = G.fixme_problems(self.list_text(("panel", "2026-12-18")), self.TODAY)
        self.assertEqual(blocks, [])
        self.assertTrue(any("panel-test" in s for s in shown), shown)

    def test_old_phone_and_iphone_entries_never_stop_a_panel_deploy(self):
        shown, blocks = G.fixme_problems(self.list_text(("android", "2026-11-01"), ("iphone", "2026-11-01")), self.TODAY)
        self.assertEqual(blocks, [])
        self.assertFalse(any("android-test" in s or "iphone-test" in s for s in shown), shown)

    def test_a_list_it_cannot_read_stops_the_deploy(self):
        for bad in ("", "{not json", "[]"):
            shown, blocks = G.fixme_problems(bad, self.TODAY)
            self.assertEqual(len(blocks), 1, bad)
            self.assertIn("could not read docs/qa/fix-me.json on origin/main", blocks[0])

    def test_only_the_panel_deploy_reads_the_fix_list_from_origin_main(self):
        with open(os.path.join(ROOT, "scripts", "ci", "deploy_gate.py"), encoding="utf-8") as f:
            src = f.read()
        self.assertIn('    if name == "panel":  # R-1075', src)
        self.assertIn('git("show", "origin/main:docs/qa/fix-me.json")', src)
        self.assertEqual(src.count("fix-me.json\")"), 1, "one read only, inside the panel branch")
```
