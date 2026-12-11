#!/usr/bin/env python3
"""Self-tests for scripts/ci/ci_scope.py (R-887 / T-14). No network, no git: made-up files, runs and jobs.

Run: python3 -m unittest discover -s scripts/ci -p 'test_ci_scope.py'   (ci.yml runs it)
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import ci_scope as cs  # noqa: E402


def files(*names):
    return [{"filename": n, "status": "modified"} for n in names]


class Classify(unittest.TestCase):
    def test_notes_and_cards_are_paper(self):
        self.assertEqual(cs.classify(files("docs/CLAUDE-NOTES.md", "docs/changes/R-887.json", "PROGRESS.md"))[0], "paper")

    def test_flows_only(self):
        self.assertEqual(cs.classify(files("apps/mobile/qa/uat-a2.yaml", "docs/CLAUDE-NOTES.md"))[0], "flows")

    def test_any_code_is_full(self):
        for n in ("apps/mobile/src/app/index.tsx", "scripts/ci/flow-scroll-baseline.json", ".github/workflows/ci.yml",
                  "apps/dashboard/e2e/support.mjs", "package.json", "apps/mobile/app.json", "tools/x/QUEUE.md",
                  "apps/mobile/README.md"):
            self.assertEqual(cs.classify(files("docs/a.md", n))[0], "full", n)

    def test_docs_read_by_code_are_full(self):
        for n in ("docs/legal/privacy.body.html", "docs/exercise-library/part_1.json", "docs/ios/PARITY.yaml",
                  "docs/designs/R-637.md", "docs/gym-page/PLAN.md"):
            self.assertEqual(cs.classify(files(n))[0], "full", n)

    def test_flows_read_by_app_tests_are_full(self):
        for n in ("apps/mobile/qa/fixtures/qa-hevy.csv", "apps/mobile/qa/run-device-qa.sh", "apps/mobile/qa/uat-bk.yaml",
                  "apps/mobile/qa/uat-rel-r709-past.yaml", "apps/mobile/qa/uat-rel-r637-keyboard.yaml"):
            self.assertEqual(cs.classify(files(n))[0], "full", n)

    def test_rename_out_of_code_is_full(self):
        self.assertEqual(cs.classify([{"filename": "docs/old.ts", "status": "renamed",
                                       "previous_filename": "apps/mobile/src/old.ts"}])[0], "full")

    def test_nothing_or_too_many_is_full(self):
        self.assertEqual(cs.classify([])[0], "full")
        self.assertEqual(cs.classify(files(*[f"docs/n{i}.md" for i in range(300)]))[0], "full")


class Guard(unittest.TestCase):
    def test_r985_every_script_test_data_folder_is_skipped(self):
        # TF-024 / TF-038: the guard read doc paths inside card fixtures as code that reads those docs.
        for p in ("scripts/ci/fixtures/r931/R-917.json", "scripts/ci/qa_label_fixtures/ua2/a.json",
                  "scripts/ci/qa_label_selftest/x.txt", "scripts/backup/new_fixtures/a.json"):
            self.assertTrue(cs.SCAN_SKIP.search(p), p)
        for p in ("scripts/ci/help_coverage.mjs", "scripts/backup/ci_drill.sh", "deploy/panel/fixtures.mjs"):
            self.assertFalse(cs.SCAN_SKIP.search(p), p)

    def test_finds_written_out_and_joined_paths(self):
        self.assertIn("docs/legal", cs.refs_in_line("apps/dashboard/test/a.test.ts",
                                                    "const src = readFileSync(resolve(__dirname, '../../../../docs/legal', f));"))
        self.assertIn("docs/ios/apple-app-site-association.json", cs.refs_in_line(
            "apps/mobile/test/b.test.ts", "readFileSync(join(REPO, 'docs', 'ios', 'apple-app-site-association.json'))"))
        self.assertIn("apps/mobile/qa/uat-bk.yaml", cs.refs_in_line("apps/mobile/test/c.test.ts",
                                                                     "readFileSync(path.resolve(__dirname, '../../qa/uat-bk.yaml'))"))
        self.assertIn("apps/mobile/qa/fixtures", cs.refs_in_line("apps/mobile/test/d.test.ts",
                                                                  "join(__dirname, '..', '..', 'qa', 'fixtures', name)"))
        self.assertIn("docs/", cs.refs_in_line("apps/dashboard/test/e.test.ts", "walk(join(ROOT, 'docs'))"))

    def test_comments_and_phone_folders_are_not_reads(self):
        self.assertEqual(cs.refs_in_line("apps/x.ts", " * the table is also in docs/CLAUDE-NOTES.md R-593"), set())
        self.assertEqual(cs.refs_in_line("apps/x.ts", "// see docs/CLAUDE-NOTES.md"), set())
        self.assertEqual(cs.refs_in_line("apps/x.test.ts", "fs.files.set('file:///docs/forgeai-before-restore.json', x)"), set())
        self.assertEqual(cs.refs_in_line("apps/x.test.ts", "documentDirectory: 'docs/',"), set())

    def test_uncovered(self):
        tracked = ["docs/CLAUDE-NOTES.md", "docs/legal/privacy.body.html", "apps/mobile/qa/uat-a2.yaml",
                   "apps/mobile/qa/fixtures/a.csv"]
        refs = {"docs/CLAUDE-NOTES.md", "docs/legal/privacy.body.html", "apps/mobile/qa/uat-a2.yaml",
                "apps/mobile/qa/fixtures/a.csv", "docs/progress-photos/a.jpg", "docs/"}
        self.assertEqual(cs.uncovered(refs, tracked), {"docs/CLAUDE-NOTES.md", "apps/mobile/qa/uat-a2.yaml", "docs/"})


def job(name, status="completed", conclusion="success"):
    return {"name": name, "status": status, "conclusion": conclusion}


class RunKind(unittest.TestCase):
    def test_kinds(self):
        self.assertEqual(cs.run_kind([job("check"), job("database")]), "full")  # a run from before R-887
        self.assertEqual(cs.run_kind([job("scope"), job("inherit", conclusion="skipped"), job("check")]), "full")
        self.assertEqual(cs.run_kind([job("scope"), job("inherit", status="in_progress", conclusion=None)]), "light")
        self.assertEqual(cs.run_kind([job("scope", status="in_progress", conclusion=None)]), "unknown")


class Fake:
    """A made-up GitHub API: path prefix -> answer."""

    def __init__(self, answers):
        self.answers, self.asked = answers, []

    def __call__(self, path):
        self.asked.append(path)
        for k, v in self.answers.items():
            if path.startswith(k):
                return v(path) if callable(v) else v
        raise KeyError(path)


RUNS = {"workflow_runs": [
    {"id": 300, "head_sha": "later"}, {"id": 200, "head_sha": "notes1"}, {"id": 100, "head_sha": "code1"}]}


class Decide(unittest.TestCase):
    def fake(self, compare_now, compare_back, jobs):
        return Fake({"/compare/before...sha": compare_now, "/compare/code1...sha": compare_back,
                     "/actions/workflows/ci.yml/runs": RUNS,
                     "/actions/runs/200/jobs": {"jobs": jobs.get(200, [])},
                     "/actions/runs/100/jobs": {"jobs": jobs.get(100, [])}})

    def test_notes_push_inherits_the_last_full_run(self):
        f = self.fake({"status": "ahead", "files": files("docs/a.md")}, {"status": "ahead", "files": files("docs/a.md", "docs/b.md")},
                      {200: [job("scope"), job("inherit", status="in_progress", conclusion=None)], 100: [job("check")]})
        level, why, target = cs.decide("push", "before", "sha", "main", "250", fetch=f, sleep=lambda s: None)
        self.assertEqual((level, target), ("light", "100"), why)
        self.assertFalse(any(p.startswith("/actions/runs/300") for p in f.asked))  # a later push is never the target

    def test_code_since_the_last_full_run_is_full(self):
        f = self.fake({"status": "ahead", "files": files("docs/a.md")},
                      {"status": "ahead", "files": files("docs/a.md", "apps/mobile/src/x.ts")},
                      {200: [job("check")]})
        f.answers["/compare/notes1...sha"] = {"status": "ahead", "files": files("docs/a.md", "apps/mobile/src/x.ts")}
        self.assertEqual(cs.decide("push", "before", "sha", "main", "250", fetch=f, sleep=lambda s: None)[0], "full")

    def test_doubt_is_full(self):
        f = self.fake({"status": "diverged", "files": files("docs/a.md")}, {}, {})
        self.assertEqual(cs.decide("push", "before", "sha", "main", "250", fetch=f)[0], "full")
        self.assertEqual(cs.decide("pull_request", "before", "sha", "main", "250", fetch=f)[0], "full")
        self.assertEqual(cs.decide("push", cs.ZERO, "sha", "main", "250", fetch=f)[0], "full")
        self.assertEqual(cs.decide("push", "", "sha", "main", "250", fetch=f)[0], "full")
        code = self.fake({"status": "ahead", "files": files("apps/dashboard/src/a.ts")}, {}, {})
        self.assertEqual(cs.decide("push", "before", "sha", "main", "250", fetch=code)[0], "full")

    def test_no_full_run_found_is_full(self):
        f = self.fake({"status": "ahead", "files": files("docs/a.md")}, {},
                      {200: [job("scope"), job("inherit")], 100: [job("scope"), job("inherit")]})
        self.assertEqual(cs.decide("push", "before", "sha", "main", "250", fetch=f, sleep=lambda s: None)[0], "full")


class Inherit(unittest.TestCase):
    def test_wait_verdicts(self):
        dist = [{"name": "dashboard-dist", "expired": False}]
        self.assertEqual(cs.wait_verdict({"id": 1, "status": "in_progress"}, [])[0], "wait")
        self.assertEqual(cs.wait_verdict({"id": 1, "status": "completed", "conclusion": "failure"}, dist)[0], "no")
        self.assertEqual(cs.wait_verdict({"id": 1, "status": "completed", "conclusion": "cancelled"}, dist)[0], "no")
        self.assertEqual(cs.wait_verdict({"id": 1, "status": "completed", "conclusion": "success"}, [])[0], "no")
        self.assertEqual(cs.wait_verdict({"id": 1, "status": "completed", "conclusion": "success"},
                                         [{"name": "dashboard-dist", "expired": True}])[0], "no")
        self.assertEqual(cs.wait_verdict({"id": 1, "status": "completed", "conclusion": "success"}, dist)[0], "ok")

    def test_waits_then_passes_and_times_out(self):
        seq = iter([{"id": 7, "status": "in_progress"}, {"id": 7, "status": "completed", "conclusion": "success"}])
        f = Fake({"/actions/runs/7/artifacts": {"artifacts": [{"name": "dashboard-dist"}]},
                  "/actions/runs/7": lambda p: next(seq)})
        self.assertTrue(cs.inherit("7", fetch=f, sleep=lambda s: None, now=lambda: 0)[0])
        clock = iter(range(0, 10 ** 6, 600))
        f2 = Fake({"/actions/runs/7": {"id": 7, "status": "in_progress"}})
        ok, why = cs.inherit("7", fetch=f2, sleep=lambda s: None, now=lambda: next(clock))
        self.assertFalse(ok, why)


if __name__ == "__main__":
    unittest.main()
