#!/usr/bin/env python3
"""Self-tests for test_faults.py (R-928, owner 6 Dec 2026: "I want these wrong test cases issues tracked and analysed
if we see these again so we can keep tightning the framework"). Seconds; no network.

Run: python3 -m unittest discover -s scripts/ci -p 'test_test_faults.py'
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import test_faults as tf  # noqa: E402

LOG = os.path.join(HERE, "..", "..", "docs", "qa", "test-faults.jsonl")


def run(rid, wf="ci.yml", concl="failure", sig=("check: unit tests",), at="2026-12-06T06:00:00Z", branch="main",
        title="x"):
    return {"id": rid, "path": f".github/workflows/{wf}", "conclusion": concl, "sig": list(sig), "created_at": at,
            "head_branch": branch, "display_title": title, "head_sha": f"s{rid}"}


def row(i, cause="new-test-not-run-alone", verdict="WRONG_TEST", runs=(1,), date="2026-12-06", lock="owed:R-928",
        fix="abc1234"):
    return {"id": f"TF-{i:03d}", "date": date, "workflow": "ci.yml", "signature": "check: unit tests",
            "runs": list(runs), "verdict": verdict, "cause": cause, "what": "w", "fix": fix, "lock": lock}


class Guarding(unittest.TestCase):
    def test_only_runs_that_guard_main_count(self):
        self.assertTrue(tf.guards(run(1)))
        self.assertTrue(tf.guards(run(2, wf="qa-device.yml", title="Device QA (Android emulator, + uat)")))
        self.assertFalse(tf.guards(run(3, wf="qa-device.yml", title="Device QA (partial u705, api 34, profile default)")))
        self.assertFalse(tf.guards(run(4, wf="ios.yml", title="iPhone trial only=ios-r899-plus")))
        self.assertTrue(tf.guards(run(5, wf="ios-release.yml", branch="v0.82.0")))
        self.assertFalse(tf.guards(run(6, branch="feature-x")))


class Grouping(unittest.TestCase):
    def test_same_signature_in_a_row_is_one_incident(self):
        runs = [run(1, at="2026-12-06T01:00:00Z"), run(2, at="2026-12-06T02:00:00Z")]
        inc = tf.incidents(runs)
        self.assertEqual([i["runs"] for i in inc], [[1, 2]])

    def test_a_cancelled_run_between_does_not_split_but_a_green_one_does(self):
        runs = [run(1, at="2026-12-06T01:00:00Z"), run(2, concl="cancelled", at="2026-12-06T02:00:00Z"),
                run(3, at="2026-12-06T03:00:00Z"), run(4, concl="success", at="2026-12-06T04:00:00Z"),
                run(5, at="2026-12-06T05:00:00Z")]
        self.assertEqual([i["runs"] for i in tf.incidents(runs)], [[1, 3], [5]])

    def test_a_different_signature_is_a_new_incident(self):
        runs = [run(1, at="2026-12-06T01:00:00Z"), run(2, sig=("check: typecheck",), at="2026-12-06T02:00:00Z")]
        self.assertEqual(len(tf.incidents(runs)), 2)

    def test_timed_out_and_startup_failure_count_as_red(self):
        runs = [run(1, concl="timed_out"), run(2, wf="qa-journeys.yml", concl="startup_failure")]
        self.assertEqual(len(tf.incidents(runs)), 2)

    def test_unsorted_are_incidents_with_a_run_not_in_the_log(self):
        inc = tf.incidents([run(1, at="2026-12-06T01:00:00Z"), run(7, wf="qa-journeys.yml")])
        self.assertEqual([i["runs"] for i in tf.unsorted(inc, [row(1, runs=[1])])], [[7]])


class Rows(unittest.TestCase):
    def test_a_good_row_passes(self):
        self.assertEqual(tf.row_problems(row(1)), [])

    def test_lazy_rows_are_refused(self):
        self.assertTrue(tf.row_problems(row(1, cause="flaky")))            # not in the fixed cause list
        self.assertTrue(tf.row_problems(row(1, verdict="MAYBE")))           # not a verdict
        self.assertTrue(tf.row_problems(row(1, fix="")))                    # no fix commit
        self.assertTrue(tf.row_problems(row(1, lock="none")))               # no lock and no owed card
        self.assertTrue(tf.row_problems(row(1, runs=[])))                   # no runs

    def test_a_cloud_row_needs_no_fix_commit(self):
        self.assertEqual(tf.row_problems(row(1, verdict="CLOUD", cause="cloud-machine", fix="", lock="none")), [])


class Report(unittest.TestCase):
    def test_a_cause_seen_twice_is_tighten(self):
        lines = tf.report([row(1), row(2, runs=[2])], today="2026-12-06")
        self.assertTrue(any("TIGHTEN" in l and "new-test-not-run-alone" in l for l in lines))

    def test_a_cause_seen_again_after_its_lock_is_lock_leaked(self):
        rows = [row(1, date="2026-12-01", lock="deadbee"), row(2, runs=[2], date="2026-12-06")]
        lines = tf.report(rows, today="2026-12-06", lock_dates={"deadbee": "2026-12-02"})
        self.assertTrue(any("LOCK LEAKED" in l for l in lines))

    def test_owed_locks_are_listed(self):
        lines = tf.report([row(1, lock="owed:R-999")], today="2026-12-06")
        self.assertTrue(any("OWED" in l and "R-999" in l for l in lines))

    def test_counts_by_verdict(self):
        lines = tf.report([row(1), row(2, runs=[2], verdict="APP_BUG", cause="app-bug")], today="2026-12-06")
        self.assertTrue(any("WRONG_TEST 1" in l for l in lines))
        self.assertTrue(any("APP_BUG 1" in l for l in lines))


class CommittedLog(unittest.TestCase):
    """The log in the repo itself is valid: every row passes row_problems, ids are unique, no run twice."""

    def test_the_committed_log_is_valid(self):
        rows = tf.load(open(LOG, encoding="utf-8").read())
        self.assertTrue(rows)
        for r in rows:
            self.assertEqual(tf.row_problems(r), [], r.get("id"))
        self.assertEqual(len({r["id"] for r in rows}), len(rows))
        all_runs = [x for r in rows for x in r["runs"]]
        self.assertEqual(len(set(all_runs)), len(all_runs))


if __name__ == "__main__":
    unittest.main()
