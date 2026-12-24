"""The push check runs from the folder, so an old folder is refused (behind_main.folder_refusal). push-check-stops, F557.

Its own file, with ONE small repo for all tests and refs/remotes/origin/main written directly: on the full laptop the tests of
test_behind_main.py plus these took 207 s, and the push check stops a changed test file at 120 s.
"""
import contextlib
import io
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import behind_main as bm  # noqa: E402

ZERO = "0" * 40


class Folder:
    ENV = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t",
           "GIT_COMMITTER_EMAIL": "t@example.com"}

    def __init__(self, work):
        self.work = work
        subprocess.run(["git", "init", "-q", "--template=", "-b", "main", work], check=True)

    def git(self, *args):
        r = subprocess.run(["git", *args], cwd=self.work, capture_output=True, text=True, check=True, env=self.ENV)
        return r.stdout.strip()

    def commit(self, path, text):
        full = os.path.join(self.work, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8") as f:
            f.write(text)
        self.git("add", path)
        self.git("commit", "-q", "-m", f"{path} {text}")
        return self.git("rev-parse", "HEAD")

    def push(self, branch):
        self.git("update-ref", f"refs/remotes/origin/{branch}", "HEAD")


class OldFolder(unittest.TestCase):
    """push-check-stops, 23 Dec 2026: the hook runs the push check from the folder, so the folder must be up to date too."""

    HOOK = "scripts/ci/prepush_fast.py"

    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(prefix="behind_folder_")
        cls.r = Folder(os.path.join(cls.dir, "work"))
        cls.old = cls.r.commit(cls.HOOK, "old check")
        cls.new = cls.r.commit(cls.HOOK, "new check")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir, ignore_errors=True)

    def setUp(self):
        """Every test starts in a clean folder at the newest main."""
        self.r.git("checkout", "-q", "-f", "-B", "main", self.new)
        self.r.push("main")

    def push_of(self, sha, ref="refs/heads/main"):
        return bm.pre_push(f"refs/heads/x {sha} {ref} {ZERO}\n", git=self.r.git, fetch=False)

    def test_a_new_commit_from_an_old_folder_is_refused(self):
        self.r.git("checkout", "-q", "--detach", self.old)
        code, text = self.push_of(self.new)
        self.assertEqual(code, 1)
        self.assertIn(self.HOOK, text)
        self.assertIn("git merge origin/main", text)

    def test_a_new_commit_from_a_new_folder_goes(self):
        self.assertEqual(self.push_of(self.new), (0, ""))

    def test_a_branch_that_edits_the_check_itself_goes(self):
        mine = self.r.commit(self.HOOK, "my better check")
        self.assertEqual(self.push_of(mine, "refs/heads/land/x"), (0, ""))

    def test_an_edit_that_is_not_committed_goes(self):
        with open(os.path.join(self.r.work, self.HOOK), "w", encoding="utf-8") as f:
            f.write("half of my next check")
        self.assertEqual(self.push_of(self.new), (0, ""))

    def test_an_old_file_on_disk_is_refused_and_names_the_file(self):
        self.r.git("checkout", "-q", self.old, "--", self.HOOK)
        code, text = self.push_of(self.new)
        self.assertEqual(code, 1)
        self.assertIn(f"git checkout HEAD -- {self.HOOK}", text)

    def test_a_missing_file_on_disk_is_refused(self):
        os.remove(os.path.join(self.r.work, self.HOOK))
        self.assertEqual(self.push_of(self.new)[0], 1)

    def test_only_app_code_is_behind_in_the_folder_goes(self):
        self.r.commit("apps/mobile/src/app/a.tsx", "two")
        self.r.push("main")
        head = self.r.git("rev-parse", "HEAD")
        self.r.git("checkout", "-q", "--detach", self.new)
        self.assertEqual(self.push_of(head), (0, ""))

    def test_a_tag_a_delete_and_a_release_branch_go_from_an_old_folder(self):
        self.r.git("checkout", "-q", "--detach", self.old)
        for sha, ref in ((self.new, "refs/tags/v1"), (ZERO, "refs/heads/x"), (self.new, "refs/heads/land/release-1")):
            self.assertEqual(self.push_of(sha, ref), (0, ""), ref)

    def test_a_push_typed_in_a_folder_inside_the_repo(self):
        sub = os.path.join(self.r.work, "scripts", "ci")
        run = lambda *a: subprocess.run(["git", *a], cwd=sub, capture_output=True, text=True, check=True).stdout.strip()
        self.r.git("checkout", "-q", self.old, "--", self.HOOK)
        code, _ = bm.pre_push(f"refs/heads/x {self.new} refs/heads/main {ZERO}\n", git=run, fetch=False)
        self.assertEqual(code, 1)

    def test_a_local_name_with_spaces_is_judged_too(self):
        self.r.git("checkout", "-q", self.old, "--", self.HOOK)
        code, _ = bm.pre_push(f"HEAD^{{/fix a bug}} {self.new} refs/heads/main {ZERO}\n", git=self.r.git, fetch=False)
        self.assertEqual(code, 1)


class Crash(unittest.TestCase):
    """R-1222: a check that breaks stops a push to main, and lets every other push go."""

    def main_of(self, ref):
        err = io.StringIO()
        with mock.patch.object(bm, "pre_push", side_effect=RuntimeError("broken")), \
                mock.patch.object(sys, "stdin", io.StringIO(f"refs/heads/x {'a' * 40} {ref} {ZERO}\n")), \
                contextlib.redirect_stderr(err):
            return bm.main(["--pre-push"]), err.getvalue()

    def test_a_crash_stops_a_push_to_main_only(self):
        code, text = self.main_of("refs/heads/main")
        self.assertEqual(code, 1)
        self.assertIn("stopped: RuntimeError: broken", text)
        code, text = self.main_of("refs/heads/build/x")
        self.assertEqual(code, 0)
        self.assertIn("CRASHED, allowed", text)


if __name__ == "__main__":
    unittest.main()
