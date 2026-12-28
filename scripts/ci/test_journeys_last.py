#!/usr/bin/env python3
"""Tests for journeys_last.py (machine-wait, F406 change 10): the last of the 3 admin-journeys parts to end joins the
pictures (and, after a failure, the traces) into one download each; exactly one part joins; the step never turns a
part red. Seconds; no network (a fake GitHub job list).

Run: python3 -m unittest discover -s scripts/ci -p 'test_journeys_last.py'
"""
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import journeys_last as jl  # noqa: E402


def job(n, status="completed", conclusion="success", upload="completed", step_conclusion="success",
        decide=None, join=None):
    """decide, join: None (the step is not listed) or its status; join "skipped" = ended and skipped."""
    steps = [{"name": "Admin journeys (phone, real forms)", "status": "completed", "conclusion": step_conclusion},
             {"name": "Admin journeys - UAT pictures", "status": upload, "conclusion": None}]
    if decide:
        steps.append({"name": "Is this the last journeys part?", "status": decide,
                      "conclusion": "success" if decide == "completed" else None})
    if join:
        steps.append({"name": "One set of UAT pictures (dashboard-uat-pictures)",
                      "status": "completed" if join == "skipped" else join,
                      "conclusion": {"skipped": "skipped", "completed": "success"}.get(join)})
    return {"name": f"journeys ({n} of 3)", "status": status,
            "conclusion": conclusion if status == "completed" else None, "steps": steps}


WAITING = [job(1), job(2, "in_progress", upload="completed"), job(3, "in_progress")]
ENDED = [job(1), job(2), job(3, "in_progress")]


class PartState(unittest.TestCase):
    def run_main(self, fetch):
        """(return code, sleeps, the output file's text, the printed lines) of main() as part 3 of 3."""
        t = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, t, True)
        path = os.path.join(t, "github_output")
        env = {"SHARD": "3", "JOB_STATUS": "success", "GITHUB_REPOSITORY": "o/r", "GITHUB_RUN_ID": "1",
               "GITHUB_OUTPUT": path}
        sleeps, lines = [], []
        rc = jl.main(fetch=fetch, sleep=sleeps.append, env=env, out=lines.append)
        with open(path, encoding="utf-8") as f:
            return rc, sleeps, f.read(), lines

    def test_every_other_part_ended_means_last(self):
        self.assertEqual(jl.part_state([job(1), job(2), job(3, "in_progress")], "3", "success"), ("last", False))

    def test_a_part_still_testing_means_not(self):
        jobs = [job(1), job(2, "in_progress", upload="queued"), job(3, "in_progress")]
        self.assertEqual(jl.part_state(jobs, "1", "success"), ("not", False))
        no_steps = dict(job(2, "in_progress", upload="queued"), steps=[])
        self.assertEqual(jl.part_state([job(1), no_steps, job(3, "in_progress")], "1", "success"), ("not", False))

    def test_a_part_past_its_upload_means_wait(self):
        jobs = [job(1), job(2, "in_progress", upload="in_progress"), job(3, "in_progress")]
        self.assertEqual(jl.part_state(jobs, "3", "success"), ("wait", False))
        self.assertEqual(jl.part_state(jobs, "3", "success", give_up=True), ("last", False))

    def test_fewer_than_two_other_parts_means_not(self):
        self.assertEqual(jl.part_state([job(1), job(3, "in_progress")], "3", "success"), ("not", False))
        self.assertEqual(jl.part_state([], "3", "success"), ("not", False))

    def test_the_number_of_parts_comes_from_their_names(self):
        """28 Dec 2026: 4 parts. One that GitHub does not list yet is not "ended", so nobody joins too early."""
        def of4(j):
            return dict(j, name=j["name"].replace("of 3", "of 4"))
        four = [of4(job(n)) for n in (1, 2, 3)] + [of4(job(4, "in_progress"))]
        self.assertEqual(jl.part_state(four, "4", "success"), ("last", False))
        self.assertEqual(jl.part_state(four[1:], "4", "success"), ("not", False), "part 1 is not in the list")
        rc, sleeps, text, lines = self.run_main(lambda path: {"jobs": four[1:]})
        self.assertIn("nobody joins", lines[0])
        four[0] = of4(job(1, "in_progress", upload="queued"))
        self.assertEqual(jl.part_state(four, "4", "success"), ("not", False))

    def test_other_jobs_are_ignored(self):
        jobs = [job(1), job(2), job(3, "in_progress"), {"name": "panel", "status": "in_progress"},
                {"name": "journeys-pictures", "status": "queued"}]
        self.assertEqual(jl.part_state(jobs, "3", "success"), ("last", False))

    def test_traces_only_after_a_failure(self):
        self.assertEqual(jl.part_state([job(1), job(2), job(3, "in_progress")], "3", "failure"), ("last", True))
        self.assertEqual(jl.part_state([job(1, conclusion="failure"), job(2), job(3, "in_progress")], "3", "success"),
                         ("last", True))
        jobs = [job(1), job(2, "in_progress", upload="in_progress", step_conclusion="failure"), job(3, "in_progress")]
        self.assertEqual(jl.part_state(jobs, "3", "success", give_up=True), ("last", True))
        self.assertEqual(jl.part_state([job(1), job(2), job(3, "in_progress")], "3", "success"), ("last", False))

    def test_main_waits_then_joins(self):
        answers = [{"jobs": WAITING}]

        def fetch(path):
            return answers.pop(0) if answers else {"jobs": ENDED}
        rc, sleeps, text, lines = self.run_main(fetch)
        self.assertEqual(rc, 0)
        self.assertEqual(sleeps, [10])
        self.assertEqual(text, "last=true\ntraces=false\n")
        self.assertIn("ends last", lines[0])

    def test_main_joins_after_60_seconds(self):
        rc, sleeps, text, lines = self.run_main(lambda path: {"jobs": WAITING})
        self.assertEqual(rc, 0)
        self.assertEqual(sleeps, [10] * 6)
        self.assertEqual(text, "last=true\ntraces=false\n")
        self.assertIn("when both join, one wins", lines[0])

    def test_main_never_fails(self):
        def fetch(path):
            raise RuntimeError("boom")
        rc, sleeps, text, lines = self.run_main(fetch)
        self.assertEqual(rc, 0)
        self.assertEqual(text, "last=false\ntraces=false\n")
        self.assertIn("could not read the run's jobs", lines[0])

    def test_main_reads_every_page(self):
        def fetch(path):
            page = int(path.rsplit("page=", 1)[1])
            return {"jobs": [{"name": "x"}] * 100} if page == 1 else {"jobs": [job(1), job(2)]}
        rc, sleeps, text, lines = self.run_main(fetch)
        self.assertEqual(rc, 0)
        self.assertEqual(text, "last=true\ntraces=false\n")

    def test_main_not_last(self):
        jobs = [job(1), job(2, "in_progress", upload="queued"), job(3, "in_progress")]
        rc, sleeps, text, lines = self.run_main(lambda path: {"jobs": jobs})
        self.assertEqual(rc, 0)
        self.assertEqual(text, "last=false\ntraces=false\n")
        self.assertIn("is not the last to end", lines[0])

    def test_both_at_the_decision_step_the_higher_part_joins(self):
        jobs = [job(1), job(2, "in_progress", decide="in_progress"), job(3, "in_progress", decide="in_progress")]
        self.assertEqual(jl.part_state(jobs, "2", "success"), ("not", False))
        self.assertEqual(jl.part_state(jobs, "3", "success"), ("last", False))

    def test_a_part_whose_join_was_skipped_counts_as_ended(self):
        jobs = [job(1), job(2, "in_progress", decide="completed", join="skipped"), job(3, "in_progress")]
        self.assertEqual(jl.part_state(jobs, "3", "success"), ("last", False))

    def test_a_joining_part_means_not(self):
        jobs = [job(1), job(2, "in_progress", decide="completed", join="in_progress"), job(3, "in_progress")]
        self.assertEqual(jl.part_state(jobs, "3", "success"), ("not", False))
        jobs = [job(1), job(2, decide="completed", join="completed"), job(3, "in_progress")]
        self.assertEqual(jl.part_state(jobs, "3", "success"), ("not", False))

    def test_a_part_that_just_decided_means_wait(self):
        jobs = [job(1), job(2, "in_progress", decide="completed"), job(3, "in_progress")]
        self.assertEqual(jl.part_state(jobs, "3", "success"), ("wait", False))


if __name__ == "__main__":
    unittest.main()
