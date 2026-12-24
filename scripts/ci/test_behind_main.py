"""Tests for behind_main.py (R-1099, owner 19 Dec 2026: old tests ran on old branches because nothing refused them).

Real little git repos, made in a temp folder (seconds, stdlib only)."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import behind_main as bm  # noqa: E402

ZERO = "0" * 40


class Repo:
    """A repo with an 'origin' made by cloning a bare one, so refs/remotes/origin/* exist as on the laptop."""

    def __init__(self):
        self.dir = tempfile.mkdtemp(prefix="behind_main_")
        self.bare = os.path.join(self.dir, "origin.git")
        self.work = os.path.join(self.dir, "work")
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", self.bare], check=True)
        subprocess.run(["git", "clone", "-q", self.bare, self.work], check=True, capture_output=True)
        self.git("config", "user.email", "t@example.com")
        self.git("config", "user.name", "t")
        self.git("checkout", "-q", "-b", "main")
        self.commit("apps/mobile/src/app/a.tsx", "one")

    def git(self, *args):
        r = subprocess.run(["git", *args], cwd=self.work, capture_output=True, text=True, check=True)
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
        self.git("push", "-q", "origin", f"HEAD:refs/heads/{branch}")
        self.git("fetch", "-q", "origin")

    def close(self):
        shutil.rmtree(self.dir, ignore_errors=True)


class CheckFiles(unittest.TestCase):
    def test_check_files(self):
        for p in ("scripts/ci/land.py", ".github/workflows/ci.yml", "apps/mobile/qa/uat-x.yaml", ".maestro/ios/a.yaml",
                  "apps/mobile/test/plan/r721.test.ts", "apps/dashboard/e2e/a.spec.ts", "scripts/githooks/pre-push",
                  "apps/mobile/vitest.config.ts", "deploy/panel/helpArticles.test.mjs", "apps/mobile/src/x.test.tsx"):
            self.assertTrue(bm.is_check_file(p), p)

    def test_app_and_doc_files_are_not_check_files(self):
        for p in ("apps/mobile/src/app/a.tsx", "docs/qa/x.md", "README.md", "apps/dashboard/src/crm/a.ts"):
            self.assertFalse(bm.is_check_file(p), p)

    def test_rank(self):
        self.assertLess(bm.rank("main"), bm.rank("land/x"))
        self.assertLess(bm.rank("land/x"), bm.rank("preview/x"))
        self.assertLess(bm.rank("preview/x"), bm.rank("lab/x"))


class BehindMain(unittest.TestCase):
    def setUp(self):
        self.r = Repo()
        self.r.push("main")
        self.r.git("checkout", "-q", "-b", "land/feature")
        self.head = self.r.commit("apps/mobile/src/app/b.tsx", "feature")
        self.r.git("checkout", "-q", "main")

    def tearDown(self):
        self.r.close()

    def test_owner_case_main_changed_a_test_after_the_branch_was_cut(self):
        self.r.commit("apps/mobile/qa/uat-landing.yaml", "now expects Workout")
        self.r.push("main")
        gone = bm.behind_files(self.r.git, self.head, "refs/remotes/origin/main")
        self.assertEqual(gone, ["apps/mobile/qa/uat-landing.yaml"])

    def test_after_bringing_main_in_nothing_is_behind(self):
        self.r.commit("scripts/ci/new_lint.py", "x")
        self.r.push("main")
        self.r.git("checkout", "-q", "land/feature")
        self.r.git("merge", "-q", "--no-edit", "origin/main")
        head = self.r.git("rev-parse", "HEAD")
        self.assertEqual(bm.behind_files(self.r.git, head, "refs/remotes/origin/main"), [])

    def test_main_changed_only_app_code_is_not_behind(self):
        self.r.commit("apps/mobile/src/app/c.tsx", "app only")
        self.r.push("main")
        self.assertEqual(bm.behind_files(self.r.git, self.head, "refs/remotes/origin/main"), [])

    def test_pre_push_refuses_and_names_the_fix(self):
        self.r.commit(".github/workflows/ci.yml", "new step")
        self.r.push("main")
        line = f"refs/heads/land/feature {self.head} refs/heads/land/feature {ZERO}\n"
        code, text = bm.pre_push(line, self.r.git, fetch=False)
        self.assertEqual(code, 1)
        self.assertIn(".github/workflows/ci.yml", text)
        self.assertIn("git merge origin/main", text)

    def test_pre_push_allows_release_tags_and_deletes(self):
        self.r.commit("scripts/ci/x.py", "new")
        self.r.push("main")
        lines = (f"refs/heads/land/release-1.2 {self.head} refs/heads/land/release-1.2 {ZERO}\n"
                 f"refs/tags/v1 {self.head} refs/tags/v1 {ZERO}\n"
                 f"(delete) {ZERO} refs/heads/land/old {self.head}\n")
        code, _ = bm.pre_push(lines, self.r.git, fetch=False)
        self.assertEqual(code, 0)


class BehindSource(unittest.TestCase):
    """F438, 19 Dec: lab/f438-proof was cut from the preview branch BEFORE its fix landed there; the try-out ran old
    code and went red on a line the fix had already changed."""

    def setUp(self):
        self.r = Repo()
        self.r.push("main")
        self.r.git("checkout", "-q", "-b", "preview/pick")
        self.r.commit("apps/mobile/src/app/pick.tsx", "v1")
        self.r.push("preview/pick")
        self.r.git("checkout", "-q", "-b", "lab/pick-proof")
        self.r.commit("apps/mobile/qa/uat-lab.yaml", "flow")
        self.r.push("lab/pick-proof")
        self.r.git("checkout", "-q", "preview/pick")
        self.r.commit("apps/mobile/src/onboarding/store.ts", "the fix")
        self.r.push("preview/pick")

    def tearDown(self):
        self.r.close()

    def gaps(self, ref):
        return bm.source_gaps(self.r.git, ref, bm.remote_branches(self.r.git))

    def test_lab_branch_behind_the_branch_it_was_made_from(self):
        self.assertEqual(self.gaps("lab/pick-proof"), [("preview/pick", 1)])

    def test_after_merging_the_source_it_is_clean(self):
        self.r.git("checkout", "-q", "lab/pick-proof")
        self.r.git("merge", "-q", "--no-edit", "origin/preview/pick")
        self.r.push("lab/pick-proof")
        self.assertEqual(self.gaps("lab/pick-proof"), [])

    def test_the_source_is_not_behind_its_own_child(self):
        self.assertEqual(self.gaps("preview/pick"), [])

    def test_a_branch_made_from_main_has_no_source_gap(self):
        self.r.git("checkout", "-q", "main")
        self.r.git("checkout", "-q", "-b", "lab/other")
        self.r.commit("apps/mobile/qa/uat-other.yaml", "x")
        self.r.push("lab/other")
        self.assertEqual(self.gaps("lab/other"), [])

    def test_a_check_copy_is_never_a_source(self):
        """R-1252: the newest commit went to check/ and was red; the lab/ branch must not be told to join it."""
        self.r.git("checkout", "-q", "main")
        self.r.git("checkout", "-q", "-b", "lab/quick")
        self.r.commit("apps/mobile/qa/uat-quick.yaml", "v1")
        self.r.push("lab/quick")
        self.r.git("checkout", "-q", "-b", "check/lab/quick")
        self.r.commit("apps/mobile/qa/uat-quick.yaml", "red")
        self.r.push("check/lab/quick")
        self.assertEqual(self.gaps("lab/quick"), [])

    def test_dispatch_refusal_text(self):
        text = bm.refusal("lab/pick-proof", [], [("preview/pick", 1)])
        self.assertIn("preview/pick", text)
        self.assertIn("git merge origin/preview/pick", text)
        self.assertIsNone(bm.refusal("lab/pick-proof", [], []))


class Dispatch(unittest.TestCase):
    """qa_dispatch.py: a try-out round or a Preview proof never starts on a branch that would run old code."""
    setUp = BehindSource.setUp
    tearDown = BehindSource.tearDown

    def test_start_tool_refuses_the_owner_case(self):
        import qa_dispatch
        head = self.r.git("rev-parse", "refs/remotes/origin/lab/pick-proof")
        text = qa_dispatch.behind_stop("lab/pick-proof", head, git=self.r.git)
        self.assertIn("preview/pick", text or "")

    def test_start_tool_allows_main_and_a_named_reason(self):
        import qa_dispatch
        head = self.r.git("rev-parse", "refs/remotes/origin/lab/pick-proof")
        self.assertIsNone(qa_dispatch.behind_stop("main", head, git=self.r.git))
        self.assertIsNone(qa_dispatch.behind_stop("lab/pick-proof", head, behind_ok="old build on purpose",
                                                  git=self.r.git))


if __name__ == "__main__":
    unittest.main()
