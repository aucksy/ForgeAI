"""F406 part 1 (flaky-fence-honest-results, 16 Dec 2026): the panel second try is listed, and only where it is safe.

Seconds, sample files only:  python3 -m unittest discover -s scripts/ci -p 'test_test_trust.py'
"""
import contextlib
import io
import json
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import playwright_flaky  # noqa: E402


def sample_report():
    def test(status):
        return {"projectName": "panel", "status": status, "results": []}
    return {"suites": [{
        "title": "dues.spec.mjs", "file": "dues.spec.mjs", "specs": [
            {"title": "J14 dues list", "file": "dues.spec.mjs", "tests": [test("flaky")]},
            {"title": "J15 passes", "file": "dues.spec.mjs", "tests": [test("expected")]},
        ],
        "suites": [{"title": "a group", "file": "dues.spec.mjs", "specs": [
            {"title": "J16 fails twice", "file": "dues.spec.mjs", "tests": [test("unexpected")]},
        ]}],
    }]}


def run(argv, summary=None):
    out = io.StringIO()
    old = os.environ.pop("GITHUB_STEP_SUMMARY", None)
    if summary:
        os.environ["GITHUB_STEP_SUMMARY"] = summary
    try:
        with contextlib.redirect_stdout(out):
            code = playwright_flaky.main(argv)
    finally:
        os.environ.pop("GITHUB_STEP_SUMMARY", None)
        if old is not None:
            os.environ["GITHUB_STEP_SUMMARY"] = old
    return code, out.getvalue()


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


class FlakyReport(unittest.TestCase):
    def test_one_flaky_line_for_one_flaky_test(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "results.json")
            with open(path, "w", encoding="utf-8") as f:
                json.dump(sample_report(), f)
            summary = os.path.join(d, "summary.md")
            code, out = run(["x", path], summary)
            self.assertEqual(code, 0)
            flaky = [l for l in out.splitlines() if "FLAKY" in l]
            self.assertEqual(flaky, ["::warning::FLAKY dues.spec.mjs > J14 dues list passed on its second try"])
            self.assertIn("Panel tests that passed on the second try: 1", out)
            with open(summary, encoding="utf-8") as f:
                text = f.read()
            self.assertEqual([l for l in text.splitlines() if l.startswith("FLAKY")],
                             ["FLAKY dues.spec.mjs > J14 dues list"])

    def test_missing_report_exits_0(self):
        code, out = run(["x", os.path.join(tempfile.gettempdir(), "no-such-report-f406.json")])
        self.assertEqual(code, 0)
        self.assertIn("No panel report", out)


class PanelConfig(unittest.TestCase):
    def setUp(self):
        self.cfg = read("apps/dashboard/playwright.config.mjs")

    def project(self, name):
        m = re.search(r"\{\s*name:\s*'" + name + r"'[^}]*\}", self.cfg)
        self.assertIsNotNone(m, "no project " + name)
        return m.group(0)

    def test_protected_project_never_retries(self):
        self.assertIn("retries: 0", self.project("protected"))
        for spec in ("money.spec.mjs", "desk.spec.mjs", "import.spec.mjs", "settings.spec.mjs"):
            self.assertIn(spec, self.cfg)

    def test_panel_project_retries_once_in_ci_only(self):
        self.assertIn("retries: process.env.CI ? 1 : 0", self.project("panel"))

    def test_json_reporter(self):
        self.assertIn("['json', { outputFile: 'e2e/.results/results.json' }]", self.cfg)

    def test_live_journeys_keep_0_retries(self):
        self.assertIn("retries: 0", read("apps/dashboard/e2e-live/live.config.mjs"))


if __name__ == "__main__":
    unittest.main()
