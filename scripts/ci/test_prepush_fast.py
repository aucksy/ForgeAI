#!/usr/bin/env python3
"""Self-tests for prepush_fast.py (R-993, owner 11 Dec 2026: "a fault is closed only when its lock is built and runs
before push"). Seconds; no network, no git writes.

Run: python3 -m unittest discover -s scripts/ci -p 'test_prepush_fast.py'
"""
import os
import sys
import unittest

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
        for want in ("Phone-test files parse", "Phone-test scroll lint", "Every phone flow is in the whole run",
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


class HeavyStepsGoToLandCi(unittest.TestCase):
    """R-997: a step over HEAVY_S seconds last time is never run on the laptop; paperwork also skips over SLOW_S."""
    S = [{"name": "heavy", "needs": "python"}, {"name": "slow", "needs": "python"},
         {"name": "quick", "needs": "python"}, {"name": "new", "needs": "python"}, {"name": "js", "needs": "node"}]
    T = {"heavy": pf.HEAVY_S + 1, "slow": pf.SLOW_S + 1, "quick": 2.0, "js": 1.0}

    def names(self, todo):
        return [s["name"] for s in todo]

    def test_code_push_skips_only_heavy(self):
        todo, notes, no_node = pf.pick_steps(self.S, self.T, paper=False, node="node")
        self.assertEqual(self.names(todo), ["slow", "quick", "new", "js"])
        self.assertEqual([n for n, _ in notes], ["heavy"])
        self.assertIn("land CI", notes[0][1])
        self.assertEqual(no_node, [])

    def test_paper_push_skips_slow_too(self):
        todo, notes, _ = pf.pick_steps(self.S, self.T, paper=True, node="node")
        self.assertEqual(self.names(todo), ["quick", "new", "js"])
        self.assertEqual([n for n, _ in notes], ["heavy", "slow"])

    def test_no_node(self):
        todo, _, no_node = pf.pick_steps(self.S, self.T, paper=False, node="")
        self.assertNotIn("js", self.names(todo))
        self.assertEqual(no_node, ["js (node not found)"])

    def test_heavy_limit_stays_below_step_timeout(self):
        self.assertLess(pf.HEAVY_S, pf.STEP_TIMEOUT)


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
        self.assertIn("the fault log's numbers clash with main's", h)
        self.assertIn("TF-123 is used by 2 rows", h)
        self.assertIn("run python3 scripts/ci/test_faults.py renumber", h)

    def test_an_unrebased_row_with_main_s_number_stops(self):
        self.assertIn("TF-123 on this branch is another fault than TF-123 on main", self.hold([self.B]))

    def test_an_edited_main_row_passes(self):
        self.assertIsNone(self.hold([dict(self.MAIN[0], lock="abc1234")]))

    def test_a_new_number_passes(self):
        self.assertIsNone(self.hold(self.MAIN + [dict(self.B, id="TF-124")]))

    def test_a_push_that_does_not_change_the_log_passes(self):
        self.assertIsNone(self.hold([self.B], files=("README.md",)))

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
        slow = {self.NAME: pf.HEAVY_S + 1}
        todo, notes, _ = pf.pick_steps(steps, slow, paper=True, node="node", files=["docs/qa/test-faults.jsonl"])
        self.assertEqual([s["name"] for s in todo], [self.NAME])
        todo, notes, _ = pf.pick_steps(steps, slow, paper=True, node="node", files=["docs/CLAUDE-NOTES.md"])
        self.assertEqual(todo, [])
        self.assertTrue(pf.reads_changed("No Gaps card check", ["docs/changes/R-1068.json"]))
        self.assertFalse(pf.reads_changed("No Gaps card check", ["docs/changesX.md"]))

    def test_every_reads_name_is_a_quick_step(self):
        names = {s["name"] for s in pf.quick_steps()}
        for n in pf.READS:
            self.assertIn(n, names, f"READS names {n!r}, which is not a quick step of ci.yml's check job")

    def test_a_step_that_reads_a_change_but_runs_long_is_left_to_land_ci_with_a_note(self):
        steps = [{"name": self.NAME, "needs": "python"}]
        todo, notes, _ = pf.pick_steps(steps, {self.NAME: pf.READS_CAP_S + 1}, paper=True, node="node",
                                       files=["docs/qa/test-faults.jsonl"])
        self.assertEqual(todo, [])
        self.assertIn("reads a file this push changes", notes[0][1])

    def test_every_docs_file_a_quick_step_script_names_is_in_reads_or_named_not_read(self):
        import re
        lit = re.compile(r"""["'](docs/[\w./-]*)["']""")
        for s in pf.quick_steps():
            for m in sorted(set(re.findall(r"scripts/(?:ci/)?[\w./-]+\.(?:py|mjs)", s.get("run", "")))):
                with open(os.path.join(ROOT, m), encoding="utf-8", errors="replace") as f:
                    for p in lit.findall(f.read()):
                        ok = pf.covers(pf.READS.get(s["name"], ()) + pf.NAMED_NOT_READ.get(s["name"], ()), [p])
                        self.assertTrue(ok, f"{m} (step {s['name']!r}) names {p}: add it to READS or NAMED_NOT_READ")


if __name__ == "__main__":
    unittest.main()
