"""The landing robot holds a land/ branch without clean try-outs (R-1099 12a A4.3; task 4.8): land.state asks the one
try-out gate (tryout_gate.robot_hold) and holds with its line, starts no phone item while held, and a phone-tool edit
needs a clean whole Android try-out instead of a strict whole run (F406's extra run is gone). Seconds; no network: git
runs in a temporary folder, GitHub, phones_state and the store are fakes.

Run: python -m unittest discover -s scripts/ci -p 'test_land_tryout.py'
"""
import contextlib
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import land  # noqa: E402
import tryout_gate as G  # noqa: E402
import tryout_results as TR  # noqa: E402

FLOW = "apps/mobile/qa/uat-rel-f438a-pick.yaml"
UNIT = "apps/mobile/test/a.test.ts"
TOOL = "apps/mobile/qa/run-device-qa.sh"
PIN = "2.14.0"
CALLERS = [f"apps/mobile/qa/uat-c{i}.yaml" for i in range(1, 3)]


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


class LandTryout(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        remote = os.path.join(self.tmp, "remote.git")
        self.root = os.path.join(self.tmp, "work")
        git(self.tmp, "init", "-q", "--bare", remote)
        git(self.tmp, "init", "-q", "-b", "main", self.root)
        for k, v in (("user.email", "t@example.com"), ("user.name", "t"), ("core.autocrlf", "false")):
            git(self.root, "config", k, v)
        git(self.root, "remote", "add", "origin", remote)
        write(self.root, ".github/actions/install-maestro/action.yml",
              f'name: x\ninputs:\n  version:\n    description: v\n    required: false\n    default: "{PIN}"\n')
        write(self.root, "apps/mobile/qa/sub-a.yaml", "appId: com.mettleup.app\n---\n- launchApp\n")
        for c in CALLERS:
            write(self.root, c, "appId: com.mettleup.app\n---\n- runFlow: sub-a.yaml\n")
        write(self.root, TOOL, "echo qa\n")
        write(self.root, "apps/mobile/src/a.ts", "export const a = 1\n")
        write(self.root, "docs/x.md", "x\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "main")
        git(self.root, "push", "-q", "origin", "main")
        self.base = git(self.root, "rev-parse", "HEAD")
        self.tip = "branch"
        self.plan = plan()
        self.records = []
        self.hold_calls = 0
        self.phones = {"key": None, "items": [], "results": {}, "verdict": "pass", "stale": []}

        @contextlib.contextmanager
        def tree(head, root=None):
            yield self.root

        def load(kind=None, root=None):
            return [r for r in self.records if kind is None or r.get("kind") == kind]

        def lgit(*args, check=True, capture=True):
            if args and args[0] == "fetch":
                return ""
            r = subprocess.run(["git", *args], cwd=self.root, capture_output=True, text=True)
            if check and r.returncode:
                raise land.LandError(r.stderr)
            return r.stdout.strip()

        real_hold = G.robot_hold

        def counted_hold(*a, **k):
            self.hold_calls += 1
            return real_hold(*a, **k)

        green = [{"status": "completed", "conclusion": "success", "event": "push"}]
        patches = [mock.patch.object(G, "head_tree", tree), mock.patch.object(G, "plan_for", lambda *a, **k: self.plan),
                   mock.patch.object(TR, "load_records", load), mock.patch.object(G, "robot_hold", counted_hold),
                   mock.patch.object(land, "git", lgit), mock.patch.object(land, "git_ok", lambda *a: True),
                   mock.patch.object(land, "ci_runs", lambda *a, **k: green),
                   mock.patch.object(land, "log_at", lambda *a, **k: []),
                   mock.patch.object(land, "owed_hold", lambda *a, **k: None),
                   mock.patch.object(land, "phones_state", lambda *a, **k: dict(self.phones)),
                   mock.patch.object(land, "TRYOUT_ROOT", self.root)]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        land._TRYOUT_HOLD.clear()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def branch(self, files, tip=None):
        git(self.root, "checkout", "-q", "-B", "land-x", self.base)
        for rel, text in files.items():
            write(self.root, rel, text)
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", tip or self.tip)
        self.head = git(self.root, "rev-parse", "HEAD")
        git(self.root, "checkout", "-q", "main")
        return self.head

    def state(self, branch="land/x"):
        return land.state(branch, self.head, self.base, False, 1900000000)

    def key(self):
        return land.change_key(self.base, self.head, cwd=self.root)

    def rec(self, test, kind, profile, ids, **kw):
        r = {"test": test, "kind": kind, "profile": profile, "verdict": "clean", "file_ids": ids, "app_key": "K",
             "change_key": self.key(), "maestro": "" if kind in TR.CODE_KINDS else PIN, "image": "i", "runtime": "r"}
        r.update(kw)
        return r

    def new_flow(self, tip=None):
        self.branch({FLOW: "appId: com.mettleup.app\n---\n- launchApp\n"}, tip)
        self.plan = plan(android_parts=["uf438a"], android_flows=[FLOW], part_of={FLOW: ["uf438a"]})

    def item(self):
        return {"id": "android-default", "workflow": "qa-device.yml", "inputs": {"only": "uf438a"}, "title": "t"}

    def test_a_new_flow_without_a_try_out_is_held(self):
        self.new_flow()
        self.phones = {"key": "k", "items": [self.item()], "results": {"android-default": ("pass", None)},
                       "verdict": "pass", "stale": []}
        st = self.state()
        self.assertEqual(st["action"], "held")
        self.assertEqual(st["hold"], "held: no clean try-out: uf438a")
        self.assertEqual(st["phones"]["items"], [])

    def test_a_missing_phone_item_does_not_hide_the_hold(self):
        self.new_flow()
        self.phones = {"key": "k", "items": [self.item()], "results": {"android-default": ("missing", None)},
                       "verdict": "wait", "stale": []}
        st = self.state()
        self.assertEqual((st["action"], st["hold"]), ("held", "held: no clean try-out: uf438a"))

    def test_clean_on_both_profiles_lands_as_before(self):
        self.new_flow()
        ids = TR.file_ids("android", FLOW, self.head, None, root=self.root)
        self.records = [self.rec(FLOW, "android", p, ids) for p in ("owner", "default")]
        self.phones = {"key": "k", "items": [self.item()], "results": {"android-default": ("pass", None)},
                       "verdict": "pass", "stale": []}
        st = self.state()
        self.assertEqual(st["action"], "land")
        self.assertIsNone(st["hold"])
        self.assertEqual(st["phones"]["items"], [self.item()])

    def test_a_changed_shared_step_needs_its_whole_try_out_run(self):
        self.branch({"apps/mobile/qa/sub-a.yaml": "appId: com.mettleup.app\n---\n- launchApp\n- back\n"})
        self.plan = plan(android_parts=["uc"], android_flows=list(CALLERS), part_of={c: ["uc"] for c in CALLERS},
                         whole_android=True, whole_files=["apps/mobile/qa/sub-a.yaml"])
        self.records = [self.rec(c, "android", p, TR.file_ids("android", c, self.head, None, root=self.root))
                        for c in CALLERS for p in ("owner", "default")]
        st = self.state()
        self.assertEqual(st["hold"], "held: no clean try-out: whole Android run in try-out mode")

    def test_a_tool_edit_needs_a_clean_whole_try_out_not_a_strict_run(self):
        self.assertEqual(land.phone_items({"parts": [], "broad": [], "ios": [], "journeys": []}, "k", [TOOL]), [])
        self.branch({TOOL: "echo qa2\n"})
        self.plan = plan(whole_android=True, whole_files=[TOOL])
        st = self.state()
        self.assertEqual((st["action"], st["hold"]), ("held", "held: no clean try-out: whole Android run in try-out mode"))
        ids = TR.file_ids("whole-android", "whole-android", self.head, [TOOL], root=self.root)
        self.records = [self.rec("whole-android", "android", p, ids) for p in ("owner", "default")]
        land._TRYOUT_HOLD.clear()
        st = self.state()
        self.assertEqual((st["action"], st["hold"]), ("land", None))

    def test_fixes_red_with_a_changed_unit_test_and_no_record_is_held(self):
        self.branch({UNIT: "import { a } from '../src/a';\n", FLOW: "x: 1\n"}, tip="Fixes red: 123")
        self.plan = plan(android_parts=["uf438a"], android_flows=[FLOW], part_of={FLOW: ["uf438a"]},
                         code={"typecheck": ["apps/mobile"], "unit": {"apps/mobile": [UNIT]}, "unit_changed_src": {},
                               "worker": [], "panel": [], "journeys": []})
        st = self.state()
        self.assertEqual((st["action"], st["hold"]), ("held", f"held: no clean try-out: {UNIT}"))

    def test_phones_skip_with_a_new_flow_is_not_held(self):
        self.new_flow(tip="branch\n\nPhones-skip: needs the new server function")
        self.assertEqual(self.state()["action"], "land")

    def test_scripts_and_docs_only_are_not_held(self):
        self.branch({"docs/x.md": "y\n", "scripts/ci/x.py": "x = 1\n"})
        self.plan = plan()
        self.assertEqual(self.state()["action"], "land")

    def test_a_robot_rebase_keeps_the_try_out(self):
        self.new_flow()
        ids = TR.file_ids("android", FLOW, self.head, None, root=self.root)
        self.records = [self.rec(FLOW, "android", p, ids) for p in ("owner", "default")]
        write(self.root, "docs/y.md", "main moved\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "main 2")
        old_base, self.base = self.base, git(self.root, "rev-parse", "HEAD")
        git(self.root, "checkout", "-q", "-B", "land-x", self.base)
        write(self.root, FLOW, "appId: com.mettleup.app\n---\n- launchApp\n")
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", "branch")
        self.head = git(self.root, "rev-parse", "HEAD")
        git(self.root, "checkout", "-q", "main")
        self.assertTrue(old_base)
        self.assertEqual(self.state()["action"], "land")

    def test_a_release_branch_is_never_held_and_never_asks(self):
        self.branch({"apps/mobile/app.json": "{}\n", FLOW: "x: 1\n"})
        self.plan = plan(android_parts=["uf438a"], android_flows=[FLOW], part_of={FLOW: ["uf438a"]})
        st = self.state("land/release-1.4.0")
        self.assertNotEqual(st["action"], "held")
        self.assertEqual(self.hold_calls, 0)


if __name__ == "__main__":
    unittest.main()
