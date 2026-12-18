"""The try-out plan: which phone tests a lab/ round runs (R-1099 12a A1.2; tasks 1.3, 1.4, 1.15).

Hand-made inputs only (no git, no network); seconds.
"""
import contextlib
import io
import json
import os
import sys
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import flows_to_check  # noqa: E402


class PlannerKeys(unittest.TestCase):
    """Task 1.3: flows_to_check.py --json gains "flows" and "specs", additive."""

    def test_json_keeps_every_old_key_and_adds_flows_and_specs(self):
        rep = {"base": "b", "head": "h", "files": ["apps/mobile/src/x.ts"],
               "flows": {"uat-z.yaml": ["word"], "uat-a.yaml": ["file"]}, "broad": ["apps/mobile/src/x.ts"],
               "specs": {"apps/dashboard/e2e/b.spec.mjs": "w", "apps/dashboard/e2e/a.spec.mjs": "w"},
               "parts": ["a", "uat"], "ios": ["ios-r1"], "unmapped": []}
        out = io.StringIO()
        with mock.patch.object(flows_to_check, "report", lambda *a, **k: rep), \
                mock.patch.object(flows_to_check, "git", lambda *a, **k: "h\n"), \
                mock.patch.object(flows_to_check, "journeys_reached", lambda *a, **k: {"J2": [], "J1": []}), \
                contextlib.redirect_stdout(out):
            rc = flows_to_check.main(["flows_to_check.py", "--base", "b", "--head", "h", "--json"])
        self.assertEqual(rc, 0)
        got = json.loads(out.getvalue())
        before = {"parts": ["a", "uat"], "broad": ["apps/mobile/src/x.ts"], "ios": ["ios-r1"], "journeys": ["J1", "J2"]}
        for k, v in before.items():
            self.assertEqual(got[k], v, k)
        self.assertEqual(got["flows"], ["uat-a.yaml", "uat-z.yaml"])
        self.assertEqual(got["specs"], ["apps/dashboard/e2e/a.spec.mjs", "apps/dashboard/e2e/b.spec.mjs"])
        self.assertEqual(set(got), set(before) | {"flows", "specs"})


if __name__ == "__main__":
    unittest.main()
