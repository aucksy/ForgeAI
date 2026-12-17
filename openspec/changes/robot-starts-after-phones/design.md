# Design: the robot, the fix list and the cloud re-run start after robot runs (R-1077)

## Context

GitHub raises no `workflow_run` event for a run that GITHUB_TOKEN started. Who starts runs with it, and who waits for
their end (checked on origin/main 21702262f, 17 Dec 2026):

| Started with GITHUB_TOKEN | Workflow | Waits for its end today |
|---|---|---|
| the robot (land.py): phone runs of land/ branches, build checks after a rebase or of a landed commit on main | qa-device.yml, qa-journeys.yml, ios.yml, ci.yml | land.yml (event, else its timer), fix-me.yml (qa-device only), qa-cloud-retry.yml (phone runs) |
| nightly.yml, qa-autostart.yml (via qa_dispatch.py) on main | qa-device.yml | fix-me.yml, qa-cloud-retry.yml |
| release.py's release round (dispatch) | qa-device.yml, qa-journeys.yml | fix-me.yml, qa-cloud-retry.yml |
| the release check (phone_gate.py in release-apk.yml) starts ci.yml on the v* tag | ci.yml | release-apk.yml itself (told: tell-robot starts nothing for a tag) |
| the cloud re-run (qa_label.py, workflow key) re-runs a failed run: try 2 | the same workflow | land.yml, fix-me.yml (no event for try 2 either) |

Every workflow_run listener in .github/workflows (17 Dec): land.yml (CI, Device QA, iPhone build, Cross-role
journeys), fix-me.yml (Device QA), qa-cloud-retry.yml (Device QA, Cross-role journeys, iPhone build), test-lab.yml
(Build & Release: started by a person's tag push, so not silent). Evidence: fix-me's last run 16 Dec 2026 00:37 UTC;
robot runs on land/ branches and on main (for example 49954327954, 49760994689) were never recorded; a person's
re-run of a robot run kept github.actor = github-actions[bot] and raised no workflow_run (run 49948247015).

## Goals / Non-Goals

Goals: every robot-, nightly- or release-round run is recorded on the fix list, gets the cloud-fault re-run when it
failed, and wakes the robot when it ends; no run is told twice; nothing new starts a test run. Non-goals: the robot's
rules (change 7a, R-1067), back-filling missed runs (fix-me's own back-fill), a personal key.

## Decisions

D1. One small script, `scripts/ci/run_end.py`, pure where it can be (`plan`, `by_hand`), with injected GitHub calls
(`start(post)`, `wait(fetch)`) so test_run_end.py needs no network. Two commands: `tell` and `wait RUN [--max S]
[--strict] [--ends a,b]`.

D2. The told workflows end with a job `tell-robot` (template in c7b_edit.py): `needs` = every other job of the file
(read with PyYAML at build time, so it is right for change 3's ci.yml); `if: always() && github.actor ==
'github-actions[bot]' && contains(github.workflow_ref, '/.github/workflows/<file>@')`; ubuntu-latest, 5 minutes;
permissions actions write, contents read; a sparse checkout of run_end.py; one step with continue-on-error, env
GITHUB_TOKEN, WORKFLOW_FILE, `RUN_FAILED: ${{ contains(needs.*.result, 'failure') }}`, `RUN_CANCELLED: ${{
contains(needs.*.result, 'cancelled') }}`, running `run_end.py tell`. The JOB has `continue-on-error: true` and a
10-minute limit, so a failed checkout or a GitHub outage never turns the run red (critic B1: land.py, phone_gate.py,
red-flows and qa_label read the run's overall result, not only jobs by name).
- `always()`: it runs whether jobs passed, failed or were skipped (a red run still needs the fix list and the re-run).
- `github.actor == bot || github.triggering_actor == bot`: a person's run gets GitHub's event, so tell-robot is
  skipped and no run is told twice. A person's re-run of a robot run keeps the bot as actor and gets no event, so it
  IS told. The cloud re-run's try 2 of a person's run has the bot as triggering actor and gets no event either, so it
  IS told (critic B5); if GitHub did raise an event too, fix_me.record keeps the run once and qa_label refuses a
  second re-run (attempt 1 only).
- `github.event_name != 'schedule'`: a timer run always gets GitHub's event (critic C4).
- `github.workflow_ref`: kept as a guard for a future workflow_call (today none calls these four files: critic B3).
  The release check's run of ci.yml on a v* tag is told and starts nothing.
- A new job changes no verdict: the job never fails the run (continue-on-error), and the gates that read jobs by name
  ignore it; test_qa_shards' and test_flows_gate's text checks still pass (tried).

D3. What `tell` starts (`run_end.plan`), each with the try number (`attempt`): land.yml {after_run} for a land/
branch, and for every ci.yml run on main (the robot's check of a commit it landed: a branch that change 7a holds for
main lands, or is rebased at once when main went red; critic C3); fix-me.yml {run_id} for qa-device.yml unless the run
was cancelled with no failed job (critic C1); qa-cloud-retry.yml {run_id} for a phone file with a failed job. Never a test
run (STARTED holds only those three; test_it_never_starts_a_test_run), so no loop and R-927 holds.

D4. Always on ref main (`REF`): a land/ branch's own copy of a helper may be older and lack the input (the R-1067
crash of 17 Dec 2026 was exactly that). A 4xx answer (a wrong input, no right) is a wiring fault and is not tried again
(critic C2: a start without inputs gained nothing). Network and 5xx errors: 3 tries 10 seconds apart, within a
90-second budget for the whole job (critic B1). It never raises: a failed start prints `::warning::... Start it by hand: gh workflow run <file> --ref
main -f k=v`, and the step has continue-on-error, so the run's colour never depends on it.

D5. The helpers wait for the told try to finish (`run_end.py wait RUN --attempt N`, N = `github.event.workflow_run.
run_attempt || inputs.attempt`). tell-robot is the run's last job, so the run is still "in_progress" when the helper
starts; reading it then would see half a run. When a newer try is already going (the cloud re-run was faster), the
wait stops at once with go=false and exit 0: that try's own tell-robot starts the helpers again (critic A1). A 4xx on
the read stops at once (critic B2: no polling against an empty API budget or a wrong id). land.yml: `--max 300`, not strict (after
5 minutes it goes on; its rules read a running run as "wait"). fix-me.yml: `--max 900 --strict --ends
success,failure` (as its workflow_run condition does today), record step `if: steps.done.outputs.go == 'true'`,
timeout 15 -> 30 minutes. qa-cloud-retry.yml: `--max 300 --strict --ends failure`, label step gated the same way,
timeout 10 -> 15. A start by the event or the timer: land.yml skips the step (no after_run); fix-me and the re-run get
a finished run, so the wait returns at the first ask.

D6. qa-cloud-retry.yml gets a workflow_dispatch trigger with input `run_id` (required), `RUN_ID: ${{
github.event.workflow_run.id || inputs.run_id }}`, a concurrency group that includes `inputs.run_id`, and a job `if`
that lets a dispatch through: `github.event_name == 'workflow_dispatch' || ( ...today's condition... )`.
qa_label.cloud_retry() still re-checks everything itself: conclusion failure, attempt 1, own repo, event in
(workflow_dispatch, schedule, push), and no newer run of the branch. So a dispatch can never re-run a run twice or a
green run.

D7. Bursts: land.yml keeps `concurrency: {group: land, cancel-in-progress: false}`: one running, one waiting; a newer
waiting run replaces an older one, and every run reads all land/ branches, so a dropped start loses nothing (test
asserts the group). fix-me.yml keeps no group on purpose (R-1070 find 8) and retries its push 5 times; fix_me.record
keeps each run once. qa-cloud-retry.yml has one group per run id.

D8. The stage fix (gap type TOKEN-RUN-SILENT): test_run_end.Wiring fails when a workflow starts on workflow_run of a
told workflow and is not in STARTED; when a told workflow lacks tell-robot, or its needs miss a job; when a started
workflow lacks the input tell sends; and it pins land.yml's concurrency and the wait steps. ci.yml runs
test_run_end.py next to test_ci_scope.py.

D9. Order: builds after change 3 (faster-check, R-1068) has landed, because change 3 rewrites ci.yml's jobs and
tell-robot must need all of them (c7b_edit.py reads them at build time; tried on change 3's ci.yml: needs = scope,
inherit, check, mobile, mobile-zones, panel, journeys, journeys-pictures, database, razorpay-test-mode). Best after
7a (R-1076) too; tried on top of 7a's edits, and 7a's and 7b's land.yml edits touch different lines. A land/ branch
cut before this change has no tell-robot: its runs fall back to the robot's timer, as today.

## Impact map

Made with a scan of every `workflow_run` listener and every caller of the four told workflows in .github/workflows,
`git grep` for fix_me / qa_label / cloud_retry / after_run in scripts/ci, the system map (features.json rows
F-server-602 ci.yml and land.yml, F-server-607 ios.yml, F-server-613 qa-device.yml, F-server-614 qa-journeys.yml;
gaps.json names fix-me.yml and qa-cloud-retry.yml as files no row covers) and openspec/specs.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| tell-robot job in ci.yml, qa-device.yml, qa-journeys.yml, ios.yml | every run of those files; phone_gate, land.py, fix_me.py read their jobs by name | His case: a person's run is never told twice; A run the release calls is not told; still works: an old land branch | test_run_end Wiring; test_qa_shards, test_flows_gate, test_phone_gate (existing); task 3.4 (a person's push: tell-robot skipped) |
| run_end.plan / start / tell | tell-robot | A robot phone run of a land branch passes / fails; An iPhone or journeys run; The nightly run on main; The robot's own build check of main passes; GitHub refuses a start; still works: R-927 | test_run_end Plan, Start; tasks 3.1, 3.2 |
| land.yml after_run + wait step | the robot (every start) | still works: the robot's timer and event starts; A burst of ends | test_run_end Wiring; test_flows_gate (existing); task 3.1 |
| fix-me.yml wait step, timeout | the fix list, phone_gate's release check (reads the list) | fix-me reads a finished run; fix-me never records a cancelled run; The nightly run on main | test_run_end Wiring; test_fix_me (existing; finds the record step by name); tasks 3.1, 3.3 |
| qa-cloud-retry.yml dispatch, wait, gate | the R-884 re-run | The cloud re-run reads only a red run; The cloud re-run of a robot run | test_run_end Wiring; task 3.2 |
| ci.yml test line | the build check | none: one more self-test | ci.yml run on the land branch |

System map: row F-server-613 (qa-device.yml) gets fix-me.yml, qa-cloud-retry.yml and scripts/ci/run_end.py in its
entry files, so gaps.json stops listing the first two (task 4.3).

## Who sees what

| Role | What they see | What they can do |
|---|---|---|
| Owner | Nothing on screen. Changes land minutes after their phone runs; the fix list fills again; fewer runs stay red for a broken cloud machine. | Nothing new. |
| Claude chats | A robot run's summary has "When this run ended (R-1077)" with the starts; land.yml, fix-me.yml and qa-cloud-retry.yml runs with event workflow_dispatch right after it. | Start a helper by hand with the printed command when a start failed. |
| Members, gym owners, staff, trainers, HQ | Nothing. | Nothing new. |

## Other side

| Action | Who must know | What they show | How they are told | How fast |
|---|---|---|---|---|
| A robot phone run ends | the robot, the fix list, the cloud re-run (when red) | robot: LANDED / PHONES RED; fix list: the run recorded; re-run: failed jobs re-run once | tell-robot's dispatches | Within about a minute of the run's end |
| The robot's check of main passes | the robot | LANDED for a branch that waited for main | tell-robot (land.yml) | Same |
| A nightly run ends | the fix list, the cloud re-run | the night counted; a cloud fault re-run | tell-robot | Same |
| A start fails | the next chat that reads the run | `::warning::could not start ... Start it by hand: ...` | the run's log and summary | At once |

## Source of truth and refresh

GitHub's run record: each helper reads the run by id after it has finished; nothing is cached.

## Android and iPhone

Both: qa-device.yml (Android) and ios.yml (iPhone) runs are told; journeys too. Fix-me reads Android runs only, as
today (one fix list for iPhone and panel tests is F406 change 6).

## Risks / Trade-offs

- More short runs: per told run one end job (under a minute) and 1 to 3 helper runs.
- GitHub API budget (critic B2): GITHUB_TOKEN has about 1,000 calls an hour for the repo, and change 3's robot parks
  branches below 300 left. Estimate for a busy hour (4 land branches, each 3 phone runs and 1 build check: 16 told
  runs): tell about 2 starts each (32), waits 2 to 4 reads per helper (about 100), fix-me records about 15 reads per
  qa-device run (12 runs: about 180), robot sweeps from the extra starts (included in change 3's budget). About 310
  calls in that hour. The fix-me reads are the load R-1050 and R-1070 planned for every phone run; the lost event hid
  them. A read refused for the budget (403) stops at once.
- A helper started on main runs main's copy of its own script: fine, it reads the run by id.
- fix-me's 15-minute strict wait: a run that takes longer to complete after its last job (it never should) ends
  fix-me red and names the run, so the miss is seen, not silent.

## Migration Plan

None. Rollback: revert the landed commit; the timer and the events work as today.

## Open Questions

None.

## Appendix B: the three scripts (save each one, byte for byte, into one scratchpad folder)

Tried on origin/main 21702262f on 17 Dec 2026, after the plan review: with run_end.py and test_run_end.py copied and
no workflow edit, test_run_end.py ends "FAILED (failures=2, errors=2)"; after c7b_edit.py it runs 24 tests OK, every
workflow parses, and test_fix_me, test_qa_shards and test_land are OK. Tried again on top of change 7a's edits:
test_run_end, test_ci_scope, test_land, test_phone_gate, test_fix_me, test_flows_gate and test_nightly are OK, and the
ci_scope guard prints "0 not covered" and "0 top-level folders in neither list". Tried on change 3's ci.yml (08864fba3)
with 7a's land.yml merged in: OK; tell-robot's needs are change 3's 10 jobs. sha256 (LF line ends): run_end.py 73cc95878f1ad2cf34555f9da2bfccd5acb05d8986dd9a51e3a25839ce056ab3, test_run_end.py 7b9440eeba89145a6a63d3d7a8a56fb4fe2796be7a85258d77aaa299bb16dead, c7b_edit.py b50828634f6667081973f378b65041f7987cdb48072088767ab7ef22393f5afb.

### run_end.py

```python
#!/usr/bin/env python3
"""What happens when a test run ends, for runs the workflow key started (R-1077, openspec/changes/robot-starts-after-phones).

GitHub raises no workflow_run event for a run that the workflow key (GITHUB_TOKEN) started: the landing robot's phone
runs and build checks, the nightly and the release-round phone runs. So land.yml, fix-me.yml and qa-cloud-retry.yml,
which wait for that event, never ran after them (the last fix-me run was on 16 Dec 2026 at 00:37 UTC). The last job of
ci.yml, qa-device.yml, qa-journeys.yml and ios.yml (tell-robot) runs `tell`: it starts them by workflow_dispatch, on
main, with this run's id. Each of them first runs `wait`, so it reads the run only after the run has finished.

  tell     the tell-robot job. Needs GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT,
           GITHUB_REF_NAME, GITHUB_ACTOR, GITHUB_TRIGGERING_ACTOR, WORKFLOW_FILE (this workflow's file name),
           RUN_FAILED and RUN_CANCELLED ('true' when a job of the run failed / was cancelled). Always exits 0 within
           about 90 s: a start GitHub refuses is a warning that says how to start it by hand.
  wait RUN [--attempt N] [--max S] [--strict] [--ends a,b]
           waits until try N of run RUN has finished (asks every 15 s, at most S seconds, default 600). Writes go=true
           to $GITHUB_OUTPUT when it finished with a conclusion in --ends (any conclusion without --ends), else
           go=false. A newer try of the run (a re-run) already going: go=false at once, exit 0 (its own end tells
           again). GitHub refusing the read (4xx): go=false at once. Exit 0; on a timeout or a refusal exit 1 with
           --strict (fix-me and the cloud re-run never read a run still going), else 0.
Self-test: scripts/ci/test_run_end.py (no network).
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request

BOT = "github-actions[bot]"
PHONE_FILES = ("qa-device.yml", "qa-journeys.yml", "ios.yml")
TOLD_FILES = ("ci.yml",) + PHONE_FILES  # the workflows whose last job is tell-robot
STARTED = ("land.yml", "fix-me.yml", "qa-cloud-retry.yml")  # what tell may start: never a test run (no loop)
REF = "main"  # always main's copy: a land/ branch's older copy may lack an input (the R-1067 crash of 17 Dec 2026)
POLL_S = 15


# ---------------------------------------------------------------------------------------------------- pure
def plan(workflow_file, branch, actor, run_id, failed, cancelled=False, attempt="1"):
    """PURE. [(workflow file, inputs)] to start when this run ends. [] for a run a person started: GitHub's own
    workflow_run event starts land.yml, fix-me.yml and qa-cloud-retry.yml then, so one run never gets them twice.
    `actor` is the bot when the run or this try of it was started by the bot (tell() decides)."""
    if actor != BOT or workflow_file not in TOLD_FILES:
        return []
    ids = {"run_id": str(run_id), "attempt": str(attempt)}
    out = []
    # The robot reads a land/ branch's runs; every robot check of main may free a branch that waits for main
    # (R-1076 hold_for_main; land.yml's own workflow_run trigger covers the checks people start).
    if branch.startswith("land/") or (workflow_file == "ci.yml" and branch == "main"):
        out.append(("land.yml", {"after_run": str(run_id), "attempt": str(attempt)}))
    if workflow_file == "qa-device.yml" and (failed or not cancelled):  # fix-me reads only green or red runs
        out.append(("fix-me.yml", dict(ids)))
    if workflow_file in PHONE_FILES and failed:
        out.append(("qa-cloud-retry.yml", dict(ids)))
    return out


def by_hand(workflow, inputs):
    """PURE. The command a person runs when a start failed."""
    return f"gh workflow run {workflow} --ref {REF}" + "".join(f" -f {k}={v}" for k, v in sorted(inputs.items()))


# ---------------------------------------------------------------------------------------------------- GitHub
def api(path, body=None):
    req = urllib.request.Request("https://api.github.com" + path, method="POST" if body is not None else "GET",
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
                                          "User-Agent": "run-end",
                                          "Authorization": f"Bearer {os.environ.get('GITHUB_TOKEN', '')}"})
    with urllib.request.urlopen(req, timeout=20) as r:
        raw = r.read()
        return json.loads(raw) if raw else {}


def start(repo, workflow, inputs, post, sleep=time.sleep, deadline=None, now=time.monotonic):
    """Start one workflow on main. Returns (ok, line); never raises. GitHub refusing (4xx: a wrong input, no right) is
    not tried again; a network or 5xx error is tried 3 times, 10 s apart, while the deadline allows."""
    path = f"/repos/{repo}/actions/workflows/{workflow}/dispatches"
    why = "out of time"
    for n in range(3):
        if deadline is not None and now() >= deadline:
            break
        try:
            post(path, {"ref": REF, "inputs": inputs})
            return True, f"started {workflow} on {REF} with {json.dumps(inputs, sort_keys=True)}"
        except urllib.error.HTTPError as e:
            why = f"GitHub {e.code}"
            if e.code < 500:
                break
        except (urllib.error.URLError, OSError, ValueError) as e:
            why = str(e) or type(e).__name__
        if n < 2:
            sleep(10)
    return False, f"::warning::could not start {workflow} ({why}). Start it by hand: {by_hand(workflow, inputs)}"


def tell(env=None, post=None, sleep=time.sleep, now=time.monotonic, budget_s=90):
    """The tell-robot job. Returns the lines it printed."""
    env = os.environ if env is None else env
    post = post or (lambda path, body: api(path, body))
    deadline = now() + budget_s
    run_id, attempt = env.get("GITHUB_RUN_ID", ""), env.get("GITHUB_RUN_ATTEMPT", "1") or "1"
    wf, branch = env.get("WORKFLOW_FILE", ""), env.get("GITHUB_REF_NAME", "")
    starters = {env.get("GITHUB_ACTOR", ""), env.get("GITHUB_TRIGGERING_ACTOR", "")}
    # B5: a person's run re-run by the cloud re-run (workflow key) gets no event either: it is told too.
    actor = BOT if BOT in starters else env.get("GITHUB_ACTOR", "")
    todo = plan(wf, branch, actor, run_id, env.get("RUN_FAILED", "") == "true", env.get("RUN_CANCELLED", "") == "true",
                attempt)
    lines = [f"run {run_id} (try {attempt}) of {wf} on {branch}, started by {' / '.join(sorted(s for s in starters if s))},"
             " has ended its jobs"]
    if not todo:
        lines.append("nothing to start (a person's run gets GitHub's own workflow_run event; a tag or another branch "
                     "needs no helper)")
    for w, inputs in todo:
        lines.append(start(env.get("GITHUB_REPOSITORY", ""), w, inputs, post, sleep, deadline, now)[1])
    return lines


def wait(run_id, fetch, max_s=600, sleep=time.sleep, now=time.monotonic, attempt=None):
    """(finished, conclusion, line). Asks until try `attempt` of the run has finished (the run's own status when no
    attempt is given), a newer try is going, GitHub refuses the read, or max_s seconds have passed."""
    t0 = now()
    while True:
        try:
            run = fetch(run_id)
            status = run.get("status")
        except urllib.error.HTTPError as e:
            if e.code < 500:
                return False, "", f"GitHub {e.code} on run {run_id}: not read"
            run, status = {}, f"unreadable (GitHub {e.code})"
        except (urllib.error.URLError, OSError, ValueError) as e:
            run, status = {}, f"unreadable ({e})"
        now_try = int(run.get("run_attempt") or 0)
        if attempt and now_try > int(attempt) and status != "completed":
            return False, "newer", f"run {run_id}: try {now_try} is going; its own end tells again"
        if status == "completed":
            return True, run.get("conclusion") or "", f"run {run_id} has finished ({run.get('conclusion')})"
        if now() - t0 >= max_s:
            return False, "", f"run {run_id} has not finished after {max_s} s (status {status})"
        sleep(POLL_S)


def write(name, text):
    if os.environ.get(name):
        with open(os.environ[name], "a", encoding="utf-8") as fh:
            fh.write(text)


def main(argv):
    if argv[:1] == ["tell"]:
        try:
            lines = tell()
        except Exception as e:  # noqa: BLE001 the run's own result never depends on this job
            lines = [f"::warning::tell-robot failed ({type(e).__name__}: {e}); the robot's timer sweep still comes"]
        for ln in lines:
            print(ln, flush=True)
        write("GITHUB_STEP_SUMMARY", "### When this run ended (R-1077)\n\n" + "\n".join(f"- {ln}" for ln in lines) + "\n")
        return 0
    if argv[:1] == ["wait"] and len(argv) >= 2:
        opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d  # noqa: E731
        max_s, ends, attempt = int(opt("--max", "600")), opt("--ends"), opt("--attempt") or None
        ends = ends.split(",") if ends else None
        repo = os.environ.get("GITHUB_REPOSITORY", "")
        done, concl, line = wait(argv[1], lambda rid: api(f"/repos/{repo}/actions/runs/{rid}"), max_s, attempt=attempt)
        go = done and (ends is None or concl in ends)
        print(line if (done or concl == "newer") else "::warning::" + line, flush=True)
        if done and not go:
            print(f"run {argv[1]} ended {concl}: nothing to read (this job reads only {', '.join(ends)})", flush=True)
        write("GITHUB_OUTPUT", f"go={'true' if go else 'false'}\n")
        return 1 if (not done and concl != "newer" and "--strict" in argv) else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
```

### test_run_end.py

```python
#!/usr/bin/env python3
"""Self-tests for scripts/ci/run_end.py and its wiring (R-1077, openspec/changes/robot-starts-after-phones).
No network, no git: made-up runs and answers, and the workflow files as they are in this checkout.

Run: python3 -m unittest discover -s scripts/ci -p 'test_run_end.py'   (ci.yml runs it)
"""
import io
import os
import sys
import unittest
import urllib.error

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import run_end as re_  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
BOT = "github-actions[bot]"


def wf(name):
    with open(os.path.join(ROOT, ".github", "workflows", name), encoding="utf-8") as f:
        return yaml.safe_load(f)


def on(doc):
    return doc.get("on", doc.get(True)) or {}


def http(code):
    return urllib.error.HTTPError("u", code, "x", {}, io.BytesIO(b""))


class Plan(unittest.TestCase):
    L = lambda self, r, a="1": ("land.yml", {"after_run": r, "attempt": a})  # noqa: E731
    F = lambda self, r, a="1": ("fix-me.yml", {"run_id": r, "attempt": a})  # noqa: E731
    C = lambda self, r, a="1": ("qa-cloud-retry.yml", {"run_id": r, "attempt": a})  # noqa: E731

    def test_a_robot_phone_run_on_a_land_branch_that_failed(self):
        self.assertEqual(re_.plan("qa-device.yml", "land/x", BOT, 7, True), [self.L("7"), self.F("7"), self.C("7")])
        self.assertEqual(re_.plan("qa-device.yml", "land/x", BOT, 7, True, attempt="2"),
                         [self.L("7", "2"), self.F("7", "2"), self.C("7", "2")])

    def test_a_nightly_on_main_that_passed_gets_the_fix_list_only(self):
        self.assertEqual(re_.plan("qa-device.yml", "main", BOT, 8, False), [self.F("8")])

    def test_a_cancelled_run_gets_no_fix_list(self):
        # critic C1: fix-me reads only green or red runs; the robot still hears of a cancelled land run
        self.assertEqual(re_.plan("qa-device.yml", "land/x", BOT, 9, False, cancelled=True), [self.L("9")])
        self.assertEqual(re_.plan("qa-device.yml", "main", BOT, 9, False, cancelled=True), [])
        self.assertEqual(re_.plan("qa-device.yml", "main", BOT, 9, True, cancelled=True), [self.F("9"), self.C("9")])

    def test_iphone_and_journeys_runs_wake_the_robot_and_the_cloud_re_run_but_not_the_fix_list(self):
        for f in ("ios.yml", "qa-journeys.yml"):
            self.assertEqual(re_.plan(f, "land/x", BOT, 9, True), [self.L("9"), self.C("9")], f)
            self.assertEqual(re_.plan(f, "land/x", BOT, 9, False), [self.L("9")], f)

    def test_a_robot_build_check_wakes_only_the_robot(self):
        self.assertEqual(re_.plan("ci.yml", "land/x", BOT, 5, True), [self.L("5")])
        # R-1076 and critic C3: every robot check of main may free a branch that waits for main, green or red
        self.assertEqual(re_.plan("ci.yml", "main", BOT, 6, False), [self.L("6")])
        self.assertEqual(re_.plan("ci.yml", "main", BOT, 6, True), [self.L("6")])

    def test_the_release_check_on_a_tag_starts_nothing(self):
        # critic B3: phone_gate.py starts ci.yml on the v* tag with the workflow key: told, nothing to start
        self.assertEqual(re_.plan("ci.yml", "v1.2.3", BOT, 4, False), [])
        self.assertEqual(re_.plan("ci.yml", "release/x", BOT, 4, True), [])

    def test_his_case_a_person_s_run_never_gets_them_twice(self):
        # A person's run gets GitHub's own workflow_run event (fix-me, cloud re-run, robot): nothing more from here.
        for f in re_.TOLD_FILES:
            for b in ("land/x", "main"):
                self.assertEqual(re_.plan(f, b, "aucksy", 1, True), [], (f, b))

    def test_it_never_starts_a_test_run(self):
        # R-927 (qa-device.yml runs start only through qa_dispatch.py and the robot): no loop, no new test run.
        for f in re_.TOLD_FILES + ("other.yml",):
            for b in ("land/x", "main", "release", "v1.0.0"):
                for failed in (True, False):
                    for w, _ in re_.plan(f, b, BOT, 1, failed):
                        self.assertIn(w, re_.STARTED)
                        self.assertNotIn(w, re_.TOLD_FILES)
        self.assertEqual(re_.plan("other.yml", "land/x", BOT, 1, True), [])


class Start(unittest.TestCase):
    def test_started_with_its_inputs(self):
        sent = []
        ok, line = re_.start("o/r", "land.yml", {"after_run": "7"}, lambda p, b: sent.append((p, b)), lambda s: None)
        self.assertTrue(ok, line)
        self.assertEqual(sent, [("/repos/o/r/actions/workflows/land.yml/dispatches",
                                 {"ref": "main", "inputs": {"after_run": "7"}})])

    def test_a_refusal_is_not_tried_again(self):
        # critic C2: a 4xx (a wrong input, no right) is a wiring fault: one try, then the warning with the command
        sent = []

        def post(p, b):
            sent.append(b)
            raise http(422)
        ok, line = re_.start("o/r", "land.yml", {"after_run": "7"}, post, lambda s: None)
        self.assertFalse(ok)
        self.assertIn("GitHub 422", line)
        self.assertEqual(len(sent), 1)

    def test_tell_keeps_inside_its_time(self):
        # critic B1: 3 helpers, each slow, never run past the budget
        clock = iter(range(0, 10 ** 6, 40))
        sent = []

        def post(p, b):
            sent.append(b)
            raise urllib.error.URLError("slow")
        env = {"GITHUB_RUN_ID": "7", "WORKFLOW_FILE": "qa-device.yml", "GITHUB_REF_NAME": "land/x",
               "GITHUB_ACTOR": BOT, "RUN_FAILED": "true", "GITHUB_REPOSITORY": "o/r"}
        lines = re_.tell(env, post, lambda s: None, lambda: next(clock), budget_s=90)
        self.assertLessEqual(len(sent), 3)
        self.assertEqual(len(lines), 4)  # the run line and 3 warnings

    def test_a_start_that_keeps_failing_is_a_warning_with_the_command(self):
        slept = []

        def post(p, b):
            raise http(500)
        ok, line = re_.start("o/r", "fix-me.yml", {"run_id": "7"}, post, slept.append)
        self.assertFalse(ok)
        self.assertTrue(line.startswith("::warning::"), line)
        self.assertIn("gh workflow run fix-me.yml --ref main -f run_id=7", line)
        self.assertEqual(len(slept), 2)  # 3 tries, 10 s apart

    def test_a_network_fault_is_a_warning_too(self):
        def post(p, b):
            raise urllib.error.URLError("down")
        ok, line = re_.start("o/r", "land.yml", {"after_run": "7"}, post, lambda s: None)
        self.assertFalse(ok)
        self.assertIn("::warning::", line)

    def test_tell_never_raises_and_says_what_it_did(self):
        env = {"GITHUB_RUN_ID": "7", "WORKFLOW_FILE": "qa-device.yml", "GITHUB_REF_NAME": "land/x",
               "GITHUB_ACTOR": BOT, "RUN_FAILED": "false", "GITHUB_REPOSITORY": "o/r"}

        def post(p, b):
            raise http(500)
        lines = re_.tell(env, post, lambda s: None)
        self.assertEqual(len(lines), 3)  # the run line, land.yml, fix-me.yml
        self.assertTrue(all(ln.startswith("::warning::") for ln in lines[1:]), lines)
        person = re_.tell(dict(env, GITHUB_ACTOR="aucksy"), post, lambda s: None)
        self.assertIn("nothing to start", person[-1])
        # critic B5: a person's run re-run by the cloud re-run (workflow key) gets no event: it is told
        rerun = re_.tell(dict(env, GITHUB_ACTOR="aucksy", GITHUB_TRIGGERING_ACTOR=BOT, GITHUB_RUN_ATTEMPT="2"), post,
                         lambda s: None)
        self.assertEqual(len(rerun), 3)
        self.assertIn("try 2", rerun[0])


class Wait(unittest.TestCase):
    def test_waits_until_the_run_has_finished(self):
        seq = iter([{"status": "in_progress"}, {"status": "queued"}, {"status": "completed", "conclusion": "failure"}])
        done, concl, line = re_.wait("7", lambda r: next(seq), 600, lambda s: None, lambda: 0)
        self.assertEqual((done, concl), (True, "failure"), line)

    def test_an_unreadable_answer_is_asked_again(self):
        seq = iter([OSError("reset"), {"status": "completed", "conclusion": "success"}])

        def fetch(r):
            v = next(seq)
            if isinstance(v, Exception):
                raise v
            return v
        self.assertEqual(re_.wait("7", fetch, 600, lambda s: None, lambda: 0)[:2], (True, "success"))

    def test_a_newer_try_already_going_is_left_to_its_own_end(self):
        # critic A1: the cloud re-run started try 2 before fix-me asked: do not wait 15 minutes, do not go red
        done, concl, line = re_.wait("7", lambda r: {"status": "in_progress", "run_attempt": 2}, 900, lambda s: None,
                                     lambda: 0, attempt="1")
        self.assertEqual((done, concl), (False, "newer"), line)
        self.assertIn("try 2 is going", line)
        done, concl, _ = re_.wait("7", lambda r: {"status": "completed", "conclusion": "success", "run_attempt": 2},
                                  900, lambda s: None, lambda: 0, attempt="1")
        self.assertEqual((done, concl), (True, "success"))
        seq = iter([{"status": "in_progress", "run_attempt": 1}, {"status": "completed", "conclusion": "failure",
                                                                  "run_attempt": 1}])
        self.assertEqual(re_.wait("7", lambda r: next(seq), 900, lambda s: None, lambda: 0, attempt="1")[:2],
                         (True, "failure"))

    def test_a_refused_read_stops_at_once(self):
        # critic B2: a 403 (API budget) or 404 (a wrong id) is not asked again every 15 s
        asked = []

        def fetch(r):
            asked.append(r)
            raise http(403)
        done, concl, line = re_.wait("7", fetch, 900, lambda s: None, lambda: 0)
        self.assertFalse(done)
        self.assertEqual(len(asked), 1)
        self.assertIn("GitHub 403", line)

    def test_gives_up_after_max(self):
        clock = iter(range(0, 10 ** 6, 100))
        done, concl, line = re_.wait("7", lambda r: {"status": "in_progress"}, 300, lambda s: None, lambda: next(clock))
        self.assertFalse(done)
        self.assertIn("has not finished after 300 s", line)


class Wiring(unittest.TestCase):
    """The workflows really do what plan() assumes. A new job added to a told workflow must be added to its
    tell-robot job's needs, or tell-robot would not run last."""

    def test_every_told_workflow_ends_with_tell_robot_after_every_other_job(self):
        for f in re_.TOLD_FILES:
            jobs = wf(f)["jobs"]
            self.assertIn("tell-robot", jobs, f)
            t = jobs["tell-robot"]
            self.assertEqual(set(t["needs"]), set(jobs) - {"tell-robot"},
                             f"{f}: add every new job to tell-robot's needs, so it runs last")
            cond = t["if"]
            for s in ("always()", "github.actor == 'github-actions[bot]'", "github.triggering_actor == 'github-actions[bot]'",
                      "github.event_name != 'schedule'", f"/.github/workflows/{f}@"):
                self.assertIn(s, cond, f)
            self.assertIs(t.get("continue-on-error"), True, f"{f}: tell-robot must never turn the run red")
            self.assertEqual(t["permissions"].get("actions"), "write", f)
            step = t["steps"][-1]
            self.assertTrue(step.get("continue-on-error"), f)
            self.assertEqual(step["env"]["WORKFLOW_FILE"], f)
            self.assertEqual(step["env"]["RUN_FAILED"], "${{ contains(needs.*.result, 'failure') }}")
            self.assertEqual(step["env"]["RUN_CANCELLED"], "${{ contains(needs.*.result, 'cancelled') }}")
            self.assertEqual(step["run"].strip(), "python3 scripts/ci/run_end.py tell")

    def test_every_workflow_that_waits_for_a_told_run_can_be_started_by_tell(self):
        # R-1077 stage fix (gap type TOKEN-RUN-SILENT): GitHub raises no workflow_run event for a run the workflow key
        # started, so a workflow that listens for the end of a told workflow must also be one tell starts.
        told = {wf(f)["name"] for f in re_.TOLD_FILES}
        for path in sorted(os.listdir(os.path.join(ROOT, ".github", "workflows"))):
            if not path.endswith(".yml"):
                continue
            d = wf(path)
            trig = on(d)
            listens = set((trig.get("workflow_run") or {}).get("workflows") or []) if isinstance(trig, dict) else set()
            if listens & told:
                self.assertIn(path, re_.STARTED, f"{path} waits for {sorted(listens & told)}: add it to run_end.plan "
                                                 "and STARTED, or it never sees a run the robot started")

    def test_what_tell_starts_takes_the_inputs_it_sends(self):
        # The R-1067 crash (17 Dec 2026): GitHub refuses a start whose input the workflow does not declare.
        sent = {}
        for f in re_.TOLD_FILES:
            for w, inputs in re_.plan(f, "land/x", BOT, 1, True):
                sent.setdefault(w, set()).update(inputs)
        self.assertEqual(set(sent), set(re_.STARTED))
        for w, keys in sent.items():
            declared = (on(wf(w)).get("workflow_dispatch") or {}).get("inputs") or {}
            self.assertTrue(keys <= set(declared), f"{w} declares {sorted(declared)}, tell sends {sorted(keys)}")

    def test_the_robot_waits_for_the_run_and_stays_one_at_a_time(self):
        d = wf("land.yml")
        self.assertEqual(d["concurrency"], {"group": "land", "cancel-in-progress": False})
        a = on(d)["workflow_dispatch"]["inputs"]["after_run"]
        self.assertFalse(a.get("required"))
        steps = d["jobs"]["land"]["steps"]
        names = [s.get("name") for s in steps]
        i = names.index("Wait for the run that started this robot (R-1077)")
        self.assertLess(i, names.index("Land what is green"))
        self.assertIn("run_end.py wait \"$AFTER_RUN\" --max 300", steps[i]["run"])
        self.assertNotIn("--strict", steps[i]["run"])  # the robot sweeps even when the run is slow to finish

    def test_fix_me_and_the_cloud_re_run_read_only_a_finished_run(self):
        for f, ends, step in (("fix-me.yml", "success,failure", "Record the run on the fix-me list"),
                              ("qa-cloud-retry.yml", "failure",
                               "Label every red job; re-run once when all of them are the cloud machine")):
            d = wf(f)
            self.assertIn("run_id", on(d)["workflow_dispatch"]["inputs"], f)
            steps = next(iter(d["jobs"].values()))["steps"]
            names = [s.get("name") for s in steps]
            w = steps[names.index("Wait until the run has finished (R-1077)")]
            self.assertIn(f"--strict --ends {ends}", w["run"], f)
            self.assertEqual(w["env"]["RUN_ID"], "${{ github.event.workflow_run.id || inputs.run_id }}", f)
            self.assertEqual(w["env"]["ATTEMPT"], "${{ github.event.workflow_run.run_attempt || inputs.attempt }}", f)
            self.assertIn('--attempt "$ATTEMPT"', w["run"], f)  # critic A1
            r = steps[names.index(step)]
            self.assertEqual(r.get("if"), "steps.done.outputs.go == 'true'", f)
            self.assertEqual(r["env"]["RUN_ID"], "${{ github.event.workflow_run.id || inputs.run_id }}", f)
            self.assertLess(names.index("Wait until the run has finished (R-1077)"), names.index(step), f)
        retry = wf("qa-cloud-retry.yml")
        self.assertIn("inputs.run_id", retry["concurrency"]["group"])
        self.assertTrue(retry["jobs"]["rerun"]["if"].startswith("github.event_name == 'workflow_dispatch' || ("))


if __name__ == "__main__":
    unittest.main()
```

### c7b_edit.py

```python
#!/usr/bin/env python3
"""R-1077 robot-starts-after-phones: the workflow edits of tasks 1.3 to 1.6, as exact text edits.

Run from the repo root, after scripts/ci/run_end.py and scripts/ci/test_run_end.py are saved:  python <this file>
Each edit must find its old text exactly once, or the script stops with an AssertionError naming it and writes
nothing for that file. The tell-robot job is added at the end of each told workflow (jobs: is the last top-level key
of each one) and its `needs` lists every other job the workflow has at that moment (read with PyYAML), so it always
runs last. Line ends are kept (CRLF on a Windows checkout, LF in the cloud).
"""
import os
import sys

import yaml

TOLD = ("ci.yml", "qa-device.yml", "qa-journeys.yml", "ios.yml")

TELL_JOB = """
  # R-1077 (plan robot-starts-after-phones): GitHub raises no workflow_run event for a run that the
  # workflow key (GITHUB_TOKEN) started: the robot's phone runs and build checks, the nightly and the release-round
  # runs. So nothing woke the landing robot, the fix-me list or the cloud-fault re-run when such a run ended. This
  # last job starts them on main with this run's id (scripts/ci/run_end.py). Only for those runs (a person's run gets
  # GitHub's own events; a person's run re-run by the workflow key is told too), never for a timer run, and it never
  # turns the run red (continue-on-error on the job; tell keeps inside about 90 s). Its needs list every other job of this file (scripts/ci/test_run_end.py checks it).
  tell-robot:
    needs: [{needs}]
    if: ${{{{ always() && github.event_name != 'schedule' && (github.actor == 'github-actions[bot]' || github.triggering_actor == 'github-actions[bot]') && contains(github.workflow_ref, '/.github/workflows/{wf}@') }}}}
    continue-on-error: true
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      actions: write
      contents: read
    steps:
      - name: Checkout (this script only)
        uses: actions/checkout@v4
        with:
          sparse-checkout: scripts/ci/run_end.py
          sparse-checkout-cone-mode: false
      - name: Start the robot, the fix-me list and the cloud-fault re-run for this run
        continue-on-error: true
        env:
          GITHUB_TOKEN: ${{{{ github.token }}}}
          WORKFLOW_FILE: {wf}
          RUN_FAILED: ${{{{ contains(needs.*.result, 'failure') }}}}
          RUN_CANCELLED: ${{{{ contains(needs.*.result, 'cancelled') }}}}
        run: python3 scripts/ci/run_end.py tell
"""

WAIT_FIX_ME = """      # R-1077: a run the robot started is announced by its own last job (tell-robot) while it is still finishing.
      # Wait until it has finished, and record only a run that ended green or red, as the workflow_run trigger does.
      - name: Wait until the run has finished (R-1077)
        id: done
        env:
          GITHUB_TOKEN: ${{ github.token }}
          RUN_ID: ${{ github.event.workflow_run.id || inputs.run_id }}
          ATTEMPT: ${{ github.event.workflow_run.run_attempt || inputs.attempt }}
        run: python3 scripts/ci/run_end.py wait "$RUN_ID" --max 900 --strict --ends success,failure --attempt "$ATTEMPT"
      - name: Record the run on the fix-me list
        if: steps.done.outputs.go == 'true'
        env:
"""

ATT = '        description: "R-1077: which try of that run told (GITHUB_RUN_ATTEMPT); a newer try going is left to its own end"\n        required: false\n        default: ""\n'

EDITS = {
    ".github/workflows/land.yml": [
        (
            "on:\n  push:\n    branches: ['land/**']\n",
            "# R-1077: a run the robot's own key started raises no workflow_run event, so that run's last job (tell-robot,\n"
            "# scripts/ci/run_end.py) starts this robot by workflow_dispatch with after_run. Many starts at once are safe: the\n"
            "# group below keeps one running and one waiting robot run, and every run reads every land/ branch.\n"
            "on:\n  push:\n    branches: ['land/**']\n",
        ),
        (
            '        description: "true = only print what the robot would do (land.py status)"\n'
            "        required: false\n"
            '        default: "false"\n',
            '        description: "true = only print what the robot would do (land.py status)"\n'
            "        required: false\n"
            '        default: "false"\n'
            "      after_run:\n"
            '        description: "R-1077: the run whose end started this robot (its tell-robot job); the robot waits until it has finished"\n'
            "        required: false\n"
            '        default: ""\n'
            "      attempt:\n" + ATT,
        ),
        (
            "      - name: Robot self-test (seconds)\n",
            "      - name: Wait for the run that started this robot (R-1077)\n"
            "        if: ${{ inputs.after_run != '' && inputs.after_run != null }}\n"
            "        env:\n"
            "          GITHUB_TOKEN: ${{ github.token }}\n"
            "          AFTER_RUN: ${{ inputs.after_run }}\n"
            "          ATTEMPT: ${{ inputs.attempt }}\n"
            '        run: python3 scripts/ci/run_end.py wait "$AFTER_RUN" --max 300 --attempt "$ATTEMPT"\n'
            "\n"
            "      - name: Robot self-test (seconds)\n",
        ),
    ],
    ".github/workflows/fix-me.yml": [
        (
            "        description: 'A finished qa-device.yml run to read'\n        required: true\n",
            "        description: 'A finished qa-device.yml run to read'\n        required: true\n      attempt:\n" + ATT,
        ),
        (
            "    timeout-minutes: 15\n",
            "    timeout-minutes: 30\n",
        ),
        (
            "      - name: Record the run on the fix-me list\n        env:\n",
            WAIT_FIX_ME,
        ),
    ],
    ".github/workflows/qa-cloud-retry.yml": [
        (
            "    types: [completed]\n\npermissions:\n",
            "    types: [completed]\n"
            "  # R-1077: a run the workflow key started raises no workflow_run event; its own last job (tell-robot) starts\n"
            "  # this instead, with the run's id. qa_label.py cloud-retry checks the same conditions as the job's `if` below.\n"
            "  workflow_dispatch:\n"
            "    inputs:\n"
            "      run_id:\n"
            "        description: 'A finished phone, iPhone or journeys run whose red jobs may be the cloud machine'\n"
            "        required: true\n"
            "      attempt:\n" + ATT +
            "\npermissions:\n",
        ),
        (
            "  group: qa-cloud-retry-${{ github.event.workflow_run.id }}\n",
            "  group: qa-cloud-retry-${{ github.event.workflow_run.id || inputs.run_id }}\n",
        ),
        (
            "    if: >-\n"
            "      github.event.workflow_run.conclusion == 'failure'\n"
            "      && github.event.workflow_run.run_attempt == 1\n"
            "      && github.event.workflow_run.head_repository.full_name == github.repository\n"
            "      && contains(fromJSON('[\"workflow_dispatch\", \"schedule\", \"push\"]'), github.event.workflow_run.event)\n"
            "    runs-on: ubuntu-latest\n"
            "    timeout-minutes: 10\n",
            "    if: >-\n"
            "      github.event_name == 'workflow_dispatch' || (\n"
            "      github.event.workflow_run.conclusion == 'failure'\n"
            "      && github.event.workflow_run.run_attempt == 1\n"
            "      && github.event.workflow_run.head_repository.full_name == github.repository\n"
            "      && contains(fromJSON('[\"workflow_dispatch\", \"schedule\", \"push\"]'), github.event.workflow_run.event))\n"
            "    runs-on: ubuntu-latest\n"
            "    timeout-minutes: 15\n",
        ),
        (
            "      - name: Label every red job; re-run once when all of them are the cloud machine\n"
            "        env:\n"
            "          GITHUB_TOKEN: ${{ github.token }}\n"
            "          RUN_ID: ${{ github.event.workflow_run.id }}\n",
            "      # R-1077: a started run (workflow_dispatch) is announced while it is still finishing: wait for its end.\n"
            "      - name: Wait until the run has finished (R-1077)\n"
            "        id: done\n"
            "        env:\n"
            "          GITHUB_TOKEN: ${{ github.token }}\n"
            "          RUN_ID: ${{ github.event.workflow_run.id || inputs.run_id }}\n"
            "          ATTEMPT: ${{ github.event.workflow_run.run_attempt || inputs.attempt }}\n"
            '        run: python3 scripts/ci/run_end.py wait "$RUN_ID" --max 300 --strict --ends failure --attempt "$ATTEMPT"\n'
            "\n"
            "      - name: Label every red job; re-run once when all of them are the cloud machine\n"
            "        if: steps.done.outputs.go == 'true'\n"
            "        env:\n"
            "          GITHUB_TOKEN: ${{ github.token }}\n"
            "          RUN_ID: ${{ github.event.workflow_run.id || inputs.run_id }}\n",
        ),
    ],
    ".github/workflows/ci.yml": [
        (
            "          python3 -m unittest discover -s scripts/ci -p 'test_ci_scope.py'\n",
            "          python3 -m unittest discover -s scripts/ci -p 'test_ci_scope.py'\n"
            "          python3 -m unittest discover -s scripts/ci -p 'test_run_end.py'  # R-1077: the run-end starts\n",
        ),
    ],
}


def read(path):
    raw = open(path, "rb").read().decode("utf-8")
    return raw.replace("\r\n", "\n"), "\r\n" in raw


def save(path, text, crlf):
    open(path, "wb").write((text.replace("\n", "\r\n") if crlf else text).encode("utf-8"))


def apply(path, edits):
    text, crlf = read(path)
    for old, new in edits:
        n = text.count(old)
        assert n == 1, f"{path}: expected the old text once, found it {n} times:\n{old[:300]}"
        text = text.replace(old, new)
    return text, crlf


def add_tell_job(path, text):
    doc = yaml.safe_load(text)
    assert list(doc)[-1] == "jobs", f"{path}: jobs: is not the last top-level key; the job cannot be added at the end"
    jobs = list(doc["jobs"])
    assert "tell-robot" not in jobs, f"{path}: already has a tell-robot job"
    assert text.endswith("\n"), f"{path}: does not end with a new line"
    wf = os.path.basename(path)
    return text + TELL_JOB.format(needs=", ".join(jobs), wf=wf)


def main():
    if not os.path.isfile("scripts/ci/run_end.py") or not os.path.isfile("scripts/ci/test_run_end.py"):
        sys.exit("run this from the repo root, after saving scripts/ci/run_end.py and scripts/ci/test_run_end.py")
    out = {}
    for path, edits in EDITS.items():
        out[path] = apply(path, edits)
    for wf in TOLD:
        path = f".github/workflows/{wf}"
        text, crlf = out.get(path) or read(path)
        out[path] = (add_tell_job(path, text), crlf)
    for path, (text, crlf) in out.items():
        yaml.safe_load(text)  # every file still parses
        save(path, text, crlf)
        print(f"edited {path}")


if __name__ == "__main__":
    main()
```
