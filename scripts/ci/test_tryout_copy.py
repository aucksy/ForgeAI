"""The try-out copy's layout (R-1099 12a A1.3, A1.5; task 1.7; F438 reds 2 to 6).

The runner runs from `<out>/apps/mobile/qa/` and reads places above its own folder through `$QA_DIR/..`; the copy must
hold every one of them, and building it must never touch git (spec: "git stays as pushed"). Seconds, no network.
"""
import os
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

RUNNER = os.path.join(ROOT, "apps", "mobile", "qa", "run-device-qa.sh")


def runner_targets(text):
    """Every repo path the runner reads through `$QA_DIR/..` (a `$name` part cut to its folder)."""
    out = set()
    for m in re.finditer(r'\$QA_DIR/(\.\./[^"\s]*)', text):
        rel = m.group(1)
        if "$" in rel:
            rel = posixpath.dirname(rel[:rel.index("$")])
        out.add(posixpath.normpath(posixpath.join("apps/mobile/qa", rel)))
    return sorted(out)


def git_status():
    return subprocess.run(["git", "status", "--porcelain"], cwd=ROOT, capture_output=True, text=True).stdout


class CopyLayout(unittest.TestCase):
    def test_every_place_the_runner_reads_is_in_the_copy(self):
        import tryout_soften as S
        with open(RUNNER, encoding="utf-8") as f:
            targets = runner_targets(f.read())
        self.assertGreaterEqual(len(targets), 4, targets)
        for want in ("scripts/ci/qa_label.py", "apps/mobile/app.json", "apps/mobile/src/shop/staffDoor.ts",
                     "scripts/ci/qa_label_selftest"):
            self.assertIn(want, targets)
        missing = [t for t in targets if not S.covered(t)]
        self.assertEqual(missing, [], "the copy does not hold: " + ", ".join(missing))
        for t in targets:
            self.assertTrue(os.path.exists(os.path.join(ROOT, t)), t)

    def test_the_layout(self):
        import tryout_soften as S
        self.assertEqual(S.COPIED, ("apps/mobile/qa", ".maestro/ios"))
        self.assertEqual(S.LINKED, ("scripts", "apps/mobile/app.json", "apps/mobile/src"))
        self.assertFalse(S.covered("apps/mobile/package.json"))
        self.assertTrue(S.covered("apps/mobile/qa/uat-h.yaml"))


class GitStaysAsPushed(unittest.TestCase):
    def test_building_the_copy_leaves_git_and_the_flows_alone(self):
        import tryout_soften as S
        flows = ["apps/mobile/qa/uat-h.yaml", "apps/mobile/qa/uat-r.yaml"]
        before = {p: open(os.path.join(ROOT, p), "rb").read() for p in flows}
        status = git_status()
        tmp = tempfile.mkdtemp()
        try:
            out = os.path.join(tmp, "tryout")
            rc = S.main(["--flows", ",".join(flows), "--base", "HEAD", "--out", out,
                         "--manifest", os.path.join(tmp, "m.json")])
            self.assertEqual(rc, 0)
            self.assertEqual(git_status(), status)
            for p in flows:
                self.assertEqual(open(os.path.join(ROOT, p), "rb").read(), before[p], p)
                copied = open(os.path.join(out, p), "rb").read()
                self.assertNotEqual(copied, before[p], p)  # softened in the copy only
                self.assertIn(b"optional: true", copied)
            for p in ("apps/mobile/app.json", "scripts/ci/qa_label.py", "apps/mobile/src/shop/staffDoor.ts",
                      ".maestro/ios", "apps/mobile/qa/run-device-qa.sh"):
                self.assertTrue(os.path.exists(os.path.join(out, p)), p)
        finally:
            for root, dirs, _ in os.walk(tmp):  # links first, so rmtree never follows one into the repo
                for d in dirs:
                    full = os.path.join(root, d)
                    if os.path.islink(full):
                        os.unlink(full)
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
