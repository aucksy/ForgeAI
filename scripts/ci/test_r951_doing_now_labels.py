"""R-951 (F230) family guard. Seconds, no network.

The card of the exercise you are doing now is read as "<name>, doing now. Open its history and how-to"
(ExerciseLogCard.tsx). Phone tests that take an exercise's NAME from that label, or look a named card up by it,
must allow the ", doing now" part: run 48418001634 (part n) failed J3 on "Lateral Raise, doing now|Barbell Bench
Press" because the drag check kept it in the name, and uat-exname.js handed "Barbell Bench Press, doing now" to
"<name> set 1 weight" look-ups. Fails on the old drag_check.py / uat-exname.js / flows.
"""
import glob
import os
import re
import subprocess
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
QA = os.path.join(ROOT, "apps", "mobile", "qa")
sys.path.insert(0, QA)
import drag_check  # noqa: E402

CARD = os.path.join(ROOT, "apps", "mobile", "src", "tracker", "components", "ExerciseLogCard.tsx")

DUMP = """<?xml version='1.0' encoding='UTF-8'?><hierarchy rotation="0">
<node content-desc="Lateral Raise, doing now. Open its history and how-to" bounds="[40,300][600,360]" />
<node content-desc="Barbell Bench Press. Open its history and how-to" bounds="[40,900][600,960]" />
</hierarchy>"""

# A name taken from a variable, then the label: '${output.exRe}\. Open its history...'. It must allow the suffix.
NAMED = re.compile(r"\$\{output\.\w+\}(?P<after>[^'\"\n]*?)\\{1,2}\. Open its history and how-to")


class DoingNowLabels(unittest.TestCase):
    def test_the_card_label_still_has_the_doing_now_part(self):
        # The guard is only needed while the app says it; if the words change, change this guard with them.
        with open(CARD, encoding="utf-8") as f:
            self.assertIn("', doing now'", f.read())

    def test_drag_check_names_leave_out_doing_now(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "dump.xml")
            with open(p, "w", encoding="utf-8") as f:
                f.write(DUMP)
            self.assertEqual([n for n, _ in drag_check.exercises(p)], ["Lateral Raise", "Barbell Bench Press"])

    def test_exname_script_leaves_out_doing_now(self):
        js = os.path.join(QA, "js", "uat-exname.js")
        node = shutil.which("node")
        if not node:
            with open(js, encoding="utf-8") as f:
                self.assertIn("doing now", f.read())
            return
        prog = ("var maestro={copiedText:'Barbell Bench Press, doing now. Open its history and how-to'};"
                "var output={};var console={log:function(){}};"
                + open(js, encoding="utf-8").read() + ";process.stdout.write(output.ex+'|'+output.exRe)")
        out = subprocess.run([node, "-e", prog], capture_output=True, text=True, timeout=30)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(out.stdout, "Barbell Bench Press|Barbell Bench Press")

    def test_flows_that_look_a_named_card_up_allow_doing_now(self):
        bad = []
        for path in sorted(glob.glob(os.path.join(QA, "*.yaml"))):
            with open(path, encoding="utf-8") as f:
                for i, line in enumerate(f, 1):
                    for m in NAMED.finditer(line):
                        if "doing now" not in m.group("after"):
                            bad.append(f"{os.path.basename(path)}:{i}: {line.strip()}")
        self.assertEqual(bad, [], "write the look-up as '${output.exRe}(, doing now)?\\. Open its history and how-to'")


if __name__ == "__main__":
    unittest.main()
