#!/usr/bin/env python3
"""Tests for machine_load.py (machine-wait, F406 change 10): one day's build-check minutes and the most cloud jobs
at once. Seconds; no network (a fake GitHub API).

Run: python3 -m unittest discover -s scripts/ci -p 'test_machine_load.py'
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import machine_load as ml  # noqa: E402

T = lambda hm: f"2026-12-22T{hm}:00Z"  # noqa: E731
J = lambda run, name, a, b, status="completed": {"run_id": run, "name": name, "status": status,  # noqa: E731
                                                  "started_at": a, "completed_at": b}
FULL = {"id": 1, "path": ".github/workflows/ci.yml", "run_attempt": 1, "conclusion": "success", "created_at": T("10:00")}
FULL_JOBS = [J(1, "journeys (1 of 3)", T("10:01"), T("10:30")), J(1, "panel", T("10:02"), T("10:41"))]


def fake(runs, jobs_by_run):
    """A GitHub API that answers the run list and each run's job list; any other path is a test bug."""
    def get(path):
        if "/jobs?" in path:
            run = int(re.search(r"runs/(\d+)/jobs", path).group(1))
            return {"jobs": jobs_by_run.get(run, [])}
        if "actions/runs?created=" in path:
            return {"workflow_runs": runs}
        raise AssertionError(f"unexpected path {path}")
    return get


def no_get(path):
    raise AssertionError(f"no GitHub read expected, got {path}")


class Peak(unittest.TestCase):
    def test_peak_counts_overlaps(self):
        jobs = [J(1, "a", T("10:00"), T("10:10")), J(1, "b", T("10:05"), T("10:20"))]
        self.assertEqual(ml.peak(jobs, over=1), (2, 5.0))

    def test_an_end_sorts_before_a_start(self):
        jobs = [J(1, "a", T("10:00"), T("10:10")), J(1, "b", T("10:10"), T("10:20"))]
        top, _ = ml.peak(jobs)
        self.assertEqual(top, 1)

    def test_dedupe_counts_a_job_once(self):
        a = J(1, "a", T("10:00"), T("10:10"))
        jobs = [a, dict(a), J(2, "c", T("10:00"), None, status="in_progress")]
        self.assertEqual(len(ml.dedupe(jobs)), 1)


class CheckMinutes(unittest.TestCase):
    def test_check_minutes_takes_only_full_checks(self):
        runs = [FULL,
                dict(FULL, id=2, conclusion="cancelled"),
                dict(FULL, id=3, run_attempt=2),
                dict(FULL, id=4, path=".github/workflows/land.yml"),
                dict(FULL, id=5)]
        jobs_by_run = {r["id"]: [dict(j, run_id=r["id"]) for j in FULL_JOBS] for r in runs[:4]}
        jobs_by_run[5] = [J(5, "panel", T("10:02"), T("10:41"))]
        self.assertEqual(ml.check_minutes(runs, jobs_by_run), [41.0])

    def test_median_and_p90(self):
        self.assertEqual(ml.median_p90([]), (None, None))
        self.assertEqual(ml.median_p90([5]), (5, 5))
        self.assertEqual(ml.median_p90([1, 2, 3, 4]), (2.5, 4))
        self.assertEqual(ml.median_p90(list(range(1, 11))), (5.5, 9))


class Main(unittest.TestCase):
    def test_main_prints_three_lines(self):
        lines = []
        rc = ml.main(["2026-12-22"], get=fake([FULL], {1: FULL_JOBS}), out=lines.append)
        self.assertEqual(rc, 0)
        self.assertEqual(len(lines), 3, lines)
        self.assertIn("median 41.0 min, p90 41.0 min, over 1 checks", lines[0])
        self.assertEqual(lines[2], ml.BEFORE)

    def test_main_with_no_full_check(self):
        lines = []
        rc = ml.main(["2026-12-22"], get=fake([], {}), out=lines.append)
        self.assertEqual(rc, 0)
        self.assertIn("no full build check ran", lines[0])
        self.assertEqual(len(lines), 3, lines)

    def test_main_refuses_a_wrong_day(self):
        lines = []
        rc = ml.main(["22-12-2026"], get=no_get, out=lines.append)
        self.assertEqual(rc, 2)
        self.assertTrue(lines[0].startswith("usage:"), lines)


if __name__ == "__main__":
    unittest.main()
