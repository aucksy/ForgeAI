"""Tests for fixed_dates_guard.py (R-1050). Each fixture-fixed-date row of docs/qa/test-faults.jsonl (TF-087, TF-095,
TF-096, TF-097) is rebuilt as a tiny fixture of the same shape and the guard must catch it; a test that sets the
clock, or never reads it, must pass.

Run: python3 -m unittest discover -s scripts/ci -p 'test_fixed_dates_guard.py'
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fixed_dates_guard as G  # noqa: E402

HEVY = textwrap.dedent("""\
    "title","start_time","end_time","exercise_title","weight_kg","reps"
    "R951 Pull Day","1 Nov 2026, 07:00","1 Nov 2026, 08:00","Barbell Curl","30","8"
    "R951 Old record","3 Mar 2024, 07:00","3 Mar 2024, 08:00","Barbell Curl","40","5"
""")
RUN_SH_UNSHIFTED = 'push_fixture "$QA_DIR/fixtures/qa-r951.csv" /sdcard/Download/qa-r951.csv\n'
RUN_SH_SHIFTED = ('dated_hevy qa-r951.csv 2026-11-15\n'
                  'push_fixture "$OUT/qa-r951.csv" /sdcard/Download/qa-r951.csv\n')


class FixtureRows(unittest.TestCase):
    def test_tf087_tf095_tf096_fixed_fixture_date_not_shifted_is_caught(self):
        # qa-r951.csv put the Pull Day on a fixed 1 Nov 2026; on 13 Dec it was 42 days old (6-week break rule).
        shifted = G.shifted_fixtures({"apps/mobile/qa/run-device-qa.sh": RUN_SH_UNSHIFTED})
        n = G.fixture_hit("apps/mobile/qa/fixtures/qa-r951.csv", HEVY, shifted)
        self.assertEqual(n, 4)
        fails, _ = G.judge({"apps/mobile/qa/fixtures/qa-r951.csv": n}, {})
        self.assertEqual(len(fails), 1)
        self.assertIn("date shifter", fails[0])

    def test_the_lock_dated_hevy_makes_it_pass(self):
        shifted = G.shifted_fixtures({"apps/mobile/qa/run-device-qa.sh": RUN_SH_SHIFTED})
        self.assertEqual(G.fixture_hit("apps/mobile/qa/fixtures/qa-r951.csv", HEVY, shifted), 0)

    def test_a_comment_naming_the_shifter_does_not_count_as_shifting(self):
        sh = "# tools/shift_hevy_dates.py moved qa-r951.csv once\n" + RUN_SH_UNSHIFTED
        self.assertNotIn("qa-r951.csv", G.shifted_fixtures({"run.sh": sh}))

    def test_allow_list_is_a_ratchet(self):
        allow = {"fixtures": {"apps/mobile/qa/fixtures/qa-hevy.csv": 136}}
        self.assertEqual(G.judge({"apps/mobile/qa/fixtures/qa-hevy.csv": 136}, allow)[0], [])
        fails, _ = G.judge({"apps/mobile/qa/fixtures/qa-hevy.csv": 137}, allow)
        self.assertEqual(len(fails), 1)
        self.assertIn("137", fails[0])
        _, stale = G.judge({}, allow)
        self.assertEqual(stale, ["apps/mobile/qa/fixtures/qa-hevy.csv"])


TF097 = """\
import { test } from 'node:test';
const T0 = Date.parse('2026-11-14T06:00:00Z');
test('R4-13 token refreshed before it runs out', () => {
  const expires = T0 + 30 * 86400000;
  const runningOut = expires - Date.now() < 86400000;  // the real clock, not the run's time
  assert.equal(runningOut, false);
});
"""


class TestRows(unittest.TestCase):
    def test_tf097_fixed_date_against_the_real_clock_is_caught(self):
        why = G.test_hit(TF097)
        self.assertIsNotNone(why)
        self.assertIn("line 2", why)
        self.assertIn("line 5", why)
        fails, _ = G.judge({"deploy/panel/payBudget.test.mjs": why}, {})
        self.assertEqual(len(fails), 1)

    def test_new_date_with_no_arguments_counts_as_the_real_clock(self):
        self.assertIsNotNone(G.test_hit("const d = new Date(2026, 10, 1);\nconst now = new Date();\n"))
        self.assertIsNotNone(G.test_hit("const d = Date.UTC(2026, 10, 1);\nconst age = Date.now() - d;\n"))

    def test_a_test_that_sets_the_clock_passes(self):
        # Monday, 1st-of-month and midnight-IST tests set the clock and must keep working.
        for setter in ("vi.useFakeTimers();", "vi.setSystemTime(new Date('2026-12-01T00:00:00+05:30'));",
                       "jest.useFakeTimers();", "mock.timers.enable({ apis: ['Date'] });",
                       "Date.now = () => T0;"):
            self.assertIsNone(G.test_hit(setter + "\n" + TF097), setter)

    def test_a_fixed_date_that_never_reads_the_clock_passes(self):
        # The TF-090 kind: the test passes its own time in; it is how the real-clock read in the code was found.
        code = "const T0 = Date.parse('2026-11-14T06:00:00Z');\nconst out = runningOut(token, { now: T0 });\n"
        self.assertIsNone(G.test_hit(code))

    def test_clock_reads_in_comments_do_not_count(self):
        code = "const T0 = '2026-11-14';\n// used to call Date.now() here\n/* new Date() */\n"
        self.assertIsNone(G.test_hit(code))

    def test_listed_test_passes_and_unlisted_fails(self):
        why = G.test_hit(TF097)
        allow = {"tests": {"deploy/panel/payBudget.test.mjs": "baseline"}}
        self.assertEqual(G.judge({"deploy/panel/payBudget.test.mjs": why}, allow)[0], [])
        self.assertEqual(len(G.judge({"deploy/panel/other.test.mjs": why}, allow)[0]), 1)


class CodeUnderTestClock(unittest.TestCase):
    """TF-097 as it really was (21 Dec 2026): payBudget.test.mjs passed its own run time (T0 = 14 Nov 2026) and never
    read the clock; pay.js's runningOut() read Date.now() inside. The test went red when the real date passed T0 + 29 d."""
    TEST = ("import { refreshIfNeeded } from './pay.js';\n"
            "const T0 = Date.parse('2026-11-14T06:00:00Z');\n"
            "test('R4-13', () => { refreshIfNeeded(keys, { now: T0 }); });\n")
    OLD_CODE = ("export const runningOut = (keys) => {\n"
                "  const left = Date.parse(keys.expiresAt) - Date.now();\n"
                "  return left < DAY;\n};\n")
    NEW_CODE = ("export const runningOut = (keys, now = Date.now()) => {\n"
                "  const left = Date.parse(keys.expiresAt) - now;\n"
                "  return left < DAY;\n};\n")

    def test_tf097_the_code_under_test_reads_the_real_clock_is_caught(self):
        why = G.test_hit(self.TEST, imports={"deploy/panel/pay.js": self.OLD_CODE})
        self.assertIsNotNone(why)
        self.assertIn("pay.js", why)
        self.assertIn("line 2", why)

    def test_a_clock_only_as_a_default_for_a_passed_time_passes(self):
        self.assertIsNone(G.test_hit(self.TEST, imports={"deploy/panel/pay.js": self.NEW_CODE}))

    def test_a_test_that_sets_the_clock_passes_even_if_the_code_reads_it(self):
        t = self.TEST + "vi.useFakeTimers(); vi.setSystemTime(T0);\n"
        self.assertIsNone(G.test_hit(t, imports={"deploy/panel/pay.js": self.OLD_CODE}))

    def test_relative_imports_are_resolved(self):
        self.assertEqual(G.local_imports("deploy/panel/payBudget.test.mjs",
                                         "import a from './pay.js';\nimport { b } from '../shared/x';\nimport c from 'node:test';\n"),
                         ["deploy/panel/pay.js", "deploy/shared/x"])


class DaysInPhoneFlows(unittest.TestCase):
    """TF-659 (1 Jan 2027): U727 waited for "Previous: 26 Dec" and the app rightly wrote "Previous: 26 Dec 2026", as it
    does for every day of an earlier year. A phone flow that waits for a day and a short month takes a year too."""

    # A day the app writes without a year on purpose: file -> why.
    NO_YEAR = {
        "uat-rel-f198-dots.yaml": "the date of a version in What's new has no year (whatsNew.ts versionLine)",
        "uat-rel-f239-c-words.yaml": "the end of a gym plan is written with tinyDate (gymAddedYou.ts)",
        "v0260-g.yaml": "the end of an easy week is always a day to come (shortDate)",
    }
    DAY = re.compile(r"(?:\\d|\[0-9\])(?:\{1,2\}|\+)?.{1,8}?\[A-Z\]\[a-z\]\{2\}(?P<rest>.{0,16})")
    YEAR = re.compile(r"^\(?(?:\[ \\u00A0\]|[ .])(?:\\\\?d|\[0-9\])\{4\}")

    def missing(self, line):
        return [m.group(0) for m in self.DAY.finditer(line) if not self.YEAR.match(m.group("rest"))]

    def test_the_line_of_tf659_is_caught_and_its_repair_passes(self):
        self.assertTrue(self.missing("FIND: '^Previous: [0-9]{1,2}.[A-Z][a-z]{2}(.·.+)?$'"))
        self.assertTrue(self.missing(r"FIND: '.* (kg|lb) since \d{1,2} [A-Z][a-z]{2}'"))
        self.assertEqual(self.missing("FIND: '^Previous: [0-9]{1,2}.[A-Z][a-z]{2}(.[0-9]{4})?(.·.+)?$'"), [])
        self.assertEqual(self.missing(r"FIND: '^Previous: \d{1,2}[ \u00A0][A-Z][a-z]{2}([ \u00A0]\d{4})?([ \u00A0]· .+)?$'"), [])
        self.assertEqual(self.missing(r"visible: '[A-Z][a-z]+day, \d{1,2} [A-Z][a-z]{2} \d{4} · \d\d:\d\d.*'"), [])

    def test_every_phone_flow_takes_a_year(self):
        root = Path(__file__).resolve().parents[2]
        bad, used = [], set()
        for p in sorted([*(root / "apps/mobile/qa").glob("*.yaml"), *(root / ".maestro").rglob("*.yaml")]):
            for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
                if line.lstrip().startswith("#") or not self.missing(line):
                    continue
                if p.name in self.NO_YEAR:
                    used.add(p.name)
                else:
                    bad.append(f"{p.name}:{i}: {line.strip()[:120]}")
        self.assertEqual(bad, [], "write the year as an optional part: ( \\d{4})?")
        self.assertEqual(sorted(used), sorted(self.NO_YEAR), "a name in NO_YEAR is not needed any more")


class EndToEnd(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp(prefix="fdg-"))
        self.git("init", "-q")
        self.git("config", "user.email", "t@t")
        self.git("config", "user.name", "t")
        self.write("apps/mobile/qa/run-device-qa.sh", RUN_SH_UNSHIFTED)
        self.write("docs/qa/fixed-dates-allow.json", json.dumps({"fixtures": {}, "tests": {}}))
        self.git("add", "-A")
        self.git("commit", "-qm", "base")
        self.base = self.git("rev-parse", "HEAD").strip()

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def git(self, *a):
        return subprocess.run(["git", *a], cwd=self.d, capture_output=True, text=True, check=True).stdout

    def write(self, rel, text):
        p = self.d / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    def test_new_fixture_and_test_fail_until_fixed(self):
        self.write("apps/mobile/qa/fixtures/qa-r951.csv", HEVY)
        self.write("deploy/panel/payBudget.test.mjs", TF097)
        args = ["--base", self.base, "--root", str(self.d)]
        self.assertEqual(G.main(args), 1)
        self.write("apps/mobile/qa/run-device-qa.sh", RUN_SH_SHIFTED)
        self.write("deploy/panel/payBudget.test.mjs", "mock.timers.enable({ apis: ['Date'] });\n" + TF097)
        self.assertEqual(G.main(args), 0)


if __name__ == "__main__":
    unittest.main()
