"""Tests for whole_run_flows.py (R-932, owner 6 Dec 2026: "Just ensure you fix this for good without compromising on
accuracy of releases"): every Android phone-test flow runs in the whole phone run or is allow-listed with a reason.

Run: python3 -m unittest discover -s scripts/ci -p 'test_whole_run_flows.py'
"""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import whole_run_flows as W  # noqa: E402

# A tiny runner with every construct the real one uses.
RUNNER = r'''#!/usr/bin/env bash
OLD_PARTS="a b"
part_x() {
  gate_flow x1 x-one.yaml || return 1
  helper_y
}
helper_y() {
  maestro test "$QA_DIR/y-helper.yaml"
  python3 - "$1" <<'PY'
if True:
    print("not-a-flow.yaml")
fi
PY
}
part_never() {
  uat_flow n never-run.yaml
}
part_loop() {
  for fl in a-one b-two; do
    uat_flow "l${fl}" "loop-$fl.yaml" || rc=1
  done
  uat_flow z "loop-$unknown.yaml"
}
if qa_runs a; then
  maestro test "$QA_DIR/a-flow.yaml"
if [ -n "$X" ]; then
  echo nested
fi
  maestro test "$QA_DIR/a-after-nested.yaml"
  br_check() {
    python3 -c "
import sys
if not sys.argv: sys.exit(1)
" x
  }
fi  # part a
if qa_runs zz; then
  maestro test "$QA_DIR/zz-flow.yaml"
fi
if ! qa_runs br; then
  :
elif [ "$P" = "404" ]; then
  echo skipped
else
  maestro test "$QA_DIR/br-flow.yaml"
fi
if ! qa_runs nobr; then
  maestro test "$QA_DIR/nobr-then.yaml"
else
  maestro test "$QA_DIR/nobr-else.yaml"
fi
qa_runs ux && ! qa_runs uat && { upart ux part_x; }
qa_runs un && ! qa_runs uat && { upart un part_never; }
qa_runs ul && { part_loop; }
if qa_runs ub; then part_one_liner_target; fi
# qa_runs a && maestro test commented-out.yaml
cat > "$f" <<EOF
heredoc-name.yaml
EOF
always_runs
'''

FLOWS = {
    "x-one.yaml": "appId: x\n---\n- runFlow:\n    file: sub-x.yaml\n",
    "sub-x.yaml": "appId: x\n---\n- runFlow: sub-deep.yaml\n",
    "sub-deep.yaml": "appId: x\n---\n- tapOn: Go\n",
    "y-helper.yaml": "appId: x\n---\n",
    "never-run.yaml": "appId: x\n---\n",
    "loop-a-one.yaml": "appId: x\n---\n",
    "loop-b-two.yaml": "appId: x\n---\n",
    "loop-c-three.yaml": "appId: x\n---\n",
    "a-flow.yaml": "appId: x\n---\n",
    "a-after-nested.yaml": "appId: x\n---\n",
    "zz-flow.yaml": "appId: x\n---\n",
    "br-flow.yaml": "appId: x\n---\n",
    "nobr-then.yaml": "appId: x\n---\n",
    "nobr-else.yaml": "appId: x\n---\n",
    "one-liner.yaml": "appId: x\n---\n",
    "commented-out.yaml": "appId: x\n---\n",
    "heredoc-name.yaml": "appId: x\n---\n",
    "always.yaml": "appId: x\n---\n",
}
RUNNER += '''part_one_liner_target() { uat_flow o one-liner.yaml; }
always_runs() {
  gate_flow al always.yaml
}
'''


class Parser(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.qa = Path(self.tmp.name)
        for name, text in FLOWS.items():
            (self.qa / name).write_text(text, encoding="utf-8")
        self.whole = {"a", "b", "br", "nobr", "ux", "ul", "ub"}
        self.got = W.reached_flows(RUNNER, self.whole, self.qa)

    def tearDown(self):
        self.tmp.cleanup()

    def test_gated_blocks_functions_and_sub_flows(self):
        for f in ("a-flow.yaml", "a-after-nested.yaml", "x-one.yaml", "sub-x.yaml", "sub-deep.yaml",
                  "y-helper.yaml", "one-liner.yaml", "always.yaml"):
            self.assertIn(f, self.got, f)

    def test_a_nested_col0_fi_does_not_close_the_part(self):
        # The old part_map closed part a at the nested `fi` and lost a-after-nested.yaml.
        self.assertIn("a-after-nested.yaml", self.got)

    def test_parts_outside_the_whole_run_are_not_counted(self):
        self.assertNotIn("zz-flow.yaml", self.got)       # if qa_runs zz (zz not in the whole run)
        self.assertNotIn("never-run.yaml", self.got)     # qa_runs un && ... (un not in the whole run)

    def test_negated_block_counts_its_else_branch_only(self):
        self.assertIn("br-flow.yaml", self.got)
        self.assertIn("nobr-else.yaml", self.got)
        self.assertNotIn("nobr-then.yaml", self.got)

    def test_loop_names_expand_to_the_loop_values_only(self):
        self.assertIn("loop-a-one.yaml", self.got)
        self.assertIn("loop-b-two.yaml", self.got)
        self.assertNotIn("loop-c-three.yaml", self.got)  # a file with the prefix but not in the loop

    def test_comments_heredocs_and_python_text_are_not_flows(self):
        self.assertNotIn("commented-out.yaml", self.got)
        self.assertNotIn("heredoc-name.yaml", self.got)
        self.assertNotIn("not-a-flow.yaml", self.got)


class Problems(unittest.TestCase):
    def test_a_flow_in_neither_place_fails(self):
        out = W.problems(["a.yaml", "b.yaml"], {"a.yaml"}, {})
        self.assertEqual(len(out), 1)
        self.assertIn("b.yaml", out[0])

    def test_allow_listed_but_run_fails(self):
        out = W.problems(["a.yaml"], {"a.yaml"}, {"a.yaml": "iPhone only: runs in ios.yml"})
        self.assertTrue(any("a.yaml" in p and "remove it from the allow-list" in p for p in out))

    def test_allow_list_entry_for_a_missing_flow_fails(self):
        out = W.problems(["a.yaml"], {"a.yaml"}, {"gone.yaml": "was a picture tour"})
        self.assertTrue(any("gone.yaml" in p for p in out))

    def test_empty_or_short_reason_fails(self):
        out = W.problems(["a.yaml"], set(), {"a.yaml": " "})
        self.assertTrue(any("reason" in p for p in out))

    def test_clean(self):
        self.assertEqual(W.problems(["a.yaml", "b.yaml"], {"a.yaml"}, {"b.yaml": "iPhone only: runs in ios.yml"}), [])


class RealRepo(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.reached = W.whole_run_flows()
        cls.allow = W.load_allowlist()

    def test_every_flow_runs_in_the_whole_run_or_is_allow_listed(self):
        self.assertEqual(W.problems(W.all_flows(), self.reached, self.allow), [])

    def test_the_incident_flows_now_run(self):
        # Main chat, 6 Dec 2026: run 47626599069 never ran R-917, R-878 and R-862.
        for f in ("uat-rel-r917-a-welcome-join.yaml", "uat-rel-r917-life.yaml", "uat-rel-r878-b-gym-tab.yaml",
                  "uat-rel-r862-help.yaml", "uat-rel-r862-mate.yaml", "uat-rel-r701-life-a.yaml",
                  "gate-rest.yaml", "gate-anim.yaml", "gate-clip.yaml"):
            self.assertIn(f, self.reached, f)

    def test_the_old_parser_gaps_are_reached(self):
        # Blocks the old flows_to_check.part_map missed: `if ! qa_runs br`, loop-built names, uat_wp4b's gates.
        for f in ("brand-welcome.yaml", "invite-e.yaml", "checkin-f2c.yaml", "uat-rel-r482-g-shoulder.yaml",
                  "uat-k5.yaml", "j3-end.yaml"):
            self.assertIn(f, self.reached, f)

    def test_whole_parts_come_from_the_shard_planner(self):
        parts = W.whole_parts()
        for p in ("a", "w", "uatc", "u917", "u701", "dnd", "longrest", "anim", "clip", "u444"):
            self.assertIn(p, parts)
        self.assertNotIn("u458", parts)  # switched off (R-493): allow-listed
        self.assertNotIn("mk", parts)


if __name__ == "__main__":
    unittest.main()
