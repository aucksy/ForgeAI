#!/usr/bin/env python3
"""Self-tests for scripts/ci/cancel_run.py (landing-train E, F406 change 11, R-1091). No network: a fake gh.

Run: python3 -m unittest discover -s scripts/ci -p 'test_cancel_run.py'
"""
import contextlib
import io
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cancel_run  # noqa: E402

SHA = "abcdef0123456789abcdef0123456789abcdef01"
SESSION = "local_153621e5-bc1c-4403-a324-863b23bb5158"


def a_run(status="in_progress", conclusion=None, attempt=1):
    return {"id": 5, "status": status, "conclusion": conclusion, "run_attempt": attempt, "head_sha": SHA,
            "path": ".github/workflows/qa-device.yml", "head_branch": "land/x"}


class FakeGh:
    """Records every gh call (the words after "gh"); answers the run read, fails a POST when told to."""

    def __init__(self, run, fail_comment=False, fail_cancel=False):
        self.run, self.fail_comment, self.fail_cancel, self.calls = run, fail_comment, fail_cancel, []

    def __call__(self, args):
        self.calls.append(list(args))
        if args == ["api", "repos/aucksy/ForgeAI/actions/runs/5"]:
            return json.dumps(self.run)
        if args[:4] == ["api", "-X", "POST", f"repos/aucksy/ForgeAI/commits/{SHA}/comments"]:
            if self.fail_comment:
                raise RuntimeError("HTTP 403: Resource not accessible")
            return "{}"
        if args == ["api", "-X", "POST", "repos/aucksy/ForgeAI/actions/runs/5/cancel"]:
            if self.fail_cancel:
                raise RuntimeError("HTTP 409: Cannot cancel a workflow run that is completed")
            return "{}"
        raise AssertionError(args)


def go(argv, gh):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
        code = cancel_run.main(argv, gh=gh)
    return code, out.getvalue()


class NamedCancel(unittest.TestCase):
    def test_a_running_run_is_recorded_before_it_is_cancelled(self):
        gh = FakeGh(a_run(attempt=2))
        code, out = go(["5", "--who", SESSION, "--why", "wrong key, pushing a fix"], gh)
        self.assertEqual(code, 0)
        self.assertEqual([c[3] for c in gh.calls[1:]],
                         [f"repos/aucksy/ForgeAI/commits/{SHA}/comments", "repos/aucksy/ForgeAI/actions/runs/5/cancel"])
        self.assertEqual(gh.calls[1][4:], ["-f", "body=Robot record: cancelled run 5 attempt 2\nWho: " + SESSION
                                           + "\nWhy: wrong key, pushing a fix\nWorkflow: .github/workflows/qa-device.yml"
                                           "\nBranch: land/x"])
        self.assertEqual(out.strip(), "Cancelled run 5 attempt 2 (qa-device.yml on land/x). Recorded on commit "
                                      "abcdef012345.")

    def test_owner_is_a_valid_who(self):
        gh = FakeGh(a_run())
        self.assertEqual(go(["5", "--who", "owner", "--why", "testing"], gh)[0], 0)
        self.assertIn("Who: owner", gh.calls[1][5])

    def test_a_finished_run_writes_nothing(self):
        gh = FakeGh(a_run(status="completed", conclusion="success"))
        code, out = go(["5", "--who", "owner", "--why", "not needed"], gh)
        self.assertEqual(code, 0)
        self.assertEqual(out.strip(), "Run 5 has already finished (success); nothing to cancel.")
        self.assertEqual(gh.calls, [["api", "repos/aucksy/ForgeAI/actions/runs/5"]])

    def test_a_wrong_who_or_why_calls_nothing(self):
        for who, why, said in (("bob", "testing", "--who must be owner or your chat session id (for example "
                                                  "local_00000000-0000-0000-0000-000000000000)."),
                               ("owner", "ab", cancel_run.BAD_WHY),
                               ("owner", "mail me at a@b.c", cancel_run.BAD_WHY),
                               ("owner", "call 9876543210", cancel_run.BAD_WHY)):
            gh = FakeGh(a_run())
            code, out = go(["5", "--who", who, "--why", why], gh)
            self.assertEqual(code, 2, (who, why))
            self.assertEqual(gh.calls, [], (who, why))
            self.assertEqual(out.strip(), said, (who, why))
        self.assertEqual(cancel_run.BAD_WHY, "--why must be 3 to 200 characters, with no @ and no number of 10 or "
                                             "more digits (no email or phone number).")

    def test_a_why_over_200_characters_calls_nothing(self):
        gh = FakeGh(a_run())
        self.assertEqual(go(["5", "--who", "owner", "--why", "x" * 201], gh)[0], 2)
        self.assertEqual(gh.calls, [])
        self.assertEqual(go(["5", "--who", "owner", "--why", "x" * 200], FakeGh(a_run()))[0], 0)

    def test_a_refused_record_cancels_nothing(self):
        gh = FakeGh(a_run(), fail_comment=True)
        code, out = go(["5", "--who", "owner", "--why", "testing"], gh)
        self.assertEqual(code, 1)
        self.assertNotIn(["api", "-X", "POST", "repos/aucksy/ForgeAI/actions/runs/5/cancel"], gh.calls)
        self.assertEqual(out.strip(), "Could not write the record on abcdef012345: HTTP 403: Resource not accessible. "
                                      "Nothing was cancelled.")

    def test_a_refused_cancel_after_the_record_says_so(self):
        gh = FakeGh(a_run(), fail_cancel=True)
        code, out = go(["5", "--who", "owner", "--why", "testing"], gh)
        self.assertEqual(code, 1)
        self.assertEqual(out.strip(), "Recorded on commit abcdef012345, but GitHub refused the cancel: HTTP 409: "
                                      "Cannot cancel a workflow run that is completed")


if __name__ == "__main__":
    unittest.main()
