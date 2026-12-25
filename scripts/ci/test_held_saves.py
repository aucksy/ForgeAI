#!/usr/bin/env python3
"""Tests of held_saves.py: on a real, small git repository. Run: python3 -m unittest discover -s scripts/ci -p 'test_held_saves.py'"""
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import held_saves as hs  # noqa: E402


class HeldSaves(unittest.TestCase):
    def setUp(self):
        home, self.dir = os.getcwd(), tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.addCleanup(os.chdir, home)
        self.git("init", "--quiet", "--bare", os.path.join(self.dir, "origin.git"))
        self.git("init", "--quiet", "-b", "main", os.path.join(self.dir, "work"))
        os.chdir(os.path.join(self.dir, "work"))
        self.git("config", "user.name", "t")
        self.git("config", "user.email", "t@example.com")
        self.git("remote", "add", "origin", os.path.join(self.dir, "origin.git"))
        self.commit("start", hours_old=100)
        self.git("push", "--quiet", "origin", "HEAD:main")

    def git(self, *a, **env):
        p = subprocess.run(["git", *a], capture_output=True, text=True, env={**os.environ, **env})
        self.assertEqual(p.returncode, 0, p.stderr)
        return p.stdout.strip()

    def commit(self, msg, hours_old):
        at = f"{int(time.time() - hours_old * 3600)} +0000"
        self.git("commit", "--quiet", "--allow-empty", "-m", msg, GIT_COMMITTER_DATE=at, GIT_AUTHOR_DATE=at)

    def test_no_landing_is_open(self):
        self.assertIsNone(hs.landing())

    def test_a_landing_is_open_and_then_it_is_over(self):
        self.commit("batch", hours_old=2)
        self.git("push", "--quiet", "origin", "HEAD:refs/heads/land/batch")
        self.assertEqual(hs.landing(), "land/batch")
        self.git("push", "--quiet", "origin", ":refs/heads/land/batch")
        self.assertIsNone(hs.landing(), "the robot deletes the branch when it has landed")

    def test_a_branch_that_somebody_left_holds_nothing(self):
        self.commit("old", hours_old=hs.OPEN_HOURS + 1)
        self.git("push", "--quiet", "origin", "HEAD:refs/heads/land/left-behind")
        self.assertIsNone(hs.landing())

    def test_a_waiting_run_is_recorded_later_and_never_lost(self):
        hs.DONE = os.path.join(self.dir, "done.txt")
        main_before = self.git("ls-remote", "origin", "refs/heads/main")
        hs.hold("22")
        hs.hold("7")
        hs.hold("22")  # the same run told two times
        self.assertEqual(hs.held(), [7, 22])
        self.assertEqual(self.git("ls-remote", "origin", "refs/heads/main"), main_before, "main did not move")

        def record(run):
            if run == 7:
                raise RuntimeError("GitHub did not answer")
            return [f"run {run} read"]
        lines, done = hs.replay(record, hs.held())
        self.assertEqual(done, [22])
        self.assertIn("run 7 still waits: GitHub did not answer", lines)
        with open(hs.DONE, "w", encoding="utf-8") as f:
            f.write("22")
        hs.main(["drop"])
        self.assertEqual(hs.held(), [7], "a run that could not be read keeps its mark")

    def test_drop_with_nothing_recorded_does_nothing(self):
        hs.DONE = os.path.join(self.dir, "done.txt")
        open(hs.DONE, "w").close()
        self.assertEqual(hs.main(["drop"]), 0)

    def test_the_workflow_asks_before_each_save_and_drops_only_after_it(self):
        with open(os.path.join(HERE, "..", "..", ".github", "workflows", "fix-me.yml"), encoding="utf-8") as f:
            wf = f.read()
        rec, sweep = wf[wf.index("\n  record:\n"):wf.index("\n  sweep:\n")], wf[wf.index("\n  sweep:\n"):]
        for job in (rec, sweep):
            loop = job[job.index("for i in 1 2 3 4 5; do"):]
            self.assertLess(loop.index("git reset -q --hard origin/main"), loop.index("held_saves.py open"))
            self.assertLess(loop.index("held_saves.py open"), loop.index("held_saves.py replay"))
            self.assertLess(loop.index("held_saves.py replay"), loop.index("git push -q origin HEAD:main"))
            self.assertLess(loop.index("git push -q origin HEAD:main"), loop.rindex("held_saves.py drop"))
        self.assertIn('held_saves.py hold "$RUN_ID"', rec)
        self.assertNotIn("held_saves.py hold", sweep, "the sweep reads the runs of 3 days again: it needs no mark")


if __name__ == "__main__":
    unittest.main()
