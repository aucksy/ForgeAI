#!/usr/bin/env python3
"""Release preflight (R-895 gate 5, 4 Dec 2026): the release run's paperwork checks, in seconds, before a tag.

Twice on 4 Dec the v0.81.0 release run failed after a cloud wait on things the laptop could have seen at once:
card_check.py --release (R-883 / R-890 without G4-G6 evidence) and phone_gate.py (it wanted a partial run on the new
tag commit). This runs both against one commit, the same way release-apk.yml does, and prints PASS or FAIL.

  - card_check.py --release --head <sha>, on the cards in this checkout (so HEAD must be <sha> and docs/changes
    must have no local edits: otherwise it would judge other cards than the tag ships);
  - phone_gate.py for <sha>, read-only GitHub API calls with the token from GITHUB_TOKEN or `git credential fill`;
    it never waits for a build check still running (CI_WAIT_SECONDS=0): still running = FAIL, look again later.

On PASS it writes a stamp (the commit and the time) under the git folder, never in the repo, for a tag-push guard
to read: stamp_ok(sha) is true for 30 minutes.

R-898 (owner 4 Dec 2026: "optimize everything"; every gate kept):
  - the card check reads the newest cards on origin/main (card_check.py --cards-ref origin/main), as the release
    run now does, so proof written on main after the tag counts;
  - --dispatch --ref BRANCH: starts what is missing on BRANCH (its head must be the commit): the build check
    (ci.yml), the phone run (the partial parts the gate names, else a whole run; through qa_dispatch.py, so a twin
    already queued or running is never started twice) and the journeys; then prints exactly what is still missing.
    Run it again when those runs end; PASS writes the stamp as before.
  - 22 Dec 2026 (framework closing, fix 2): run it BEFORE any release test starts; the STILL MISSING lines are the
    whole list, Android and iPhone (phone_gate.py --ios, information only: TestFlight has its own gate).
  - prints the daily red-flow list (red_flows.py, flows red on main for more than 24 h) as a warning.

R-928 (owner 6 Dec 2026: "I want these wrong test cases issues tracked and analysed"): FAILs while any red run
that guards main since the last v* tag (or the log start) is not sorted in docs/qa/test-faults.jsonl on origin/main,
or when the run list cannot be read; prints the fault report (TIGHTEN, LOCK LEAKED, OWED) as information.

Owner, 30 Dec 2026 11:31 ("Anything that is blocking it, we can change it"): a red iPhone run that is not sorted yet is
information here, no FAIL: this is the Android release, and TestFlight has its own gate. A red Android, build or panel
run still stops it, because it can be a real bug.

Run: python3 scripts/ci/release_preflight.py [<commit>] [--dispatch --ref BRANCH]   (default HEAD; exit 0 = PASS)
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_release_preflight.py'
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FRESH_SECONDS = 30 * 60


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout.strip()


def repo_of(url: str) -> str:
    """'owner/name' of a GitHub remote URL (https or ssh). PURE."""
    m = re.search(r"github\.com[:/]([^/]+/[^/]+?)(?:\.git)?/?$", url.strip())
    return m.group(1) if m else ""


def token() -> str:
    if os.environ.get("GITHUB_TOKEN"):
        return os.environ["GITHUB_TOKEN"]
    out = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n",
                         capture_output=True, text=True, cwd=ROOT).stdout
    m = re.search(r"^password=(.+)$", out, re.M)
    return m.group(1).strip() if m else ""


def stamp_path() -> Path:
    common = git("rev-parse", "--git-common-dir") or ".git"
    p = Path(common)
    return (p if p.is_absolute() else ROOT / p) / "release-preflight.json"


def write_stamp(sha: str, path: Path | None = None, now: float | None = None, known: str | None = None) -> None:
    """known: the list of known problems the phone gate made ("" = empty; None = it was not made)."""
    (path or stamp_path()).write_text(json.dumps({"sha": sha, "passed_at": now or time.time(),
                                                  "known_empty": known == ""}), encoding="utf-8")


def fresh_stamp(path: Path | None = None, now: float | None = None) -> str | None:
    """The commit of a pass that is not older than 30 minutes and had no known problem, else None (scripts/release.py,
    step 3). With known problems the tag needs his go, and only the gate itself reads that go in the tag message."""
    try:
        d = json.loads((path or stamp_path()).read_text(encoding="utf-8"))
        sha = str(d["sha"])
    except Exception:  # quiet: no stamp or a broken one = not passed
        return None
    return sha if d.get("known_empty") is True and stamp_ok(sha, path, now) else None


def is_paper(name: str) -> bool:
    """PURE. Notes, cards and plans: nothing that a build, a phone or the server reads (docs/legal is not a note)."""
    return name.startswith(("docs/", "notes/", "openspec/")) and not name.startswith("docs/legal/")


IPHONE_RUNS = ("ios.yml", "ios-release.yml")


def split_iphone(lines: list[str]) -> tuple[list[str], list[str]]:
    """PURE. test_faults.scan_lines -> (lines that stop the Android release, the iPhone's lines). An UNSORTED line and
    the ready row under it belong together."""
    stop, iphone, own = [], [], False
    for ln in lines:
        if ln.startswith("UNSORTED:"):
            own = ln.split()[1] in IPHONE_RUNS
        elif not ln.startswith("  add to "):
            own = False
        (iphone if own else stop).append(ln)
    return stop, iphone


def stamp_ok(sha: str, path: Path | None = None, now: float | None = None) -> bool:
    """True when the preflight passed for exactly this commit in the last 30 minutes."""
    try:
        d = json.loads((path or stamp_path()).read_text(encoding="utf-8"))
    except Exception:  # quiet: no stamp or a broken one = not passed
        return False
    t = now if now is not None else time.time()
    return d.get("sha") == sha and 0 <= t - float(d.get("passed_at", 0)) <= FRESH_SECONDS


def checkout_problems(sha: str, head: str, dirty_cards: str) -> list[str]:
    """The checkout must be the commit under release, with no local card edits. PURE."""
    out = []
    if head != sha:
        out.append(f"this checkout is at {head[:12]}, not {sha[:12]}: check out the commit you will tag, then run again")
    if dirty_cards.strip():
        out.append("docs/changes has local edits: the cards checked would not be the ones the tag ships")
    return out


def cert_env(env) -> None:
    if not env.get("SSL_CERT_FILE"):
        try:  # Windows Python often has no CA list of its own (CERTIFICATE_VERIFY_FAILED); certifi's works
            import certifi
            env["SSL_CERT_FILE"] = certifi.where()
        except ImportError:  # quiet: Linux and macOS Pythons use the system list
            pass


PHONE_KINDS = ("default", "owner")


def partial_runs(report: dict, kind: str) -> list[str]:
    """PURE. R-1069: the partial runs one phone needs ("only1;only2": up to phone_gate.RERUN_RUNS (6), side by
    side); [] = one whole run."""
    return [x for x in str((report.get("partial") or {}).get(kind) or "").split(";") if x]


def dispatch_plan(report: dict) -> list[tuple]:
    """R-898, R-1069. PURE. What to start for a phone-gate report: ("ci",), ("qa", only, profile) once per partial
    run (or once with only "" for a whole run), ("journeys",). Other kinds (the fix-me list, the owner recheck) need a
    fix, not a run: nothing starts for them."""
    out = []
    if report.get("ci") == "none":
        out.append(("ci",))
    for kind in report.get("missing") or []:
        if kind == "journeys":
            out.append(("journeys",))
        elif kind in PHONE_KINDS:
            out += [("qa", only, kind) for only in partial_runs(report, kind)] or [("qa", "", kind)]
    return out


def missing_lines(report: dict) -> list[str]:
    """R-898. PURE. Exactly what still stops the release, one plain line each."""
    out = []
    ci = report.get("ci")
    if ci == "none":
        out.append("build check (ci.yml): no run on this commit and none covering it")
    elif ci == "wait":
        out.append("build check (ci.yml): still running")
    elif ci == "fail":
        out.append("build check (ci.yml): red on this commit (fix it; a red result never passes)")
    for kind in report.get("missing") or []:
        if kind == "journeys":
            out.append("cross-role journeys (qa-journeys.yml): no green run covering this commit")
        elif kind in PHONE_KINDS:
            runs = partial_runs(report, kind)
            out += ([f"phone run, profile {kind}: a green partial run with only={only}" for only in runs] or
                    [f"phone run, profile {kind}: a green whole run on API 34 covering this commit"])
        else:
            out.append(f"{kind}: needs a fix first (the release check's summary says what)")
    return out


def ios_lines(rc: int, out: str) -> list[str]:
    """What TestFlight still needs, from `phone_gate.py --ios`: its error lines, or one line saying it is ready. PURE."""
    if rc == 0:
        return ["iPhone (TestFlight): ready"]
    need = [f"STILL MISSING for iPhone (TestFlight): {l.split('::error::', 1)[1].strip()}" for l in out.splitlines()
            if "::error::" in l]
    if not need or "Traceback (most recent call last)" in out:
        need.append("iPhone (TestFlight): the check stopped early, so this list may be short; run the preflight again")
    return need


def start(plan: list[tuple], ref: str, sha: str) -> list[str]:
    """Start each planned run on `ref` (never a twin of one queued or running). Lines saying what happened."""
    sys.path.insert(0, str(HERE))
    import phone_gate as pg
    import qa_dispatch as qd
    out = []
    for item in plan:
        if item[0] == "ci":
            pg.api_post(f"/repos/{pg.REPO}/actions/workflows/{pg.CI_WORKFLOW}/dispatches", {"ref": ref})
            out.append(f"started the build check ({pg.CI_WORKFLOW}) on {ref}")
        elif item[0] == "journeys":
            busy = pg.running_runs(sha, "journeys")
            if busy:
                out.append(f"journeys run {busy[0]['id']} is already {busy[0].get('status')} on {sha[:12]}: not started again")
                continue
            pg.api_post(f"/repos/{pg.REPO}/actions/workflows/{pg.JOURNEY_WORKFLOW}/dispatches", {"ref": ref})
            out.append(f"started the cross-role journeys ({pg.JOURNEY_WORKFLOW}) on {ref}")
        else:
            _, only, profile = item
            own = ["--own-server"] if qd.needs_own_server(only) else []
            rc = qd.main(["--ref", ref, "--sha", sha, "--only", only, "--profile", profile, *own])
            out.append(f"phone run only={only or '(whole run)'} profile={profile}: "
                       + {0: "started", 3: "a twin is already queued or running (see above)"}.get(rc, "could not start"))
    return out


def fault_log_check(tf=None, since=None, rows=None) -> tuple[bool, list[str], list[str]]:
    """R-928. (ok, scan lines, report lines). ok is False while any red since the last tag is unsorted, or when the
    runs (or the fault-log tool itself) cannot be read. The report is information only."""
    try:
        if tf is None:
            sys.path.insert(0, str(HERE))
            import test_faults as tf
        since = since or tf.last_tag_time()
        rows = tf.log_rows("origin/main") if rows is None else rows
        ok, lines = tf.scan_lines(since, rows, tf.taken_rows())
        bad = [f"BAD ROW {r.get('id')}: {p}" for r in rows for p in tf.row_problems(r)]
        lines, iphone = split_iphone(lines)
        if iphone and not any(ln.startswith("UNSORTED:") for ln in lines):
            ok = True  # only iPhone runs are left: see the note at the top
        ok, lines = ok and not bad, lines + bad
    except Exception as e:  # noqa: BLE001 a broken fault-log check must stop a release, loudly
        return False, [f"the test-fault log could not be checked ({str(e)[:160]})"], []
    try:
        info = tf.report(rows, lock_dates=tf.lock_dates(rows))
    except Exception as e:  # noqa: BLE001 the report is information only
        info = [f"could not build the test-fault report ({str(e)[:120]})"]
    return ok, lines, [f"iPhone, does not stop Android: {ln}" for ln in iphone] + info


def main(argv: list[str]) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python without reconfigure prints as before
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("commit", nargs="?", default="HEAD")
    ap.add_argument("--dispatch", action="store_true", help="start the missing runs on --ref")
    ap.add_argument("--ref", help="the branch (or tag) whose head is the commit; needed with --dispatch")
    a = ap.parse_args(argv[1:])
    if a.dispatch and not a.ref:
        print("FAIL: --dispatch needs --ref BRANCH (the runs start on that branch's head, which must be the commit)")
        return 1
    sha = git("rev-parse", a.commit + "^{commit}")
    if not sha:
        print("FAIL: not a commit")
        return 1
    problems = checkout_problems(sha, git("rev-parse", "HEAD"), git("status", "--porcelain", "--", "docs/changes"))
    if problems:
        for p in problems:
            print(f"FAIL: {p}")
        return 1
    print(f"Release preflight for {sha[:12]}")
    results = {}
    subprocess.run(["git", "fetch", "-q", "origin", "main"], cwd=ROOT, capture_output=True)
    cc = subprocess.run([sys.executable, str(HERE / "card_check.py"), "--release", "--head", sha,
                         "--cards-ref", "origin/main"], cwd=ROOT,
                        capture_output=True, text=True, encoding="utf-8", errors="replace")
    results["card check (card_check.py --release)"] = cc.returncode == 0
    print(cc.stdout.strip())
    env = {**os.environ, "GITHUB_TOKEN": token(), "GITHUB_REPOSITORY": repo_of(git("remote", "get-url", "origin")),
           "GITHUB_SHA": sha, "GITHUB_REF_TYPE": "branch", "GITHUB_REF_NAME": "preflight",
           "GITHUB_EVENT_NAME": "push", "SKIP_PHONE_GATE": "false", "CI_WAIT_SECONDS": "0",
           "PHONE_WAIT_SECONDS": "0", "CI_DISPATCH_REF": ""}
    env.pop("GITHUB_STEP_SUMMARY", None)
    cert_env(env)
    report_file = stamp_path().with_name("phone-gate-report.json")
    env["PHONE_GATE_REPORT"] = str(report_file)
    if not env["GITHUB_TOKEN"]:
        print("FAIL: no GitHub token (GITHUB_TOKEN or git credential fill): the phone gate cannot read the runs")
        return 1
    ios = subprocess.Popen([sys.executable, str(HERE / "phone_gate.py"), "--ios"], cwd=ROOT,
                           env={**env, "PHONE_GATE_REPORT": ""}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           text=True, encoding="utf-8", errors="replace")
    pg = subprocess.run([sys.executable, str(HERE / "phone_gate.py")], cwd=ROOT, env=env, capture_output=True,
                        text=True, encoding="utf-8", errors="replace")
    results["phone gate (phone_gate.py)"] = pg.returncode == 0
    print(pg.stdout.strip())
    if pg.stderr.strip():
        print(pg.stderr.strip()[-2000:])
    try:
        report = json.loads(report_file.read_text(encoding="utf-8"))
    except Exception:  # quiet: no report = the gate stopped before it; its own lines above say why
        report = {}
    if not results["phone gate (phone_gate.py)"] and report:
        if a.dispatch:
            os.environ.update({k: env[k] for k in ("GITHUB_TOKEN", "GITHUB_REPOSITORY") if env.get(k)})
            cert_env(os.environ)
            for line in start(dispatch_plan(report), a.ref, sha):
                print(f"DISPATCH: {line}")
        for line in missing_lines(report):
            print(f"STILL MISSING: {line}")
    ios_out = ios.communicate()[0]
    for line in ios_lines(ios.returncode, ios_out):
        print(line)
    try:
        sys.path.insert(0, str(HERE))
        import red_flows
        for line in red_flows.preflight_warning(env["GITHUB_TOKEN"], env["GITHUB_REPOSITORY"]):
            print(f"WARNING: {line}")
    except Exception as e:  # noqa: BLE001 a warning only; never stops the preflight
        print(f"WARNING: could not read the red-flow list ({str(e)[:120]})")
    tf_ok, tf_lines, tf_info = fault_log_check()
    results["test-fault log (every red since the last tag sorted)"] = tf_ok
    for line in tf_lines:
        print(f"TEST FAULTS: {line}")
    for line in tf_info:
        print(f"TEST FAULTS (info): {line}")
    ok = all(results.values())
    for name, good in results.items():
        print(f"{'PASS' if good else 'FAIL'}: {name}")
    if ok:
        write_stamp(sha, known=report.get("not_working"))
        print(f"PASS: release preflight for {sha[:12]} (stamp good for 30 minutes)")
    else:
        print(f"FAIL: release preflight for {sha[:12]}: fix the above before tagging")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
