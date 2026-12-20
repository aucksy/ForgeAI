"""Try-out runs never count (R-1099 12a A4.7, task 4.1).

A run on a lab/ or try/ branch, or a run of qa-tryout.yml, is never a release proof, a twin or a build check. Each
gate filters them through scripts/ci/tryout_runs.py; this file fails by the gate's name when one stops. No network.
"""
import io
import json
import os
import sys
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import tryout_runs  # noqa: E402
import phone_gate  # noqa: E402
import qa_dispatch  # noqa: E402
import land  # noqa: E402

SHA = "c" * 40
TITLE = "Device QA (partial uf438a, api 34, profile owner)"


def runs():
    base = {"head_sha": SHA, "status": "completed", "conclusion": "success"}
    return [
        {**base, "display_title": TITLE, "head_branch": "try/pilot-f438", "path": ".github/workflows/qa-device.yml"},
        {**base, "display_title": TITLE, "head_branch": "lab/x", "path": ".github/workflows/qa-device.yml"},
        {**base, "display_title": "Try-out (lab/x)", "head_branch": "main", "path": ".github/workflows/qa-tryout.yml"},
    ]


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class Gates(unittest.TestCase):
    def test_phone_gate(self):
        body = json.dumps({"workflow_runs": runs()}).encode()
        with mock.patch("urllib.request.urlopen", lambda *a, **k: FakeResponse(body)):
            got = phone_gate.green_partials(SHA, "owner")
        self.assertEqual(len(got), 0, "phone_gate")

    def test_qa_dispatch_twins(self):
        rs = [{**r, "status": "in_progress", "conclusion": None} for r in runs()]
        self.assertEqual(qa_dispatch.twins(rs, SHA, qa_dispatch.want_key("uf438a", "owner")), [],
                         "qa_dispatch twins")

    def test_qa_dispatch_already_ran(self):
        self.assertEqual(qa_dispatch.already_ran(runs(), SHA, qa_dispatch.want_key("uf438a", "owner")), [],
                         "qa_dispatch already_ran")

    def test_land_verdict(self):
        self.assertEqual(land.verdict(runs()), land.verdict([]), "land verdict")


class Pattern(unittest.TestCase):
    def test_try_outs(self):
        for run in ({"head_branch": "lab/f438"}, {"display_title": "Try-out (lab/f438)"},
                    {"path": ".github/workflows/qa-tryout.yml", "head_branch": "main"},
                    {"head_branch": "try/pilot-f438"}):
            self.assertTrue(tryout_runs.is_tryout(run), run)

    def test_shared_runs(self):
        for run in ({"head_branch": "land/lab-fix"}, {"head_branch": "tryout-results"},
                    {"head_branch": "preview/try-again"}, {}, {"head_branch": None, "display_title": None}):
            self.assertFalse(tryout_runs.is_tryout(run), run)

    def test_shared_keeps_order(self):
        a, b = {"head_branch": "main", "id": 1}, {"head_branch": "land/x", "id": 2}
        self.assertEqual(tryout_runs.shared([a, {"head_branch": "lab/y"}, b]), [a, b])


if __name__ == "__main__":
    unittest.main()
