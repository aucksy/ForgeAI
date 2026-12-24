"""R-1099 faster-release-check D15: the release needs the database job green for its own supabase folder."""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import database_job as d  # noqa: E402

A, B, C = "a" * 40, "b" * 40, "c" * 40


def check(ends, same=True):
    """ends: {commit: [conclusion of the database job, newest build check first]}."""
    return d.check(A, lambda s: [({"id": 7}, e) for e in ends.get(s, [])], lambda s: [A, B, C], lambda a, b: same)


class Database(unittest.TestCase):
    def test_green_on_the_release(self):
        self.assertIsNone(check({A: ["success"]}))

    def test_red_blocks(self):
        for end in ("failure", "timed_out"):
            self.assertIn("failed in build check 7", check({A: [end], B: ["success"]}))

    def test_skipped_points_to_the_run_that_ran_it(self):
        self.assertIsNone(check({A: ["skipped"], B: ["skipped"], C: ["success"]}))
        self.assertIn("failed", check({A: ["skipped"], B: ["failure"], C: ["success"]}))

    def test_a_changed_folder_blocks(self):
        self.assertIn("must run on this version", check({A: ["skipped"], B: ["success"]}, same=False))
        self.assertIn("have not finished", check({A: [None], B: ["success"]}, same=False))

    def test_a_cancelled_or_running_check_says_nothing(self):
        self.assertIsNone(check({A: [None], B: ["cancelled"], C: ["success"]}))

    def test_unknown_blocks(self):
        self.assertIn("no build check", check({}))
        self.assertIn("could not be compared", check({A: ["success"]}, same=None))
        self.assertIn("could not be read", d.check(A, lambda s: [], lambda s: []))

        def broken(_sha):
            raise OSError("no network")
        self.assertIn("GitHub could not be read", d.check(A, broken, lambda s: [A]))

    def test_the_job_is_still_in_ci_yml(self):
        with open(os.path.join(d.ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            text = f.read()
        job = re.search(r"^  database:\n((?:    .*\n|\n)+)", text, re.M)
        self.assertTrue(job)
        self.assertNotRegex(job.group(1), r"(?m)^    name:")  # a display name would hide it from check()


if __name__ == "__main__":
    unittest.main()
