"""The one try-out gate (R-1099 12a A4.1, A4.8; task 4.3): every shared thing (the dispatcher, the landing robot, the
pre-push hook) asks scripts/ci/tryout_gate.py whether each new, changed or affected test has a clean try-out for this
exact version. A temp git repo with a local bare remote; the plan and the store are built in the test. Seconds, no
network.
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

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import tryout_gate as G  # noqa: E402
import tryout_results as TR  # noqa: E402

FLOW = "apps/mobile/qa/uat-rel-f438a-pick.yaml"
IOS = ".maestro/ios/ios-x.yaml"
UNIT = "apps/mobile/test/a.test.ts"
PIN = "2.14.0"
CALLERS = [f"apps/mobile/qa/uat-c{i}.yaml" for i in range(1, 6)]
TRY_OUT = ("REFUSED (try-out): {} has no clean try-out for this version. Push this branch to lab/x and wait for "
           "'clean'.")


def git(cwd, *args):
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr)
    return r.stdout.strip()


def write(root, rel, text):
    p = os.path.join(root, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def plan(**kw):
    out = {"android_parts": [], "android_flows": [], "ios_trials": [], "ios_flows": [], "whole_android": False,
           "whole_files": [], "whole_ios_sub": [], "code": {}, "refused": [], "part_of": {}}
    out.update(kw)
    return out


class Gate(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.remote = os.path.join(self.tmp, "remote.git")
        self.root = os.path.join(self.tmp, "work")
        git(self.tmp, "init", "-q", "--bare", self.remote)
        git(self.tmp, "init", "-q", "-b", "main", self.root)
        for k, v in (("user.email", "t@example.com"), ("user.name", "t"), ("core.autocrlf", "false")):
            git(self.root, "config", k, v)
        git(self.root, "remote", "add", "origin", self.remote)
        write(self.root, ".github/actions/install-maestro/action.yml",
              f'name: x\ninputs:\n  version:\n    description: v\n    required: false\n    default: "{PIN}"\n')
        write(self.root, "apps/mobile/qa/sub-a.yaml", "appId: com.mettleup.app\n---\n- launchApp\n")
        for c in CALLERS:
            write(self.root, c, "appId: com.mettleup.app\n---\n- runFlow: sub-a.yaml\n")
        write(self.root, "apps/mobile/qa/run-device-qa.sh", "echo qa\n")
        write(self.root, "apps/mobile/qa/run-journeys.sh", "echo j\n")
        write(self.root, "apps/mobile/src/a.ts", "export const a = 1\n")
        write(self.root, IOS, "appId: com.mettleup.app\n---\n- launchApp\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "main")
        git(self.root, "push", "-q", "origin", "main")
        self.base = git(self.root, "rev-parse", "HEAD")
        write(self.root, FLOW, "appId: com.mettleup.app\n---\n- runFlow: sub-a.yaml\n")
        write(self.root, UNIT, "import { a } from '../src/a';\n")
        write(self.root, "apps/mobile/src/a.ts", "export const a = 2\n")
        write(self.root, "apps/mobile/qa/sub-a.yaml", "appId: com.mettleup.app\n---\n- launchApp\n- back\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "branch")
        self.head = git(self.root, "rev-parse", "HEAD")
        import land
        self.key = land.change_key(self.base, self.head, cwd=self.root)
        self.records = []
        self.plan = plan()
        self.plan_calls = []

        @contextlib.contextmanager
        def tree(head, root=None):
            yield self.root

        def plan_for(*a, **k):
            self.plan_calls.append(a)
            return self.plan

        def load(kind=None, root=None):
            return [r for r in self.records if kind is None or r.get("kind") == kind]
        for p in (mock.patch.object(G, "head_tree", tree), mock.patch.object(G, "plan_for", plan_for),
                  mock.patch.object(TR, "load_records", load)):
            p.start()
            self.addCleanup(p.stop)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def ids(self, kind, test, extra=None):
        return TR.file_ids(kind, test, self.head, extra, root=self.root)

    def rec(self, test, kind, profile, ids, **kw):
        r = {"test": test, "kind": kind, "profile": profile, "verdict": "clean", "file_ids": ids,
             "app_key": "K", "change_key": self.key, "maestro": "" if kind in TR.CODE_KINDS else PIN,
             "image": "img", "runtime": "rt"}
        r.update(kw)
        return r

    def flow_plan(self):
        return plan(android_parts=["uf438a"], android_flows=[FLOW], part_of={FLOW: "uf438a"})

    def unit_plan(self, **kw):
        return plan(code={"typecheck": [], "unit": {"apps/mobile": [UNIT]},
                          "unit_changed_src": {"apps/mobile": ["apps/mobile/src/a.ts"]}, "worker": [], "panel": [],
                          "journeys": []}, **kw)

    def check(self, scope="all", base=None):
        return G.check(base or self.base, self.head, scope, ref="land/x", root=self.root)

    # ---------------------------------------------------------------- the try-out gate
    def test_a_new_flow_without_a_try_out(self):
        self.plan = self.flow_plan()
        self.assertEqual(self.check(), ([TRY_OUT.format("uf438a")], 7))

    def test_clean_on_owner_and_default_passes(self):
        self.plan = self.flow_plan()
        ids = self.ids("android", FLOW)
        self.records = [self.rec(FLOW, "android", "owner", ids), self.rec(FLOW, "android", "default", ids)]
        self.assertEqual(self.check(), ([], 0))

    def test_clean_on_owner_only_is_refused(self):
        self.plan = self.flow_plan()
        self.records = [self.rec(FLOW, "android", "owner", self.ids("android", FLOW))]
        self.assertEqual(self.check(), ([TRY_OUT.format("uf438a")], 7))

    def test_a_changed_shared_step_needs_its_whole_try_out_run(self):
        whole = ["apps/mobile/qa/sub-a.yaml"]
        self.plan = plan(android_flows=CALLERS, whole_android=True, whole_files=whole,
                         part_of={c: "u" + c.rsplit("-", 1)[1][:2] for c in CALLERS})
        for c in CALLERS:
            ids = self.ids("android", c)
            self.records += [self.rec(c, "android", "owner", ids), self.rec(c, "android", "default", ids)]
        self.assertEqual(self.check(), ([TRY_OUT.format("whole Android run in try-out mode")], 7))
        wids = self.ids("whole-android", "whole-android", whole)
        self.records += [self.rec("whole-android", "whole-android", p, wids) for p in ("owner", "default")]
        self.assertEqual(self.check(), ([], 0))

    def test_rebase_keeps_whole_tryout_12a(self):
        # lean-enforce decision 0, his case (run 50570535760, 20 Dec 2026): the whole records were made at an older
        # change key (df74446f24f1); a rebase that brought in only other files kept the tool blobs, so they count
        whole = ["apps/mobile/qa/sub-a.yaml"]
        self.plan = plan(whole_android=True, whole_files=whole)
        wids = self.ids("whole-android", "whole-android", whole)
        self.records = [self.rec("whole-android", "whole-android", p, wids, change_key="df74446f24f1")
                        for p in ("owner", "default")]
        self.assertEqual(self.check(), ([], 0))
        # main changed a whole-run file of the branch: its blob differs, so a new whole try-out is needed
        self.records = [self.rec("whole-android", "whole-android", p, ["another blob"], change_key="df74446f24f1")
                        for p in ("owner", "default")]
        self.assertEqual(self.check(), ([TRY_OUT.format("whole Android run in try-out mode")], 7))

    def test_an_iphone_changed_flow_names_its_file(self):
        self.plan = plan(ios_trials=["ios-x"], ios_flows=[IOS])
        self.assertEqual(self.check(), ([TRY_OUT.format("ios-x.yaml")], 7))
        ids = self.ids("ios", IOS)
        self.records = [self.rec(IOS, "ios", "big", ids), self.rec(IOS, "ios", "small", ids)]
        self.assertEqual(self.check(), ([], 0))

    def test_a_new_unit_test_without_a_try_out_names_the_file(self):
        self.plan = self.unit_plan()
        self.assertEqual(self.check(), ([TRY_OUT.format(UNIT)], 7))

    def test_the_unit_key_is_the_writers_key(self):
        """The gate keys a code test on the same changed files as the writer (tryout_results.code_inputs)."""
        self.plan = self.unit_plan()
        written = TR.code_records(TR.code_inputs([{"test": UNIT, "kind": "unit"}], self.plan["code"]), self.head,
                                  root=self.root)[0]
        self.records = [self.rec(UNIT, "unit", "", written["file_ids"])]
        self.assertEqual(self.check(), ([], 0))

    def test_app_key_image_and_runtime_are_never_compared(self):
        self.plan = self.flow_plan()
        ids = self.ids("android", FLOW)
        self.records = [self.rec(FLOW, "android", p, ids, app_key="OTHER", image="new image", runtime="android-35")
                        for p in ("owner", "default")]
        self.assertEqual(self.check(), ([], 0))

    def test_another_maestro_pin_is_refused(self):
        self.plan = self.flow_plan()
        ids = self.ids("android", FLOW)
        self.records = [self.rec(FLOW, "android", p, ids, maestro="2.13.0") for p in ("owner", "default")]
        self.assertEqual(self.check(), ([TRY_OUT.format("uf438a")], 7))

    def test_an_empty_change_key_on_the_push_is_refused(self):
        self.plan = self.flow_plan()
        ids = self.ids("android", FLOW)
        self.records = [self.rec(FLOW, "android", p, ids, change_key="") for p in ("owner", "default")]
        self.assertEqual(self.check(base=self.head), ([TRY_OUT.format("uf438a")], 7))

    def test_ids_of_the_whole_android_entry(self):
        whole = ["apps/mobile/qa/run-device-qa.sh", "apps/mobile/qa/sub-a.yaml"]
        p = plan(whole_android=True, whole_files=whole)
        e = [x for x in G.entries(p, "all", {}) if x["test"] == "whole-android"][0]
        self.assertEqual(e, {"name": "whole Android run in try-out mode", "test": "whole-android",
                             "kind": "android", "sides": ["owner", "default"], "needs_whole": True})
        self.assertEqual(G.make_ids_of(p, self.head, self.root)(e),
                         TR.file_ids("whole-android", "whole-android", self.head, whole, root=self.root))

    def test_a_type_check_never_waits_for_a_try_out(self):
        self.plan = plan(code={"typecheck": ["apps/mobile"], "unit": {}, "unit_changed_src": {}, "worker": [],
                               "panel": [], "journeys": []})
        self.assertEqual(self.check(), ([], 0))

    def test_an_empty_plan_passes(self):
        self.assertEqual(self.check(), ([], 0))

    def test_a_store_error_is_exit_1(self):
        self.plan = self.flow_plan()
        with mock.patch.object(TR, "load_records", mock.Mock(side_effect=RuntimeError("no store"))):
            self.assertEqual(self.check(), (["cannot read try-out results: no store"], 1))

    def test_scopes(self):
        p = self.unit_plan(android_flows=[FLOW], ios_flows=[IOS], part_of={FLOW: "uf438a"})
        kinds = lambda s: sorted(e["kind"] for e in G.entries(p, s, p["part_of"]))  # noqa: E731
        self.assertEqual(kinds("all"), ["android", "ios", "unit"])
        self.assertEqual(kinds("code"), ["unit"])
        self.assertEqual(kinds("ios:ios-gate-qr"), ["ios"])
        self.assertEqual(kinds("android:uf438a"), ["android"])
        self.assertEqual(kinds("android:"), ["android"])
        self.assertEqual(kinds("android:u705"), [])

    # ---------------------------------------------------------------- faulty versions
    def test_a_faulty_record_is_exit_8_before_the_try_out_check(self):
        self.plan = self.flow_plan()
        blob = self.ids("android", FLOW)[0][:12]
        self.records = [{"kind": "faulty", "test": FLOW, "blob": blob, "run_id": 50275887354, "label": "WRONG TEST",
                         "tf": "", "words": "", "date": "2026-12-18"}]
        self.assertEqual(self.check(), (["REFUSED (faulty version): uf438a went red as a test fault in run "
                                         "50275887354. Fix the test, try it out on lab/, then run it."], 8))

    def test_faulty_reads_the_tests_token_of_a_fault_row(self):
        e = {"name": "uf438a", "test": FLOW, "kind": "android", "sides": ["owner", "default"], "needs_whole": False}
        rows = [{"id": "TF-148", "runs": [50275887354], "tests": [f"{FLOW}@1bece62b2a3c"]}]
        got = G.faulty([e], [], rows, lambda x: ["1bece62b2a3c" + "0" * 28])
        self.assertEqual(got, [("uf438a", "50275887354", "")])
        self.assertEqual(G.faulty([e], [], rows, lambda x: ["2" * 40]), [])

    # ---------------------------------------------------------------- the robot and the pre-push hook
    def test_robot_hold_phones_skip_checks_code_only(self):
        tip = "R-1 x\n\nPhones-skip: needs the new server function\n"
        self.plan = self.unit_plan(android_flows=[FLOW], part_of={FLOW: "uf438a"})
        self.assertEqual(G.robot_hold(self.base, self.head, tip, root=self.root),
                         f"held: no clean try-out: {UNIT}")
        written = TR.code_records(TR.code_inputs([{"test": UNIT, "kind": "unit"}], self.plan["code"]), self.head,
                                  root=self.root)[0]
        self.records = [self.rec(UNIT, "unit", "", written["file_ids"])]
        self.assertIsNone(G.robot_hold(self.base, self.head, tip, root=self.root))

    def test_robot_hold_names_joined_and_errors(self):
        self.plan = self.unit_plan(android_flows=[FLOW], part_of={FLOW: "uf438a"})
        self.assertEqual(G.robot_hold(self.base, self.head, "R-1 x", root=self.root),
                         f"held: no clean try-out: uf438a, {UNIT}")
        with mock.patch.object(TR, "load_records", mock.Mock(side_effect=RuntimeError("no store"))):
            self.assertEqual(G.robot_hold(self.base, self.head, "R-1 x", root=self.root),
                             "held: cannot read try-out results: no store")

    def test_prepush_store_error_lets_the_push_through(self):
        self.plan = self.flow_plan()
        out = io.StringIO()
        with mock.patch.object(TR, "load_records", mock.Mock(side_effect=RuntimeError("no store"))), \
                contextlib.redirect_stdout(out):
            self.assertEqual(G.prepush(self.base, self.head, "refs/heads/land/x", root=self.root), [])
        self.assertIn("could not read try-out results; the robot checks again", out.getvalue())

    def test_prepush_refs(self):
        self.plan = self.flow_plan()
        self.assertEqual(G.prepush(self.base, self.head, "refs/heads/land/x", root=self.root),
                         [TRY_OUT.format("uf438a")])
        self.assertEqual(G.prepush(self.base, self.head, "refs/heads/preview/x", root=self.root), [])
        self.assertEqual(G.prepush(self.base, self.head, "refs/heads/lab/x", root=self.root), [])

    def test_prepush_release_branch_never_plans(self):
        self.plan = self.flow_plan()
        self.plan_calls.clear()
        self.assertEqual(G.prepush(self.base, self.head, "refs/heads/land/release-1.4.0", root=self.root), [])
        self.assertEqual(self.plan_calls, [])


class Words(unittest.TestCase):
    def test_refusal_words(self):
        self.assertEqual(G.refusal("try-out", "uf438a", "pick-x"),
                         "REFUSED (try-out): uf438a has no clean try-out for this version. Push this branch to "
                         "lab/pick-x and wait for 'clean'.")
        self.assertEqual(G.refusal("faulty", "uf438a", run="50275887354", family="uat-x.yaml"),
                         "REFUSED (faulty version): uf438a went red as a test fault in run 50275887354. Fix the test, "
                         "try it out on lab/, then run it.\nSame word or id in: uat-x.yaml")
        self.assertEqual(G.refusal("preview", "", "pick-x"),
                         "REFUSED (Preview): shared phone runs on preview/ wait for his Preview yes. Run a try-out on "
                         "lab/pick-x instead.")
        self.assertEqual(G.refusal("held-tryout", "uf438a"), "held: no clean try-out: uf438a")
        self.assertEqual(G.refusal("held-faulty", "uf438a", run="5"),
                         "held: faulty version: uf438a went red as a test fault in run 5")
        self.assertEqual(G.topic_of("land/pick-x"), "pick-x")
        self.assertEqual(G.topic_of("preview/a/b"), "a/b")

    def test_a_full_ref_names_its_lab_branch(self):
        # lean-enforce decision 0 (b): the refusal said "lab/heads/land/r1099-12a-gate" for a full ref
        self.assertEqual(G.short_ref("refs/heads/land/r1099-12a-gate"), "land/r1099-12a-gate")
        self.assertEqual(G.short_ref("land/x"), "land/x")
        self.assertEqual(G.topic_of("refs/heads/land/r1099-12a-gate"), "r1099-12a-gate")
        line = G.refusal("try-out", "whole Android run in try-out mode", G.topic_of("refs/heads/land/r1099-12a-gate"))
        self.assertIn("Push this branch to lab/r1099-12a-gate and wait", line)
        self.assertNotIn("heads", line)

    def test_preview_ok(self):
        self.assertTrue(G.preview_ok('Preview yes: "looks good" (2026-12-19 10:00)', False))
        self.assertTrue(G.preview_ok('x\n- Preview yes: "ok" (2026-12-19 10:00)\n', False))
        self.assertFalse(G.preview_ok('`Preview yes: "<his words>" (<date time>)` here.', False))
        self.assertFalse(G.preview_ok('- [ ] 8.2 After his "looks good": ... writes `Preview yes: ...`', False))
        self.assertFalse(G.preview_ok("Preview yes:", False))
        self.assertFalse(G.preview_ok("Preview skipped: away (2026-12-19)", False))
        self.assertTrue(G.preview_ok("Preview skipped: away (2026-12-19)", True))


class MaestroPin(unittest.TestCase):
    """The gate's Maestro version and the try-out writer's are the same pin (task 4.3 `versions`)."""

    def test_the_pin_is_read_from_the_action(self):
        with open(os.path.join(HERE, "..", "..", ".github", "actions", "install-maestro", "action.yml"),
                  encoding="utf-8") as f:
            text = f.read()
        pin = TR.maestro_pin(text)
        self.assertRegex(pin, r"^\d+\.\d+\.\d+$")

    def test_the_writer_records_the_pin_when_no_maestro_is_given(self):
        seen = {}
        tmp = tempfile.mkdtemp()
        try:
            p = os.path.join(tmp, "recs.json")
            with open(p, "w", encoding="utf-8") as f:
                f.write('[{"test": "apps/mobile/qa/x.yaml", "kind": "android", "profile": "owner"}]')
            with mock.patch.object(TR, "add", lambda recs, **kw: seen.update(kw) or "results/x.json"), \
                    contextlib.redirect_stdout(io.StringIO()):
                TR.main(["x", "add", "--records", p, "--run-id", "1"])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertEqual(seen["maestro"], TR.maestro_pin_at())


if __name__ == "__main__":
    unittest.main()
