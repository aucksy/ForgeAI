#!/usr/bin/env python3
"""Self-tests for scripts/ci/ci_scope.py (R-887 / T-14). No network, no git: made-up files, runs and jobs.

Run: python3 -m unittest discover -s scripts/ci -p 'test_ci_scope.py'   (ci.yml runs it)
"""
import os
import re
import sys
import unittest
from unittest import mock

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

    def test_a_quick_step_reads_declaration_is_not_a_read(self):
        """R-1099 12a A5.1: ci.yml's `READS:` lines declare what a quick step reads (it runs on every push, light or
        full), so the docs paths they name are not read by a heavy step."""
        line = '          READS: "scripts/ci/card_check.py docs/changes/ docs/qa/test-faults.jsonl"'
        self.assertEqual(cs.refs_in_line(".github/workflows/ci.yml", line), set())
        self.assertIn("docs/changes/x.json", cs.refs_in_line(".github/workflows/ci.yml", "  run: cat docs/changes/x.json"))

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


class PlansArePaperwork(unittest.TestCase):
    """R-1076 (openspec/changes/plans-are-paperwork): plans are paperwork, and the guard watches the plan folder."""

    def test_a_plan_push_is_paper(self):
        for n in ("openspec/changes/plans-are-paperwork/proposal.md", "openspec/changes/x/.openspec.yaml",
                  "openspec/config.yaml", "openspec/specs/test-trust/spec.md"):
            self.assertEqual(cs.kind(n), "paper", n)
        self.assertEqual(cs.classify(files("openspec/changes/x/tasks.md", "docs/changes/R-1076.json", "PROGRESS.md"))[0],
                         "paper")

    def test_a_plan_with_code_is_full(self):
        self.assertEqual(cs.classify(files("openspec/changes/x/tasks.md", "scripts/ci/ci_scope.py"))[0], "full")
        self.assertEqual(cs.classify([{"filename": "openspec/x.ts", "status": "renamed",
                                       "previous_filename": "apps/mobile/src/x.ts"}])[0], "full")

    def test_a_look_alike_folder_is_not_a_plan(self):
        for n in ("openspecs/a.md", "apps/openspec/a.ts", "apps/mobile/src/openspec.ts"):
            self.assertEqual(cs.kind(n), "full", n)

    def test_the_guard_asks_git_for_the_plan_folder(self):
        self.assertTrue(re.search(cs.GREP, "const p = join(ROOT, 'openspec', 'changes')"))
        self.assertTrue(re.search(cs.GREP, "readFileSync('openspec/config.yaml')"))

    def test_a_code_line_that_reads_a_plan_is_a_read(self):
        self.assertIn("openspec/changes/x/tasks.md", cs.refs_in_line(
            "apps/dashboard/test/a.test.ts", "const t = readFileSync(resolve(ROOT, 'openspec/changes/x/tasks.md'), 'utf8');"))
        self.assertIn("openspec/", cs.refs_in_line("apps/mobile/test/b.test.ts", "walk(join(ROOT, 'openspec'))"))
        self.assertIn("openspec/", cs.refs_in_line("deploy/panel/x.mjs", 'join(ROOT, "openspec", "specs", name)'))
        self.assertIn("openspec/config.yaml", cs.refs_in_line("tools/x.sh", "cat ../../openspec/config.yaml"))

    def test_a_comment_that_names_a_plan_is_not_a_read(self):
        self.assertEqual(cs.refs_in_line("apps/x.ts", "// see openspec/changes/plans-are-paperwork"), set())
        self.assertEqual(cs.refs_in_line("apps/x.ts", " * R-1076 (openspec/changes/x) explains why"), set())
        self.assertEqual(cs.refs_in_line("tools/x.sh", "# openspec/changes/x/tasks.md"), set())
        # critic B7: a note at the end of a code line cites a plan; it is not a read
        self.assertEqual(cs.refs_in_line(".github/workflows/x.yml", "  timeout-minutes: 5  # R-1 (openspec/changes/x)"), set())
        self.assertEqual(cs.refs_in_line("apps/x.ts", "const a = 1; // see openspec/changes/x/tasks.md"), set())
        self.assertEqual(cs.refs_in_line("apps/x.tsx", "  {/* R-1: openspec/changes/x */}"), set())
        self.assertEqual(cs.refs_in_line("tools/x.py", "x = 'openspec'  # a"), {"openspec/"})  # the read is before the note
        self.assertEqual(cs.refs_in_line("tools/x.sh", "cat openspec/config.yaml # print the rules"), {"openspec/config.yaml"})
        self.assertIn("openspec/", cs.refs_in_line("apps/x.test.ts", "glob.sync('openspec/**/*.md')"))  # a glob is no note

    def test_a_plan_read_by_code_and_not_listed_fails_the_guard(self):
        tracked = ["openspec/changes/x/tasks.md", "openspec/config.yaml", "apps/x.ts"]
        self.assertEqual(cs.uncovered({"openspec/changes/x/tasks.md", "openspec/"}, tracked),
                         {"openspec/changes/x/tasks.md", "openspec/"})
        self.assertEqual(cs.uncovered({"openspec/changes/gone.md"}, tracked), set())  # no such file: no read

    def test_every_top_level_folder_is_sorted(self):
        tracked = [".github/workflows/ci.yml", "apps/mobile/src/a.ts", "docs/a.md", "openspec/config.yaml",
                   "README.md", ".gitattributes"]
        self.assertEqual(cs.unsorted_dirs(tracked), [])
        self.assertEqual(cs.unsorted_dirs(tracked + ["newfolder/a.py", "newfolder/b/c.py"]), ["newfolder/"])
        self.assertTrue(set(cs.PAPER_DIRS).isdisjoint(cs.CODE_DIRS))

    def test_the_top_level_folders_of_17_dec_are_sorted(self):
        # git ls-tree -d --name-only origin/main on 17 Dec 2026 (89f52bfc3)
        tops = (".claude-plugin", ".github", ".maestro", "apps", "branding", "deploy", "docs", "marketing", "openspec",
                "packages", "plugins", "scripts", "supabase", "tools")
        self.assertEqual(cs.unsorted_dirs([t + "/x" for t in tops]), [])

    def test_a_plan_push_after_a_robot_landing_borrows_the_robots_check(self):
        # critic B1: the robot's own full check of a landed commit (workflow_dispatch on main) is borrowed like a push run
        plan = {"status": "ahead", "files": files("openspec/changes/x/tasks.md")}
        f = Fake({"/compare/before...sha": plan, "/compare/landed...sha": plan,
                  "/actions/workflows/ci.yml/runs": {"workflow_runs": [
                      {"id": 210, "head_sha": "merge", "event": "pull_request"},
                      {"id": 200, "head_sha": "landed", "event": "workflow_dispatch"}]},
                  "/actions/runs/200/jobs": {"jobs": [job("check")]}})
        level, why, target = cs.decide("push", "before", "sha", "main", "250", fetch=f, sleep=lambda s: None)
        self.assertEqual((level, target), ("light", "200"), why)
        self.assertFalse(any("event=push" in p for p in f.asked))
        self.assertFalse(any(p.startswith("/actions/runs/210") for p in f.asked))  # a pull request run is never read

    def test_a_pull_request_run_is_never_borrowed(self):
        plan = {"status": "ahead", "files": files("openspec/changes/x/tasks.md")}
        f = Fake({"/compare/before...sha": plan, "/compare/merge...sha": plan,
                  "/actions/workflows/ci.yml/runs": {"workflow_runs": [{"id": 200, "head_sha": "merge", "event": "pull_request"}]},
                  "/actions/runs/200/jobs": {"jobs": [job("check")]}})
        self.assertEqual(cs.decide("push", "before", "sha", "main", "250", fetch=f, sleep=lambda s: None)[0], "full")


class PaperDriftLands(unittest.TestCase):
    """R-1076: main moved only by paperwork (plans, notes, the fix-me list) never makes a green waiting branch test again.
    A fix-me list save with no build check of its own (a GITHUB_TOKEN push) is as green as the commit below it."""

    def setUp(self):
        import land
        self.land = land

    def test_a_fix_list_save_with_no_check_is_green_when_the_commit_below_passed(self):
        runs = {"tip": [], "mid": [{"status": "completed", "conclusion": "cancelled"}],
                "code": [{"status": "completed", "conclusion": "success"}]}
        self.assertEqual(self.land.main_check("tip", runs.get, {"tip": "mid", "mid": "code"}.get), "pass")

    def test_only_the_fix_list_is_looked_past(self):
        w = self.land.walk_past
        self.assertTrue(w(["docs/qa/fix-me.json"]))
        self.assertFalse(w(["docs/release/store-truth.json"]))  # critic B3: the store-claims check reads it
        self.assertFalse(w(["docs/qa/fix-me.json", "apps/mobile/src/x.ts"]))
        self.assertFalse(w([]))

    def test_papers_with_skip_ci_are_looked_past(self):
        """31 Dec 2026: three tracker lines with "[skip ci]" made one green branch test again three times."""
        w = self.land.skipped_paper
        self.assertTrue(w("Tracker: F676 [skip ci]\n\nbody", ["docs/OWNER-INBOX.md", "openspec/changes/x/proposal.md"]))
        self.assertTrue(w("Plan\n\n[ci skip]", ["PROGRESS.md"]))
        self.assertFalse(w("Tracker: F676", ["docs/OWNER-INBOX.md"]))  # its own check is still to come
        self.assertFalse(w("x [skip ci]", ["docs/OWNER-INBOX.md", "apps/mobile/src/x.ts"]))
        self.assertFalse(w("x [skip ci]", ["scripts/ci/land.py"]))
        self.assertFalse(w("x [skip ci]", ["docs/legal/terms.body.html"]))  # a unit test reads it
        self.assertFalse(w("x [skip ci]", ["docs/release/store-truth.json"]))
        self.assertFalse(w("x [skip ci]", []))
        self.assertFalse(w(None, ["docs/x.md"]))

    def test_the_parent_of_a_skipped_paper_commit_is_asked(self):
        answers = {"rev-parse": "below", "diff": "docs/OWNER-INBOX.md\n", "log": "Tracker [skip ci]"}
        with mock.patch.object(self.land, "git", lambda *a, **k: answers[a[0]]):
            self.assertEqual(self.land.fix_list_parent("tip"), "below")
            answers["log"] = "Tracker"
            self.assertIsNone(self.land.fix_list_parent("tip"))
            answers.update(log="Fix [skip ci]", diff="docs/OWNER-INBOX.md\ndeploy/panel/worker.js\n")
            self.assertIsNone(self.land.fix_list_parent("tip"))

    def test_any_other_commit_with_no_check_is_not_green(self):
        self.assertEqual(self.land.main_check("tip", {"tip": [], "code": []}.get, {"tip": "code"}.get), "no")
        self.assertEqual(self.land.main_check("tip", {"tip": []}.get, {}.get), "no")

    def test_a_running_check_is_waited_for(self):
        self.assertEqual(self.land.main_check("tip", {"tip": [{"status": "in_progress"}]}.get, {}.get), "wait")
        self.assertEqual(self.land.main_check("tip", {"tip": [], "code": [{"status": "queued"}]}.get,
                                              {"tip": "code"}.get), "wait")

    def test_a_red_check_is_not_green(self):
        self.assertEqual(self.land.main_check("tip", {"tip": [], "code": [{"status": "completed", "conclusion": "failure"}]}.get,
                                              {"tip": "code"}.get), "no")

    def test_the_walk_ends(self):
        asked = []
        self.assertEqual(self.land.main_check("c0", lambda s: asked.append(s) or [], lambda s: s + "^"), "no")
        self.assertEqual(len(asked), self.land.MAX_PAPER_WALK)

    def test_the_robot_waits_for_main_instead_of_testing_again(self):
        h = self.land.hold_for_main
        self.assertEqual(h("rebase", "wait"), "wait")
        self.assertEqual(h("rebase", "no"), "rebase")  # main red or unknown: test again
        self.assertEqual(h("rebase", None), "rebase")  # code drift: test again
        self.assertEqual(h("phones_red", "wait"), "phones_red")  # critic C3: red phones still show
        self.assertEqual(h("rebase_land", "pass"), "rebase_land")
        d = self.land.decide
        self.assertEqual(d("pass", False, True, True, False, 0, 0), "rebase_land")
        self.assertEqual(d("pass", False, True, False, False, 0, 0), "rebase")

    def test_a_second_branch_never_lands_untested_on_a_main_this_run_moved(self):
        a = self.land.after_move  # critic A1
        self.assertEqual(a("rebase_land", "m1", "m1"), "rebase_land")
        self.assertEqual(a("rebase_land", "m1", "m2"), "rebase")
        self.assertEqual(a("land", "m1", "m2"), "land")  # a fast-forward push fails by itself when main moved
        self.assertEqual(a("wait", "m1", "m2"), "wait")


if __name__ == "__main__":
    unittest.main()
