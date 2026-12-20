#!/usr/bin/env python3
"""Alarm-wait lint (R-896, 4 Dec 2026). Owner rule (a-red-test-must-mean-a-real-bug.md): every test fault gets a gate.

0.81.0: part u731 (the owner phone) went red on slow cloud emulators. The workout card pauses itself from an INEXACT
Android alarm (WorkoutCard.armIdle, setAndAllowWhileIdle); the runner looked for the pause for a fixed 180 s, the
green rerun saw it at ~110 s, the red runs never within 180 s. The app was right: Android may deliver an inexact
alarm up to 0.75 x (trigger - when it was set), at most an hour, after its trigger.

This lint refuses that family:
  1. code: every inexact alarm the app sets (setAndAllowWhileIdle, set, setWindow, setInexactRepeating in
     apps/mobile/modules/**/*.kt) is listed in ALARMS below, with the screen or card it drives (or why no test
     waits on it). A new one fails until it is listed, so its window is worked out once;
  2. tests: every phone-test look at that screen or card (the markers in TIMED_UI) in a runner (apps/mobile/qa/*.sh)
     sits in a loop that waits at least the window, and every Maestro wait on it (extendedWaitUntil) has a timeout
     of at least the window. A fixed short wait, or a single look, fails.

Run: python3 scripts/ci/alarm_wait_lint.py          (ci.yml; seconds)
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_alarm_wait_lint.py'
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lint_files  # noqa: E402  (R-1099 12a A5.1: --files / LINT_FILES = just the changed flows)

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
MODULES = ROOT / "apps" / "mobile" / "modules"

# The screens and cards a timer drives, how long Android (or the app) may take, and how a test looks at them.
TIMED_UI = {
    "live-card-idle-pause": {
        "min_wait_s": 1800,
        "why": "WorkoutCard.armIdle sets the idle alarm at the last set for IDLE_MS (60 min) later, inexact: Android "
               "may run it up to 0.75 x 60 = 45 min after its trigger. Every test of it moves the clock 75 min on "
               "(trigger 15 min past), so the pause may come up to 30 min (1800 s) after the jump.",
        "sh": [r"\bnotif\.py\"?\s+live-paused\b"],
        "yaml": [],
    },
    "rest-alert-may-be-late": {
        "min_wait_s": 900,
        "why": "RestCard's rest-over alarm when exact alarms are denied (setAndAllowWhileIdle) or the app is "
               "background-restricted: in Doze Android holds an allow-while-idle alarm up to ~9 min; 15 min covers "
               "it. notif.py over-any is the look that allows a late alert (over-locked demands it on time).",
        "sh": [r"\bover-any\b"],
        "yaml": [],
    },
    "widget-midnight": {
        "min_wait_s": 600,
        "why": "Widgets.armMidnight: setWindow RTC with a 10 min window, never wakes the phone. No test waits on "
               "the midnight redraw today; one that does must wait 10 min or more.",
        "sh": [],
        "yaml": [],
    },
    "in-app-idle-pause": {
        "min_wait_s": 90,
        "why": "Not an alarm: idlePause.ts checks once a minute (setInterval 60 s) while the app is open; 60 s plus "
               "30 s for the app to start.",
        "sh": [],
        # The idle pause's own line. (The duration label "... paused. Tap to resume." also shows after a pause by
        # hand, part P2, so it is no marker.)
        "yaml": [r"no sets for an hour"],
    },
    "quiet-install": {
        "min_wait_s": 1600,
        "why": "QuietInstall.book: set() ELAPSED_REALTIME_WAKEUP, DELAY_MS (15 min) ahead, inexact: up to 0.75 x 15 "
               "= 11.25 min late, so up to 26.25 min (about 1600 s) after it is booked. No test waits on it today.",
        "sh": [],
        "yaml": [],
    },
}

# Every inexact alarm call in the app's native code: "<file name>:<function>" -> the TIMED_UI entry it drives.
ALARMS = {
    "WorkoutCard.kt:armIdle": "live-card-idle-pause",
    "RestCard.kt:arm": "rest-alert-may-be-late",
    "Widgets.kt:armMidnight": "widget-midnight",
    "QuietInstall.kt:book": "quiet-install",
}

INEXACT = re.compile(r"\.(setAndAllowWhileIdle|setInexactRepeating|setWindow|set)\(\s*AlarmManager\.")
FUN = re.compile(r"^\s*(?:(?:private|internal|public|override|protected)\s+)*fun\s+(?:<[^>]*>\s*)?(\w+)\s*\(")
LOOP_FOR = re.compile(r"\bfor\s+\w+\s+in\s+\$\(seq\s+1\s+\"?(\d+)\"?\)")
LOOP_WHILE = re.compile(r"\b(while|until)\b")
SLEEP = re.compile(r"\bsleep\s+(\d+(?:\.\d+)?)\b")
GE = re.compile(r"-ge\s+\"?(\d+)\"?")
REACH = 15  # lines above and below a look that may hold its loop


def code_alarms(root: Path | None = None) -> dict[str, list[int]]:
    """'<file>:<function>' -> line numbers of each inexact alarm call."""
    out: dict[str, list[int]] = {}
    for p in sorted((root or MODULES).rglob("*.kt")):
        fn = "?"
        for n, ln in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            m = FUN.match(ln)
            if m:
                fn = m.group(1)
            if INEXACT.search(ln) and not ln.lstrip().startswith("//"):
                out.setdefault(f"{p.name}:{fn}", []).append(n)
    return out


def code_problems(found: dict[str, list[int]]) -> list[str]:
    out = []
    for key, lines in sorted(found.items()):
        if key not in ALARMS:
            out.append(f"{key} (line {lines[0]}) sets an inexact alarm that is not in ALARMS (scripts/ci/"
                       f"alarm_wait_lint.py): name the screen or card it drives and how late Android may run it")
    for key in sorted(set(ALARMS) - set(found)):
        out.append(f"ALARMS lists {key}, which no longer sets an inexact alarm: remove it or fix the name")
    for key, ui in sorted(ALARMS.items()):
        if ui not in TIMED_UI:
            out.append(f"ALARMS {key} names {ui!r}, which is not in TIMED_UI")
    return out


def wait_bound(lines: list[str], i: int) -> float:
    """Seconds the poll loop around line i (0-based) waits at most; 0 = a single look (no loop)."""
    lo, hi = max(0, i - REACH), min(len(lines), i + REACH + 1)
    best = 0.0
    for j in range(lo, hi):
        ln = lines[j]
        if ln.lstrip().startswith("#"):
            continue
        m = LOOP_FOR.search(ln)
        if m or LOOP_WHILE.search(ln):
            # the loop body: up to its `done`
            k = j
            while k < len(lines) and not re.match(r"^\s*done\b", lines[k]) and k - j < 2 * REACH:
                k += 1
            if not (j <= i <= k + 2):  # the look is in the loop or the re-look right after it
                continue
            body = "\n".join(lines[j:k + 1])
            if m:
                s = sum(float(x) for x in SLEEP.findall(body))
                best = max(best, int(m.group(1)) * s)
            else:
                g = GE.findall(body)
                if g:
                    best = max(best, float(max(int(x) for x in g)))
    return best


def sh_problems(path: Path, text: str | None = None) -> list[str]:
    text = path.read_text(encoding="utf-8", errors="replace") if text is None else text
    lines = text.splitlines()
    out = []
    for name, ui in TIMED_UI.items():
        for rx in ui["sh"]:
            r = re.compile(rx)
            for i, ln in enumerate(lines):
                if ln.lstrip().startswith("#") or not r.search(ln):
                    continue
                b = wait_bound(lines, i)
                if b < ui["min_wait_s"]:
                    out.append(f"{path.name}:{i + 1}: waits {b:g} s for {name}, which may come up to "
                               f"{ui['min_wait_s']} s late ({ui['why']}) Poll for it up to {ui['min_wait_s']} s.")
    return out


def yaml_problems(path: Path, text: str | None = None) -> list[str]:
    text = path.read_text(encoding="utf-8", errors="replace") if text is None else text
    lines = text.splitlines()
    out = []
    for i, ln in enumerate(lines):
        if not re.match(r"^\s*-?\s*extendedWaitUntil:", ln):
            continue
        block = [ln]
        ind = len(ln) - len(ln.lstrip(" -"))
        for nxt in lines[i + 1:i + 6]:
            if nxt.strip() and (len(nxt) - len(nxt.lstrip(" "))) <= ind and nxt.lstrip().startswith("-"):
                break
            block.append(nxt)
        joined = "\n".join(block)
        vis = re.search(r"^\s*visible:\s*(.+)$", joined, re.M)
        if not vis:
            continue
        m = re.search(r"timeout:\s*(\d+)", joined)
        secs = int(m.group(1)) / 1000 if m else 0
        for name, ui in TIMED_UI.items():
            if any(re.search(rx, vis.group(1)) for rx in ui["yaml"]) and secs < ui["min_wait_s"]:
                out.append(f"{path.name}:{i + 1}: waits {secs:g} s for {name}, which may come up to "
                           f"{ui['min_wait_s']} s late ({ui['why']}) Set timeout: {ui['min_wait_s'] * 1000} or more.")
    return out


def all_problems(argv=None) -> list[str]:
    out = code_problems(code_alarms())
    for p in sorted(QA.glob("*.sh")):
        out += sh_problems(p)
    for p in lint_files.keep(sorted(QA.glob("*.yaml")), argv):
        out += yaml_problems(p)
    return out


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python without reconfigure prints as before
        pass
    problems = all_problems(sys.argv[1:])
    for p in problems:
        print(f"::error::{p}")
    print(f"Alarm-wait lint: {len(ALARMS)} inexact alarm(s) known, {len(problems)} problem(s).")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
