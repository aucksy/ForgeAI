"""R-1066 (F406): a step output that is missing equals '0' in a GitHub Actions `if:`.

Run 50236215987: the Test Lab "Not tested" step was guarded by
`steps.run.outputs.code != '0' && ...`. The crawl step never ran, the output was missing (null), GitHub turned null
and '0' into the number 0, called them equal, and SKIPPED the step. Any `if:` that compares a step (or job) output
with '0' must also look at whether that step ran: `steps.<id>.outcome`, `needs.<id>.result`, or a format() wrapper.

Run: python3 -m unittest discover -s scripts/ci -p 'test_workflow_missing_output.py'   (ci.yml runs it)
"""
import glob
import os
import re
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
WORKFLOWS = os.path.join(ROOT, ".github", "workflows")

# steps.<id>.outputs.<name> or needs.<id>.outputs.<name> compared (== or !=) with '0' / "0" / 0, either side.
_OUT = r"(steps|needs)\.([A-Za-z0-9_-]+)\.outputs\.[A-Za-z0-9_-]+"
_ZERO = r"(?:'0'|\"0\"|0(?![\w.]))"
_CMP = re.compile(rf"{_OUT}\s*[!=]=\s*{_ZERO}|{_ZERO}\s*[!=]=\s*{_OUT}")


def unsafe_zero_compares(cond):
    """Ids whose output is compared with '0' in `cond` without a check that the step or job ran."""
    bad = []
    for m in _CMP.finditer(cond):
        kind, sid = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        ran = rf"{kind}\.{re.escape(sid)}\.(outcome|conclusion|result)\b"
        if re.search(ran, cond) or "format(" in cond:
            continue
        bad.append(f"{kind}.{sid}")
    return bad


def if_lines(text):
    """(line number, condition) for every single-line `if:` in a workflow."""
    for n, line in enumerate(text.splitlines(), 1):
        m = re.match(r"\s*(?:-\s+)?if:\s*(.+?)\s*$", line)
        if m:
            yield n, m.group(1)


OLD = "always() && steps.run.outputs.code != '0' && steps.run.outputs.code != '10'"
NEW = "always() && (steps.run.outcome != 'success' || (steps.run.outputs.code != '0' && steps.run.outputs.code != '10'))"


class Rule(unittest.TestCase):
    def test_the_old_not_tested_condition_fails(self):
        self.assertEqual(unsafe_zero_compares(OLD), ["steps.run"])

    def test_the_fixed_not_tested_condition_passes(self):
        self.assertEqual(unsafe_zero_compares(NEW), [])

    def test_other_shapes(self):
        self.assertEqual(unsafe_zero_compares("'0' == steps.a.outputs.n"), ["steps.a"])
        self.assertEqual(unsafe_zero_compares("needs.b.outputs.n == 0"), ["needs.b"])
        self.assertEqual(unsafe_zero_compares("needs.b.result == 'success' && needs.b.outputs.n == 0"), [])
        self.assertEqual(unsafe_zero_compares("format('x{0}', steps.a.outputs.n) != 'x0'"), [])
        # a different step's outcome does not cover this one
        self.assertEqual(unsafe_zero_compares("steps.b.outcome == 'success' && steps.a.outputs.n != '0'"), ["steps.a"])
        # comparisons with other values are not this trap (null only equals '0', '' and false)
        self.assertEqual(unsafe_zero_compares("steps.a.outputs.n == '10'"), [])
        self.assertEqual(unsafe_zero_compares("steps.a.outputs.n == '0.5'"), [])


class Workflows(unittest.TestCase):
    def test_no_workflow_compares_a_maybe_missing_output_with_zero(self):
        files = sorted(glob.glob(os.path.join(WORKFLOWS, "*.yml")) + glob.glob(os.path.join(WORKFLOWS, "*.yaml")))
        self.assertTrue(files, "no workflows found")
        bad = []
        for f in files:
            with open(f, encoding="utf-8") as fh:
                for n, cond in if_lines(fh.read()):
                    for sid in unsafe_zero_compares(cond):
                        bad.append(f"{os.path.basename(f)}:{n}: {sid} output compared with '0' without checking it ran")
        self.assertEqual(bad, [], "\n".join(bad))

    def test_test_lab_not_tested_runs_when_the_crawl_did_not_succeed(self):
        with open(os.path.join(WORKFLOWS, "test-lab.yml"), encoding="utf-8") as fh:
            text = fh.read()
        m = re.search(r"- name: Not tested\n\s+if:\s*(.+)", text)
        self.assertIsNotNone(m, "Not tested step missing from test-lab.yml")
        self.assertIn("always()", m.group(1))
        self.assertIn("steps.run.outcome != 'success'", m.group(1))


if __name__ == "__main__":
    unittest.main()
