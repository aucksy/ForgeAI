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
    if workflow_file == "ios.yml" and (failed or not cancelled):  # landing-train H: the iPhone sweep at once
        out.append(("fix-me.yml", dict(ids, sweep="true")))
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
