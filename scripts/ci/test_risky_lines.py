"""The risky-lines lint refuses risky test lines (R-1099 12a A5.3; TF-140, TF-122, TF-532).

Six rules on new or changed files: a test that reads a live docs data file, a `repeat` with no `times`, an AI
assert, an `optional` assert with no "# why" line, a paid machine in a
workflow, and two stand-ins for one stub file. Lines already on main sit in
scripts/ci/risky_lines_baseline.json, which may only shrink. Seconds, no network.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import risky_lines as rl  # noqa: E402

TEST = "scripts/ci/test_new_thing.py"
FLOW = "apps/mobile/qa/uat-new.yaml"
IOS = ".maestro/ios/uat-new.yaml"
WF = ".github/workflows/new.yml"
# The hand lines name the live folder through D, so this file's own source holds no live path.
D = "docs"


def rules(path, text):
    return [f[0] for f in rl.findings(path, text)]


class LiveData(unittest.TestCase):
    def test_open_of_a_live_file_is_refused_naming_the_fixture_folder(self):
        line = f'data = json.load(open(os.path.join(ROOT, "{D}/qa/fix-me.json")))\n'
        self.assertEqual(rules(TEST, line), [rl.LIVE_DATA])
        msg = rl.refusal(TEST, 1, rl.LIVE_DATA, line)
        self.assertIn("scripts/ci/fixtures/", msg)
        self.assertIn("as test_ci_scope.py does", msg)
        self.assertTrue(msg.startswith(f"{TEST}:1: "))

    def test_read_file_sync_is_refused(self):
        line = f"const rows = readFileSync('{D}/qa/test-faults.jsonl', 'utf8');\n"
        self.assertEqual(rules("apps/mobile/test/x.test.ts", line), [rl.LIVE_DATA])

    def test_the_path_alone_passes(self):
        self.assertEqual(rules(TEST, f'FIX = "{D}/qa/fix-me.json"\n'), [])

    def test_assigned_then_read_is_refused_on_the_read_line(self):
        text = f'FIX = "{D}/qa/fix-me.json"\n\n\ndef test_x():\n    with open(FIX) as f:\n        f.read()\n'
        got = rl.findings(TEST, text)
        self.assertEqual([(r, n) for r, n, _ in got], [(rl.LIVE_DATA, 5)])

    def test_join_form_is_refused(self):
        line = f'    with open(os.path.join(root, "{D}", "release", "x.txt"), encoding="utf-8") as f:\n'
        self.assertEqual(rules(TEST, line), [rl.LIVE_DATA])

    def test_a_non_test_file_is_not_read(self):
        self.assertEqual(rules("scripts/ci/land.py", f'json.load(open("{D}/qa/fix-me.json"))\n'), [])


class Flows(unittest.TestCase):
    REPEAT = "appId: x\n---\n- repeat:\n    while:\n      visible: Next\n    commands:\n      - tapOn: Next\n"
    AI = "appId: x\n---\n- assertWithAI:\n    assertion: the card shows\n"
    OPT = "appId: x\n---\n- assertVisible:\n    text: Banner\n    optional: true\n"
    WHY = "appId: x\n---\n# why: the banner shows only on Mondays\n- assertVisible:\n    text: Banner\n    optional: true\n"

    def test_repeat_with_while_and_no_times_is_refused(self):
        self.assertEqual(rules(FLOW, self.REPEAT), [rl.REPEAT])

    def test_repeat_with_times_passes(self):
        self.assertEqual(rules(FLOW, self.REPEAT.replace("    while:", "    times: 3\n    while:")), [])

    def test_ai_assert_is_refused(self):
        self.assertEqual(rules(FLOW, self.AI), [rl.AI_ASSERT])

    def test_optional_assert_is_refused_and_passes_with_a_why_line(self):
        self.assertEqual([(r, n) for r, n, _ in rl.findings(FLOW, self.OPT)], [(rl.OPTIONAL, 3)])
        self.assertEqual(rules(FLOW, self.WHY), [])

    def test_iphone_flows_too(self):
        for text, rule in ((self.REPEAT, rl.REPEAT), (self.AI, rl.AI_ASSERT), (self.OPT, rl.OPTIONAL)):
            self.assertEqual(rules(IOS, text), [rule])


class PaidMachine(unittest.TestCase):
    def test_paid_machines_are_refused(self):
        for v in ("macos-15-xlarge", "ubuntu-latest-4-cores"):
            text = f"jobs:\n  a:\n    runs-on: {v}\n"
            self.assertEqual(rules(WF, text), [rl.PAID])
            self.assertIn("paid machine: use ubuntu-latest, ubuntu-24.04, macos-26 or macos-15",
                          rl.refusal(WF, 3, rl.PAID, text.splitlines()[2]))

    def test_free_machines_and_expressions_pass(self):
        for v in ("ubuntu-latest", "ubuntu-24.04", "macos-26", "macos-15", "${{ inputs.mac || 'macos-26' }}"):
            self.assertEqual(rules(WF, f"jobs:\n  a:\n    runs-on: {v}\n"), [], v)

    def test_an_expression_with_a_paid_literal_is_refused(self):
        self.assertEqual(rules(WF, "    runs-on: ${{ inputs.mac || 'macos-15-xlarge' }}\n"), [rl.PAID])


class Baseline(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.d, ignore_errors=True)

        def git(*a):
            subprocess.run(["git", *a], cwd=self.d, check=True, capture_output=True)
        self.git = git
        git("init", "-q")
        git("config", "user.email", "t@t")
        git("config", "user.name", "t")
        os.makedirs(os.path.join(self.d, "apps/mobile/qa"))
        os.makedirs(os.path.join(self.d, "scripts/ci"))
        self.write(FLOW, Flows.AI)
        git("add", "-A")
        git("commit", "-q", "-m", "base")
        self.base = subprocess.run(["git", "rev-parse", "HEAD"], cwd=self.d, capture_output=True,
                                   text=True).stdout.strip()

    def write(self, rel, text):
        with open(os.path.join(self.d, rel), "w", encoding="utf-8", newline="\n") as f:
            f.write(text)

    def run_rl(self, *args):
        return rl.main(["--root", self.d, *args])

    def test_write_baseline_then_all_passes_and_the_baseline_may_only_shrink(self):
        self.assertEqual(self.run_rl("--all"), 1)
        self.assertEqual(self.run_rl("--all", "--write-baseline"), 0)
        with open(os.path.join(self.d, rl.BASELINE_REL), encoding="utf-8") as f:
            self.assertEqual(list(json.load(f)), [rl.AI_ASSERT])
        self.assertEqual(self.run_rl("--all"), 0)
        self.write("apps/mobile/qa/uat-two.yaml", Flows.OPT)
        self.assertEqual(self.run_rl("--all", "--write-baseline"), 1)  # baseline may only shrink

    def test_base_reads_only_added_or_changed_files(self):
        self.write("apps/mobile/qa/uat-two.yaml", Flows.OPT)
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "head")
        self.assertEqual(self.run_rl("--base", self.base), 1)
        self.git("rm", "-q", "apps/mobile/qa/uat-two.yaml")
        self.git("commit", "-q", "-m", "gone")
        self.assertEqual(self.run_rl("--base", self.base), 0)  # uat-new.yaml's AI assert is not in the diff


class StubClash(unittest.TestCase):
    """TF-532: the real case, a new unit test with different stand-ins for names that share one stub file."""
    UNIT = "apps/mobile/test/onboarding/new.test.ts"
    STORAGE = "vi.mock('@react-native-async-storage/async-storage', () => ({\n  default: { getItem: async () => null },\n}));\n"
    RN = "vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));\n"
    stubs = rl.stub_rules(rl.ROOT)

    def test_two_different_stand_ins_are_refused_on_the_second_one(self):
        got = rl.findings(self.UNIT, self.STORAGE + self.RN, self.stubs)
        self.assertEqual([(r, n) for r, n, _ in got], [(rl.STUB, 4)])
        self.assertIn("one shared object", rl.refusal(self.UNIT, 4, rl.STUB))

    def test_one_shared_stand_in_passes(self):
        text = "vi.mock('@react-native-async-storage/async-storage', () => fake);\nvi.mock('react-native', () => fake);\n"
        self.assertEqual(rl.findings(self.UNIT, text, self.stubs), [])

    def test_names_with_no_shared_stub_pass(self):
        text = self.RN + "vi.mock('@/shop/gymApi', () => ({ a: 1 }));\nvi.mock('expo-constants', () => ({ b: 2 }));\n"
        self.assertEqual(rl.findings(self.UNIT, text, self.stubs), [])

    def test_the_older_files_of_the_cloud_test_are_let_through(self):
        self.assertIn("apps/mobile/test/lib/d46Outbox.test.ts", self.stubs[1])
        self.assertEqual(rl.findings("apps/mobile/test/lib/d46Outbox.test.ts", self.STORAGE + self.RN, self.stubs), [])


class OnMain(unittest.TestCase):
    def test_all_on_this_tree_with_the_baseline_passes(self):
        self.assertEqual(rl.main(["--all"]), 0)


if __name__ == "__main__":
    unittest.main()
