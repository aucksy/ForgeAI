#!/usr/bin/env python3
"""The test-fault log (R-928, owner 6 Dec 2026: "I want these wrong test cases issues tracked and analysed if we see
these again so we can keep tightning the framework which you have created to prevent it").

Every red run that guards main (CI on main, whole phone runs, cross-role journeys, release runs) is sorted by cause
into docs/qa/test-faults.jsonl, one row per INCIDENT (reds with the same failed jobs/steps in a row are one incident).
The report then shows which causes repeat (TIGHTEN), which came back after their lock was built (LOCK LEAKED), and
which locks are still owed. release_preflight.py refuses a release while any incident since the log start (or the
last v* tag, whichever is later) is unsorted, so the log cannot fall behind.

  python3 scripts/ci/test_faults.py scan [--since 2026-12-06T00:00:00+05:30]   unsorted incidents, with ready rows
  python3 scripts/ci/test_faults.py report [--days 30]                         counts, TIGHTEN, LOCK LEAKED, OWED
  python3 scripts/ci/test_faults.py check                                      every row valid (also a CI self-test)

A row: {"id": "TF-001", "date": "2026-12-06", "workflow": "ci.yml", "signature": "<failed job: step; ...>",
        "runs": [47619356038], "verdict": one of VERDICTS, "cause": one of CAUSES, "what": "<one plain line>",
        "fix": "<commit>", "lock": "<commit that makes the cause fail fast next time>" or "owed:<card>"}
An APP_BUG row (from 24 Dec 2026, R-1099 faster-release-check) also has "serious": true or false (true = a member
loses data, money, access or privacy: it blocks a release wherever the test is), "member_sees", "phone" and "reach"
(the owner's list before a tag, not_working.py). A real bug that is not fixed yet: "fix": "open:R-<card>" or
"open:F<tracker row>"; one that no test shows: "workflow": "none" and "runs": [].
A new kind of fault gets a new CAUSES entry here (with what its lock is), never a free-text cause.
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_test_faults.py'
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
REAL_APP_ERRORS = os.path.join(HERE, "fixtures", "real_app_errors.txt")
LOG_PATH = "docs/qa/test-faults.jsonl"
LOG_START = "2026-12-05T18:30:00Z"  # 6 Dec 2026 00:00 IST

VERDICTS = ("APP_BUG", "WRONG_TEST", "CHECKER", "CLOUD", "PROCESS", "UNKNOWN")

# cause key -> what it is and the lock that should stop it. Add new kinds here.
CAUSES = {
    "app-bug": "a real app bug the test caught (good: the test did its job)",
    "new-test-not-run-alone": "a new or changed test joined a guarding run before it ever passed on its own",
    "part-leans-on-earlier-part": "a phone-test part marked as able to run alone checks data an earlier part makes",
    "test-missing-native-stub": "a unit test imports a native phone part that has no stand-in in the test lane",
    "test-typecheck": "a test file fails the typecheck (wrong types, imports of code not written yet)",
    "test-expects-old-words": "a test still checks words or a value the app changed on purpose",
    "checker-reads-system-ui": "a screen check measured Android's own bars (clock, icons), not the app",
    "checker-wrong-rule": "a screen or lint checker's own rule was wrong for a correct screen",
    "doc-list-missing-row": "a generated list the CI compares (data flows, permissions, help) missed a row",
    "card-paperwork": "a change card's own fields or evidence failed the card check",
    "lint-not-run-before-push": "a quick CI lint (tap names, phone-test files parse, silent catches) failed on main that "
                                "runs in seconds on the laptop; lock: a pre-push hook runs the quick lints first",
    "outside-service-blip": "a real outside service in test mode (Razorpay, Supabase, WhatsApp) answered wrongly once and "
                            "passed on the next run with no change; lock: retry that one call once and print both answers",
    "flow-timing": "a phone flow tapped or read before the screen settled",
    "flow-scroll": "a phone flow looked for something off screen without scrolling to it",
    "fixture-fixed-date": "a phone-test fixture with a fixed date aged into a day-based app rule (the 6-week break, the "
                          "Previous date); lock: date the fixture from the phone's day (qa/tools/shift_hevy_dates.py)",
    "time-limit-too-short-for-the-plan": "a plan gave one machine more tests than its time limit allows; lock: the plan "
                                         "counts the tests and shares them over more machines (tryout_plan.ios_mac_parts)",
    "real-day-in-a-test": "a test that runs on the real day holds only on some days of the week or hours of the day; lock: "
                          "e2e_lint.py refuses a day picked by its place in a list; a test on a fixed day uses fixClock",
    "browser-clock-lost-a-jump": "the browser tool put the page's clock back after a jump, so a line that needs 20 seconds "
                                 "never came; lock: moveClock in apps/dashboard/e2e/support.mjs reads the time after each jump",
    "whole-run-cancelled": "a new whole run cancelled a running one that only needed a partial re-run",
    "test-reads-live-data": "a unit test read a live data file of the repo (docs/qa/fix-me.json) that a later commit "
                            "filled with real data; lock: the test module reads an empty copy instead (setUpModule)",
    "test-flags-designed-app-line": "a phone-test scan rule failed a line the app writes by design (the server "
                                    "fallback); lock: the exact allow line and its test",
    "runs-share-live-data": "two runs at the same time used the same made-up number or person on the live server; lock: each "
                            "phone setting takes its own part of the list (deploy/panel/robotPhones.test.mjs)",
    "test-guesses-the-app": "a new phone test was written on a guess about the app (how many rows, which process runs), not "
                            "read in the app's code; lock: the flow makes its own start state and checks it (row 4 is there, "
                            "row 5 is not) before the first step that needs it",
    "stand-in-gives-no-true-answer": "the pretend server of the browser tests answered a call in a way the real server never "
                                     "does (an empty answer where a number belongs), and new app code rightly noticed; lock: a "
                                     "unit test reads the pretend answer with the app's own reader (pretendServerCounts.test.ts)",
    "inherited-red": "red only because main was already red from an earlier incident (same failure)",
    "wrong-run-input": "a run was started by hand with a wrong input (a trial or part name that does not exist); lock: the "
                       "name check at the start of the workflow stops it before the build",
    "old-release-lacks-new-file": "a test that builds an older release calls a script or file that the older tag does not "
                                  "have; lock: the step takes it from the commit of the run",
    "cloud-machine": "the cloud emulator, simulator or runner failed (no app or test fault)",
    "unknown": "not found yet: look again before the next release",
}

# R-1044: the nightly whole runs (nightly.yml) are qa-device.yml / qa-journeys.yml runs on main, so a red night is
# an incident here like any other (scan prints its row ready to fill).
GUARD_FILES = ("ci.yml", "qa-device.yml", "qa-journeys.yml", "ios-release.yml", "release-apk.yml", "ios.yml")
RED = ("failure", "timed_out", "startup_failure")
SHA_RE = re.compile(r"^[0-9a-f]{7,40}$")
OPEN_RE = re.compile(r"^open:(R-\d+|F\d+)$")  # a real app bug that is not fixed yet, by its card or tracker row
BUG_FIELDS_START = "2026-12-24"  # APP_BUG rows from this day owe "serious" and BUG_WORDS (D4, D13)
BUG_WORDS = ("member_sees", "phone", "reach")


# ---------------------------------------------------------------- pure

def wf_file(r):
    return (r.get("path") or "").rsplit("/", 1)[-1]


def guards(r):
    """PURE. A run that guards main: a guarding workflow, on main or a v* tag; whole phone runs only (iPhone too, 22 Dec 2026). A try-out round
    (R-1099 12a A1.9: its name starts "Try-out") is counted apart, never a guard."""
    if (r.get("display_title") or "").startswith("Try-out"):
        return False
    if wf_file(r) not in GUARD_FILES:
        return False
    b = r.get("head_branch") or ""
    if b != "main" and not re.match(r"^v\d", b):
        return False
    if wf_file(r) == "qa-device.yml" and "(partial " in (r.get("display_title") or ""):
        return False
    if wf_file(r) == "ios.yml" and (r.get("display_title") or "").startswith("iPhone trial"):
        return False
    return True


def incidents(runs):
    """PURE. Runs (oldest first after sorting) -> incidents: reds with the same workflow and signature in a row.
    A cancelled run between does not split them; a green run of that workflow does."""
    out = []
    open_by_wf = {}
    for r in sorted(runs, key=lambda x: x.get("created_at") or ""):
        w, c = wf_file(r), r.get("conclusion")
        if c == "success":
            open_by_wf.pop(w, None)
            continue
        if c not in RED:
            continue
        sig = "; ".join(r.get("sig") or []) or "(no failed step found)"
        cur = open_by_wf.get(w)
        if cur and cur["signature"] == sig:
            cur["runs"].append(r["id"])
            continue
        cur = {"workflow": w, "signature": sig, "runs": [r["id"]], "date": (r.get("created_at") or "")[:10],
               "title": r.get("display_title") or "", "sha": (r.get("head_sha") or "")[:9]}
        out.append(cur)
        open_by_wf[w] = cur
    return out


def unsorted(incs, rows):
    known = {x for r in rows for x in r.get("runs", [])}
    return [i for i in incs if not all(x in known for x in i["runs"])]


def is_open(r):
    """PURE. A real app bug with no fix yet. Is it in a version: card_ready.bug_in (its fix commit is not in it)."""
    return r.get("verdict") == "APP_BUG" and bool(OPEN_RE.match(str(r.get("fix", ""))))


def missing_words(r):
    """PURE. The fields the owner's list needs and this row lacks."""
    return [k for k in BUG_WORDS if not str(r.get(k) or "").strip()]


def row_problems(r):
    """PURE. Why a log row is not acceptable (empty = fine)."""
    p = []
    if not re.match(r"^TF-\d{3,}$", str(r.get("id", ""))):
        p.append("id must be TF-nnn")
    if r.get("verdict") not in VERDICTS:
        p.append(f"verdict must be one of {', '.join(VERDICTS)}")
    if r.get("cause") not in CAUSES:
        p.append("cause must be a key of CAUSES in scripts/ci/test_faults.py (add a new kind there, with its lock)")
    no_test = r.get("workflow") == "none" and r.get("verdict") == "APP_BUG" and r.get("runs") == []
    if not no_test and (not r.get("runs") or not all(isinstance(x, int) for x in r["runs"])):
        p.append("runs must list the red run ids")
    if not str(r.get("what", "")).strip():
        p.append("what: one plain line")
    if r.get("verdict") != "CLOUD" and r.get("cause") not in ("inherited-red", "unknown"):
        if not SHA_RE.match(str(r.get("fix", ""))) and not is_open(r):
            p.append("fix must be the commit that fixed it, or on an APP_BUG row 'open:R-<card>' or 'open:F<row>'")
        lock = str(r.get("lock", ""))
        if not (SHA_RE.match(lock) or re.match(r"^owed:R-\d+$", lock) or lock == "n/a: app bug"):
            p.append("lock must be a commit, 'owed:R-<card>', or 'n/a: app bug' for an app bug")
        if lock == "n/a: app bug" and r.get("verdict") != "APP_BUG":
            p.append("'n/a: app bug' is a lock only on an APP_BUG row (R-993): build the lock or write owed:R-<card>")
    new_bug = r.get("verdict") == "APP_BUG" and str(r.get("date", "")) >= BUG_FIELDS_START
    if (new_bug or "serious" in r) and not isinstance(r.get("serious"), bool):
        p.append("serious must be true (a member loses data, money, access or privacy) or false")
    if new_bug or is_open(r):
        p += [f"{k}: one plain line for the owner's list" for k in missing_words(r)]
    if "run_minutes" in r and not isinstance(r["run_minutes"], (int, float)):
        p.append("run_minutes must be a number (filled by: test_faults.py minutes)")
    if "line" in r:
        p.extend(line_problems(r["line"]))
    return p


# landing-train C.6: a row's "line" relabels a matching CAUGHT ERROR scan row as WRONG TEST (qa_label.known_faulty),
# so a pattern that is broken, too broad or matches a real app error is refused here and skipped there.
_REAL_LINES = None
_BROAD_TOKENS = (".*?", ".+?", ".*", ".+", "\\S+", "\\S*", "\\w+", "[^)]*")
_PATTERN_CHARS = "\\()[]{}|^$.?*+"


def _real_lines():
    """The non-empty lines of REAL_APP_ERRORS (read once), or None when the file is missing."""
    global _REAL_LINES
    if _REAL_LINES is None:
        try:
            with open(REAL_APP_ERRORS, encoding="utf-8") as f:
                _REAL_LINES = [l for l in f.read().splitlines() if l.strip()]
        except OSError:
            return None
    return _REAL_LINES


def line_problems(line, real=None):
    """PURE but for the cached fixture read. Why a fault row's "line" pattern is refused (empty = fine)."""
    try:
        re.compile(line)
    except re.error:
        return ["line must be a valid Python pattern"]
    p = []
    if not line.startswith("CAUGHT ERROR"):
        p.append("line must start with CAUGHT ERROR: only caught-error rows can be relabelled")
    plain = line
    for t in _BROAD_TOKENS:
        plain = plain.replace(t, "")
    plain = "".join(c for c in plain if c not in _PATTERN_CHARS)
    if len(plain) < 20:
        p.append("line is too broad: at least 20 plain characters")
    if real is None:
        real = _real_lines()
        if real is None:
            p.append("fixtures/real_app_errors.txt is missing")
            return p
    hit = next((x for x in real if re.search(line, x)), None)
    if hit is not None:
        p.append("line also matches a real app error: " + hit)
    return p


# ---------------------------------------------------------------- R-993: owed locks expire, weekly repeats
# Owner, 11 Dec 2026 ("go with all 5 of your picks"): a lock may stay owed 7 days at most; then the landing robot
# (land.py) holds the land branches that touch its area (lock_area, wait-guard) until it is built. Rows logged before
# 11 Dec start their 7 days on 11 Dec.
FAIR_START = "2026-12-11"
OWED_DAYS = 7
NOT_REPEATS = ("app-bug", "inherited-red", "cloud-machine", "unknown")
# A lock commit must change a check: a CI script, a workflow, a git hook or a test (never only the log or a note).
CHECK_PATH = re.compile(r"^(scripts/|\.github/|tools/.*test|apps/mobile/qa/)|(\.test|\.spec)\.[cm]?[jt]sx?$|"
                        r"(^|/)test_[^/]+\.py$|(^|/)(test|e2e|e2e-live)/|Test\.kt$")


def is_check_path(path):
    return bool(CHECK_PATH.search(path)) and not path.endswith((".md", ".jsonl"))


def owed_due(r):
    """PURE. The last day an owed lock may stay owed (India dates)."""
    start = max(str(r.get("date", "")), FAIR_START)
    return (dt.date.fromisoformat(start) + dt.timedelta(days=OWED_DAYS)).isoformat()


def overdue(rows, today):
    """PURE. Rows whose lock is still owed after their due day."""
    return [r for r in rows if str(r.get("lock", "")).startswith("owed:") and owed_due(r) < today]


# wait-guard (R-1073, F406 decision 39, 17 Dec 2026): an overdue lock holds only the land branches whose own files
# touch its area: the files its kind of fault comes back through. A phone test fault comes back when app code or a
# phone test changes (TF-084: a sheet got shorter; TF-071: a What's new entry pushed a link out), so its area is the
# folders the robot runs phone tests for (land.PHONE_DIRS) plus the journeys' own tests. A unit test fault comes back
# through app or server code or a JS test file (robot tests in scripts/ are checks: a fixed date in a panel test cannot
# come back through them); a card fault through cards; a checker fault through checks. A branch that changes
# none of those (scripts, workflows, docs, plans) cannot bring that fault back, and holding it only stopped the work
# that builds the locks (on 19 Dec 2026 every waiting land branch would have stopped for TF-070 and TF-071). A cause
# with no area here holds every branch, as before (the safe default).
PHONE_AREA = re.compile(r"^(apps/mobile/src/|apps/dashboard/src/|apps/dashboard/e2e-live/|apps/mobile/qa/|\.maestro/)")
TESTS_AREA = re.compile(r"^(apps/|deploy/|packages/|supabase/)|(\.test|\.spec)\.[cm]?[jt]sx?$")
PHONE_WORKFLOWS = ("qa-device.yml", "qa-journeys.yml", "ios.yml", "ios-release.yml")
TEST_CAUSES = ("flow-scroll", "flow-timing", "part-leans-on-earlier-part", "new-test-not-run-alone",
               "fixture-fixed-date", "test-expects-old-words", "test-missing-native-stub", "test-typecheck",
               "outside-service-blip", "test-flags-designed-app-line")
CHECK_CAUSES = ("checker-reads-system-ui", "checker-wrong-rule", "whole-run-cancelled")
AREA_NAMES = {"phone": "app code or phone tests (apps/mobile/src/, apps/dashboard/src/, apps/dashboard/e2e-live/, "
                       "apps/mobile/qa/, .maestro/)",
              "tests": "app or server code or a JS test file (apps/, deploy/, packages/, supabase/, *.test.*, "
                       "*.spec.*)",
              "cards": "change cards (docs/changes/)",
              "checks": "checks (scripts/, .github/, apps/mobile/qa/, test files)",
              "all": "any file"}


def lock_area(r):
    """PURE. The area of this row's lock: a phone workflow's test fault "phone"; another test fault "tests"; card
    paperwork "cards"; a checker fault "checks"; any other cause "all" (every branch)."""
    cause = r.get("cause")
    if cause in TEST_CAUSES:
        return "phone" if r.get("workflow") in PHONE_WORKFLOWS else "tests"
    if cause == "card-paperwork":
        return "cards"
    if cause in CHECK_CAUSES:
        return "checks"
    return "all"


def in_area(area, path):
    """PURE. Whether one changed file is in an area."""
    if area == "phone":
        return bool(PHONE_AREA.search(path))
    if area == "tests":
        return bool(TESTS_AREA.search(path))
    if area == "cards":
        return path.startswith("docs/changes/")
    if area == "checks":
        return is_check_path(path)
    return True


def holds(r, paths):
    """PURE. Whether this overdue row holds a land branch whose own changed files are `paths`."""
    area = lock_area(r)
    return area == "all" or any(in_area(area, p) for p in paths or [])


# F406 part 1 (flaky-fence-honest-results, owner's yes 16 Dec 2026): an unexplained red (verdict UNKNOWN) gets a verdict
# within 2 days, or the pre-push hook refuses pushes to main and land/ branches. Rows from before the rule never count.
UNKNOWN_RULE_START = "2026-12-17"
UNKNOWN_DAYS = 2


def overdue_unknowns(rows, today):
    """PURE. Ids of rows with verdict UNKNOWN dated UNKNOWN_RULE_START or later and UNKNOWN_DAYS or more days before
    `today` (a date or an ISO day, UTC)."""
    day = today if isinstance(today, dt.date) else dt.date.fromisoformat(str(today)[:10])
    last = (day - dt.timedelta(days=UNKNOWN_DAYS)).isoformat()
    return [r.get("id") for r in rows
            if r.get("verdict") == "UNKNOWN" and UNKNOWN_RULE_START <= str(r.get("date", "")) <= last]


def today_ist():
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=5, minutes=30)).date().isoformat()


def weekly(rows, today=None, lock_dates=None, days=7):
    """PURE. {"repeats": N, "hours": total or None, "items": [{id, cause, date, lock_of, hours}]}: rows of the last
    `days` days whose cause came back after an earlier row's lock was built (its commit date is before the row)."""
    lock_dates = lock_dates or {}
    today = today or today_ist()
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=days - 1)).isoformat()
    items = []
    for r in sorted(rows, key=lambda x: (x.get("date", ""), x.get("id", ""))):
        if not (since <= r.get("date", "") <= today) or r.get("cause") in NOT_REPEATS:
            continue
        earlier = next((e for e in rows if e is not r and e.get("cause") == r.get("cause")
                        and lock_dates.get(str(e.get("lock", ""))) and lock_dates[str(e["lock"])] < r.get("date", "")),
                       None)
        if earlier is None:
            continue
        m = r.get("run_minutes")
        items.append({"id": r["id"], "cause": r["cause"], "date": r["date"], "lock_of": earlier["id"],
                      "lock": earlier["lock"], "what": r.get("what", ""), "plain": CAUSES.get(r["cause"], ""),
                      "hours": round(m / 60, 1) if isinstance(m, (int, float)) else None})
    hours = None if any(i["hours"] is None for i in items) else round(sum(i["hours"] for i in items), 1)
    return {"repeats": len(items), "hours": hours, "items": items, "since": since, "today": today}


def report(rows, today=None, days=30, lock_dates=None):
    """PURE. Lines: counts by verdict, TIGHTEN (a cause 2+ times), LOCK LEAKED (a cause again after its lock's
    date), OWED locks."""
    lock_dates = lock_dates or {}
    today = today or dt.date.today().isoformat()
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=days)).isoformat()
    rs = [r for r in rows if r.get("date", "") >= since]
    lines = [f"Test-fault log, last {days} days: {len(rs)} incidents, {sum(len(r['runs']) for r in rs)} red runs"]
    counts = {}
    for r in rs:
        counts[r["verdict"]] = counts.get(r["verdict"], 0) + 1
    lines.append("By verdict: " + ", ".join(f"{v} {counts[v]}" for v in VERDICTS if v in counts))
    by_cause = {}
    for r in rs:
        by_cause.setdefault(r["cause"], []).append(r)
    for cause, items in sorted(by_cause.items(), key=lambda kv: -len(kv[1])):
        if cause in ("app-bug", "inherited-red"):
            continue
        if len(items) >= 2:
            lines.append(f"TIGHTEN: {cause} x{len(items)} ({', '.join(i['id'] for i in items)}): {CAUSES.get(cause, '')}")
    for r in sorted(rows, key=lambda x: x.get("date", "")):
        for earlier in rows:
            if earlier is r or earlier.get("cause") != r.get("cause") or r["cause"] in ("app-bug", "inherited-red",
                                                                                        "cloud-machine", "unknown"):
                continue
            d = lock_dates.get(str(earlier.get("lock", "")))
            if d and d < r.get("date", ""):
                lines.append(f"LOCK LEAKED: {r['id']} ({r['cause']}) came back after {earlier['id']}'s lock "
                             f"{earlier['lock']} ({d}): tighten that lock")
    for r in rs:
        if str(r.get("lock", "")).startswith("owed:"):
            lines.append(f"OWED: {r['id']} ({r['cause']}) lock owed by {r['lock'][5:]}, due {owed_due(r)}"
                         + (f" OVERDUE: the landing robot warns land branches that change "
                            f"{AREA_NAMES[lock_area(r)]}" if owed_due(r) < today else ""))
    return lines


def load(text):
    return [json.loads(l) for l in (text or "").splitlines() if l.strip()]


# ---------------------------------------------------------------- GitHub

def _api(path):
    import phone_gate as pg
    return pg.api(path)


def _setup():
    sys.path.insert(0, HERE)
    import phone_gate as pg
    import release_preflight as rp
    rp.cert_env(os.environ)
    pg.TOKEN = pg.TOKEN or rp.token()
    pg.REPO = pg.REPO or rp.repo_of(rp.git("remote", "get-url", "origin"))
    if not pg.TOKEN or not pg.REPO:
        raise RuntimeError("no GitHub token or repository")
    return pg


def fetch_runs(since):
    """Completed runs of the guarding workflows created at or after `since`, each red one with its signature."""
    pg = _setup()
    out = []
    for f in GUARD_FILES:
        page = 1
        while page <= 10:
            d = pg.api(f"/repos/{pg.REPO}/actions/workflows/{f}/runs?status=completed&per_page=100&page={page}"
                       f"&created=%3E%3D{since}")
            rs = d.get("workflow_runs", [])
            out += [r for r in rs if guards(r)]
            if len(rs) < 100:
                break
            page += 1
    for r in out:
        if r.get("conclusion") in RED:
            jobs = pg.api(f"/repos/{pg.REPO}/actions/runs/{r['id']}/jobs?filter=latest&per_page=100").get("jobs", [])
            sig = []
            for j in jobs:
                if j.get("conclusion") in RED:
                    steps = [s.get("name", "") for s in j.get("steps") or [] if s.get("conclusion") in RED]
                    sig.append(f"{j.get('name', '')}: {', '.join(steps) or '-'}")
            r["sig"] = sorted(sig)
    return out


def log_rows(ref="origin/main"):
    """The log as committed on `ref` (the preflight reads main, so sorting never needs a new release commit)."""
    p = subprocess.run(["git", "show", f"{ref}:{LOG_PATH}"], cwd=ROOT, capture_output=True, text=True,
                       encoding="utf-8")
    if p.returncode != 0:
        return []
    return load(p.stdout)


def lock_dates(rows):
    out = {}
    for r in rows:
        lock = str(r.get("lock", ""))
        if SHA_RE.match(lock):
            p = subprocess.run(["git", "show", "-s", "--format=%cs", lock], cwd=ROOT, capture_output=True, text=True)
            if p.returncode == 0 and p.stdout.strip():
                out[lock] = p.stdout.strip()
    return out


def rows_on_main():
    """F614: the rows of the log as main holds them now; [] when this repo does not know main. Impure (git)."""
    p = subprocess.run(["git", "show", "origin/main:docs/qa/test-faults.jsonl"], cwd=ROOT, capture_output=True, text=True,
                       encoding="utf-8")
    return load(p.stdout) if p.returncode == 0 else []


def unless_lost(rows, on_main):
    """F614: rows without those that main holds with the same lock and whose lock commit is not in this repo: the
    landing robot can rebase a commit, and then the number in the log is only on the laptop that made it. A new or
    changed row is always judged. Impure (git)."""
    accepted = {(r.get("id"), str(r.get("lock", ""))) for r in on_main}
    out = []
    for r in rows:
        lock = str(r.get("lock", ""))
        if (r.get("id"), lock) in accepted and SHA_RE.match(lock) and subprocess.run(
                ["git", "cat-file", "-e", lock + "^{commit}"], cwd=ROOT, capture_output=True).returncode != 0:
            continue
        out.append(r)
    return out


def lock_commit_problems(rows):
    """R-993: a lock written as a commit must exist here and change a check (is_check_path). Impure (git)."""
    out = []
    for r in rows:
        lock = str(r.get("lock", ""))
        if not SHA_RE.match(lock) or r.get("verdict") == "CLOUD":
            continue
        p = subprocess.run(["git", "show", "--name-only", "--format=", lock], cwd=ROOT, capture_output=True, text=True,
                           encoding="utf-8", errors="replace")
        if p.returncode != 0:
            out.append(f"{r['id']}: lock {lock} is not a commit in this repo")
        elif not any(is_check_path(f) for f in p.stdout.split()):
            out.append(f"{r['id']}: lock {lock} changes no check (a CI script, workflow, hook or test); a lock is the "
                       f"machine check that fails the mistake next time")
    return out


def run_minutes(run_ids):
    """Wall-clock minutes of these runs from the GitHub runs API (run_started_at to updated_at)."""
    pg = _setup()
    total = 0.0
    for rid in run_ids:
        d = pg.api(f"/repos/{pg.REPO}/actions/runs/{rid}")
        a, b = d.get("run_started_at"), d.get("updated_at")
        if a and b:
            ta = dt.datetime.fromisoformat(a.replace("Z", "+00:00"))
            tb = dt.datetime.fromisoformat(b.replace("Z", "+00:00"))
            total += max(0.0, (tb - ta).total_seconds() / 60)
    return round(total, 1)


# machine-wait (F406 change 10): fault numbers never clash across branches. Each chat took "the highest number on
# my branch plus 1", so 4 numbers named different faults on different branches (18 Dec 2026).
RENUMBER = "run python3 scripts/ci/test_faults.py renumber"
TF_REF = r"(?<![A-Za-z0-9])TF-{}(?!\d)"


def git_out(root, *args):
    """stdout of one git command run in `root` (raises on failure)."""
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8",
                          check=True).stdout


def tf_number(rid):
    """The number in "TF-<n>", or None. PURE."""
    m = re.fullmatch(r"TF-(\d+)", str(rid or ""))
    return int(m.group(1)) if m else None


def same_fault(a, b):
    """True when two rows are one fault: they share a run id, or have the same date and signature. PURE."""
    if set(a.get("runs") or []) & set(b.get("runs") or []):
        return True
    return a.get("date") == b.get("date") and a.get("signature") == b.get("signature")


def next_number(*row_lists):
    """1 + the highest TF number in any of the row lists (1 when there is none). PURE."""
    nums = [tf_number(r.get("id")) for rows in row_lists for r in rows]
    return 1 + max([n for n in nums if n is not None] or [0])


def id_problems(rows, main_rows):
    """Lines for clashing fault numbers: a number on 2+ rows, or one main holds for another fault; and for a run id on
    2+ rows (R-1294: main went red twice on 25 Dec 2026, runs 51807391546 and 51810159382). PURE."""
    out, count = [], {}
    for r in rows:
        count[r.get("id")] = count.get(r.get("id"), 0) + 1
    for rid in sorted((k for k, n in count.items() if n > 1), key=str):
        out.append(f"{rid} is used by {count[rid]} rows in the fault log: {RENUMBER}")
    main_by_id = {m.get("id"): m for m in main_rows}
    named = set()
    for r in rows:
        rid, m = r.get("id"), main_by_id.get(r.get("id"))
        if m is not None and not same_fault(r, m) and rid not in named:
            named.add(rid)
            out.append(f"{rid} on this branch is another fault than {rid} on main "
                       f"({str(m.get('signature', ''))[:80]}): {RENUMBER}")
    held = {}
    for r in rows:
        for run in r.get("runs") or ():
            held.setdefault(run, []).append(str(r.get("id")))
    for run, ids in sorted(held.items(), key=lambda kv: str(kv[0])):
        if len(ids) > 1:
            out.append(f"run {run} stands in {len(ids)} rows ({', '.join(ids)}): one run belongs to one row, so write "
                       f"its faults in one row")
    return out


def rows_at(ref, root=ROOT):
    """The fault log's rows at a git ref; [] when the ref has no readable log."""
    try:
        return load(git_out(root, "show", f"{ref}:{LOG_PATH}"))
    except Exception:  # noqa: BLE001 a branch without a readable log takes no numbers
        return []


def land_refs(root=ROOT):
    """Every refs/remotes/origin/land/* ref; [] when git cannot list them."""
    try:
        return git_out(root, "for-each-ref", "--format=%(refname)", "refs/remotes/origin/land/").split()
    except Exception:  # noqa: BLE001
        return []


def taken_rows(root=ROOT):
    """The rows on origin/main and on every origin/land/* branch: their numbers are taken."""
    out = rows_at("refs/remotes/origin/main", root)
    for ref in land_refs(root):
        out += rows_at(ref, root)
    return out


def rewrite_added_lines(root, pairs, out=print):
    """Rewrite each (old, new) number in the lines this branch added to its other changed files. Returns the count."""
    if not pairs:
        return 0
    base = git_out(root, "merge-base", "HEAD", "refs/remotes/origin/main").strip()
    done = 0
    for name in git_out(root, "diff", "--name-only", base).splitlines():
        full = os.path.join(root, name)
        if not name or name == LOG_PATH or not os.path.isfile(full):
            continue
        added = set()
        for h in re.finditer(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@", git_out(root, "diff", "-U0", base, "--", name),
                             re.M):
            start = int(h.group(1))
            added.update(range(start, start + int(h.group(2) or 1)))
        if not added:
            continue
        try:
            with open(full, encoding="utf-8", newline="") as f:
                text = f.read().splitlines(keepends=True)
        except UnicodeDecodeError:
            continue
        changed = False
        for k in sorted(added):
            if k - 1 >= len(text):
                continue
            line = text[k - 1]
            for old, new in pairs:
                line = re.sub(TF_REF.format(re.escape(old[3:])), new, line)
            if line != text[k - 1]:
                out(f"  rewrote {name} line {k}: {text[k - 1].strip()[:80]}")
                text[k - 1] = line
                changed = True
                done += 1
        if changed:
            with open(full, "w", encoding="utf-8", newline="") as f:
                f.write("".join(text))
    return done


def renumber(root=ROOT, out=print):
    """Give each fault row whose number clashes a new number (machine-wait). Returns how many rows changed; -1 when
    the log has a line that is not a row (nothing is written then). The rules are in design D3."""
    path = os.path.join(root, LOG_PATH)
    with open(path, encoding="utf-8", newline="") as f:
        lines = f.read().splitlines(keepends=True)
    rows = []
    for i, line in enumerate(lines, 1):
        if not line.strip():
            rows.append(None)
            continue
        try:
            rows.append(json.loads(line))
        except ValueError:
            out(f"line {i} of {LOG_PATH} is not a fault row (a merge marker?): fix the file first; nothing was changed")
            return -1
    main_text = git_out(root, "show", f"refs/remotes/origin/main:{LOG_PATH}")
    main_lines = {x.rstrip("\r\n") for x in main_text.splitlines() if x.strip()}
    main_rows = load(main_text)
    main_by_id = {m.get("id"): m for m in main_rows}
    is_main = [r is not None and lines[i].rstrip("\r\n") in main_lines for i, r in enumerate(rows)]
    held = {r.get("id") for i, r in enumerate(rows) if is_main[i]}
    nxt = next_number([r for r in rows if r], main_rows, taken_rows(root))
    changes, rewritten = [], set()  # (old, new, line index, rewrite references)
    for i, r in enumerate(rows):
        if r is None or is_main[i]:
            continue
        rid, m = r.get("id"), main_by_id.get(r.get("id"))
        if m is not None and not same_fault(r, m):
            changes.append((rid, f"TF-{nxt:03d}", i, rid not in rewritten))
            rewritten.add(rid)
            nxt += 1
        elif rid in held:
            if m is not None:
                out(f"{rid}: this branch's line and main's line are one fault; keep one of the two lines by hand")
                continue
            changes.append((rid, f"TF-{nxt:03d}", i, False))
            nxt += 1
        else:
            held.add(rid)
    if not changes:
        out("nothing to renumber")
        return 0
    for old, new, i, refs in sorted(changes, key=lambda c: c[3]):  # own-number changes first, then rewrites
        sig = str(rows[i].get("signature", ""))[:60]
        if refs:
            for j, line in enumerate(lines):
                if rows[j] is not None and not is_main[j]:
                    fixed = re.sub(TF_REF.format(re.escape(old[3:])), new, line)
                    if fixed != line and j != i:
                        out(f"  rewrote {LOG_PATH} line {j + 1}")
                    lines[j] = fixed
            out(f"renumbered {old} -> {new} ({sig}): main holds {old} for another fault")
        else:
            lines[i] = re.sub(r'("id"\s*:\s*")' + re.escape(old) + '"', lambda mm: mm.group(1) + new + '"', lines[i],
                              count=1)
            out(f"renumbered {old} -> {new} ({sig}); references to {old} were not changed: they could mean the "
                f"first {old} row or this one, so fix them by hand")
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write("".join(lines))
    rewrite_added_lines(root, [(o, n) for o, n, _, refs in changes if refs], out)
    out("Commit messages that name an old number keep it: git history is not rewritten. Now commit and push.")
    return len(changes)


def scan_lines(since, rows, taken=()):
    """(ok, lines). ok False when unsorted incidents exist or the runs cannot be read."""
    try:
        runs = fetch_runs(since)
    except Exception as e:  # noqa: BLE001 an unreadable run list must stop a release, loudly
        return False, [f"could not read the runs from GitHub ({str(e)[:160]}): the release cannot prove its reds are "
                       f"sorted; try again when GitHub answers"]
    incs = incidents(runs)
    left = unsorted(incs, rows)
    cancelled = sum(1 for r in runs if r.get("conclusion") == "cancelled")
    lines = [f"checked {len(runs)} guarding runs since {since}: {len(incs)} red incidents, {len(left)} unsorted, "
             f"{cancelled} cancelled runs"]
    nxt = next_number(rows, taken)  # machine-wait: numbers on main and on every land/ branch are taken too
    for i in left:
        lines.append(f"UNSORTED: {i['workflow']} {i['date']} runs {i['runs']} ({i['sha']} {i['title'][:60]}) "
                     f"failed: {i['signature'][:200]}")
        lines.append("  add to docs/qa/test-faults.jsonl: " + json.dumps(
            {"id": f"TF-{nxt:03d}", "date": i["date"], "workflow": i["workflow"], "signature": i["signature"][:200],
             "runs": i["runs"], "verdict": "?", "cause": "?", "what": "?", "fix": "?", "lock": "?"}))
        nxt += 1
    if left:
        lines.append("  an APP_BUG row also needs: serious (true or false), " + ", ".join(BUG_WORDS))
    return not left, lines


def last_tag_time():
    p = subprocess.run(["git", "for-each-ref", "--sort=-creatordate", "--count=1", "--format=%(creatordate:iso8601-strict)",
                        "refs/tags/v*"], cwd=ROOT, capture_output=True, text=True)
    t = p.stdout.strip()
    if not t:
        return LOG_START
    utc = dt.datetime.fromisoformat(t).astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return max(utc, LOG_START)


def main(argv=None):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["scan", "report", "check", "overdue", "weekly", "minutes", "renumber"])
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--since")
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--ref", default="origin/main")
    a = ap.parse_args(argv)
    rows = log_rows(a.ref) if a.ref != "WORKTREE" else load(open(os.path.join(ROOT, LOG_PATH), encoding="utf-8").read())
    if a.cmd == "renumber":  # machine-wait: fault numbers that clash with main's get new ones
        try:
            n = renumber()
        except subprocess.CalledProcessError as e:
            print(f"renumber could not run git ({' '.join(str(x) for x in e.cmd[:3])}): run git fetch origin, then "
                  f"try again")
            return 1
        return 1 if n < 0 else 0
    if a.cmd == "check":
        bad = [(r.get("id"), p) for r in rows for p in row_problems(r)]
        bad += [("lock", p) for p in lock_commit_problems(rows)]
        main_rows = rows if a.ref == "origin/main" else rows_at("refs/remotes/origin/main")
        bad += [("id", p) for p in id_problems(rows, main_rows)]  # machine-wait: numbers that clash
        for rid, p in bad:
            print(f"BAD ROW {rid}: {p}")
        print("ok" if not bad else f"{len(bad)} problems")
        return 1 if bad else 0
    if a.cmd == "overdue":
        late = overdue(rows, today_ist())
        for r in late:
            print(f"OVERDUE: {r['id']} ({r['cause']}) lock {r['lock']} was due {owed_due(r)}; the robot warns land branches "
                  f"that change {AREA_NAMES[lock_area(r)]}")
        print("no lock is past its 7 days" if not late else f"{len(late)} locks past their 7 days")
        return 1 if late else 0
    if a.cmd == "weekly":
        w = weekly(rows, lock_dates=lock_dates(rows))
        if a.json:
            print(json.dumps(w))
        else:
            print(f"Repeats this week: {w['repeats']}")
            for i in w["items"]:
                print(f"  {i['id']} {i['cause']} ({i['date']}), back after {i['lock_of']}'s lock {i['lock']}: "
                      f"{'?' if i['hours'] is None else i['hours']} run hours")
        return 0
    if a.cmd == "minutes":
        # Fills the missing run_minutes of the rows in the WORKING TREE log from GitHub (never typed by hand).
        path = os.path.join(ROOT, LOG_PATH)
        with open(path, encoding="utf-8") as f:
            text = f.read()
        out, n = [], 0
        for l in text.splitlines():
            if not l.strip():
                continue
            r = json.loads(l)
            if "run_minutes" not in r and r.get("runs"):
                r["run_minutes"] = run_minutes(r["runs"])
                n += 1
            out.append(json.dumps(r, ensure_ascii=False))
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(out) + "\n")
        print(f"filled run_minutes on {n} rows")
        return 0
    if a.cmd == "report":
        for l in report(rows, days=a.days, lock_dates=lock_dates(rows)):
            print(l)
        return 0
    ok, lines = scan_lines(a.since or last_tag_time(), rows, taken_rows())
    for l in lines:
        print(l)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
