"""The try-out lane's workflow wiring (R-1099 12a A1.1, A1.3; tasks 1.2, 1.6, 1.16, 1.18).

A lab/ push starts a "Try-out" round and no build check (ci.yml ignores lab/ and try/); the round's name never looks
like a shared run's name, so no gate or fault counter mistakes it for one. Seconds, no network.
"""
import fnmatch
import os
import re
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WF = os.path.join(ROOT, ".github", "workflows")


def load(name):
    with open(os.path.join(WF, name), encoding="utf-8") as f:
        return yaml.safe_load(f)


def text(name):
    with open(os.path.join(WF, name), encoding="utf-8") as f:
        return f.read()


CALLERS = ("android-app", "android-owner", "android-default", "ios", "android-whole-owner", "android-whole-default")


def on(wf):
    return wf.get("on", wf.get(True))


def branch_matches(patterns, branch):
    """GitHub's rule: patterns are read in order, a `!` pattern removes a match, the last matching pattern wins."""
    hit = False
    for p in patterns:
        neg = p.startswith("!")
        pat = p[1:] if neg else p
        if fnmatch.fnmatchcase(branch, pat.replace("**", "*")):
            hit = not neg
    return hit


class Trigger(unittest.TestCase):
    def setUp(self):
        self.wf = load("qa-tryout.yml")

    def test_run_name_is_a_try_out_name(self):
        rn = self.wf["run-name"]
        self.assertIn("Try-out ({0})", rn)
        for bad in ("Device QA (", "(partial", "iPhone trial"):
            self.assertNotIn(bad, rn)

    def test_only_a_push_starts_it(self):
        self.assertEqual(list(on(self.wf).keys()), ["push"])
        self.assertEqual(on(self.wf)["push"]["branches"], ["lab/**"])

    def test_a_newer_push_stops_the_older_round(self):
        c = self.wf["concurrency"]
        self.assertTrue(c["group"].startswith("tryout-"))
        self.assertIs(c["cancel-in-progress"], True)

    def test_report_runs_unless_cancelled(self):
        self.assertEqual(self.wf["jobs"]["report"]["if"], "${{ !cancelled() }}")

    def test_only_report_writes_among_jobs_that_call_nothing(self):
        # The calling jobs (task 1.2 b) hold `uses:` from task 1.16 on; until then they are shells, so they are named.
        writers = [j for j, body in self.wf["jobs"].items()
                   if "uses" not in body and j not in CALLERS
                   and (body.get("permissions") or {}).get("contents") == "write"]
        self.assertEqual(writers, ["report"])

    def test_every_calling_job_grants_what_the_called_jobs_ask(self):
        jobs = self.wf["jobs"]
        callers = [j for j in jobs if j in CALLERS or "uses" in jobs[j]]
        self.assertTrue(callers)
        for j in callers:
            self.assertEqual(jobs[j].get("permissions"), {"actions": "write", "contents": "write"}, j)

    def test_top_level_rights_are_read_only(self):
        self.assertEqual(self.wf["permissions"], {"contents": "read", "actions": "read"})


class BuildCheckIgnoresLab(unittest.TestCase):
    def setUp(self):
        self.push = on(load("ci.yml"))["push"]

    def test_branches_key(self):
        self.assertEqual(self.push["branches"], ["**", "!lab/**", "!try/**"])
        self.assertNotIn("branches-ignore", self.push)

    def test_shared_branches_still_match(self):
        for b in ("main", "land/x", "preview/x", "plan/c12-x"):
            self.assertTrue(branch_matches(self.push["branches"], b), b)

    def test_lab_and_try_do_not(self):
        for b in ("lab/x", "try/x", "lab/a/b"):
            self.assertFalse(branch_matches(self.push["branches"], b), b)


if __name__ == "__main__":
    unittest.main()
