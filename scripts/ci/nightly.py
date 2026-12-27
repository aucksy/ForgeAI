#!/usr/bin/env python3
"""Nightly release tests (R-1044, owner 13 Dec 2026: "yes to nightly tests").

On 13 Dec 2026 nine faulty phone tests had piled up unseen and were only found on release day. Now the long release
tests run every night on main, so a test broken by an app change shows up the next morning:

  start   (.github/workflows/nightly.yml, 20:11 UTC = 01:41 IST): starts on main's head
            - the whole phone run, profile default (qa-device.yml, API 34),
            - the whole phone run, profile owner (qa-device.yml, API 34),
            - the cross-role journeys (qa-journeys.yml).
          Phone runs start only through qa_dispatch.py --nightly, so a nightly run NEVER cancels a running whole run
          (it skips that phone for the night) and never repeats a commit whose whole run already finished. The
          journeys follow the same two rules here. The iPhone whole run already runs daily by itself (ios.yml,
          03:17 UTC = 08:47 IST) and is not started here,
            - the iPhone tests that the whole iPhone run leaves out (IOS_NIGHT, R-1099 D7), one run per line.
          A phone waits while a newer version that holds main is in its own whole round on that phone
          (newer_in_test), but never two nights in a row (had_a_night). The journeys and the iPhone sets never wait.
          A start by the clock that GitHub sends after 06:00 IST starts nothing (too_late, 27 Dec 2026: the 03:47
          start came at 07:01 and ran by day). A start by hand always runs.
  report  (a step of .github/workflows/red-flows.yml, 02:30 UTC = 08:00 IST): one table in that run's summary with
          the newest whole run on main of each of the four, its result, commit and start time (IST). The step (and so
          the 08:00 run) turns RED when any of them is red, so a red night is visible in the Actions list. It also
          turns red when a phone had no finished night on main for 2 days.
          Under the table: what is not working on main, in plain words (R-1099 D13, not_working.py), ready before
          the owner asks for a release.

A nightly run is a normal whole run on main: a green one counts for the release gate exactly like a whole run
started by hand on that commit (phone_gate.py reads the run name, not who started it). A red one guards main like
any other (test_faults.py GUARD_FILES), so before the next release it needs its row in docs/qa/test-faults.jsonl
(`python3 scripts/ci/test_faults.py scan` prints it ready to fill).

Run: GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/name python3 scripts/ci/nightly.py start|report [--ref main]
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_nightly.py'
"""
from __future__ import annotations

import argparse
import datetime as dt
import os
import sys
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

RED = ("failure", "timed_out", "startup_failure")
IOS_WORKFLOW = "ios.yml"
IOS_WHOLE_TITLE = "iPhone build (simulator)"
# R-1099 D7: must-pass iPhone names that ios.yml runs only as trials (its trial_only set), so no whole iPhone run has
# them. One `only` value per run; r950 and r1014 run alone. ios-update has its own job in the last one.
IOS_NIGHT = ("ios-r950", "ios-r1014", "ios-r998,ios-r917,ios-r1023,ios-r951,ios-r942,ios-r1345,ios-update")
# lane -> (plain name, workflow file)
LANES = (
    ("default", "Phone tests, default phone (Android 14)", "qa-device.yml"),
    ("owner", "Phone tests, owner's phone (Android 14)", "qa-device.yml"),
    ("journeys", "Cross-role journeys", "qa-journeys.yml"),
    ("iphone", "iPhone whole run (daily 08:47 IST)", IOS_WORKFLOW),
)
# qa_dispatch.py exit codes that are a normal night: started, twin running, would cancel, already ran.
DISPATCH_OK = {0: "started", 3: "already running on this commit", 5: "skipped: a whole run is still running",
               6: "skipped: this commit was already tested"}


# ---------------------------------------------------------------- pure

def lane_of(run):
    """PURE. Which nightly lane a run belongs to, or None (partial runs, trials and other workflows)."""
    import qa_dispatch as qd
    path = (run.get("path") or "").rsplit("/", 1)[-1]
    title = run.get("display_title") or ""
    if path == "qa-device.yml":
        key = qd.run_key(title)
        if key is None or key[0] or key[2] != "34" or key[3]:
            return None
        return key[1]
    if path == "qa-journeys.yml":
        return "journeys" if title.startswith("Cross-role journeys") else None
    if path == IOS_WORKFLOW:
        return "iphone" if title == IOS_WHOLE_TITLE else None
    return None


def newest(runs, lane):
    """PURE. The newest run of `lane` (by created_at), or None."""
    mine = [r for r in runs if lane_of(r) == lane]
    return max(mine, key=lambda r: r.get("created_at") or "") if mine else None


def journeys_decision(runs, sha):
    """PURE. (start?, why) for the journeys on `sha`, from qa-journeys.yml runs on the branch."""
    import qa_dispatch as qd
    for r in runs:
        if lane_of(r) == "journeys" and r.get("status") in qd.RUNNING:
            return False, f"skipped: run {r['id']} is still running"
    for r in runs:
        if (lane_of(r) == "journeys" and r.get("head_sha") == sha and r.get("status") == "completed"
                and r.get("conclusion") not in ("cancelled", "skipped")):
            return False, f"skipped: this commit was already tested (run {r['id']}, {r.get('conclusion')})"
    return True, "started"


def newer_in_test(runs, sha, contains, lane):
    """PURE. The running whole round on this phone of a newer version that holds `sha` (a landing, or the full round of
    a release), or None. That round tests all of main's code and more, so this phone's night waits: on 26 Dec 2026 the
    night started on the old main and took 14 machines from the release (owner's words of 08:41 that day: a rule may
    change for speed when the quality stays the same). contains(a, b) = a is b or an ancestor of b."""
    import qa_dispatch as qd
    for r in runs:
        if (lane_of(r) == lane and r.get("status") in qd.RUNNING and r.get("head_sha") != sha
                and contains(sha, r.get("head_sha"))):
            return r
    return None


def last_night(runs, lane):
    """PURE. The start (UTC) of the newest finished whole run of this phone, or None. A stopped run is no night."""
    done = [r["created_at"] for r in runs if lane_of(r) == lane and r.get("status") == "completed"
            and r.get("conclusion") not in ("cancelled", "skipped") and r.get("created_at")]
    return dt.datetime.strptime(max(done), "%Y-%m-%dT%H:%M:%SZ") if done else None


def had_a_night(runs, lane, now, hours):
    """PURE. True when this phone's newest finished whole run on the branch is not older than `hours`."""
    last = last_night(runs, lane)
    return last is not None and now - last <= dt.timedelta(hours=hours)


DAY_STARTS = 6  # IST hour: from here gyms are open, and the phone tests share the small live server with them


def too_late(event, now):
    """PURE. A start by the clock (event "schedule") that GitHub sends from 06:00 IST on is too late. now = UTC."""
    return event == "schedule" and (now + dt.timedelta(hours=5, minutes=30)).hour >= DAY_STARTS


def night_title(only):
    """PURE. The run name ios.yml gives a night set (its run-name line)."""
    return f"iPhone trial only={only}"


def ios_night_decision(runs, sha, only):
    """PURE. (start?, why) for one iPhone night set on `sha`, from ios.yml runs: the journeys' two rules."""
    import qa_dispatch as qd
    mine = [r for r in runs if (r.get("display_title") or "") == night_title(only)]
    for r in mine:
        if r.get("status") in qd.RUNNING:
            return False, f"skipped: run {r['id']} is still running"
    for r in mine:
        if (r.get("head_sha") == sha and r.get("status") == "completed"
                and r.get("conclusion") not in ("cancelled", "skipped")):
            return False, f"skipped: this commit was already tested (run {r['id']}, {r.get('conclusion')})"
    return True, "started"


def ist(stamp):
    """PURE. '2026-12-13T20:11:04Z' -> '14 Dec 01:41 IST'."""
    try:
        t = dt.datetime.strptime(stamp, "%Y-%m-%dT%H:%M:%SZ") + dt.timedelta(hours=5, minutes=30)
    except (TypeError, ValueError):
        return "?"
    return f"{t.day} {t.strftime('%b %H:%M')} IST"


def report_rows(runs, head, now=None):
    """PURE. (markdown lines, any_red) for the newest run of each lane. `head` = the branch's head commit now. With
    `now` (UTC) a phone without a finished night for 2 days is red too."""
    lines = ["| Test | Result | Commit | Started | Run |", "|---|---|---|---|---|"]
    red = False
    rows = [(name, newest(runs, lane)) for lane, name, _ in LANES]
    for only in IOS_NIGHT:
        mine = [r for r in runs if (r.get("display_title") or "") == night_title(only)]
        rows.append((f"iPhone night set: {only.replace(',', ', ')}",
                     max(mine, key=lambda r: r.get("created_at") or "") if mine else None))
    for name, r in rows:
        if not r:
            lines.append(f"| {name} | no run found | | | |")
            continue
        if r.get("status") != "completed":
            res = "still running"
        elif r.get("conclusion") in RED:
            res, red = "**RED**", True
        else:
            res = r.get("conclusion") or "?"
        sha = (r.get("head_sha") or "")[:9]
        note = "" if r.get("head_sha") == head else " (main has moved on since)"
        lines.append(f"| {name} | {res} | {sha}{note} | {ist(r.get('created_at'))} | [{r['id']}]({r.get('html_url')}) |")
    if red:
        lines += ["", "A red run on main needs its row in docs/qa/test-faults.jsonl before the next release "
                      "(`python3 scripts/ci/test_faults.py scan` prints it ready to fill; the iPhone run is not in "
                      "that log). Fix the test or the app on main; the next night tests it again."]
    for lane, name, _ in LANES[:2]:
        if now and not had_a_night(runs, lane, now, 48):
            last = last_night(runs, lane)
            when = f"the last one: {ist(last.strftime('%Y-%m-%dT%H:%M:%SZ'))}" if last else "none found"
            lines += ["", f"**{name}: no finished night for 2 days ({when}).** Look at why the night did not start "
                          "or was stopped (runs of 'Nightly release tests')."]
            red = True
    return lines, red


# ---------------------------------------------------------------- GitHub

def _setup():
    import phone_gate as pg
    import release_preflight as rp
    rp.cert_env(os.environ)
    pg.TOKEN = pg.TOKEN or rp.token()
    pg.REPO = pg.REPO or rp.repo_of(rp.git("remote", "get-url", "origin"))
    if not pg.TOKEN or not pg.REPO:
        raise SystemExit("ERROR: no GitHub token or repository")
    return pg


def _summary(lines):
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")


def start(ref, now=None, event=None):
    import qa_dispatch as qd
    now = now or dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    if too_late(event, now):
        out = ["## Nightly release tests: nothing started (R-1044)", "",
               f"This start came at {ist(now.strftime('%Y-%m-%dT%H:%M:%SZ'))}. From 06:00 IST the night tests wait for the "
               "next night. To run them now, start this workflow by hand."]
        print("\n".join(out))
        _summary(out)
        return 0
    pg = _setup()
    head = pg.api(f"/repos/{pg.REPO}/commits/{urllib.parse.quote(ref, safe='')}")["sha"]
    out = [f"## Nightly release tests started on {ref} ({head[:9]}) (R-1044)", ""]
    newer = {}
    try:
        phones = f"/repos/{pg.REPO}/actions/workflows/qa-device.yml/runs?"
        got = pg.api(phones + "per_page=100").get("workflow_runs", [])
        nights = pg.api(phones + f"branch={urllib.parse.quote(ref, safe='')}&per_page=60").get("workflow_runs", [])
        for profile in ("default", "owner"):
            if had_a_night(nights, profile, now, 30):  # last night's run, so this is the first night it waits
                newer[profile] = newer_in_test(got, head, pg.is_ancestor, profile)
    except Exception as e:  # noqa: BLE001 not readable = the night runs, as before
        print(f"could not look for a newer version in test ({e}); the night runs")
        newer = {}
    bad = False
    for profile in ("default", "owner"):
        r = newer.get(profile)
        if r:
            out.append(f"- Whole phone run, profile {profile}: skipped: {r.get('head_branch')} ({r['head_sha'][:9]}) holds "
                       f"this commit and is in its whole round now (run {r['id']}). The next night does not wait.")
            continue
        try:
            rc = qd.main(["--ref", ref, "--profile", profile, "--nightly"])
        except Exception as e:  # noqa: BLE001 one phone's error must not stop the other runs
            print(f"ERROR starting profile {profile}: {e}")
            rc = 1
        what = DISPATCH_OK.get(rc, f"ERROR (exit {rc})")
        bad |= rc not in DISPATCH_OK
        out.append(f"- Whole phone run, profile {profile}: {what}")
    runs = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.JOURNEY_WORKFLOW}/runs?branch="
                  f"{urllib.parse.quote(ref, safe='')}&per_page=30").get("workflow_runs", [])
    going = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.JOURNEY_WORKFLOW}/runs?per_page=30").get("workflow_runs", [])
    # R-1067: a journeys run going on any branch (a land branch's) counts too: two at once collide on the live server.
    runs = runs + [r for r in going if r.get("status") != "completed" and r not in runs]
    go, why = journeys_decision(runs, head)
    if go:
        pg.api_post(f"/repos/{pg.REPO}/actions/workflows/{pg.JOURNEY_WORKFLOW}/dispatches", {"ref": ref})
    out.append(f"- Cross-role journeys: {why}")
    ios = pg.api(f"/repos/{pg.REPO}/actions/workflows/{IOS_WORKFLOW}/runs?branch="
                 f"{urllib.parse.quote(ref, safe='')}&per_page=60").get("workflow_runs", [])
    for only in IOS_NIGHT:
        go, why = ios_night_decision(ios, head, only)
        if go:
            try:
                pg.api_post(f"/repos/{pg.REPO}/actions/workflows/{IOS_WORKFLOW}/dispatches",
                            {"ref": ref, "inputs": {"only": only}})
            except Exception as e:  # noqa: BLE001 one set's error must not stop the other sets
                why, bad = f"ERROR ({e})", True
        out.append(f"- iPhone night set {only}: {why}")
    out += ["", "Results: the 08:00 IST run of 'Red phone flows (daily)' lists them and turns red if any is red."]
    print("\n".join(out))
    _summary(out)
    return 1 if bad else 0


def not_working_lines(sha, pg):
    """R-1099 D13. The owner's list for `sha`, as markdown lines; a list that could not be made says so."""
    import not_working
    try:
        got = not_working.list_now(sha, pg)
        body = [got["text"], "", got["read"]]
    except Exception as e:  # noqa: BLE001 said in the summary; the table above still stands
        body = [f"The list could not be made: {e}"]
    return ["", "## What is not working on main (R-1099)", "", *body]


def report(ref):
    pg = _setup()
    head = pg.api(f"/repos/{pg.REPO}/commits/{urllib.parse.quote(ref, safe='')}")["sha"]
    b = urllib.parse.quote(ref, safe="")
    runs = []
    for wf in sorted({w for _, _, w in LANES}):
        runs += pg.api(f"/repos/{pg.REPO}/actions/workflows/{wf}/runs?branch={b}&per_page=60").get("workflow_runs", [])
    lines, red = report_rows(runs, head, dt.datetime.now(dt.timezone.utc).replace(tzinfo=None))
    out = [f"## Last night's release tests on {ref} (R-1044)", ""] + lines + not_working_lines(head, pg)
    print("\n".join(out))
    _summary(out)
    return 1 if red else 0


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["start", "report"])
    ap.add_argument("--ref", default="main")
    a = ap.parse_args(argv)
    return start(a.ref, event=os.environ.get("GITHUB_EVENT_NAME")) if a.cmd == "start" else report(a.ref)


if __name__ == "__main__":
    sys.exit(main())
