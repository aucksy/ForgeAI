#!/usr/bin/env python3
"""Self-tests for the quick checks in the cloud (F614): quick_check.py, its part of prepush_fast.py, quick-check.yml.
Seconds; no network, no push.

Run: python3 -m unittest discover -s scripts/ci -p 'test_quick_check.py'
"""
import contextlib
import io
import os
import re
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import prepush_fast as pf  # noqa: E402
import e2e_names as en  # noqa: E402
import quick_check as qc  # noqa: E402

SHA, BASE, OTHER, ZERO = "a" * 40, "b" * 40, "c" * 40, "0" * 40


def run(i=1, **k):
    r = {"id": i, "head_sha": SHA, "event": "push", "path": qc.WORKFLOW, "head_branch": "check/x", "status": "completed",
         "conclusion": "success", "created_at": f"2026-12-24T10:00:{i:02d}Z", "head_repository": {"full_name": qc.REPO}}
    r.update(k)
    return r


def github(runs, sha=SHA, base=BASE, job="success", notes=None):
    """A stand-in for `gh api` that answers from these runs."""
    def get(path):
        if "/annotations" in path:
            return notes if notes is not None else [{"title": qc.TITLE, "message": f"sha={sha} base={base}"}]
        if "/jobs" in path:
            return {"jobs": [{"id": 7, "name": "quick", "conclusion": job}]}
        return {"workflow_runs": runs}
    return get


class Proof(unittest.TestCase):
    def why(self, *a, **k):
        why, got = qc.missing_proof(SHA, BASE, "land/", github(*a, **k))
        self.assertTrue((why is None) != (got is None))
        return why

    def test_a_green_check_of_this_commit_and_base_is_a_proof(self):
        self.assertEqual(qc.missing_proof(SHA, BASE, "land/", github([run(5)])), (None, 5))

    def test_a_check_for_one_kind_of_branch_is_no_proof_for_another(self):
        for name, kind in (("check/x", "land/"), ("check/try/x", "try/"), ("check/build/x", "build/"),
                           ("check/lab/x", "lab/")):
            for other in qc.TARGETS:
                why, got = qc.missing_proof(SHA, BASE, other, github([run(5, head_branch=name)]))
                self.assertEqual(got, 5 if other == kind else None, (name, other, why))
        self.assertIsNone(qc.missing_proof(SHA, BASE, None, github([run(5)]))[1])

    def test_what_a_check_branch_stands_for(self):
        for name, want in (("check/x", "land/x"), ("check/a/b", "land/a/b"), ("check/lab/x", "lab/x"),
                           ("check/release-1.2", None), ("land/x", None), ("main", None)):
            self.assertEqual(qc.pushed_as(name), want, name)
        for to in qc.TARGETS:
            self.assertEqual(qc.pushed_as(qc.check_branch(to, "x")), to + "x")

    def test_no_check(self):
        self.assertIn("no quick check", self.why([]))

    def test_red_cancelled_timed_out_skipped(self):
        for c in ("failure", "cancelled", "timed_out", "skipped", "neutral", "startup_failure", None):
            self.assertIn("is " + str(c), self.why([run(conclusion=c)]), c)

    def test_still_running(self):
        for s in ("queued", "in_progress"):
            self.assertIn("still runs", self.why([run(status=s, conclusion=None)]))

    def test_the_newest_check_decides(self):
        self.assertIn("is failure", self.why([run(1), run(2, conclusion="failure")]))
        self.assertIsNone(self.why([run(1, conclusion="failure"), run(2)]))

    def test_a_check_of_another_commit(self):
        self.assertIn("no quick check", self.why([run(head_sha=OTHER)]))
        self.assertIn("left no proof", self.why([run()], sha=OTHER))

    def test_a_check_on_an_old_base(self):
        self.assertIn("another point of main", self.why([run()], base=OTHER))

    def test_another_workflow_branch_start_or_repository(self):
        for k in ({"path": ".github/workflows/ci.yml"}, {"head_branch": "land/x"}, {"event": "pull_request"},
                  {"head_repository": {"full_name": "stranger/ForgeAI"}}, {"head_repository": None}):
            self.assertIn("no quick check", self.why([run(**k)]), k)

    def test_a_green_run_with_no_green_job_or_no_note(self):
        self.assertIn("no green", self.why([run()], job="skipped"))
        for notes in ([], [{"title": "other", "message": f"sha={SHA} base={BASE}"}],
                      [{"title": qc.TITLE, "message": f"sha={SHA} base="}]):
            self.assertIn("left no proof", self.why([run()], notes=notes))

    def test_no_internet_no_gh_or_a_strange_answer(self):
        def fails(e):
            def get(path):
                raise e
            return get
        for e in (subprocess.TimeoutExpired("gh", 20), FileNotFoundError("gh"), RuntimeError("no such host"),
                  ValueError("not JSON")):
            why, got = qc.missing_proof(SHA, BASE, "land/", fails(e))
            self.assertIn("no answer", why)
            self.assertIsNone(got)
        self.assertIn("no answer", qc.missing_proof(SHA, BASE, "land/", lambda p: {"message": "Not Found"})[0])

    def test_the_note_is_what_the_hook_reads(self):
        text = qc.proof_note(SHA, BASE).split("::", 2)[2]
        self.assertEqual(qc.NOTE.match(text).groups(), (SHA, BASE))

    def test_which_pushes_may_use_it(self):
        for b in ("land/x", "try/x", "build/x", "lab/x"):
            self.assertTrue(qc.may_use_proof("refs/heads/" + b), b)
        for r in ("refs/heads/main", "refs/heads/master", "refs/heads/land/release-1.2.3", "refs/heads/check/x",
                  "refs/heads/plan/x", "refs/tags/land/x", "land/x"):
            self.assertFalse(qc.may_use_proof(r), r)


class Hook(unittest.TestCase):
    """The laptop's push check (prepush_fast.check_push) with every slow part replaced by one that is counted."""

    def go(self, ref, proof=("no quick check of this commit", None), problems=(), hold=None, cloud=False, skipped=(),
           git=None, fetch=False):
        calm = git or (lambda *a, **k: {"merge-base": BASE, "rev-parse": SHA}.get(a[0], ""))
        self.ran, self.asked = [], []
        steps = lambda *a, **k: (self.ran.append(k), (list(problems), list(skipped)))[1]  # noqa: E731
        asked = lambda *a, **k: (self.asked.append(a), proof)[1]  # noqa: E731
        self.push = {"sha": SHA, "ref": "refs/heads/" + ref, "remote_sha": ZERO}
        real, out = subprocess.run, io.StringIO()
        yes = lambda cmd, **k: types.SimpleNamespace(returncode=0, stdout="", stderr="") \
            if "direct-check" in cmd else real(cmd, **k)  # noqa: E731
        with contextlib.redirect_stdout(out), mock.patch.object(qc, "missing_proof", asked), \
                mock.patch.object(pf.subprocess, "run", yes), mock.patch.multiple(
                    pf, git=calm, must_git=calm, run_steps=steps, run_syntax=lambda *a, **k: [],
                    run_extra=lambda *a, **k: [], run_alone=lambda *a, **k: ([], []), cached=lambda k: False,
                    remember=lambda k: None, unknown_hold=lambda *a: hold):
            code = pf.check_push(self.push, sys.executable, "", fetch=fetch, cloud=cloud)
        self.out = out.getvalue()
        return code

    def test_a_check_branch_runs_nothing_here(self):
        def no_git(*a, **k):
            raise AssertionError("git was asked")
        self.assertEqual(self.go("check/x", git=no_git, fetch=True), 0)
        self.assertEqual((self.ran, self.asked, self.push["where"]), ([], [], "cloud"))

    def test_a_proof_skips_the_steps_and_names_its_run(self):
        for b in ("land/x", "try/x", "build/x", "lab/x"):
            self.assertEqual(self.go(b, proof=(None, 99)), 0)
            self.assertEqual((self.ran, self.asked, self.push["where"]), ([], [(SHA, BASE, b[:-1])], "cloud"), b)
            self.assertIn("99", self.out)

    def test_no_proof_runs_the_steps_here_and_they_decide(self):
        for why in ("quick check 1 is failure", "GitHub gave no answer (TimeoutExpired: gh)"):
            self.assertEqual(self.go("land/x", proof=(why, None)), 0)
            self.assertEqual((len(self.ran), self.push["where"]), (1, "laptop"))
            self.assertIn(why, self.out)
            self.assertEqual(self.go("land/x", proof=(why, None), problems=["a red step"]), 1)

    def test_main_and_a_release_never_ask(self):
        for b in ("main", "land/release-1.2.3", "plan/x"):
            self.assertEqual(self.go(b, proof=(None, 99), problems=["a red step"]), 1, b)
            self.assertEqual((len(self.ran), self.asked), (1, []), b)

    def test_code_straight_to_main_is_refused_as_before(self):
        real = subprocess.run
        no = lambda cmd, **k: types.SimpleNamespace(returncode=2, stdout="refused", stderr="") \
            if "direct-check" in cmd else real(cmd, **k)  # noqa: E731
        calm = lambda *a, **k: BASE  # noqa: E731
        with contextlib.redirect_stdout(io.StringIO()), mock.patch.multiple(pf, git=calm, must_git=calm), \
                mock.patch.object(pf.subprocess, "run", no), \
                mock.patch.object(qc, "missing_proof", side_effect=AssertionError("asked")):
            code = pf.check_push({"sha": SHA, "ref": "refs/heads/main", "remote_sha": ZERO}, sys.executable, "", False)
        self.assertEqual(code, 2)

    def test_the_fault_log_hold_comes_before_the_proof(self):
        self.assertEqual(self.go("land/x", proof=(None, 99), hold="Unexplained test reds"), 1)
        self.assertEqual(self.asked, [])

    def test_the_cloud_never_reads_a_proof_and_skips_nothing(self):
        self.assertEqual(self.go("land/x", cloud=True), 0)
        self.assertEqual((self.asked, self.ran[0]["timeout"]), ([], pf.CLOUD_TIMEOUT))
        self.assertEqual(self.go("land/x", cloud=True, skipped=["Slow step"]), 1)
        self.assertIn("Slow step: did not run to its end", self.out)
        self.assertEqual(self.go("land/x", skipped=["Slow step"]), 0)  # the laptop: as before

    def test_the_cloud_checks_all_commits_since_main_for_every_kind(self):
        seen = []
        with mock.patch.object(pf, "ci_before", side_effect=lambda *a, **k: (seen.append(k["forced"]), BASE)[1]):
            for b in ("land/x", "lab/x"):
                self.assertEqual(self.go(b, cloud=True), 0)
        self.assertEqual(seen, [True, True])

    def test_the_cloud_is_red_when_the_range_is_unknown(self):
        def no_base(*a, **k):
            if a[0] == "merge-base":
                raise RuntimeError("git merge-base: error")
            return SHA
        with self.assertRaises(RuntimeError):
            self.go("land/x", cloud=True, git=no_base)


class Cloud(unittest.TestCase):
    def push(self, topic, code):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), mock.patch.object(pf, "check_push", return_value=code) as cp, \
                mock.patch.object(pf, "must_git", lambda *a, **k: BASE if a[0] == "merge-base" else SHA):
            got = pf.cloud_push(topic, "python3", "node")
        return got, out.getvalue(), cp

    def test_the_note_comes_only_after_a_clean_check(self):
        code, out, cp = self.push("x", 0)
        self.assertEqual(code, 0)
        self.assertIn(qc.proof_note(SHA, BASE), out)
        self.assertEqual(cp.call_args.args[0]["ref"], "refs/heads/land/x")
        self.assertTrue(cp.call_args.kwargs["cloud"])
        self.assertEqual(self.push("lab/x", 0)[2].call_args.args[0]["ref"], "refs/heads/lab/x")
        code, out, _ = self.push("x", 1)
        self.assertEqual((code, qc.TITLE in out), (1, False))

    def test_a_strange_branch_name_is_red(self):
        for t in ("x'; echo 1; '", "", "-x", "release-1.2"):
            code, out, cp = self.push(t, 0)
            self.assertEqual((code, qc.TITLE in out, cp.called), (1, False, False), t)

    def test_javascript_is_installed_only_for_javascript_tests(self):
        for f in ("apps/mobile/test/a.test.ts", "deploy/hq/a.test.mjs", "deploy/panel/helpArticles.js"):
            self.assertTrue(pf.needs_js(["docs/x.md", f]), f)
        self.assertFalse(pf.needs_js(["apps/mobile/src/a.ts", "scripts/ci/test_a.py"]))

    def test_the_panel_typecheck_runs_only_for_what_it_reads(self):
        for f in ("apps/dashboard/src/crm/ui/forms/MemberFormSheet.tsx", "apps/dashboard/test/crm/a.test.ts",
                  "apps/dashboard/tsconfig.app.json", "packages/theme/src/index.ts", "deploy/panel/gymPage.js",
                  "package-lock.json", "deploy/panel/gymPage.d.ts", "deploy/panel/wrangler.jsonc",
                  "apps/dashboard/public/join.html", "apps/dashboard/e2e/support.mjs"):
            self.assertTrue(pf.needs_panel(["docs/x.md", f]), f)
        self.assertFalse(pf.needs_panel(["apps/dashboard/e2e/a.spec.ts", "apps/dashboard/e2e-live/b.mjs", "docs/a.json",
                                         "apps/dashboard/README.md", "apps/mobile/src/a.ts", "scripts/ci/test_a.py",
                                         "deploy/panel/test/a.test.mjs", "apps/mobile/package.json"]))

    def test_the_app_typecheck_runs_only_for_what_it_reads(self):
        for f in ("apps/mobile/src/a.ts", "apps/mobile/app/_layout.tsx", "apps/mobile/test/a.test.ts",
                  "apps/mobile/src/data/a.json", "apps/mobile/tsconfig.json", "apps/mobile/package.json",
                  "apps/mobile/vitest.config.ts", "packages/theme/src/index.ts", "package-lock.json",
                  "supabase/functions/plus-check/verdict.ts"):
            self.assertTrue(pf.needs_app(["docs/x.md", f]), f)
        self.assertFalse(pf.needs_app(["apps/mobile/android/app/build.gradle", "apps/mobile/android/a.json",
                                       "apps/mobile/qa/a.json", "apps/dashboard/src/a.ts", "deploy/panel/worker.js",
                                       "docs/a.json", "supabase/migrations/0001_a.sql", "scripts/ci/test_a.py"]))

    def test_the_app_tests_run_for_the_app_and_for_what_they_read(self):
        reads = ["readFileSync(join(root, 'docs/legal/privacy.md'))", "readdirSync('supabase/migrations')",
                 "const shell = read('apps/dashboard/src/crm/Shell.tsx');"]
        for f in ("apps/mobile/src/a.ts", "packages/theme/src/memberPlan.ts", "docs/legal/privacy.md",
                  "supabase/migrations/0240_new.sql", "apps/dashboard/src/crm/Shell.tsx"):
            self.assertTrue(pf.needs_app_tests(["docs/x.md", f], reads), f)
        for f in ("scripts/ci/x.py", "docs/x.md", "README.md", "apps/dashboard/src/crm/Other.tsx", "apps/mobile/qa/a.yaml"):
            self.assertFalse(pf.needs_app_tests([f], reads), f)

    def test_the_server_tests_run_for_what_they_read(self):
        for f in ("deploy/panel/payAngles.test.mjs", "deploy/panel/selfJoin.js", "deploy/hq/push.js", "deploy/mail/a.js",
                  "apps/hq/src/a.js", "apps/dashboard/public/join-online.html", "packages/theme/src/index.ts",
                  "scripts/watch/a.mjs", "package-lock.json"):
            self.assertTrue(pf.needs_server(["docs/x.md", f]), f)
        self.assertFalse(pf.needs_server(["docs/a.json", "apps/mobile/src/a.ts", "scripts/ci/test_a.py",
                                          "supabase/migrations/0001_a.sql"]))
        out = io.StringIO()
        with contextlib.redirect_stdout(out), mock.patch.object(
                pf, "must_git", lambda *a, **k: BASE if a[0] == "merge-base" else "deploy/hq/gone.js"):
            self.assertEqual(pf.main(["--cloud-server"]), 0)
        self.assertEqual(out.getvalue(), "true\n")

    def test_changed_browser_tests_run_alone_up_to_the_limit(self):
        files = ["docs/a.md", "apps/dashboard/e2e/support.mjs", "apps/dashboard/e2e-live/x.spec.mjs", "apps/mobile/test/a.spec.ts",
                 "apps/dashboard/e2e/a;b.spec.mjs"] + [f"apps/dashboard/e2e/t{i}-uat.spec.mjs" for i in range(6)]
        run_, left = qc.browser_tests(files)
        self.assertEqual((run_[0], len(run_), left), ("e2e/t0-uat.spec.mjs", qc.BROWSER_MAX, ["e2e/t5-uat.spec.mjs"]))
        for changed, want in ((files, " ".join(run_)), (["docs/a.md"], "")):
            out = io.StringIO()
            with contextlib.redirect_stdout(out), mock.patch.object(
                    pf, "must_git", lambda *a, **k: BASE if a[0] == "merge-base" else "\n".join(changed)):
                self.assertEqual(pf.main(["--cloud-browser"]), 0)
            self.assertEqual(out.getvalue(), want + "\n")
        self.assertIn("NOT RUN, and changed by you: e2e/t5-uat.spec.mjs.", qc.not_run(None, files))
        self.assertNotIn("changed by you", qc.not_run(None, files[:8]))

    def test_a_removed_or_renamed_app_file_starts_it_too(self):
        asked = []
        def git(*a, **k):
            asked.append(a)
            return BASE if a[0] == "merge-base" else "apps/mobile/src/gone.ts"
        out = io.StringIO()
        with contextlib.redirect_stdout(out), mock.patch.object(pf, "must_git", git):
            self.assertEqual(pf.main(["--cloud-app"]), 0)
        self.assertEqual(out.getvalue().strip(), "true")
        self.assertIn("--no-renames", asked[-1])
        self.assertFalse([x for x in asked[-1] if "diff-filter" in x], asked[-1])

    def test_a_removed_or_renamed_panel_file_starts_it_too(self):
        asked = []
        def git(*a, **k):
            asked.append(a)
            return BASE if a[0] == "merge-base" else "apps/dashboard/src/gone.ts"
        out = io.StringIO()
        with contextlib.redirect_stdout(out), mock.patch.object(pf, "must_git", git):
            self.assertEqual(pf.main(["--cloud-panel"]), 0)
        self.assertEqual(out.getvalue().strip(), "true")
        self.assertIn("--no-renames", asked[-1])
        self.assertFalse([x for x in asked[-1] if "diff-filter" in x], asked[-1])

    def test_more_changed_tests_run_alone_in_the_cloud(self):
        files = [f"apps/mobile/test/{i}.test.ts" for i in range(8)]
        self.assertEqual(len(pf.alone_plan(files, True, True)["run"]), 1)
        plan = pf.alone_plan(files, True, True, pf.CLOUD_VITEST)
        self.assertEqual((len(plan["run"]), len(plan["left"])), (pf.CLOUD_VITEST, 8 - pf.CLOUD_VITEST))

    def test_an_extra_line_that_does_not_finish_is_red_only_in_the_cloud(self):
        for strict, want in ((True, 1), (False, 0)):
            with contextlib.redirect_stdout(io.StringIO()), mock.patch.object(pf, "run_capture", return_value=(None, "")), \
                    mock.patch.object(pf, "extra_plan", return_value=(["python3 x.py"], [])):
                got = pf.run_extra(ROOT, [], "python3", "", BASE, SHA, quick_names=[], strict=strict)
            self.assertEqual(len(got), want)


class Workflow(unittest.TestCase):
    def setUp(self):
        import yaml
        with open(os.path.join(ROOT, *qc.WORKFLOW.split("/")), encoding="utf-8") as f:
            self.text = f.read()
        self.wf = yaml.safe_load(self.text)

    def test_only_a_push_to_check_starts_it(self):
        self.assertEqual(self.wf.get("on", self.wf.get(True)), {"push": {"branches": [qc.CHECK + "**"]}})

    def test_it_may_only_read_and_gets_no_secret(self):
        self.assertEqual(self.wf["permissions"], {"contents": "read"})
        self.assertNotIn("permissions", self.wf["jobs"][qc.JOB])
        self.assertNotIn("secrets", self.text)

    def test_two_linux_jobs_and_the_name_the_hook_reads(self):
        self.assertEqual(list(self.wf["jobs"]), [qc.JOB, "app-tests"])
        self.assertEqual(self.wf["jobs"][qc.JOB]["name"], qc.JOB)
        for j in self.wf["jobs"].values():
            self.assertTrue(j["runs-on"].startswith("ubuntu"))
            self.assertNotIn("needs", j)  # side by side: nobody waits longer

    def test_a_newer_push_stops_the_older_check(self):
        self.assertEqual(self.wf["concurrency"], {"group": "quick-check-${{ github.ref }}", "cancel-in-progress": True})

    def test_no_step_can_hide_a_red(self):
        for j in self.wf["jobs"].values():
            self.assertNotIn("continue-on-error", j)
            for s in j["steps"]:
                self.assertNotIn("continue-on-error", s)
                self.assertNotIn("|| true", s.get("run", ""))
        self.assertIn("prepush_fast.py --cloud ", self.wf["jobs"][qc.JOB]["steps"][-1]["run"])

    def test_the_job_ends_before_the_command_gives_up(self):
        for j in self.wf["jobs"].values():
            self.assertLess(j["timeout-minutes"] * 60, qc.GIVE_UP)

    def test_the_app_tests_are_the_ones_of_the_big_check(self):
        import yaml
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            big = next(s for s in yaml.safe_load(f)["jobs"]["mobile"]["steps"] if s.get("name") == "Unit tests (mobile)")
        steps = {s.get("name"): s for s in self.wf["jobs"]["app-tests"]["steps"]}
        mine = steps["Unit tests (member app)"]
        self.assertEqual([mine[k] for k in ("run", "working-directory")], [big[k] for k in ("run", "working-directory")])
        for name in ("Set up Node", "Install JS dependencies", "Exercise pictures (RepDB, fetched at build time)",
                     "Unit tests (member app)"):
            self.assertEqual(steps[name]["if"], "${{ steps.range.outputs.tests == 'true' }}", name)
        self.assertIn("prepush_fast.py --cloud-app-tests", steps["Main and the history"]["run"])

    def test_changed_browser_tests_run_as_in_the_big_check(self):
        steps = self.wf["jobs"][qc.JOB]["steps"]
        step = next(s for s in steps if s.get("name") == "Changed browser tests (gym panel)")
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            big = f.read()
        for ln in step["run"].strip().splitlines()[:2]:
            self.assertIn(ln, big)
        self.assertIn("steps.range.outputs.browser != ''", step["if"])
        for need in ("Install JS dependencies", "Exercise pictures (RepDB, fetched at build time)"):
            self.assertIn("steps.range.outputs.browser != ''", next(s for s in steps if s.get("name") == need)["if"])

    def test_the_panel_and_app_checks_are_the_ones_of_the_big_check(self):
        import yaml
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            big = [s for j in yaml.safe_load(f)["jobs"].values() for s in j.get("steps", [])]
        for mine, theirs, part in (("Typecheck (gym panel)", "Typecheck (dashboard/CRM)", "panel"),
                                   ("Unit tests (gym panel)", "Unit tests (dashboard/CRM)", "panel"),
                                   ("Typecheck (member app)", "Typecheck (mobile)", "app"),
                                   ("Unit tests (panel server)", "Panel Worker tests", "server"),
                                   ("Unit tests (HQ server)", "HQ Worker and page tests", "server")):
            step = next(s for s in self.wf["jobs"][qc.JOB]["steps"] if s.get("name") == mine)
            same = next(s for s in big if s.get("name") == theirs)
            self.assertEqual([step.get(k) for k in ("run", "working-directory")],
                             [same.get(k) for k in ("run", "working-directory")])
            self.assertIn(f"steps.range.outputs.{part} == 'true'", step["if"])
            for need in ("Install JS dependencies", "Exercise pictures (RepDB, fetched at build time)"):
                got = next(s for s in self.wf["jobs"][qc.JOB]["steps"] if s.get("name") == need)
                self.assertIn(f"steps.range.outputs.{part} == 'true'", got["if"])


class Command(unittest.TestCase):
    jobs = [{"id": 7, "name": qc.JOB, "conclusion": "failure"}]

    readers = []
    found = {}

    def go(self, argv, answer=None, pushed=0, why=None):
        calls, out = [], io.StringIO()
        real = lambda cmd, **k: (calls.append(cmd), types.SimpleNamespace(returncode=pushed))[1]  # noqa: E731
        with contextlib.redirect_stdout(out), mock.patch.object(qc.subprocess, "run", real), \
                mock.patch.object(qc, "text_tests", lambda root, base: self.readers), \
                mock.patch.object(qc, "base_rule", lambda root, base, script: self.found.get(script, [])), \
                mock.patch.object(qc, "git", lambda *a: "" if a[0] == "status" else SHA), \
                mock.patch.object(qc, "wait", lambda sha, kind: answer), mock.patch.object(qc, "log_row") as self.log, \
                mock.patch.object(qc, "missing_proof", lambda s, b, k: (why, None)), \
                mock.patch.object(qc, "run_jobs", lambda r: self.jobs), \
                mock.patch.object(qc, "gh_text", lambda p, t=0: "the push is stopped\n- Words\n##[error]Process completed with exit code 1."):
            code = qc.main(argv)
        return code, out.getvalue(), calls

    def test_a_new_test_that_reads_our_code_as_text_stops_the_push(self):
        """TF-624 (31 Dec 2026): a cloud check of 7 minutes went red on a rule that takes 7 seconds here."""
        self.readers = ["apps/mobile/test/a.test.ts"]
        code, out, calls = self.go(["t"], run())
        self.assertEqual((code, calls), (2, []))
        self.assertIn("NOT PUSHED: more tests read our code as text than before: apps/mobile/test/a.test.ts.", out)
        self.readers = None  # this laptop cannot tell: the cloud asks the same rule
        code, out, calls = self.go(["t"], run())
        self.assertEqual((code, len(calls)), (0, 1))
        self.assertIn("were not looked at here", out)

    def test_a_rule_that_needs_the_start_commit_stops_the_push(self):
        """TF-633, TF-634 (31 Dec 2026): two cloud checks of 10 minutes went red on rules that this laptop can ask itself."""
        for _what, script in qc.BASE_RULES:
            self.found = {script: ["what is wrong"]}
            code, out, calls = self.go(["t"], run())
            self.assertEqual((code, calls), (2, []), script)
            self.assertIn("what is wrong. Repair, commit, run this again.", out)
            self.found = {script: None}  # this laptop cannot tell: the cloud asks the same rule
            code, out, calls = self.go(["t"], run())
            self.assertEqual((code, len(calls)), (0, 1), script)
            self.assertIn("were not looked at here; the cloud looks at them.", out)

    def test_a_rule_gets_the_start_commit_and_its_finds_are_read(self):
        for code, text, want in ((1, "::error::a.yaml: tap\nmore", ["a.yaml: tap"]), (1, "1 problem(s).\n- commit x", ["commit x"]),
                                 (0, "- a report", []), (2, "crash", None),
                                 # TF-665 (1 Jan 2027): flow_weaken.py names the file first
                                 (1, "qa/u.yaml:72: fewer checks than main (16 -> 14)\nA changed flow asks for less.",
                                  ["qa/u.yaml:72: fewer checks than main (16 -> 14)"])):
            with mock.patch.object(qc.subprocess, "run", return_value=mock.Mock(returncode=code, stdout=text, stderr="")) as r:
                self.assertEqual(qc.base_rule(ROOT, BASE, "x.py"), want)
                self.assertEqual(r.call_args[0][0][1:], ["scripts/ci/x.py", "--base", BASE])
        with mock.patch.object(qc.subprocess, "run", side_effect=OSError):
            self.assertIsNone(qc.base_rule(ROOT, BASE, "x.py"))

    def test_the_rule_is_asked_with_the_folder_and_the_base(self):
        import changed_words_guard as g
        with mock.patch.object(g, "run_readers", lambda root, base: [str(root), base]):
            self.assertEqual(qc.text_tests(ROOT, BASE), [str(Path(ROOT)), BASE])
        with mock.patch.object(g, "run_readers", side_effect=OSError):
            self.assertIsNone(qc.text_tests(ROOT, BASE))

    def test_pass_pushes_only_to_check_and_prints_the_next_push(self):
        self.assertEqual(self.go(["topic"], run())[2], [["git", "push", "--no-thin", "origin", f"+{SHA}:refs/heads/check/topic"]])
        code, out, calls = self.go(["topic", "--to", "try"], run())
        self.assertEqual(code, 0)
        self.assertEqual(calls, [["git", "push", "--no-thin", "origin", f"+{SHA}:refs/heads/check/try/topic"]])
        self.assertIn(f"git push --no-thin origin {SHA}:refs/heads/try/topic", out)
        self.assertNotIn("NOTE", out)

    def test_pass_names_what_it_did_not_run(self):
        out = self.go(["t"], run())[1]
        self.assertIn("NOT RUN here: the unchanged browser tests, the member app's unit tests in other time zones", out)
        self.assertNotIn("Skipped", out)
        text = qc.not_run([{"name": "Typecheck (member app)", "conclusion": "skipped"},
                           {"name": "Unit tests (gym panel)", "conclusion": "success"},
                           {"name": "Install JS dependencies", "conclusion": "skipped"}])
        self.assertTrue(text.endswith("Skipped, because no file of that part changed: Typecheck (member app)."), text)

    def test_pass_says_when_the_laptop_will_check_again(self):
        self.assertIn("still run the checks on the laptop: old base", self.go(["t"], run(), why="old base")[1])

    def test_red_names_the_fault_and_prints_no_push(self):
        for c in ("failure", "cancelled"):
            code, out, _ = self.go(["topic"], run(conclusion=c))
            self.assertEqual(code, 1)
            self.assertIn("- Words", out)
            self.assertNotIn("git push", out)
            self.assertEqual(self.log.call_args.kwargs["result"], "refused")

    def test_a_red_app_test_is_shown_when_the_quick_job_is_green(self):
        read = []
        self.jobs = [{"id": 7, "name": qc.JOB, "conclusion": "success"},
                     {"id": 8, "name": "app-tests", "conclusion": "failure"}]
        with mock.patch.object(qc, "failed_part", lambda log: read.append(log) or "FAIL test/a.test.ts"):
            code, out, _ = self.go(["topic"], run(conclusion="failure"))
        self.assertEqual((code, len(read)), (1, 1))
        self.assertIn("FAIL test/a.test.ts", out)

    def test_no_answer_and_a_refused_push(self):
        self.assertEqual(self.go(["topic"], None)[0], 3)
        self.assertEqual(self.go(["topic"], run(), pushed=1)[0], 2)

    def test_a_wrong_name_or_goal_pushes_nothing(self):
        for argv in ([], ["a", "b"], ["-x"], ["release-1.2"], ["x", "--to", "main"], ["x", "--to"], ["a b"], ["lab/x"],
                     ["land/x"], ["a/b"], ["lab"], ["land"]):
            code, _, calls = self.go(argv, run())
            self.assertEqual((code, calls), (2, []), argv)

    def test_the_big_checks_start_only_after_a_pass(self):
        """TF-526 (28 Dec 2026): a big check started beside the quick one went red on five small rules."""
        for answer, code, starts in ((run(), 0, 1), (run(conclusion="failure"), 1, 0),
                                     (run(conclusion="cancelled"), 1, 0), (None, 3, 0)):
            with mock.patch.object(qc, "start_big", return_value=(None, ["ci.yml"])) as big:
                got, out, _ = self.go(["t", "--then", "ci.yml"], answer)
            self.assertEqual((got, big.call_count), (code, starts), answer)
            self.assertEqual("STARTED on check/t: ci.yml." in out, starts == 1)
            self.assertEqual("NOT STARTED, because the quick check is not green: ci.yml" in out, code == 1)
        with mock.patch.object(qc, "start_big") as big:
            self.go(["t"], run())
        self.assertEqual(big.call_count, 0)

    def test_then_takes_only_the_big_checks_and_never_a_phone_or_a_release(self):
        for bad in ("qa-device.yml", "ios.yml", "release.yml", "ci.yml,qa-device.yml", ""):
            self.assertEqual(self.go(["t", "--then", bad], run())[::2], (2, []), bad)
        self.assertEqual(self.go(["t", "--then"], run())[::2], (2, []))

    def test_a_big_check_starts_only_on_the_commit_that_passed(self):
        def big(head, codes=(0, 0)):
            started, left = [], list(codes)
            get = head if callable(head) else lambda p: {"object": {"sha": head}}
            return qc.start_big(["ci.yml", "wear-build.yml"], "check/t", SHA, get,
                                lambda n: (started.append(n), left.pop(0))[1]), started
        self.assertEqual(big(SHA), ((None, ["ci.yml", "wear-build.yml"]), ["ci.yml", "wear-build.yml"]))
        (why, done), started = big(OTHER)
        self.assertEqual((done, started), ([], []))
        self.assertIn("has moved", why)
        def lost(path):
            raise RuntimeError("no host")
        self.assertEqual((big(lost)[0][1], big(lost)[1]), ([], []))
        self.assertEqual(big(SHA, (0, 1))[0], ("wear-build.yml did not start", ["ci.yml"]))

    def test_the_wait_ends_and_a_lost_connection_is_asked_again(self):
        clock = [0]
        def sleep(s):
            clock[0] += s
        self.assertIsNone(qc.wait(SHA, "land/", github([run(status="queued")]), sleep, lambda: clock[0]))
        self.assertGreaterEqual(clock[0], qc.GIVE_UP)
        answers = [RuntimeError("no host"), {"workflow_runs": [run(3)]}]
        def get(path):
            a = answers.pop(0)
            if isinstance(a, Exception):
                raise a
            return a
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(qc.wait(SHA, "land/", get, sleep, lambda: 0)["id"], 3)

    def test_a_log_with_colours_is_read_with_the_flag_that_gh_asks_for(self):
        """The first red run (24 Dec 2026): gh refused the log, so the chat did not see which test was wrong."""
        asked = []

        def gh(cmd, **k):
            asked.append(cmd)
            ok = "--allow-escape-sequences" in cmd
            return types.SimpleNamespace(returncode=0 if ok else 1, stdout="log" if ok else "",
                                         stderr="" if ok else "the response contains terminal escape sequences")
        with mock.patch.object(qc.subprocess, "run", gh):
            self.assertEqual(qc.gh_text("x"), "log")
        self.assertEqual(len(asked), 2)
        no = types.SimpleNamespace(returncode=1, stdout="", stderr="HTTP 404")
        with mock.patch.object(qc.subprocess, "run", lambda *a, **k: no), self.assertRaises(RuntimeError):
            qc.gh_text("x")

    def test_the_failed_part_of_a_log(self):
        log = ("2026-12-24T10:00:00.1234567Z   ok  1.0s  A\n2026-12-24T10:00:01.1Z x (R-993): the push is stopped; fix\n"
               "2026-12-24T10:00:01.2Z - Words\n2026-12-24T10:00:01.3Z ##[error]Process completed with exit code 1.\n2026-12-24T10:00:02.0Z Post job")
        self.assertEqual(qc.failed_part(log), "x (R-993): the push is stopped; fix\n- Words")
        self.assertEqual(qc.failed_part("the push is stopped\n\x1b[31m- Words\x1b[39m\n##[error]Process completed with exit code 1."), "the push is stopped\n- Words")
        two = "the push is stopped\n- Taps:\n##[error]a tap has no wait\n- Words\n##[error]Process completed with exit code 1."
        self.assertEqual(qc.failed_part(two), two.rsplit("\n", 1)[0])  # a step's own error line is a fault, not the end
        long = qc.failed_part("the push is stopped\n" + "x\n" * 200 + "##[error]Process completed")
        self.assertTrue(long.endswith("(81 more lines are in the run's log)"), long[-60:])
        self.assertIn("npm broke", qc.failed_part("npm broke\n##[error]exit 1\nPost job"))

    def test_a_red_panel_check_is_shown_with_the_red_quick_checks(self):
        end = "\n##[error]Process completed with exit code 1."
        got = qc.failed_part("src/a.ts(3,1): error TS2322" + end + "\nFAIL test/crm/a.test.ts" + end
                             + "\nthe push is stopped\n- Words" + end + "\nPost job")
        for part in ("error TS2322", "FAIL test/crm/a.test.ts", "- Words"):
            self.assertIn(part, got)
        self.assertNotIn("Post job", got)
        self.assertNotIn("ok quick", qc.failed_part("error TS1" + end + "\nok quick" ))
        both = qc.failed_part("error TS1" + end + "\nFAIL test/b.test.ts" + end + "\nok quick")
        self.assertIn("error TS1", both)
        self.assertIn("FAIL test/b.test.ts", both)

    def test_the_command_waits_longer_than_the_job_may_take(self):
        with open(os.path.join(ROOT, *qc.WORKFLOW.split("/")), encoding="utf-8") as f:
            limit = int(re.search(r"timeout-minutes: (\d+)", f.read()).group(1))
        self.assertGreater(qc.GIVE_UP, (limit + 1) * 60)

    def test_the_panel_steps_run_only_for_a_panel_change_and_never_hide_the_quick_checks(self):
        import yaml
        with open(os.path.join(ROOT, *qc.WORKFLOW.split("/")), encoding="utf-8") as f:
            steps = {s.get("name"): s for s in yaml.safe_load(f)["jobs"]["quick"]["steps"]}
        for name in ("Install JS dependencies", "Typecheck (gym panel)", "Unit tests (gym panel)"):
            self.assertIn("steps.range.outputs.panel == 'true'", steps[name]["if"], name)
        for name in ("Unit tests (gym panel)", "The quick checks"):
            self.assertIn("!cancelled()", steps[name]["if"], name)
        self.assertFalse([n for n, s in steps.items() if s.get("continue-on-error")])


class HelpTexts(unittest.TestCase):
    """TF-614: two branches fitted alone; after the join all help texts had one letter too many."""

    def go(self, got, changed=qc.HELP_TEXTS):
        out, calls = io.StringIO(), []
        real = lambda cmd, **k: (calls.append(cmd), types.SimpleNamespace(returncode=1))[1]  # noqa: E731
        with contextlib.redirect_stdout(out), mock.patch.object(qc, "help_texts", lambda root: got), \
                mock.patch.object(qc, "text_tests", lambda root, base: []), \
                mock.patch.object(qc, "base_rule", lambda root, base, script: []), \
                mock.patch.object(qc.subprocess, "run", real), \
                mock.patch.object(qc, "git", lambda *a: {"status": "", "diff": changed}.get(a[0], SHA)):
            qc.main(["topic"])
        return out.getvalue(), calls

    def test_too_many_letters_stop_the_push(self):
        out, calls = self.go({"chars": 47500, "max": 47500, "long": []})
        self.assertEqual(calls, [])
        self.assertIn("47,500 letters; the limit is fewer than 47,500", out)
        out, calls = self.go({"chars": 10, "max": 47500, "long": ["pay-dues"]})
        self.assertEqual(calls, [])
        self.assertIn("too many words in: pay-dues", out)

    def test_texts_that_fit_and_other_changes_go_up(self):
        self.assertEqual(len(self.go({"chars": 47499, "max": 47500, "long": []})[1]), 1)
        self.assertEqual(len(self.go({"chars": 99999, "max": 47500, "long": []}, "PROGRESS.md")[1]), 1)
        out, calls = self.go(None)
        self.assertEqual(len(calls), 1)
        self.assertIn("were not counted here", out)

    def test_the_real_texts_are_counted_with_the_limits_of_their_own_test(self):
        got = qc.help_texts(ROOT)
        if got is None:
            self.skipTest("no node here")
        with open(os.path.join(ROOT, "deploy", "panel", "helpArticles.test.mjs"), encoding="utf-8") as f:
            self.assertIn(f"const MAX_TOTAL_CHARS = {got['max']};", f.read())
        self.assertGreater(got["chars"], 10000)
        self.assertEqual(qc.help_fault(got), "")


class UploadLog(unittest.TestCase):
    def row(self, start, end, branch, where, result, sha=SHA):
        return {"start": start, "end": end, "branch": branch, "sha": sha, "where": where, "result": result}

    def test_a_cloud_upload_counts_from_the_check_push(self):
        rows = [self.row(0, 6, "check/x", "cloud", "clean"), self.row(240, 246, "land/x", "cloud", "clean"),
                self.row(300, 900, "land/y", "laptop", "clean", OTHER), self.row(1000, 1300, "land/y", "laptop", "refused"),
                self.row(2000, 2120, "check/z", "cloud", "refused", "d" * 40)]
        at = {"land/x": 252, "land/y": 960}
        self.assertEqual(qc.uploads(rows, lambda r: at.get(r["branch"])),
                         [("land/x", 4.2, "cloud", "up"), ("land/y", 11.0, "laptop", "up"),
                          ("land/y", 5.0, "laptop", "refused"), ("check/z", 2.0, "cloud", "refused")])
        self.assertEqual(qc.uploads(rows[2:3], lambda r: None), [("land/y", 10.0, "laptop", "up")])

    def test_only_the_real_hook_writes_a_row(self):
        line = f"HEAD {SHA} refs/heads/check/x {ZERO}\n"
        with tempfile.TemporaryDirectory() as d:
            log = os.path.join(d, "log.jsonl")
            for began, want in (("", 0), ("1000", 1)):
                env = {k: v for k, v in os.environ.items() if k != "MU_PUSH_START"}
                env.update({"MU_UPLOAD_LOG": log, **({"MU_PUSH_START": began} if began else {})})
                r = subprocess.run([sys.executable, os.path.join(HERE, "prepush_fast.py")], input=line, env=env,
                                   capture_output=True, text=True, encoding="utf-8")
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                got = open(log, encoding="utf-8").read().splitlines() if os.path.exists(log) else []
                self.assertEqual(len(got), want, got)
        with mock.patch.object(qc, "LOG", "Z:/no/such/folder/log.jsonl"):
            qc.log_row(a=1)  # no folder: no line, no error
        self.assertNotIn("MU_PUSH_START", pf.clean_env())

    def test_the_hook_says_when_the_push_began(self):
        with open(os.path.join(ROOT, "scripts", "githooks", "pre-push"), encoding="utf-8") as f:
            text = f.read()
        self.assertLess(text.index("export MU_PUSH_START"), text.index("exec $py"))


class UnknownNames(unittest.TestCase):
    """TF-667 (1 Jan 2027): a repair took a word away that a later line of the browser test still used (e2e_names.py)."""
    def look(self, text):
        with tempfile.TemporaryDirectory() as d:
            at = os.path.join(d, "x.spec.mjs")
            with open(at, "w", encoding="utf-8") as f:
                f.write(text)
            return en.unknown([at])

    @unittest.skipUnless(en.typescript(), "no TypeScript next to this folder")
    def test_the_line_of_tf_667_is_found_and_the_repaired_one_is_not(self):
        head = "import { statfsSync } from 'node:fs';\nconst say = (left) => left;\n"
        self.assertEqual(self.look(head + "const { bavail: left } = statfsSync('/');\nsay(left * bsize);\n"), ["x.spec.mjs:4: bsize"])
        self.assertEqual(self.look(head + "const { bavail: left, bsize } = statfsSync('/');\nsay(left * bsize);\n"), [])

    @unittest.skipUnless(en.typescript(), "no TypeScript next to this folder")
    def test_names_of_node_the_browser_and_the_service_worker_are_known(self):
        self.assertEqual(self.look("console.log(process.env.X, window.innerWidth, Buffer.from(''));\n"
                                   "export const go = (w) => w.evaluate((r) => openPanel(r), 1);\n"), [])

    def test_without_typescript_it_says_that_it_cannot_tell(self):
        self.assertIsNone(en.unknown(["x.mjs"], ts=os.path.join("no", "such", "folder")))

    def test_the_laptop_asks_it_before_each_push(self):
        self.assertIn("e2e_names.py", [script for _what, script in qc.BASE_RULES])


if __name__ == "__main__":
    unittest.main()
