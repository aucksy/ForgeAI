"""One app key script for both phones (R-1099 12a A3.1). Seconds, no network.

Spec "Each phone's app key covers everything that builds that app": a test-only change reuses the app, an app change
or a stand-in list change rebuilds it, and the iPhone key is exactly today's ios_app_key.py key.
"""
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import app_key as A  # noqa: E402
import ios_app_key as I  # noqa: E402

FILES = {"apps/mobile/src/app.tsx": b"app", "apps/mobile/qa/flow.yaml": b"flow", "apps/mobile/test/a.test.ts": b"t",
         "packages/core/x.ts": b"core", "docs/readme.md": b"doc"}
QA_DEVICE = """name: Device QA
jobs:
  scope:
    runs-on: ubuntu-latest
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Stand-ins
        run: |
          j['expo'].setdefault('extra', {})['qaStandIns'] = ['friendInvite', 'passMember']
  device-qa:
    needs: build
    steps:
      - run: echo shard
"""
IOS = """name: iPhone
jobs:
  build:
    steps:
      - name: Set up Node
        run: echo node
      - name: Build
        run: echo build
      - name: Boot an iPhone simulator
        run: echo boot
"""
IMG = "ubuntu24 20261214.1 openjdk version \"17.0.13\""


def key(files=None, wf=QA_DEVICE, img=IMG):
    return A.key_for("android", dict(FILES if files is None else files), wf, img)


class Android(unittest.TestCase):
    def test_a_test_only_change_keeps_the_key(self):
        for p in ("apps/mobile/qa/flow.yaml", "apps/mobile/test/a.test.ts", "docs/readme.md"):
            files = dict(FILES, **{p: b"changed"})
            self.assertEqual(key(files), key(), p)
        self.assertEqual(key(dict(FILES, **{"apps/mobile/qa/new.yaml": b"n"})), key())

    def test_an_app_change_moves_the_key(self):
        self.assertNotEqual(key(dict(FILES, **{"apps/mobile/src/app.tsx": b"app2"})), key())
        self.assertNotEqual(key(dict(FILES, **{"packages/core/x.ts": b"core2"})), key())

    def test_a_stand_in_list_change_moves_the_key(self):
        wf = QA_DEVICE.replace("'passMember']", "'passMember', 'gymLook']")
        self.assertNotEqual(key(wf=wf), key())

    def test_a_change_outside_the_build_job_keeps_the_key(self):
        wf = QA_DEVICE.replace("echo shard", "echo shard two").replace("runs-on: ubuntu-latest\n  build",
                                                                         "runs-on: ubuntu-22.04\n  build")
        self.assertEqual(key(wf=wf), key())

    def test_another_image_moves_the_key(self):
        self.assertNotEqual(key(img="ubuntu24 20261221.1 openjdk version \"17.0.13\""), key())

    def test_the_section_is_the_build_job(self):
        s = A.android_section(QA_DEVICE)
        self.assertTrue(s.startswith("  build:"))
        self.assertIn("qaStandIns", s)
        self.assertNotIn("device-qa", s)

    def test_the_real_section_holds_the_stand_in_list(self):
        s = A.android_section((ROOT / ".github/workflows/qa-device.yml").read_text(encoding="utf-8"))
        self.assertIn("qaStandIns", s)
        self.assertNotIn("\n  device-qa:", s)


class Iphone(unittest.TestCase):
    def test_the_ios_key_equals_ios_app_key(self):
        files = {p: b for p, b in FILES.items() if I.app_input(p)}
        self.assertEqual(A.key_for("ios", dict(FILES), IOS, "macos-15 Xcode 16.4"),
                         I.key_of(files, I.build_section(IOS), "macos-15 Xcode 16.4"))

    def test_both_scripts_print_the_same_ios_key_on_the_real_repo(self):
        run = lambda *a: subprocess.run([sys.executable, *a], cwd=ROOT, capture_output=True, text=True,  # noqa: E731
                                        timeout=300).stdout.strip()  # a full laptop needs more than 60 s
        new = run("scripts/ci/app_key.py", "ios", "macos-15 Xcode 16.4")
        self.assertRegex(new, r"^[0-9a-f]{40}$")
        self.assertEqual(new, run("scripts/ci/ios_app_key.py", "macos-15 Xcode 16.4"))

    def test_an_unknown_phone_is_refused(self):
        with self.assertRaises(ValueError):
            A.key_for("watch", dict(FILES), IOS, "x")


if __name__ == "__main__":
    unittest.main()
