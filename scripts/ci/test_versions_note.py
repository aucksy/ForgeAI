"""Every phone run records its versions (R-1099 12a A3.4, task 3.6). Seconds, no network.

Spec "Maestro is pinned and every run records its versions" (a system image moves, versions in every run); "Try-out
results are kept by exact versions" (other versions). versions_note.py writes versions.json with the keys maestro,
image and runtime (empty string when unknown) and one summary line `Versions: Maestro <m>; image <i>; runtime <r>`.
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
WF = HERE.parents[1] / ".github" / "workflows"
SCRIPT = HERE / "versions_note.py"
sys.path.insert(0, str(HERE))
import versions_note as V  # noqa: E402

RUNTIMES = {"runtimes": [
    {"identifier": "com.apple.CoreSimulator.SimRuntime.iOS-17-5", "version": "17.5", "buildversion": "21F79",
     "name": "iOS 17.5", "isAvailable": True},
    {"identifier": "com.apple.CoreSimulator.SimRuntime.iOS-18-2", "version": "18.2", "buildversion": "22C150",
     "name": "iOS 18.2", "isAvailable": True},
    {"identifier": "com.apple.CoreSimulator.SimRuntime.iOS-18-10", "version": "18.10", "buildversion": "22X1",
     "name": "iOS 18.10", "isAvailable": False},
    {"identifier": "com.apple.CoreSimulator.SimRuntime.watchOS-11-2", "version": "11.2", "buildversion": "22S99",
     "name": "watchOS 11.2", "isAvailable": True},
]}


def run(args, env_extra=None, stdin=None):
    env = {k: v for k, v in os.environ.items() if k != "GITHUB_STEP_SUMMARY"}
    env.update(env_extra or {})
    return subprocess.run([sys.executable, str(SCRIPT)] + args, capture_output=True, text=True, env=env,
                          input=stdin, timeout=60)


def steps(name, job):
    return yaml.safe_load((WF / name).read_text(encoding="utf-8"))["jobs"][job]["steps"]


class Note(unittest.TestCase):
    def test_the_three_keys_are_always_there(self):
        self.assertEqual(V.note("2.14.0", ["img"], "rt"), {"maestro": "2.14.0", "image": "img", "runtime": "rt"})
        self.assertEqual(V.note(None, [], None), {"maestro": "", "image": "", "runtime": ""})
        self.assertEqual(V.note("", ["", "  "], ""), {"maestro": "", "image": "", "runtime": ""})

    def test_image_parts_join_and_spaces_collapse(self):
        line = "  system-images;android-34;google_apis;x86_64 | 14     | Google APIs Intel x86_64 Atom System Image  "
        n = V.note("2.14.0", [line, "", "google/sdk_gphone64_x86_64/emu64x:14/UE1A/123:userdebug/dev-keys\r"], "")
        self.assertEqual(n["image"], "system-images;android-34;google_apis;x86_64 | 14 | Google APIs Intel x86_64 "
                                     "Atom System Image | google/sdk_gphone64_x86_64/emu64x:14/UE1A/123:userdebug/"
                                     "dev-keys")

    def test_the_summary_line_has_its_exact_form(self):
        self.assertEqual(V.summary_line({"maestro": "2.14.0", "image": "macos-15 20261214.1", "runtime": "x 22C150"}),
                         "Versions: Maestro 2.14.0; image macos-15 20261214.1; runtime x 22C150")
        self.assertEqual(V.summary_line({"maestro": "", "image": "", "runtime": ""}),
                         "Versions: Maestro ; image ; runtime ")

    def test_the_script_writes_the_file_and_the_summary(self):
        with tempfile.TemporaryDirectory() as t:
            out, summ = Path(t) / "sub" / "versions.json", Path(t) / "summary.md"
            summ.write_text("earlier line\n", encoding="utf-8")
            r = run(["--maestro", "2.14.0", "--image", "img a", "--image", "fp", "--runtime", "", "--out", str(out)],
                    {"GITHUB_STEP_SUMMARY": str(summ)})
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(json.loads(out.read_text(encoding="utf-8")),
                             {"maestro": "2.14.0", "image": "img a | fp", "runtime": ""})
            self.assertEqual(summ.read_text(encoding="utf-8"),
                             "earlier line\nVersions: Maestro 2.14.0; image img a | fp; runtime \n")

    def test_no_arguments_still_writes_three_empty_keys_and_exits_0(self):
        with tempfile.TemporaryDirectory() as t:
            out = Path(t) / "versions.json"
            r = run(["--out", str(out)])
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(json.loads(out.read_text(encoding="utf-8")), {"maestro": "", "image": "", "runtime": ""})
            self.assertIn("Versions: Maestro ; image ; runtime ", r.stdout)

    def test_the_ios_runtime_is_the_newest_available_ios_one(self):
        # The same pick as ios.yml's small-iPhone steps: available, name starts with iOS, highest version.
        self.assertEqual(V.ios_runtime(RUNTIMES), "com.apple.CoreSimulator.SimRuntime.iOS-18-2 22C150")
        self.assertEqual(V.ios_runtime({"runtimes": []}), "")
        r = run(["--ios-runtime"], stdin=json.dumps(RUNTIMES))
        self.assertEqual((r.returncode, r.stdout.strip()), (0, "com.apple.CoreSimulator.SimRuntime.iOS-18-2 22C150"))
        r = run(["--ios-runtime"], stdin="not json")
        self.assertEqual((r.returncode, r.stdout.strip()), (0, ""))


class Workflows(unittest.TestCase):
    def test_android_records_after_the_emulator_boots_into_qa_out(self):
        st = steps("qa-device.yml", "device-qa")
        inst = next(s for s in st if s.get("name") == "Install the Android emulator (3 tries)")
        self.assertIn("--list_installed", inst["run"])
        self.assertIn("QA_IMAGE_LINE=", inst["run"])
        qa = next(s for s in st if s.get("id") == "qa")
        lines = [ln for ln in str(qa["with"]["script"]).splitlines() if ln.strip()]
        self.assertIn("scripts/ci/versions_note.py", lines[0])
        for part in ('--maestro "$MAESTRO_VERSION_USED"', '--image "${QA_IMAGE_LINE:-}"', "ro.build.fingerprint",
                     '--runtime ""', "--out qa-out/versions.json", "|| true"):
            self.assertIn(part, lines[0])
        self.assertIn("run-device-qa.sh", lines[-1])

    def test_iphone_records_after_maestro_is_ready(self):
        st = steps("ios.yml", "flows")
        names = [s.get("name") for s in st]
        i = names.index("Versions of this run")
        self.assertEqual(st[i - 1].get("id"), "maestro")
        run_text = st[i]["run"]
        for part in ("xcrun simctl list runtimes -j", "--ios-runtime", '--maestro "${MAESTRO_VERSION_USED:-}"',
                     '"$ImageOS $ImageVersion"', "xcodebuild -version | sed -n 1p", '--out "$OUT/versions.json"'):
            self.assertIn(part, run_text)
        self.assertTrue(st[i].get("continue-on-error"))

    def test_no_iphone_step_closes_the_pipe_on_xcodebuild(self):
        # TF-454: `| head` closes the pipe early; xcodebuild then prints "Terminating app due to uncaught exception".
        runs = [str(s.get("run", "")) for s in steps("ios.yml", "flows")]
        self.assertTrue(any("xcodebuild -version |" in r for r in runs))
        self.assertFalse(any("xcodebuild -version | head" in r for r in runs))


if __name__ == "__main__":
    unittest.main()
