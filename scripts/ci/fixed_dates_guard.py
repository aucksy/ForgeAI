#!/usr/bin/env python3
"""Fixed-dates guard (R-1050, owner 13 Dec 2026: "every time you change the code, you will update the test cases
right then and there").

Why: fixture-fixed-date in docs/qa/test-faults.jsonl (TF-087, TF-095, TF-096, TF-097): a test or its data held a
fixed calendar day while the app (or the code under test) read the real clock. The test passed for weeks and turned
red the day the real date moved past a rule's edge (qa-r951.csv's 1 Nov workout turned 42 days old on 13 Dec; a
payBudget token reached its refresh margin on 13 Dec). Nothing in the code changed; the calendar did.

What it flags:
  (a) QA fixture / seed data under apps/mobile/qa (data files: .csv .json .tsv .txt .sql, not flows or scripts)
      holding calendar dates ("1 Nov 2026", 2026-11-01, 2026-11-01T...) that no QA script passes through the date
      shifter (apps/mobile/qa/tools/shift_hevy_dates.py, called as `dated_hevy <file> <ref day>` in
      run-device-qa.sh, or the shifter called on the file directly). A shifted file moves with the phone's day.
  (b) Unit tests (apps/mobile/test, apps/dashboard, apps/hq/test, deploy/) that hold a fixed date literal
      ('2026-11-14', new Date(2026, 10, 14), Date.UTC(2026, ...)) AND read the real clock in the same file
      (Date.now(), new Date() with no arguments) without setting the clock there (vi.useFakeTimers /
      vi.setSystemTime, jest's, node:test mock.timers, sinon.useFakeTimers, or replacing Date.now). A test that sets
      the clock is fine: that is how Monday, 1st-of-month and midnight-IST tests stay true on every day. A test with
      a fixed date that never reads the clock is fine too (that kind caught TF-090: the code read the clock, the
      test passed its own time).

Ratchet: today's hits are in docs/qa/fixed-dates-allow.json (fixture -> its date count; test -> reason). A file
that is not listed, or a listed fixture whose date count grows, fails. A listed file that no longer hits is reported
so the list can shrink (it does not fail).

Run:  python3 scripts/ci/fixed_dates_guard.py [--base <sha>]   changed files since base (default: merge-base with
      origin/main, plus uncommitted ones)
      python3 scripts/ci/fixed_dates_guard.py --all            every file
      python3 scripts/ci/fixed_dates_guard.py --all --write-allow   rewrite the allow-list from today's hits
Test: python3 -m unittest discover -s scripts/ci -p 'test_fixed_dates_guard.py'
Stdlib only.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
ALLOW = Path("docs/qa/fixed-dates-allow.json")
QA = "apps/mobile/qa/"
DATA_EXT = (".csv", ".json", ".tsv", ".txt", ".sql")
TEST_DIRS = ("apps/mobile/test/", "apps/dashboard/", "apps/hq/test/", "deploy/")
TEST_NAME = re.compile(r"\.(test|spec)\.[cm]?[jt]sx?$")
ZERO = "0" * 40

MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec"
FIXTURE_DATE = re.compile(r"\b(?:\d{1,2} (?:" + MONTHS + r") (?:19|20)\d{2}|(?:19|20)\d{2}-[01]\d-[0-3]\d)\b")

# (b) fixed date literals in a JS/TS test
TEST_DATE = re.compile(
    r"""['"`](?:19|20)\d{2}-[01]\d-[0-3]\d"""                       # '2026-11-14' / '2026-11-14T06:00:00Z'
    r"""|\bnew\s+Date\(\s*(?:19|20)\d{2}\s*,"""                      # new Date(2026, 10, 14)
    r"""|\bDate\.UTC\(\s*(?:19|20)\d{2}\b"""                          # Date.UTC(2026, ...)
    r"""|['"`]\d{1,2} (?:""" + MONTHS + r""")[a-z]* (?:19|20)\d{2}""",  # '14 Nov 2026'
)
REAL_CLOCK = re.compile(r"\bDate\.now\(\s*\)|\bnew\s+Date\(\s*\)")
SETS_CLOCK = re.compile(r"\b(?:vi|jest)\.(?:useFakeTimers|setSystemTime)\b|\bmock\.timers\.enable\b|"
                        r"\bsinon\.useFakeTimers\b|\bDate\.now\s*=(?!=)|spyOn\(\s*Date\s*,\s*['\"]now['\"]|"
                        r"\bclock\s*=\s*\w*FakeTimers|\bfake[-_ ]?clock\b|\bclock\.(?:install|setFixedTime|setSystemTime)\b", re.I)


# ---------------------------------------------------------------- pure

def strip_comments(code: str) -> str:
    """JS/TS without // and /* */ comments (strings kept; a // inside a string such as a URL stays)."""
    out, i, n = [], 0, len(code)
    quote = None
    while i < n:
        c = code[i]
        if quote:
            out.append(c)
            if c == "\\" and i + 1 < n:
                out.append(code[i + 1])
                i += 2
                continue
            if c == quote:
                quote = None
            i += 1
            continue
        if c in "'\"`":
            quote = c
            out.append(c)
            i += 1
            continue
        if code.startswith("//", i):
            j = code.find("\n", i)
            i = n if j < 0 else j
            continue
        if code.startswith("/*", i):
            j = code.find("*/", i + 2)
            seg = code[i:(n if j < 0 else j + 2)]
            out.append("\n" * seg.count("\n"))
            i = n if j < 0 else j + 2
            continue
        out.append(c)
        i += 1
    return "".join(out)


def shifted_fixtures(scripts: dict[str, str]) -> set[str]:
    """File names a QA script passes through the date shifter."""
    out = set()
    for text in scripts.values():
        for m in re.finditer(r"\bdated_hevy\s+['\"]?([\w.\-]+)", text):
            out.add(m.group(1))
        for ln in text.splitlines():
            if "shift_hevy_dates.py" in ln and not ln.lstrip().startswith("#"):
                for m in re.finditer(r"([\w.\-]+\.(?:csv|json|tsv|txt|sql))\b", ln):
                    out.add(m.group(1))
    return out


def fixture_hit(path: str, text: str, shifted: set[str]) -> int:
    """Number of fixed calendar dates in an unshifted fixture (0 = fine)."""
    if os.path.basename(path) in shifted:
        return 0
    return len(FIXTURE_DATE.findall(text))


def test_hit(text: str) -> str | None:
    """Why a test file is at risk, or None: a fixed date + a real clock read + no clock set in the file."""
    code = strip_comments(text)
    d = TEST_DATE.search(code)
    c = REAL_CLOCK.search(code)
    if not d or not c or SETS_CLOCK.search(code):
        return None
    line_d = code.count("\n", 0, d.start()) + 1
    line_c = code.count("\n", 0, c.start()) + 1
    return (f"fixed date at line {line_d} ({d.group(0).strip()[:24]}) and the real clock at line {line_c} "
            f"({c.group(0)}) with no fake timers / set system time in the file")


def judge(hits: dict[str, object], allow: dict) -> tuple[list[str], list[str]]:
    """(failures, stale allow entries). hits: path -> int (fixture date count) or str (test reason)."""
    fx, ts = allow.get("fixtures", {}), allow.get("tests", {})
    fails = []
    for path, why in sorted(hits.items()):
        if isinstance(why, int):
            ok = fx.get(path)
            if ok is None:
                fails.append(f"{path}: {why} fixed calendar date(s) in QA data that no script passes through the "
                             f"date shifter (use dated_hevy / tools/shift_hevy_dates.py, or date it from the phone)")
            elif why > int(ok):
                fails.append(f"{path}: {why} fixed calendar dates, {ok} allowed: new dates must go through the "
                             f"date shifter")
        elif path not in ts:
            fails.append(f"{path}: {why}. Set the clock in this test (vi.useFakeTimers + vi.setSystemTime, or "
                         f"node:test mock.timers) or pass the run's time in instead of the real clock")
    stale = sorted(p for p in list(fx) + list(ts) if p not in hits)
    return fails, stale


# ---------------------------------------------------------------- the repo (impure)

def git(*args: str, cwd: Path = ROOT) -> str:
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.stdout if r.returncode == 0 else ""


def is_fixture(p: str) -> bool:
    return p.startswith(QA) and p.endswith(DATA_EXT) and "/node_modules/" not in p


def is_test(p: str) -> bool:
    """A unit test (browser tests in apps/dashboard/e2e* drive a real page clock: not read here)."""
    return p.startswith(TEST_DIRS) and bool(TEST_NAME.search(p)) and "/node_modules/" not in p \
        and not p.startswith("apps/dashboard/e2e")


def all_files(root: Path) -> list[str]:
    out = []
    for d in (QA,) + TEST_DIRS:
        base = root / d
        if not base.is_dir():
            continue
        for dirpath, dirnames, files in os.walk(base):
            dirnames[:] = [x for x in dirnames if x not in ("node_modules", "dist", "build", ".expo", "android",
                                                            "ios", ".wrangler")]
            for f in files:
                rel = (Path(dirpath) / f).relative_to(root).as_posix()
                if is_fixture(rel) or is_test(rel):
                    out.append(rel)
    return sorted(set(out))


def changed_files(root: Path, base: str) -> list[str]:
    names = set(git("diff", "--name-only", "--diff-filter=d", base, cwd=root).splitlines())
    names |= set(git("ls-files", "--others", "--exclude-standard", cwd=root).splitlines())
    return sorted(n for n in names if (is_fixture(n) or is_test(n)) and (root / n).is_file())


def qa_scripts(root: Path) -> dict[str, str]:
    out = {}
    for p in (root / QA).rglob("*"):
        if p.suffix in (".sh", ".py", ".yaml", ".yml", ".mjs", ".js") and p.is_file() and "tools" not in p.parts[-2:-1]:
            out[p.relative_to(root).as_posix()] = p.read_text(encoding="utf-8", errors="replace")
    return out


def scan(root: Path, files: list[str]) -> dict[str, object]:
    hits: dict[str, object] = {}
    shifted = shifted_fixtures(qa_scripts(root)) if any(is_fixture(f) for f in files) else set()
    for f in files:
        text = (root / f).read_text(encoding="utf-8", errors="replace")
        if is_fixture(f):
            n = fixture_hit(f, text, shifted)
            if n:
                hits[f] = n
        else:
            why = test_hit(text)
            if why:
                hits[f] = why
    return hits


def load_allow(root: Path) -> dict:
    p = root / ALLOW
    return json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {}


def main(argv=None) -> int:
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("--base", default="")
    a.add_argument("--all", action="store_true")
    a.add_argument("--write-allow", action="store_true")
    a.add_argument("--root", default=str(ROOT))
    o = a.parse_args(argv)
    root = Path(o.root)
    if o.all:
        files = all_files(root)
        where = "every QA data file and unit test"
    else:
        base = o.base if o.base and o.base != ZERO else ""
        if not base:
            for ref in ("origin/main", "main"):
                base = git("merge-base", ref, "HEAD", cwd=root).strip()
                if base:
                    break
        if base and not git("cat-file", "-t", base, cwd=root).strip():
            if o.base and o.base != ZERO:  # a base was named and is missing: never pass unchecked
                print(f"fixed-dates guard: base commit {o.base} not found; fetch it (git fetch origin {o.base}).")
                return 2
            base = ""
        if not base:
            print("fixed-dates guard: no merge-base with origin/main; nothing to compare (use --all for every file).")
            return 0
        files = changed_files(root, base)
        where = f"{len(files)} changed QA data file(s) and test(s) since {base[:12]}"
    hits = scan(root, files)
    allow = load_allow(root)
    if o.write_allow:
        if not o.all:
            print("--write-allow needs --all")
            return 2
        old_t = allow.get("tests", {})
        new = {
            "about": allow.get("about", "R-1050 ratchet: fixed-date hits that were in the repo on 13 Dec 2026. "
                                        "fixtures: file -> fixed date count allowed; tests: file -> why it is "
                                        "listed. Only remove entries (fix the file); never add new ones."),
            "fixtures": {k: v for k, v in sorted(hits.items()) if isinstance(v, int)},
            "tests": {k: old_t.get(k, "existing on 13 Dec 2026 (R-1050 baseline)")
                      for k, v in sorted(hits.items()) if not isinstance(v, int)},
        }
        (root / ALLOW).write_text(json.dumps(new, indent=2) + "\n", encoding="utf-8")
        print(f"wrote {ALLOW}: {len(new['fixtures'])} fixture(s), {len(new['tests'])} test(s)")
        return 0
    fails, stale = judge(hits, allow)
    if o.all and stale:
        print(f"fixed-dates guard: {len(stale)} allow-list entr(y/ies) no longer hit; remove them from {ALLOW}:")
        for s in stale:
            print("  " + s)
    if fails:
        print(f"fixed-dates guard: {len(fails)} new fixed-date risk(s) ({where}):")
        for f in fails:
            print("  " + f)
        print("A fixed date read against the real clock goes stale on its own. Fix it in the same commit.")
        return 1
    listed = sum(1 for h in hits if h in allow.get("fixtures", {}) or h in allow.get("tests", {}))
    print(f"fixed-dates guard: no new fixed-date risk ({where}; {len(hits)} hit(s), {listed} on the allow-list).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
