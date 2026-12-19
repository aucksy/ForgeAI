"""Masking a try-out round's screen trees (R-1099 12a A1.9; task 1.11; spec "a real number in a screen tree").

Before any upload a round's screen-tree JSON gets every phone number and email rewritten, except the known test values
written in the phone tests. Bounds, times, weights and gym ids are never touched. Seconds, no network.
"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import tryout_mask as M  # noqa: E402


def tree(*texts):
    return {"attributes": {"text": "", "bounds": "[0,0][1080,2400]"},
            "children": [{"attributes": {"text": t, "accessibilityText": "", "bounds": "[0,0][1080,2400]"}}
                         for t in texts]}


class Mask(unittest.TestCase):
    def run_mask(self, data, known=None):
        with tempfile.TemporaryDirectory() as d:
            sub = os.path.join(d, "qa-out-1", "trees")
            os.makedirs(sub)
            p = os.path.join(sub, "T2.json")
            with open(p, "w", encoding="utf-8") as f:
                json.dump(data, f)
            n = M.mask_dir(d, known=set() if known is None else known)
            with open(p, encoding="utf-8") as f:
                return n, f.read()

    def test_real_phones_and_email_are_masked(self):
        n, out = self.run_mask(tree("+91 98765 43210", "Call 9876543210 now", "qa+owner@mettleup.fit"))
        self.assertEqual(n, 3)
        self.assertNotIn("98765", out)
        self.assertNotIn("@mettleup.fit", out)
        self.assertEqual(out.count("[masked phone]"), 2)
        self.assertEqual(out.count("[masked email]"), 1)

    def test_bounds_time_weight_and_gym_id_are_kept(self):
        vals = ("[0,0][1080,2400]", "12:30:45", "62.5", "7990a942-57f3-4154-bbaf-935bab0aa342")
        n, out = self.run_mask(tree(*vals))
        self.assertEqual(n, 0)
        for v in vals:
            self.assertIn(v, out)

    def test_a_number_in_the_middle_of_digits_is_kept(self):
        n, _ = self.run_mask(tree("id 19876543210123", "v1.9876543210", "/9876543210"))
        self.assertEqual(n, 0)

    def test_a_phone_literal_from_a_qa_flow_is_kept(self):
        known = M.known_values(ROOT)
        self.assertIn("9876543210", known)  # "+91 98765 43210" is written in the qa flows
        n, out = self.run_mask(tree("Owner +91 98765 43210"), known=known)
        self.assertEqual(n, 0)
        self.assertIn("+91 98765 43210", out)

    def test_known_values_read_the_test_folders(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "apps", "mobile", "qa"))
            os.makedirs(os.path.join(d, ".maestro", "ios"))
            os.makedirs(os.path.join(d, "scripts", "ci"))
            with open(os.path.join(d, "apps", "mobile", "qa", "a.yaml"), "w") as f:
                f.write('- inputText: "+91 90000 11111"\n')
            with open(os.path.join(d, ".maestro", "ios", "b.yaml"), "w") as f:
                f.write('- inputText: "member@example.com"\n')
            with open(os.path.join(d, "scripts", "ci", "qa_gyms.py"), "w") as f:
                f.write('PHONE = "8000022222"\n')
            with open(os.path.join(d, "scripts", "ci", "other.py"), "w") as f:
                f.write('PHONE = "7000033333"\n')
            known = M.known_values(d)
        self.assertEqual(known, {"9000011111", "member@example.com", "8000022222"})

    def test_main_prints_the_count(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "t.json"), "w", encoding="utf-8") as f:
                json.dump(tree("ring 9123456780"), f)
            import io
            from contextlib import redirect_stdout
            buf = io.StringIO()
            with redirect_stdout(buf):
                rc = M.main(["tryout_mask.py", d, "--no-known"])
            self.assertEqual(rc, 0)
            self.assertEqual(buf.getvalue().strip(), "masked 1 values")


if __name__ == "__main__":
    unittest.main()
