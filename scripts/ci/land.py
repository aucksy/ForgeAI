#!/usr/bin/env python3
"""The landing robot (R-929, owner 6 Dec 2026: "Just ensure you fix this for good without compromising on accuracy of
releases").

Main moves only to a commit whose CI (ci.yml) already passed with current main inside it: the "Not Rocket Science
Rule" (Bors, GitHub merge queue, Google TAP). Code goes to a branch land/<short-topic>; ci.yml runs there (it runs on
every branch); .github/workflows/land.yml runs this script after every CI run and on a timer:

  green, main inside the branch       -> main is fast-forwarded to that exact commit (no merge commit, no force),
                                         the workflows a push to main would have started are started, branch deleted
  green, main moved on by paperwork    -> rebase, land at once, then ci.yml is started on main for the landed commit
    only (ci_scope.is_paper) and main's  (the R-887 rule: paperwork is never read by a test)
    tip is green
  green, main moved on by code         -> rebase onto main, push the branch, start ci.yml on it (a GITHUB_TOKEN push
                                         starts no workflow), land on the next green
  red                                  -> main untouched, the branch stays for its owner; the summary says why
  only cancelled runs                  -> ci.yml again, at most MAX_RETRIES times per commit, then red
  no CI run 10 min after the push      -> ci.yml started once (a lost run)
  rebase conflict                      -> stop, say so, branch kept
  docs/LAND-PAUSED.md on main          -> nothing lands but land/release-* (a release between his approval and the
                                         tag: only its version bump lands)

Every run looks at EVERY land/ branch, so a run that GitHub drops from the one-at-a-time queue loses nothing.

Commands:
  sweep                    land.yml: act on every land/ branch (needs GITHUB_TOKEN, GITHUB_REPOSITORY, a full clone)
  status [branch]          what the robot would do now; read-only (a plain script for helpers; no model needed)
  direct-check --base B --head H
                           the laptop hook (red_main_guard.py) asks this before a push straight to main: exit 0 = only
                           paperwork (or every code commit says "Direct to main because: <reason>"), exit 2 = refused,
                           with the reason on stdout

Tests: scripts/ci/test_land.py.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ci_scope  # noqa: E402

CI_FILE = "ci.yml"
LAND_PREFIX = "land/"
PAUSE_FILE = "docs/LAND-PAUSED.md"
APP_JSON = "apps/mobile/app.json"
MAX_RETRIES = 2
KICK_AFTER_S = 600
STUCK_AFTER_S = 24 * 3600
RED = ("failure", "timed_out", "startup_failure")
# Inputs land.py gives a push-on-main workflow it starts after a landing ({before}/{after} are filled in).
KNOWN_INPUTS = {"qa-autostart.yml": {"before": "{before}", "after": "{after}", "live": "true"}}
EMERGENCY_RE = re.compile(r"(?im)^\s*Direct to main because:\s*\S.{2,}$")
VERSION_LINE_RE = re.compile(r'^\s*"version"\s*:\s*"[^"]*",?\s*$')


class LandError(Exception):
    pass


# ------------------------------------------------------------------------------------------------- pure rules
def verdict(runs, red_wins=False):
    """'pass' | 'fail' | 'wait' | 'none' | 'cancelled' for the CI runs of one commit (pull request runs ignored).
    red_wins (the robot, on a land branch's own runs): any finished red run is 'fail', even next to a green one."""
    runs = [r for r in runs if r.get("event") != "pull_request"]
    if not runs:
        return "none"
    if red_wins and any(r.get("status") == "completed" and r.get("conclusion") in RED for r in runs):
        return "fail"
    if any(r.get("status") == "completed" and r.get("conclusion") == "success" for r in runs):
        return "pass"
    if any(r.get("status") != "completed" for r in runs):
        return "wait"
    if any(r.get("conclusion") in RED for r in runs):
        return "fail"
    return "cancelled"


def decide(verdict, main_inside, paper_drift, main_green, paused, retries, head_age_s):
    """What the robot does with one land branch. PURE."""
    if paused:
        return "paused"
    if verdict == "wait":
        return "wait"
    if verdict == "none":
        return "kick" if head_age_s >= KICK_AFTER_S else "wait"
    if verdict == "cancelled":
        return "retry" if retries < MAX_RETRIES else "red"
    if verdict != "pass":
        return "red"
    if main_inside:
        return "land"
    if paper_drift and main_green:
        return "rebase_land"
    return "rebase"


def path_matches(path, pattern):
    """GitHub `paths:` glob: ** crosses folders, * and ? stay inside one."""
    rx, i = "", 0
    while i < len(pattern):
        if pattern.startswith("**/", i):
            rx += "(?:.*/)?"
            i += 3
        elif pattern.startswith("**", i):
            rx += ".*"
            i += 2
        elif pattern[i] == "*":
            rx += "[^/]*"
            i += 1
        elif pattern[i] == "?":
            rx += "[^/]"
            i += 1
        else:
            rx += re.escape(pattern[i])
            i += 1
    return re.fullmatch(rx, path) is not None


def _on(doc):
    on = doc.get("on", doc.get(True))  # PyYAML reads a bare `on:` key as True
    if isinstance(on, str):
        return {on: {}}
    if isinstance(on, list):
        return {k: {} for k in on}
    return on or {}


def push_on_main_workflows(folder):
    """Every workflow a push to main starts: [{file, paths (None = any), dispatch, inputs, required_inputs}]."""
    import yaml
    out = []
    for name in sorted(os.listdir(folder)):
        if not name.endswith((".yml", ".yaml")):
            continue
        with open(os.path.join(folder, name), encoding="utf-8") as f:
            doc = yaml.safe_load(f) or {}
        on = _on(doc)
        if "push" not in on:
            continue
        push = on.get("push") or {}
        branches, ignore = push.get("branches"), push.get("branches-ignore")
        if branches is None and ignore is None and push.get("tags") is not None:
            continue  # tags only (release-apk.yml)
        if branches is not None and not any(path_matches("main", str(b)) for b in branches):
            continue
        if ignore and any(path_matches("main", str(b)) for b in ignore):
            continue
        wd = on.get("workflow_dispatch")
        inputs = (wd.get("inputs") or {}) if isinstance(wd, dict) else {}
        out.append({"file": name, "paths": push.get("paths"), "paths_ignore": push.get("paths-ignore"),
                    "dispatch": "workflow_dispatch" in on, "inputs": inputs,
                    "required_inputs": [k for k, v in inputs.items() if isinstance(v, dict) and v.get("required")
                                        and "default" not in v]})
    return out


def followups(changed, before, after, folder):
    """[(workflow file, inputs)] to start on main after main moved before..after by the robot (its push started
    nothing). ci.yml is left out: it ran on this very commit on the land branch."""
    todo = []
    for w in push_on_main_workflows(folder):
        if w["file"] == CI_FILE:
            continue
        hit = list(changed)
        if w["paths_ignore"]:
            hit = [p for p in hit if not any(path_matches(p, g) for g in w["paths_ignore"])]
        if w["paths"] is not None:
            hit = [p for p in hit if any(path_matches(p, g) for g in w["paths"])]
        if not hit:
            continue
        if not w["dispatch"]:
            raise LandError(f"{w['file']} reacts to a push on main but cannot be started by hand (no "
                            "workflow_dispatch); add one so landed commits still start it")
        given = KNOWN_INPUTS.get(w["file"], {})
        missing = set(w["required_inputs"]) - set(given)
        if missing:
            raise LandError(f"{w['file']} needs inputs land.py does not know: {sorted(missing)}")
        todo.append((w["file"], {k: v.format(before=before, after=after) for k, v in given.items()}))
    return todo


def is_direct_paper(path):
    """Paperwork that may still go straight to main."""
    if ci_scope.covered(path, ci_scope.READ_BY_CODE):
        return False
    return ci_scope.is_paper(path) or path.endswith(".md")


def app_json_version_only(diff):
    lines = [ln for ln in diff.splitlines() if ln[:1] in "+-" and not ln.startswith(("+++", "---"))]
    return bool(lines) and all(VERSION_LINE_RE.match(ln[1:]) for ln in lines)


def direct_blockers(paths, app_json_diff):
    """Files in a direct push to main that are not paperwork. PURE."""
    bad = []
    for p in paths:
        if p == APP_JSON and app_json_version_only(app_json_diff):
            continue
        if not is_direct_paper(p):
            bad.append(p)
    return bad


RELEASE_BRANCH_RE = re.compile(r"^land/release-\d+\.\d+\.\d+$")


def is_release_branch(branch):
    """land/release-<version>: the version bump itself still lands while landing is paused for that release."""
    return bool(RELEASE_BRANCH_RE.match(branch))


def emergency_reason(message):
    return bool(EMERGENCY_RE.search(message or ""))


# ------------------------------------------------------------------------------------------------- git and GitHub
def git(*args, check=True, capture=True):
    r = subprocess.run(["git", *args], capture_output=capture, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        raise LandError(f"git {' '.join(args)} failed: {(r.stderr or '').strip()[:400]}")
    return (r.stdout or "").strip() if capture else ""


def git_ok(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True).returncode == 0


def git_push(*args):
    """(ok, why) for a git push."""
    r = subprocess.run(["git", "push", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode == 0, (r.stderr or "").strip()


WORKFLOW_REFUSAL_RE = re.compile(r"workflows?.{0,80}permission|refusing to allow .{0,80}workflow", re.I | re.S)


def refused_text(branch, sha, why):
    """What the summary says when the robot could not move main to `sha`."""
    if WORKFLOW_REFUSAL_RE.search(why or ""):
        return (f"- **{branch}: NEEDS A HAND LANDING** {sha[:12]} passed CI but changes workflow files, which the "
                f"robot's GitHub token may not push. Its owner lands it: git push origin {sha}:main (the laptop hook "
                "allows a commit that passed CI on a land branch).")
    return f"- {branch}: main moved while landing; it is rebased on the next run"


REPO = os.environ.get("GITHUB_REPOSITORY", "aucksy/ForgeAI")


def api(path, body=None, method=None):
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    req = urllib.request.Request("https://api.github.com" + path, method=method or ("POST" if body is not None else "GET"),
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
                                          "User-Agent": "land-robot", **({"Authorization": f"Bearer {tok}"} if tok else {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        return json.loads(raw) if raw else {}


def ci_runs(sha):
    return api(f"/repos/{REPO}/actions/workflows/{CI_FILE}/runs?head_sha={sha}&per_page=50").get("workflow_runs", [])


def failed_jobs(run_id):
    try:
        js = api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?filter=latest&per_page=100").get("jobs", [])
        return [j["name"] for j in js if j.get("conclusion") in RED]
    except Exception:
        return []


def dispatch(workflow, ref, inputs=None, tries=3):
    for k in range(tries):
        try:
            api(f"/repos/{REPO}/actions/workflows/{workflow}/dispatches", {"ref": ref, "inputs": inputs or {}})
            return
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(5 * (k + 1) ** 2)


# ------------------------------------------------------------------------------------------------- the sweep
def branches():
    out = git("ls-remote", "--heads", "origin", f"refs/heads/{LAND_PREFIX}*")
    res = []
    for ln in out.splitlines():
        sha, ref = ln.split("\t")
        res.append((ref[len("refs/heads/"):], sha))
    return res


def state(branch, head, main_sha, paused, now):
    git("fetch", "--quiet", "origin", f"+refs/heads/{branch}:refs/remotes/origin/{branch}")
    runs = [r for r in ci_runs(head) if r.get("head_branch") == branch]  # only this land branch's own runs
    v = verdict(runs, red_wins=True)
    retries = sum(1 for r in runs if r.get("event") == "workflow_dispatch")
    inside = git_ok("merge-base", "--is-ancestor", main_sha, head)
    paper, green = False, False
    if not inside:
        mb = git("merge-base", main_sha, head, check=False)
        moved = git("diff", "--name-only", mb, main_sha, check=False).split() if mb else []
        paper = bool(mb) and bool(moved) and all(ci_scope.is_paper(p) for p in moved)
        green = paper and verdict(ci_runs(main_sha)) == "pass"
    age = now - int(git("log", "-1", "--format=%ct", head) or now)
    action = decide(verdict=v, main_inside=inside, paper_drift=paper, main_green=green,
                    paused=paused and not is_release_branch(branch),
                    retries=retries, head_age_s=age)
    red_run = next((r for r in runs if r.get("conclusion") in RED), None)
    return {"branch": branch, "head": head, "verdict": v, "action": action, "age": age, "retries": retries,
            "red_run": red_run}


def say(lines, text):
    print(text, flush=True)
    lines.append(text)


ERRORS = []


def start_on_main(wf, inputs, lines):
    """Start one workflow on main after a robot landing; a failure is a ROBOT ERROR that names the hand step."""
    try:
        dispatch(wf, "main", inputs)
        say(lines, f"  started {wf} on main{(' with ' + json.dumps(inputs)) if inputs else ''} (a robot push starts "
                   "no workflow by itself)")
    except Exception as e:
        msg = (f"  **ROBOT ERROR: {wf} NOT STARTED** on main ({type(e).__name__}: {e}). Start it by hand: "
               f"gh workflow run {wf} --ref main" + "".join(f" -f {k}={v}" for k, v in (inputs or {}).items()))
        say(lines, msg)
        ERRORS.append(msg)


def start_followups(old_main, new_main, lines):
    changed = git("diff", "--name-only", old_main, new_main).split()
    git("checkout", "--quiet", "--detach", new_main)  # read the workflows as they are on the new main
    try:
        todo = followups(changed, old_main, new_main, os.path.join(".github", "workflows"))
    except LandError as e:
        say(lines, f"  **ROBOT ERROR** {e}")
        ERRORS.append(str(e))
        return
    for wf, inputs in todo:
        start_on_main(wf, inputs, lines)


def delete_branch(branch, sha):
    git_ok("push", f"--force-with-lease=refs/heads/{branch}:{sha}", "origin", f":refs/heads/{branch}")


def do_land(st, main_sha, lines):
    b, sha = st["branch"], st["head"]
    ok, why = git_push("origin", f"{sha}:refs/heads/main")
    if not ok:
        say(lines, refused_text(b, sha, why))
        return main_sha
    say(lines, f"- **{b}: LANDED** main {main_sha[:12]} -> {sha[:12]} (the commit CI passed on)")
    start_followups(main_sha, sha, lines)
    delete_branch(b, sha)
    return sha


def do_rebase(st, main_sha, lines, land_now):
    b, head = st["branch"], st["head"]
    git("checkout", "--quiet", "--detach", head)
    r = subprocess.run(["git", "rebase", "--quiet", main_sha], capture_output=True, text=True)
    if r.returncode != 0:
        git_ok("rebase", "--abort")
        say(lines, f"- **{b}: CONFLICT** rebasing onto main {main_sha[:12]}; nothing landed, branch kept. Its owner: "
                   f"git fetch; git rebase origin/main; fix; git push --force-with-lease origin HEAD:{b}")
        return main_sha
    new = git("rev-parse", "HEAD")
    if new == main_sha:
        say(lines, f"- {b}: everything in it is already on main; branch deleted")
        delete_branch(b, head)
        return main_sha
    if not git_ok("push", f"--force-with-lease=refs/heads/{b}:{head}", "origin", f"{new}:refs/heads/{b}"):
        say(lines, f"- {b}: its owner pushed again while rebasing; that push's own CI decides")
        return main_sha
    if land_now:
        ok, why = git_push("origin", f"{new}:refs/heads/main")
        if not ok:
            dispatch(CI_FILE, b)
            say(lines, refused_text(b, new, why) + f" (rebased to {new[:12]}; CI started on it)")
            return main_sha
        say(lines, f"- **{b}: LANDED** {new[:12]} (CI passed on {head[:12]}; main had moved only by paperwork, "
                   "which no test reads)")
        start_on_main(CI_FILE, None, lines)
        start_followups(main_sha, new, lines)
        delete_branch(b, new)
        return new
    dispatch(CI_FILE, b)
    say(lines, f"- {b}: green on {head[:12]}, but main moved on (code); rebased to {new[:12]} and CI started on it, "
               "so it is tested together with current main before it lands")
    return main_sha


def sweep(dry=False, only=None):
    lines = []
    git("fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main")
    main_sha = git("rev-parse", "refs/remotes/origin/main")
    paused = git_ok("cat-file", "-e", f"{main_sha}:{PAUSE_FILE}")
    if paused:
        say(lines, f"**Landing paused**: {PAUSE_FILE} is on main (a release is between approval and its tag).")
    found = [(b, s) for b, s in branches() if only is None or b == only]
    if not found:
        say(lines, "No land/ branches." if only is None else f"{only}: no such land branch (landed or deleted?)")
    now = int(time.time())
    states = []
    for b, head in found:
        try:
            states.append(state(b, head, main_sha, paused, now))
        except Exception as e:  # one broken branch never stops the others
            say(lines, f"- {b}: could not read its state ({type(e).__name__}: {e})")
    stuck = [s for s in states if s["action"] in ("red",) and s["age"] >= STUCK_AFTER_S]
    if stuck:
        say(lines, "**Stuck over 24 h:** " + ", ".join(s["branch"] for s in stuck))
    seen_main = main_sha
    for st in sorted(states, key=lambda s: -s["age"]):
        if main_sha != seen_main and not dry:
            # main moved in this sweep (a landing): judge the next branch again against the NEW main, so nothing
            # lands on top of code it was never tested with
            try:
                st = state(st["branch"], st["head"], main_sha, paused, now)
            except Exception as e:
                say(lines, f"- {st['branch']}: could not read its state ({type(e).__name__}: {e})")
                continue
        a, b = st["action"], st["branch"]
        if dry or a in ("wait", "paused"):
            extra = ""
            if st["red_run"]:
                extra = f" (red run {st['red_run']['id']}: {st['red_run'].get('html_url', '')})"
            say(lines, f"- {b}: {a} (CI {st['verdict']} on {st['head'][:12]}){extra}")
            continue
        try:
            if a == "land":
                main_sha = do_land(st, main_sha, lines)
            elif a in ("rebase", "rebase_land"):
                main_sha = do_rebase(st, main_sha, lines, land_now=(a == "rebase_land"))
            elif a in ("kick", "retry"):
                dispatch(CI_FILE, b)
                say(lines, f"- {b}: {'no CI run 10 min after the push' if a == 'kick' else 'CI was cancelled'}; "
                           f"ci.yml started on it")
            elif a == "red":
                rr = st["red_run"]
                jobs = ", ".join(failed_jobs(rr["id"])) if rr else "only cancelled runs"
                say(lines, f"- **{b}: RED** on {st['head'][:12]}; main untouched, branch kept for its owner. "
                           + (f"Run {rr['id']} ({rr.get('html_url', '')}), failed: {jobs}" if rr else jobs))
        except Exception as e:  # one branch's failure never stops the others; the job still ends red
            msg = f"- **{b}: ROBOT ERROR** {type(e).__name__}: {e}"
            say(lines, msg)
            ERRORS.append(msg)
    write_summary(lines)
    return lines


def write_summary(lines):
    p = os.environ.get("GITHUB_STEP_SUMMARY")
    if p:
        with open(p, "a", encoding="utf-8") as f:
            f.write("### Landing robot (R-929)\n\n" + "\n".join(lines) + "\n")


# ------------------------------------------------------------------------------------------------- direct-check
def direct_check(base, head):
    """(ok, text) for a push of base..head straight to main."""
    commits = git("rev-list", f"{base}..{head}").split()
    blocked = []
    for c in commits:
        parent = git("rev-parse", "-q", "--verify", f"{c}^", check=False) or "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
        paths = git("diff", "--name-only", parent, c).split()
        appd = git("diff", "-U0", parent, c, "--", APP_JSON, check=False) if APP_JSON in paths else ""
        bad = direct_blockers(paths, appd)
        if bad and not emergency_reason(git("log", "-1", "--format=%B", c)):
            blocked.append((c, bad))
    if blocked:
        names = sorted({p for _, bad in blocked for p in bad})
        return False, ("LANDING LOCK (R-929, owner 6 Dec 2026): code does not go straight to main any more; it lands "
                       "only after CI passed on it with current main inside.\nNot paperwork in this push: "
                       + ", ".join(names[:8]) + (" ..." if len(names) > 8 else "")
                       + "\nPush it to a land branch instead (the robot fast-forwards main after CI is green):\n"
                       "  git push origin HEAD:land/<short-topic>\nCheck it later with: python scripts/ci/land.py "
                       "status land/<short-topic>\nPaperwork may still go direct: docs/**, *.md, cards, the "
                       "app.json version line. Real emergency only: a line 'Direct to main because: <reason>' in EVERY "
                       "code commit of the push.")
    touched_cards = [p for p in git("diff", "--name-only", base, head).split() if p.startswith("docs/changes/")]
    if touched_cards:
        r = subprocess.run([sys.executable, os.path.join(HERE, "card_check.py"), "--base", base, "--head", head],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            tail = "\n".join((r.stdout + r.stderr).strip().splitlines()[-12:])
            return False, ("LANDING LOCK (R-929): a card in this push fails the card check that CI runs on main, so "
                           "the push would turn main red. Fix the card first.\n" + tail)
    return True, ""


def main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    cmd = argv[0]
    if cmd == "sweep":
        sweep()
        if ERRORS:
            print(f"::error::{len(ERRORS)} robot error(s); see the summary")
            return 1
        return 0
    if cmd == "status":
        sweep(dry=True, only=argv[1] if len(argv) > 1 else None)
        return 0
    if cmd == "direct-check":
        a = dict(zip(argv[1::2], argv[2::2]))
        ok, text = direct_check(a["--base"], a["--head"])
        if not ok:
            print(text)
            return 2
        return 0
    print(f"unknown command {cmd}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
