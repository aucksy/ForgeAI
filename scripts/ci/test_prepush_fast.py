#!/usr/bin/env python3
"""Self-tests for prepush_fast.py (R-993, owner 11 Dec 2026: "a fault is closed only when its lock is built and runs
before push"). Seconds; no network, no git writes.

Run: python3 -m unittest discover -s scripts/ci -p 'test_prepush_fast.py'
"""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import types
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import prepush_fast as pf  # noqa: E402

ZERO = "0" * 40
A, B = "a" * 40, "b" * 40


class DerivedFromCi(unittest.TestCase):
    """The quick checks are read from ci.yml, so a new quick lint there runs before push the day it is added."""

    def setUp(self):
        self.steps = pf.quick_steps()
        self.names = [s["name"] for s in self.steps]

    def test_every_fault_log_lint_is_run_before_push(self):
        # Each name is a step a lint-not-run-before-push / card-paperwork / checker-wrong-rule row failed on.
        # "Phone-test files check (flow syntax)" is left out: the pre-push runs the syntax check itself (task 5.9).
        for want in ("Phone-test scroll lint", "Every phone flow is in the whole run",
                     "Phone-test words still in the app", "Phone-test tap lint", "Flows and journeys that check what",
                     "No Gaps card check", "Release-speed scripts", "Build-check scope guard", "Browser test lint",
                     "Help library covers every screen"):
            self.assertTrue(any(n.startswith(want) for n in self.names), f"not run before push: {want}")

    def test_every_quick_step_is_run_or_skipped_with_a_reason(self):
        for name, why in pf.left_out():
            self.assertTrue(why.strip(), name)
        ran = set(self.names)
        for s in pf.check_steps_before_node():
            self.assertTrue(s["name"] in ran or any(s["name"] == n for n, _ in pf.left_out()), s["name"])

    def test_every_expression_of_a_quick_step_is_known(self):
        for s in self.steps:
            pf.script_for(s, sha=A, base=B, ref="refs/heads/land/x", summary="/tmp/s", python="python3")

    def test_an_unknown_expression_is_refused(self):
        with self.assertRaises(pf.Unknown):
            pf.expand("x ${{ secrets.KEY }}", {"sha": A, "base": B, "ref": "refs/heads/main"})


class MustRun(unittest.TestCase):
    """R-1099 (owner, 19 Dec 2026, TF-163: "planning continuously and fixing nothing"): the check that compares tests
    with the changed code is never skipped before a push for being slow."""

    def test_the_tests_versus_code_check_is_a_must_run_quick_step(self):
        names = {s["name"] for s in pf.quick_steps()}
        for name in pf.MUST_RUN:
            self.assertIn(name, names)
        self.assertTrue(any("R-895" in n for n in pf.MUST_RUN))
        self.assertIn("Phone-test scroll lint", pf.MUST_RUN)  # TF-166
        self.assertIn(pf.R1050, pf.MUST_RUN)
        self.assertEqual(pf.MUST_RUN["Phone-run tools self-tests (R-1174)"], 600)  # split off the words check
        self.assertEqual(pf.MUST_RUN["Phone-run tools self-tests, part 2 (R-1174)"], 600)

    def test_a_step_that_comes_near_its_limit_says_so(self):
        name = "Phone-test scroll lint"
        self.assertEqual(pf.near_limit(name, 301), "NOTE Phone-test scroll lint: used 301 of 600 s; make it faster "
                                                   "before it stops a push")
        self.assertIsNone(pf.near_limit(name, 299))
        self.assertIsNone(pf.near_limit("Phone-test fault lint", 59))  # no limit of its own: it is left to the cloud

    def test_the_same_checks_run_directly_are_never_left_to_ci_either(self):
        self.assertEqual(pf.must_run_name("python3 scripts/ci/changed_words_guard.py --base a"), pf.R1050)
        self.assertEqual(pf.must_run_name("python3 scripts/ci/fixed_dates_guard.py --base a"), pf.R1050)
        self.assertEqual(pf.must_run_name("python3 scripts/ci/flows_to_check.py --gate --base a --head b"), pf.R895)
        self.assertIsNone(pf.must_run_name("node --test deploy/panel/help.test.mjs"))


    def test_a_slow_must_run_step_stops_the_push(self):
        name = next(iter(pf.MUST_RUN))
        kind, text = pf.on_timeout(name, "refs/heads/land/x")
        self.assertEqual(kind, "problem")
        self.assertIn("did not finish", text)

    def test_other_slow_steps_are_left_to_ci(self):
        kind, text = pf.on_timeout("iPhone flow lint", "refs/heads/land/x")
        self.assertEqual(kind, "skip")
        self.assertIn("land CI runs it", text)


class SameRangeAsCi(unittest.TestCase):
    """R-1099 (F438, CI 50490143107, 19 Dec 2026): on lab/f438-routines-first the laptop ran the R-895 gate on
    merge-base..head, where an OLD commit's "Journeys-checked: J1 J5 J6" line covered the new word; CI read only the
    push (github.event.before..head) and went red. The laptop now fills BEFORE exactly as ci.yml does."""
    Z = "0" * 40

    def test_land_branch_reads_from_the_merge_base(self):
        self.assertEqual(pf.ci_before("refs/heads/land/x", "a" * 40, "m" * 40, "p" * 40), "m" * 40)

    def test_other_branch_reads_only_this_push(self):
        self.assertEqual(pf.ci_before("refs/heads/lab/f438", "a" * 40, "m" * 40, "p" * 40), "a" * 40)

    def test_a_moved_branch_reads_its_own_commits_only(self):
        self.assertEqual(pf.ci_before("refs/heads/fix/x", "a" * 40, "m" * 40, "p" * 40, forced=True), "m" * 40)

    def test_new_other_branch_reads_the_last_commit(self):
        self.assertEqual(pf.ci_before("refs/heads/lab/new", self.Z, "m" * 40, "p" * 40), "p" * 40)


class Script(unittest.TestCase):
    def test_network_and_cannot_fail_lines_are_dropped(self):
        s = {"name": "x", "run": "python3 -m pip install --quiet pyyaml\ngit fetch --quiet origin x || true\n"
                                 "python3 scripts/ci/a.py --head \"${{ github.sha }}\"\n"
                                 "python3 scripts/ci/b.py || true\n", "env": {}}
        out = pf.script_for(s, sha=A, base=B, ref="refs/heads/main", summary="S", python="/p/py")
        live = [l for l in out.splitlines() if not l.lstrip().startswith(":")]
        self.assertFalse([l for l in live if "pip install" in l or "git fetch" in l or "b.py" in l], live)
        self.assertIn(f'"/p/py" scripts/ci/a.py --head "{A}"', out)

    def test_a_dropped_line_inside_an_if_leaves_a_no_op(self):
        s = {"name": "x", "run": "if [ -n \"$x\" ]; then\n  git fetch --quiet origin y || true\nfi\n", "env": {}}
        out = pf.script_for(s, sha=A, base=B, ref="refs/heads/main", summary="S", python="py")
        self.assertIn("then\n  :  # dropped", out)

    def test_paperwork_only_push(self):
        self.assertTrue(pf.paper_only(["docs/qa/test-faults.jsonl", "docs/changes/R-1.json", "PROGRESS.md"]))
        self.assertFalse(pf.paper_only(["docs/qa/test-faults.jsonl", "scripts/ci/x.py"]))
        self.assertFalse(pf.paper_only([]))

    def test_env_expressions_become_exports(self):
        s = {"name": "x", "run": "echo $BEFORE", "env": {"BEFORE": "${{ steps.range.outputs.base || github.event.before }}"}}
        out = pf.script_for(s, sha=A, base=B, ref="refs/heads/land/x", summary="S", python="py")
        self.assertIn(f"export BEFORE='{B}'", out)
        self.assertIn("set -eo pipefail", out)


class Pushes(unittest.TestCase):
    def test_parse_hook_lines(self):
        lines = f"refs/heads/x {A} refs/heads/land/x {ZERO}\nrefs/heads/y {ZERO} refs/heads/old {B}\n" \
                f"refs/tags/v1 {A} refs/tags/v1 {ZERO}\n"
        got = pf.parse_pushes(lines)
        self.assertEqual(got, [{"sha": A, "ref": "refs/heads/land/x", "remote_sha": ZERO}])

    def test_only_main_gets_the_direct_check(self):
        self.assertTrue(pf.to_main("refs/heads/main"))
        self.assertFalse(pf.to_main("refs/heads/land/main-fix"))


class AloneTests(unittest.TestCase):
    """new-test-not-run-alone: every new or changed test file of the push runs on its own first."""

    def test_runner_per_kind(self):
        files = ["scripts/ci/test_x.py", "deploy/panel/a.test.mjs", "apps/mobile/test/a.test.ts",
                 "apps/mobile/test/b.test.tsx", "apps/mobile/src/a.ts", "docs/x.md"]
        plan = pf.alone_plan(files, has_node=True, has_modules=True)
        kinds = [(p["kind"], p["file"]) for p in plan["run"]]
        self.assertIn(("python", "scripts/ci/test_x.py"), kinds)
        self.assertIn(("node", "deploy/panel/a.test.mjs"), kinds)
        self.assertEqual(sum(1 for k, _ in kinds if k == "vitest"), 1, "owner's laptop rule: one vitest file")
        self.assertEqual(plan["left"], ["apps/mobile/test/b.test.tsx"])

    def test_no_node_modules_means_land_ci_runs_them(self):
        plan = pf.alone_plan(["apps/mobile/test/a.test.ts", "deploy/hq/a.test.mjs"], has_node=True, has_modules=False)
        self.assertEqual(plan["run"], [])
        self.assertEqual(sorted(plan["left"]), ["apps/mobile/test/a.test.ts", "deploy/hq/a.test.mjs"])


class HookEnvironment(unittest.TestCase):
    def test_git_hook_variables_never_reach_the_checks(self):
        # Inside a hook git sets GIT_DIR / GIT_INDEX_FILE; test_release_speed's own little repo then failed 'git add -A'.
        os.environ["GIT_INDEX_FILE"] = "x"
        try:
            self.assertNotIn("GIT_INDEX_FILE", pf.clean_env())
        finally:
            del os.environ["GIT_INDEX_FILE"]

    def test_a_timeout_kills_the_child_and_returns(self):
        import time as _t
        t0 = _t.time()
        rc, _ = pf.run_capture([sys.executable, "-c", "import subprocess,sys;subprocess.run([sys.executable,'-c','import time;time.sleep(30)'])"],
                               ROOT, pf.clean_env(), 2)
        self.assertIsNone(rc)
        self.assertLess(_t.time() - t0, 20)

    def test_a_python_tool_named_test_is_not_a_test(self):
        self.assertFalse(pf.is_python_test("scripts/ci/test_faults.py", "import json\ndef report(rows): pass\n"))
        self.assertTrue(pf.is_python_test("scripts/ci/test_x.py", "import unittest\nclass A(unittest.TestCase): pass"))


class UnexplainedRedsStopPushes(unittest.TestCase):
    """F406 part 1: an UNKNOWN fault-log row 2+ days old stops pushes to main and land/ until its verdict is written."""
    ROWS = [{"id": "TF-201", "date": "2026-12-17", "verdict": "UNKNOWN"}]

    def hold(self, ref="refs/heads/land/x", rows=None, files=(), tip="a change", today="2026-12-19"):
        return pf.unknown_hold(ref, self.ROWS if rows is None else rows, list(files), tip, today)

    def test_refused(self):
        self.assertEqual(self.hold(), "Unexplained test reds: TF-201. Write a verdict in docs/qa/test-faults.jsonl first.")
        self.assertIsNotNone(self.hold(ref="refs/heads/main"))

    def test_allowed_when_the_fault_log_changes(self):
        self.assertIsNone(self.hold(files=["docs/qa/test-faults.jsonl", "a.py"]))

    def test_allowed_when_nothing_is_overdue(self):
        self.assertIsNone(self.hold(today="2026-12-18"))
        self.assertIsNone(self.hold(rows=[]))

    def test_allowed_for_other_branches(self):
        self.assertIsNone(self.hold(ref="refs/heads/wip/x"))

    def test_allowed_when_exempt(self):
        self.assertIsNone(self.hold(ref="refs/heads/land/release-1.2.3"))
        self.assertIsNone(self.hold(tip="Fixes red: 123456789"))


class IdClashesStopPushes(unittest.TestCase):
    """machine-wait (F406 change 10): a pushed fault log that reuses a number main holds for another fault stops."""
    MAIN = [{"id": "TF-123", "date": "2026-12-15", "signature": "main fault A", "runs": [1]}]
    B = {"id": "TF-123", "date": "2026-12-17", "signature": "branch fault B", "runs": [2]}

    def hold(self, pushed, files=("docs/qa/test-faults.jsonl",)):
        return pf.id_clash("refs/heads/land/x", self.MAIN, pushed, list(files))

    def test_a_rebased_log_with_main_s_number_twice_stops(self):
        h = self.hold(self.MAIN + [self.B])
        self.assertIn("the fault log's numbers clash", h)
        self.assertIn("TF-123 is used by 2 rows", h)
        self.assertIn("run python3 scripts/ci/test_faults.py renumber", h)

    def test_an_unrebased_row_with_main_s_number_stops(self):
        self.assertIn("TF-123 on this branch is another fault than TF-123 on main", self.hold([self.B]))

    def test_an_edited_main_row_passes(self):
        self.assertIsNone(self.hold([dict(self.MAIN[0], lock="abc1234")]))

    def test_a_new_number_passes(self):
        self.assertIsNone(self.hold(self.MAIN + [dict(self.B, id="TF-124")]))

    def test_a_run_in_two_rows_stops_the_push(self):
        two = [dict(self.B, id="TF-124"), dict(self.B, id="TF-125", signature="another fault")]
        self.assertIn("run 2 stands in 2 rows (TF-124, TF-125)", self.hold(self.MAIN + two))

    def test_a_push_that_does_not_change_the_log_passes(self):
        self.assertIsNone(self.hold([self.B], files=("README.md",)))

    def test_a_row_that_is_not_valid_stops_the_push(self):
        row = {"id": "TF-124", "runs": [2], "verdict": "WRONG_TEST", "cause": "flow-scroll", "what": "x", "fix": "",
               "lock": "owed:R-1"}  # TF-220, 22 Dec 2026: pushed to main with an empty fix
        log = ["docs/qa/test-faults.jsonl"]
        self.assertIn("TF-124: fix must be the commit", pf.bad_rows("refs/heads/main", [row], log))
        self.assertIsNone(pf.bad_rows("refs/heads/main", [dict(row, fix="abc1234")], log))
        self.assertIsNone(pf.bad_rows("refs/heads/main", [row], ["README.md"]))
        self.assertIsNone(pf.bad_rows("refs/heads/plan/x", [row], log))

    def test_a_push_to_a_plan_branch_passes(self):
        self.assertIsNone(pf.id_clash("refs/heads/plan/x", self.MAIN, [self.B], ["docs/qa/test-faults.jsonl"]))


class Wiring(unittest.TestCase):
    def test_the_git_hook_calls_prepush_fast(self):
        p = os.path.join(ROOT, "scripts", "githooks", "pre-push")
        with open(p, "rb") as f:
            raw = f.read()
        self.assertTrue(raw.startswith(b"#!/bin/sh"))
        self.assertNotIn(b"\r", raw, "a hook with Windows line ends does not start")
        self.assertIn(b"prepush_fast.py", raw)

    def test_hook_turns_on_utf8_mode_before_python(self):
        """R-1002: every Python the hook starts reads git output as UTF-8 (a Hindi commit message refused a push)."""
        with open(os.path.join(ROOT, "scripts", "githooks", "pre-push"), encoding="utf-8") as f:
            text = f.read()
        self.assertIn("export PYTHONUTF8", text)
        self.assertLess(text.index("PYTHONUTF8=1"), text.index("for py in"))

    def test_utf8_mode_child_reads_hindi_git_style_output(self):
        """Same read as card_check.py (git log --format=%B, text=True, no encoding) on a Hindi commit message.
        On Windows without UTF-8 mode it fails with UnicodeDecodeError and reads None (reproduced 12 Dec 2026)."""
        import shutil
        import subprocess
        import tempfile
        d = tempfile.mkdtemp(prefix="r1002-")
        try:
            hindi = "R-1: सदस्य जुड़ें"
            msg = os.path.join(d, "m.txt")
            with open(msg, "w", encoding="utf-8") as f:
                f.write(hindi + "\n")
            env = pf.clean_env()
            subprocess.run(["git", "init", "-q", d], check=True, env=env)
            subprocess.run(["git", "-C", d, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q",
                            "--allow-empty", "-F", msg], check=True, env=env)
            code = "import subprocess;print(subprocess.run(['git','log','-1','--format=%B'],capture_output=True," \
                   "text=True).stdout)"
            out = subprocess.run([sys.executable, "-c", code], cwd=d, env=dict(env, PYTHONUTF8="1"),
                                 capture_output=True).stdout.decode("utf-8", "replace")
            self.assertIn(hindi, out)
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_hooks_keep_unix_line_ends(self):
        with open(os.path.join(ROOT, ".gitattributes"), encoding="utf-8") as f:
            self.assertIn("scripts/githooks/* text eol=lf", f.read())

    def test_ci_runs_this_self_test(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            self.assertIn("test_prepush_fast.py", f.read())


class ReadsWhatThePushChanges(unittest.TestCase):
    """F406 part 3 (R-1068): a step runs before the push when the push changes a file it reads, whatever its time."""
    NAME = "Test-fault log rows are valid (R-928)"

    def test_a_step_runs_when_the_push_changes_what_it_reads(self):
        steps = [{"name": self.NAME, "needs": "python"}]
        todo, notes, _ = pf.pick_steps(steps, node="node", files=["docs/qa/test-faults.jsonl"])
        self.assertEqual([s["name"] for s in todo], [self.NAME])
        todo, notes, _ = pf.pick_steps(steps, node="node", files=["docs/CLAUDE-NOTES.md"])
        self.assertEqual(todo, [])
        self.assertTrue(pf.reads_changed("No Gaps card check", ["docs/changes/R-1068.json"]))
        self.assertFalse(pf.reads_changed("No Gaps card check", ["docs/changesX.md"]))

    def test_the_card_check_runs_when_a_push_changes_an_app_file(self):
        # TF-186 (20 Dec) and TF-205 (21 Dec, 6 red CI runs): a commit that changed only an app or test file named no
        # carded R-<n>; the pre-push printed clean because the card check read no app path. Every path the card check
        # judges as an app file (card_check.APP_PATH) must start it before the push.
        for f in ("apps/mobile/qa/ios-r917-join.yaml", "apps/mobile/test/mockStubClash.test.ts",
                  "deploy/panel/worker.js", "supabase/migrations/0001_x.sql", "packages/shared/x.ts"):
            self.assertTrue(pf.reads_changed("No Gaps card check", [f]), f)


class PushChecksWithoutHoles(unittest.TestCase):
    """R-1099 12a A5.1 (TF-005, TF-024, TF-038, F438 red 1): a step runs when the push changes a path in its READS,
    never skipped for its past time; every step not run prints one line naming where it runs."""
    TAP = "Phone-test tap lint (R-874)"
    SCOPE = "Build-check scope guard (R-887)"

    def setUp(self):
        import tempfile
        self.tmp = tempfile.mkdtemp(prefix="prepush-test-")
        self._times_path = pf.times_path
        pf.times_path = lambda: os.path.join(self.tmp, "prepush-times.json")

    def tearDown(self):
        import shutil
        pf.times_path = self._times_path
        shutil.rmtree(self.tmp, ignore_errors=True)

    def work_with(self, run, reads="a.txt"):
        """A throw-away work folder whose ci.yml has one quick step."""
        d = os.path.join(self.tmp, "work")
        os.makedirs(os.path.join(d, ".github", "workflows"))
        import json
        ci = {"jobs": {"check": {"steps": [{"name": "Slow one", "env": {"READS": reads}, "run": run},
                                           {"name": "Set up Node", "uses": "x"}]}}}
        with open(os.path.join(d, ".github", "workflows", "ci.yml"), "w", encoding="utf-8") as f:
            json.dump(ci, f)  # JSON is YAML
        return d

    def run_steps(self, work, ref, files, timeout=None):
        import contextlib
        import io
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            problems, skipped = pf.run_steps(work, A, B, ref, sys.executable, "", files, timeout=timeout)
        return problems, skipped, [ln.strip() for ln in buf.getvalue().splitlines()]

    def test_a_step_near_its_limit_prints_one_line_and_changes_no_answer(self):
        work = self.work_with("true")
        with mock.patch.dict(pf.MUST_RUN, {"Slow one": 60}), mock.patch.object(pf, "NEAR", 0):  # each time is "near" now
            problems, skipped, lines = self.run_steps(work, "refs/heads/land/x", ["a.txt"])
        self.assertEqual((problems, skipped), ([], []), lines)
        self.assertRegex("\n".join(lines), r"(?m)^NOTE Slow one: used \d+ of 60 s; make it faster before it stops a push$")

    def test_a_flow_push_runs_the_tap_lint_with_its_flow(self):
        import inspect
        self.assertNotIn("times", inspect.signature(pf.pick_steps).parameters)
        with open(pf.times_path(), "w", encoding="utf-8") as f:
            f.write('{"%s": 79.0}' % self.TAP)  # its last time here was 79 s: no longer a reason to skip it
        todo, notes, _ = pf.pick_steps(pf.quick_steps(), node="", files=["apps/mobile/qa/x.yaml"])
        self.assertIn(self.TAP, [s["name"] for s in todo])
        step = next(s for s in todo if s["name"] == self.TAP)
        text = pf.script_for(step, A, B, "refs/heads/land/x", "S", "py", lint=pf.lint_files(["apps/mobile/qa/x.yaml"]))
        self.assertIn("export LINT_FILES='apps/mobile/qa/x.yaml'", text)
        self.assertEqual(pf.lint_files(["apps/mobile/qa/x.yaml", "docs/a.md", ".maestro/ios/y.yaml"]),
                         "apps/mobile/qa/x.yaml .maestro/ios/y.yaml")

    def test_a_fixture_change_runs_the_scope_guard(self):
        todo, _, _ = pf.pick_steps(pf.quick_steps(), node="", files=["scripts/ci/fixtures/x.json"])
        self.assertIn(self.SCOPE, [s["name"] for s in todo])

    def test_a_docs_only_push_prints_one_line_per_step_not_run(self):
        steps = pf.quick_steps()
        todo, notes, no_node = pf.pick_steps(steps, node="", files=["docs/a.md"])
        self.assertEqual(todo, [])
        self.assertEqual(no_node, [])
        self.assertEqual(sorted(n for n, _ in notes), sorted(s["name"] for s in steps))
        for name, line in notes:
            self.assertEqual(line, f"{name}: not run here (it reads nothing this push changes); land CI runs it")

    def test_nothing_read_runs_no_step_and_the_overdue_hold_still_fires(self):
        todo, notes, _ = pf.pick_steps(pf.quick_steps(), node="node", files=["docs/a.md"])
        self.assertEqual(todo, [])
        self.assertTrue(all(line.endswith("land CI runs it") for _, line in notes))
        rows = [{"id": "TF-201", "date": "2026-12-17", "verdict": "UNKNOWN"}]
        self.assertIsNotNone(pf.unknown_hold("refs/heads/land/x", rows, ["docs/a.md"], "x", "2026-12-19"))

    def test_a_slow_step_on_a_lab_push_runs_first_in_the_try_out(self):
        work = self.work_with("sleep 5")
        _, skipped, lines = self.run_steps(work, "refs/heads/lab/x", ["a.txt"], timeout=1)
        self.assertIn(f"Slow one: runs first in the try-out (over {pf.STEP_TIMEOUT} s here)", lines)
        self.assertEqual(skipped, ["Slow one"])

    def test_a_slow_step_on_a_land_push_is_left_to_land_ci(self):
        work = self.work_with("sleep 5")
        _, _, lines = self.run_steps(work, "refs/heads/land/x", ["a.txt"], timeout=1)
        self.assertIn(f"Slow one: over {pf.STEP_TIMEOUT} s here; land CI runs it", lines)

    def test_a_run_step_writes_its_new_time(self):
        import json
        work = self.work_with("true")
        problems, _, _ = self.run_steps(work, "refs/heads/land/x", ["a.txt"])
        self.assertEqual(problems, [])
        with open(pf.times_path(), encoding="utf-8") as f:
            self.assertIn("Slow one", json.load(f))

    def test_self_tests_are_dropped_when_no_script_changed(self):
        work = self.work_with("python3 -m unittest discover -s scripts/ci -p 'test_nothing_here.py'\ntrue")
        problems, _, lines = self.run_steps(work, "refs/heads/land/x", ["a.txt"])
        self.assertEqual(problems, [])
        self.assertIn("Slow one: self-tests not run here (no script changed); land CI runs them", lines)
        step = {"name": "x", "run": "python3 -m unittest discover -s scripts/ci -p 'test_a.py'\necho hi"}
        text = pf.script_for(step, A, B, "refs/heads/land/x", "S", "py", drop_self_tests=True)
        self.assertFalse([ln for ln in text.splitlines() if "-m unittest" in ln and not ln.lstrip().startswith(":")])
        self.assertIn("echo hi", text)

    def test_the_syntax_check_before_the_push(self):
        self.assertIsNone(pf.syntax_plan([], "maestro", "", "2.14.0"))
        self.assertEqual(pf.syntax_plan(["apps/mobile/qa/x.yaml"], "maestro", "", "2.14.0"),
                         ("note", "check-syntax: the try-out runs it (no Maestro 2.14.0 on this laptop)"))
        self.assertEqual(pf.syntax_plan(["apps/mobile/qa/x.yaml"], "maestro", "2.14.0", "2.14.0"), ("run", "maestro"))
        self.assertEqual(pf.syntax_plan(["apps/mobile/qa/x.yaml"], "python", "", "2.14.0"), ("run", "python"))


class ChecksMetOnlyInCi(unittest.TestCase):
    """R-1099 12a A5.1 "Words, What's new and pinned lines" (F438 runs 50310099753, 50330925246, 50334907888): the
    help-article test, the What's new check and the pinned-line guards run before the push and after a merge of main."""
    R895 = "Flows and journeys that check what you changed (R-895)"
    R1050 = "Stale-test guards (R-1050)"

    def plan(self, files, node="node", quick=None):
        quick = [s["name"] for s in pf.quick_steps()] if quick is None else quick
        return pf.extra_plan(files, node, "9.9.9", quick, B, A)

    def test_a_help_article_push_plans_exactly_the_node_test(self):
        for f in ("deploy/panel/helpArticles.js", "deploy/panel/helpArticles.test.mjs"):
            self.assertEqual(self.plan([f]), (["node --test deploy/panel/helpArticles.test.mjs"], []))
        self.assertEqual(self.plan(["deploy/panel/helpArticles.js"], node=""),
                         ([], ["help-article test: land CI runs it (node not found)"]))

    def test_a_push_with_legal_words_checks_the_pages_and_the_fingerprint_of_the_notice(self):
        want = (["python3 scripts/legal_pages.py --check"], [])
        for f in ("docs/legal/privacy.body.html", "docs/legal/no-tick-needed.json", "apps/dashboard/public/privacy.html",
                  "apps/mobile/src/shop/joinTerms.ts"):
            self.assertEqual(self.plan([f]), want, f)
        self.assertEqual(self.plan(["apps/dashboard/public/home/index.html"]), ([], []))

    def test_a_changed_database_test_is_read_for_limits_in_seconds(self):   # TF-646
        want = ["python3 -m unittest discover -s scripts/ci -p 'test_db_test_time_limits.py'"]
        self.assertEqual(self.plan(["supabase/tests/0236_challenge_days_right.sql"]), (want, []))
        self.assertEqual(self.plan(["supabase/migrations/0236_challenge_days_right.sql"]), ([], []))

    def test_a_whats_new_push_plans_the_two_release_notes_lines_with_app_json_version(self):
        import json
        with open(os.path.join(ROOT, "apps", "mobile", "app.json"), encoding="utf-8") as f:
            version = json.load(f)["expo"]["version"]
        self.assertEqual(pf.app_version(ROOT), version)
        cmds, notes = pf.extra_plan(["apps/mobile/src/lib/whatsNew.ts"], "node", pf.app_version(ROOT),
                                    [s["name"] for s in pf.quick_steps()], B, A)
        self.assertEqual(cmds, ["python3 -m unittest discover -s scripts/ci -p 'test_release_notes_check.py'",
                                f'python3 scripts/ci/release_notes_check.py "{version}" apps/mobile/src/lib/whatsNew.ts'])
        self.assertEqual(notes, [])

    def test_an_app_push_runs_the_r895_and_r1050_lines_with_the_push_base(self):
        files = ["apps/mobile/src/x.tsx"]
        todo, _, _ = pf.pick_steps(pf.quick_steps(), node="node", files=files)
        names = [s["name"] for s in todo]
        for name in (self.R895, self.R1050):
            self.assertIn(name, names)
            text = pf.script_for(next(s for s in todo if s["name"] == name), A, B, "refs/heads/land/x", "S", "py")
            self.assertIn(f"export BEFORE='{B}'", text)
        # A step that moved after "Install JS dependencies" still runs: its python lines, directly.
        cmds, _ = self.plan(files, quick=[])
        self.assertEqual(cmds, [f"python3 scripts/ci/flows_to_check.py --gate --base {B} --head {A}",
                                f"python3 scripts/ci/changed_words_guard.py --base {B}",
                                f"python3 scripts/ci/fixed_dates_guard.py --base {B}"])
        self.assertEqual(self.plan(files), ([], []))  # quick steps here: run as steps, not twice

    def test_a_docs_only_push_plans_none_of_them(self):
        self.assertEqual(self.plan(["docs/a.md"]), ([], []))
        self.assertEqual(self.plan(["docs/a.md"], quick=[]), ([], []))
        todo, _, _ = pf.pick_steps(pf.quick_steps(), node="node", files=["docs/a.md"])
        self.assertFalse({self.R895, self.R1050} & {s["name"] for s in todo})

    def test_after_merge_prints_a_failing_check_and_exits_0(self):
        import contextlib
        import io
        fake = 'python3 -c "import sys; print(\'fake check failed here\'); sys.exit(1)"'
        real = pf.extra_plan
        pf.extra_plan = lambda *a, **k: ([fake], ["a note line"])
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                rc = pf.after_merge(ROOT, ["deploy/panel/helpArticles.js"], sys.executable, "", B, A)
        finally:
            pf.extra_plan = real
        out = buf.getvalue()
        self.assertEqual(rc, 0)
        self.assertIn("fake check failed here", out)
        self.assertIn("a note line", out)

    def test_the_post_merge_hook(self):
        import subprocess
        p = os.path.join(ROOT, "scripts", "githooks", "post-merge")
        with open(p, "rb") as f:
            raw = f.read()
        with open(os.path.join(ROOT, "scripts", "githooks", "pre-push"), "rb") as f:
            first = f.read().split(b"\n", 1)[0]
        self.assertEqual(raw.split(b"\n", 1)[0], first)
        self.assertNotIn(b"\r", raw)
        cmds = [ln for ln in raw.decode("utf-8").splitlines()[1:] if ln.strip() and not ln.lstrip().startswith("#")]
        self.assertEqual(cmds, ["python3 scripts/ci/prepush_fast.py --after-merge || true"])
        ls = subprocess.run(["git", "ls-files", "-s", "scripts/githooks/post-merge"], cwd=ROOT, capture_output=True,
                            text=True).stdout
        self.assertTrue(ls.startswith("100755 "), ls)


class LongScripts(unittest.TestCase):
    # R-1099 (F438, 20 Dec 2026): Git for Windows' bash cuts a `bash -c` script past ~8,190 characters, so a push
    # that changed ~65 flows was refused with "unexpected EOF while looking for matching `''" by the runner itself.
    def test_a_12000_character_script_runs_whole(self):
        text = "\n".join("echo 'line %04d %s'" % (i, "x" * 40) for i in range(240)) + "\necho END\n"
        self.assertGreater(len(text), 12000)
        rc, out = pf.run_script(pf.find_bash(), text, os.getcwd(), dict(os.environ), 120)
        self.assertEqual(rc, 0, out[-400:])
        self.assertTrue(out.strip().endswith("END"), out[-400:])


REAL_GIT = pf.git


class NothingIsLeftInTemp(unittest.TestCase):
    """29 Dec 2026: 11,250 folders of our self-tests filled the C drive of the owner's laptop."""

    CODE = ("import subprocess, sys, tempfile; sys.path.insert(0, sys.argv[1]); import prepush_fast as pf; "
            "e = pf.clean_env(); subprocess.run([sys.executable, '-c', 'import tempfile, os; d = tempfile.mkdtemp(); "
            "p = os.path.join(d, chr(97)); open(p, chr(119)).close(); os.chmod(p, 0o400); print(d)'], env=e, check=True)")

    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.env = dict(os.environ, TMP=self.t.name, TEMP=self.t.name, TMPDIR=self.t.name)

    def run_it(self):
        r = subprocess.run([sys.executable, "-c", self.CODE, HERE], env=self.env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout.strip()

    def test_a_folder_that_a_self_test_leaves_goes_with_the_run(self):
        left = self.run_it()
        self.assertIn(pf.OWN_TEMP, left)
        self.assertEqual(os.listdir(self.t.name), [])

    def test_a_folder_of_a_killed_run_goes_a_day_later(self):
        for name, days in (("old", 2), ("new", 0)):
            d = os.path.join(self.t.name, pf.OWN_TEMP + name)
            os.mkdir(d)
            t = pf.time.time() - days * 86400 - 60
            os.utime(d, (t, t))
        self.run_it()
        self.assertEqual(os.listdir(self.t.name), [pf.OWN_TEMP + "new"])


class ALookBeforeTheCloudCheck(unittest.TestCase):
    # 29 Dec 2026: check/plus-gift-two-pools and check/get-the-app-page went red on a fault row with a cause nobody knows
    # (runs 52577629242, 52577726310), check/build/plus-buying-safe on a fixed date in its own new test (52579761956).
    # Each chat waited about 5 minutes for words that this laptop says in 5 seconds.
    SHA, BASE = "a" * 40, "b" * 40
    GOOD = None

    @classmethod
    def setUpClass(cls):
        with open(os.path.join(HERE, "fixtures", "one-fault-row.jsonl"), encoding="utf-8") as f:
            cls.GOOD = f.read().strip().splitlines()[-1]

    def look(self, ref="check/x", rows=None, guard=(0, ""), head=None, dirty="", git=None):
        def fake(*a, **k):
            return {"merge-base": self.BASE, "rev-parse": head or self.SHA, "status": dirty,
                    "diff": pf.FAULT_LOG if rows is not None else "apps/mobile/x.ts", "show": rows}[a[0]]
        self.ran = []

        def run(cmd, **k):
            self.ran.append(cmd)
            return types.SimpleNamespace(returncode=guard[0], stdout=guard[1], stderr="")
        out = io.StringIO()
        with contextlib.redirect_stdout(out), mock.patch.multiple(pf, git=git or fake, must_git=git or fake), \
                mock.patch.object(pf.subprocess, "run", run):
            code = pf.check_push({"sha": self.SHA, "ref": "refs/heads/" + ref, "remote_sha": ZERO}, sys.executable, "",
                                 fetch=False)
        return code, out.getvalue()

    def test_a_row_with_a_cause_nobody_knows_stops_here(self):
        row = json.loads(self.GOOD)
        self.assertEqual(self.look(rows=self.GOOD)[0], 0)
        code, said = self.look(rows=json.dumps({**row, "cause": "a story, not a key"}))
        self.assertEqual(code, 1, said)
        self.assertIn(row["id"], said)
        self.assertIn("cause must be a key", said)

    def test_a_try_branch_is_not_held_for_a_row(self):  # the cloud check does not hold it either
        row = json.dumps({**json.loads(self.GOOD), "cause": "a story, not a key"})
        self.assertEqual(self.look(ref="check/try/x", rows=row)[0], 0)

    def test_a_fixed_date_in_a_new_test_stops_here(self):
        code, said = self.look(guard=(1, "fixed-dates guard: 1 new fixed-date risk(s)\n  r870-server.test.ts: line 117"))
        self.assertEqual(code, 1, said)
        self.assertIn("r870-server.test.ts", said)
        self.assertIn(self.BASE, self.ran[0])

    def test_a_risky_line_in_a_new_test_stops_here(self):  # 30 Dec 2026, run 52727885051
        code, said = self.look(guard=(1, "test_x.py:9: a test reads a live docs data file\nrisky lines: 1 file(s) read; 1 new"))
        self.assertEqual(code, 1, said)
        self.assertIn("test_x.py:9", said)
        self.assertTrue(any("risky_lines.py" in c for c in self.ran[1]), self.ran)

    def test_a_clean_push_goes_to_the_cloud(self):
        code, said = self.look()
        self.assertEqual(code, 0, said)
        self.assertIn("run in the cloud", said)

    def test_other_files_in_the_folder_are_not_judged(self):  # the guard reads the folder, not the commit
        for kw in ({"head": "c" * 40}, {"dirty": " M x"}):
            code, said = self.look(guard=(1, "1 new fixed-date risk(s)"), **kw)
            self.assertEqual((code, self.ran), (0, []), said)

    def test_a_look_that_breaks_never_holds_the_push(self):
        def boom(*a, **k):
            raise subprocess.TimeoutExpired("git", 60)
        code, said = self.look(git=boom)
        self.assertEqual(code, 0, said)
        self.assertIn("could not finish", said)
        self.assertEqual(self.look(guard=(2, "fixed-dates guard: base commit not found"))[0], 0)


class ACrashNeverMeansYes(unittest.TestCase):
    # R-1222 (23 Dec 2026): on a full laptop the folder step took over 60 s, the check crashed and said "push allowed",
    # also for main. A crash stops a push to main; on another branch the push goes on, because land CI checks it.
    MAIN, LAND = "refs/heads/main", "refs/heads/land/x"

    def go(self, ref, **patches):
        """(exit code, printed text) of one push whose parts are replaced by `patches`."""
        base = {"find_node": lambda: "", "cached": lambda key: False, "remember": lambda key: None,
                "cache_key": lambda *a: "k", "run_steps": lambda *a, **k: ([], []), "run_syntax": lambda *a, **k: [],
                "run_extra": lambda *a, **k: [], "run_alone": lambda *a, **k: ([], []),
                "unknown_hold": lambda *a: None, "git": self.calm, "must_git": self.calm}
        base.update(patches)
        out = io.StringIO()
        with contextlib.redirect_stdout(out), mock.patch.multiple(pf, **base), \
                mock.patch.object(pf.quick_check, "missing_proof", lambda *a, **k: ("not asked in a test", None)):  # F614
            rc = pf.guarded_push({"sha": self.sha, "ref": ref, "remote_sha": ZERO}, sys.executable, fetch=False)
        return rc, out.getvalue()

    @classmethod
    def setUpClass(cls):
        cls.sha = pf.git("rev-parse", "HEAD")

    def calm(self, *a, **k):
        """git with fixed answers where this machine's own state would decide: no changed file, a clean folder."""
        if a[0] == "merge-base":
            return self.sha
        return "" if a[0] in ("status", "diff") else REAL_GIT(*a, **k)

    def boom(self, *a, **k):
        raise subprocess.TimeoutExpired("git", 60)

    def no_direct_check(self):
        """land.py says yes, so the push gets to the steps after it."""
        real = subprocess.run
        return mock.patch.object(pf.subprocess, "run", lambda cmd, **k: types.SimpleNamespace(
            returncode=0, stdout="", stderr="") if "direct-check" in cmd else real(cmd, **k))

    def test_a_crash_before_the_direct_check(self):
        rc, out = self.go(self.MAIN, git=self.boom, must_git=self.boom)
        self.assertEqual(rc, 1, out)
        self.assertIn("run it again", out)
        rc, out = self.go(self.LAND, git=self.boom, must_git=self.boom)
        self.assertEqual(rc, 0, out)
        self.assertIn("prepush_fast (R-993) CRASHED, push allowed", out)

    def test_the_folder_step_fails(self):
        def no_copy(tmp, sha):
            raise RuntimeError("could not make a clean copy of the pushed commit")
        dirty = lambda *a, **k: "dirty" if a[0] == "status" else self.calm(*a, **k)  # noqa: E731
        with self.no_direct_check():
            for ref, want, words in ((self.MAIN, 1, "run it again"), (self.LAND, 0, "push allowed")):
                rc, out = self.go(ref, must_git=dirty, make_copy=no_copy)
                self.assertEqual(rc, want, out)
                self.assertIn(words, out)
                self.assertIn("clean copy", out)

    def test_a_half_made_folder_is_not_good(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(pf, "run_capture", lambda *a: (128, "fatal")):
            with self.assertRaises(RuntimeError):
                pf.make_copy(d, self.sha)
        with mock.patch.object(pf, "run_capture", lambda *a: (None, "")):
            with self.assertRaises(RuntimeError):
                pf.make_copy("x", self.sha)

    def test_the_folder_step_gets_300_seconds(self):
        seen = []
        with mock.patch.object(pf, "run_capture", lambda cmd, cwd, env, t: (seen.append(t), (0, ""))[1]):
            pf.make_copy("x", self.sha)
        self.assertEqual(seen, [300])

    def test_clean_up_never_changes_the_answer(self):
        dirty = lambda *a, **k: "dirty" if a[0] == "status" else self.calm(*a, **k)  # noqa: E731
        with self.no_direct_check():
            for problems, want in (([], 0), (["a red step"], 1)):
                rc, out = self.go(self.MAIN, must_git=dirty, make_copy=lambda tmp, sha: None, run_capture=self.boom,
                                  run_steps=lambda *a, **k: (problems, []))
                self.assertEqual(rc, want, out)

    def test_a_git_error_is_never_clean(self):
        kept = []

        def no_diff(*a, **k):
            if a[0] == "diff":
                raise RuntimeError("git diff: error")
            return self.calm(*a, **k)

        def no_merge_base(*a, **k):
            if a[0] == "merge-base":
                raise RuntimeError("git merge-base: error")
            return self.calm(*a, **k)
        with self.no_direct_check():
            rc, out = self.go(self.MAIN, must_git=no_diff, remember=kept.append)
            self.assertEqual((rc, kept), (1, []), out)
            rc, out = self.go(self.MAIN, must_git=no_merge_base, remember=kept.append)
            self.assertEqual((rc, kept), (1, []), out)
        with self.assertRaises(RuntimeError):
            pf.must_git("diff", "--name-only", "no-such-commit..HEAD")
        self.assertEqual(pf.must_git("rev-parse", "HEAD"), self.sha)

    def test_a_push_line_is_never_skipped(self):
        got = pf.parse_pushes(f"HEAD^{{/fix bug}} {A} refs/heads/main {B}\n\n")
        self.assertEqual(got, [{"sha": A, "ref": "refs/heads/main", "remote_sha": B}])
        with self.assertRaises(ValueError):
            pf.parse_pushes("refs/heads/main\n")

    def test_a_pushed_fault_log_that_cannot_be_read(self):
        def bad_log(*a, **k):
            if a[0] == "diff":
                return pf.FAULT_LOG
            if a[0] == "show":  # this push's copy and main's copy are both broken
                return "{not json"
            return self.calm(*a, **k)
        with self.no_direct_check():
            rc, out = self.go(self.MAIN, must_git=bad_log)
            self.assertEqual(rc, 1, out)
            self.assertIn(pf.FAULT_LOG, out)
            rc, out = self.go(self.LAND, must_git=bad_log)
            self.assertEqual(rc, 0, out)

    def test_the_copy_goes_before_git_is_asked(self):
        # `git worktree remove` empties the target of a junction inside the copy, so the folder must be gone first.
        seen = []
        d = tempfile.mkdtemp()
        with mock.patch.object(pf, "run_capture", lambda cmd, *a: seen.append(os.path.isdir(cmd[-1]))):
            pf.drop_copy(d)
        self.assertEqual(seen, [False])

    def test_a_full_disk_does_not_stop_a_clean_push(self):
        with mock.patch.object(pf, "cache_path", lambda: os.path.join(HERE, "no-such-folder", "x.json")):
            pf.remember("k")

    def test_a_crash_before_the_branch_is_known_is_red(self):
        me = os.path.join(HERE, "prepush_fast.py")
        r = subprocess.run([sys.executable, me], input="one-word\n", capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("run it again", r.stdout)
        r = subprocess.run([sys.executable, me, "--ci-steps"], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 1, r.stdout)

    def test_still_works_a_clean_push_and_a_refused_one(self):
        with self.no_direct_check():
            rc, out = self.go(self.MAIN)
        self.assertEqual(rc, 0, out)
        self.assertIn("clean", out)
        real = subprocess.run
        with mock.patch.object(pf.subprocess, "run", lambda cmd, **k: types.SimpleNamespace(
                returncode=2, stdout="refused", stderr="") if "direct-check" in cmd else real(cmd, **k)):
            rc, out = self.go(self.MAIN)
        self.assertEqual(rc, 2, out)

    def test_the_hook_is_never_quiet_when_it_cannot_run(self):
        """A folder that holds the hook but not the check: the push went up with no check and no word (28 Dec 2026)."""
        hook = os.path.join(ROOT, "scripts", "githooks", "pre-push").replace(os.sep, "/")
        with tempfile.TemporaryDirectory() as d:
            r = subprocess.run(["sh", hook], cwd=d, input="", capture_output=True, text=True, encoding="utf-8")
            self.assertEqual((r.returncode, "the push is stopped" in r.stderr), (1, True), "no git folder: " + r.stderr)
            subprocess.run(["git", "init", "-q", d], check=True)
            r = subprocess.run(["sh", hook], cwd=d, input="", capture_output=True, text=True, encoding="utf-8")
            self.assertEqual((r.returncode, "does not hold scripts/ci/prepush_fast.py" in r.stderr), (1, True), r.stderr)


if __name__ == "__main__":
    unittest.main()
