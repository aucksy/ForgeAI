"""Every panel check soft in the try-out's checkout (R-1099 12a A2.3, task 2.5; rows TF-060, TF-081, TF-094).

A temp folder only; seconds, no npm.
"""
import glob
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import tryout_soft_specs as S  # noqa: E402


class Rewrite(unittest.TestCase):
    def test_a_plain_check_becomes_soft(self):
        self.assertEqual(S.soften("await expect(page).toHaveURL(x);")[0], "await expect.soft(page).toHaveURL(x);")

    def test_a_poll_becomes_the_configured_soft_poll(self):
        self.assertEqual(S.soften("await expect.poll(() => n).toBe(2);")[0],
                         "await expect.configure({ soft: true }).poll(() => n).toBe(2);")

    def test_lines_that_stay(self):
        for line in ("const expected = expect();", "expect.soft(a).toBe(1);", "expect.objectContaining({ a: 1 })",
                     "const x = myexpect(a);", "obj.expect(a);", "$expect(a)"):
            self.assertEqual(S.soften(line), (line, 0), line)

    def test_counts(self):
        text, n = S.soften("expect(a).toBe(1);\nexpect(b).toBe(2);\nawait expect.poll(f).toBe(3);\n")
        self.assertEqual(n, 3)
        self.assertNotIn("expect(a)", text)


class Files(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp(prefix="soft-specs-")
        self.addCleanup(shutil.rmtree, self.d, ignore_errors=True)

    def run_cli(self, *files):
        return subprocess.run([sys.executable, os.path.join(HERE, "tryout_soft_specs.py"), *files],
                              capture_output=True, text=True, cwd=self.d)

    def test_only_the_named_files_change_and_support_never(self):
        a, b = os.path.join(self.d, "a.spec.mjs"), os.path.join(self.d, "b.spec.mjs")
        sup = os.path.join(self.d, "support.mjs")
        for p in (a, b, sup):
            with open(p, "w", encoding="utf-8") as f:
                f.write("expect(x).toBe(1);\n")
        r = self.run_cli(a, sup)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("soft checks: 1 rewrites in 1 files", r.stdout)
        for p, want in ((a, "expect.soft(x)"), (b, "expect(x)"), (sup, "expect(x)")):
            with open(p, encoding="utf-8") as f:
                self.assertIn(want, f.read(), p)

    def test_every_repo_spec_counts_match_the_regex(self):
        specs = sorted(glob.glob(os.path.join(ROOT, "apps", "dashboard", "e2e", "**", "*.mjs"), recursive=True)
                       + glob.glob(os.path.join(ROOT, "apps", "dashboard", "e2e-live", "**", "*.mjs"), recursive=True))
        specs = [p for p in specs if os.path.basename(p) != "support.mjs"]
        self.assertTrue(specs)
        total_rx, copies = 0, []
        for i, p in enumerate(specs):
            with open(p, encoding="utf-8") as f:
                text = f.read()
            total_rx += len(re.findall(r"(?<![\w.$])expect\((?!\s*\))", text)) + text.count("expect.poll(")
            c = os.path.join(self.d, f"{i}-{os.path.basename(p)}")
            shutil.copyfile(p, c)
            copies.append(c)
        r = self.run_cli(*copies)
        m = re.search(r"soft checks: (\d+) rewrites in (\d+) files", r.stdout)
        self.assertTrue(m, r.stdout + r.stderr)
        self.assertEqual(int(m.group(1)), total_rx)
        for c in copies:
            with open(c, encoding="utf-8") as f:
                out = f.read()
            self.assertNotIn("expect.soft.soft", out, c)
            self.assertNotIn("expect.soft.poll", out, c)
        print(f"\n  measured: {len(specs)} spec files, {m.group(1)} rewrites in {m.group(2)} files")


if __name__ == "__main__":
    unittest.main()
