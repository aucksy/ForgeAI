"""R-1275: ios-release.yml writes the run number as the build number, reads it back, and else stays the normal upload
(openspec/changes/apple-watch-first-test-build, tasks 1.2 and 2.6). Reads the workflow only; needs pyyaml."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

import yaml

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watch_app_stays as was  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILE = os.path.join(ROOT, ".github", "workflows", "ios-release.yml")
BETA = os.path.join(ROOT, ".github", "workflows", "ios-beta-review.yml")
KEY = "env.HAS_KEY == 'true'"
STOP = "Stop here until the Apple key exists"
AGAIN = "A re-run sends no build (R-1275)"
PREBUILD = "Make the iPhone project (expo prebuild, CI only)"
WRITE = "The build number is the run number (R-1275)"
ARCHIVE = "Archive (ad hoc signed; App Store signing happens at upload)"
READ = "The archive has this build number (R-1275)"
UPLOAD = "Upload to App Store Connect (TestFlight)"
NO_WATCH = "A normal build has no Apple Watch app (R-1275)"
WATCH = "(inputs.watch == 'try' || inputs.watch == 'upload')"
TITLE = "iPhone upload to TestFlight (draft, not in use yet)"
# The export options of 25 Dec 2026, byte for byte.
OPTIONS = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>6LR22K4WZ9</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
"""
# The steps of 25 Dec 2026, in their order, each with its condition. A step of another change may stand between them.
# F444 replaces the step of the push entitlement, so both of its names are good.
STEPS = [
    ((STOP,), "env.HAS_KEY != 'true'"),
    (("Checkout",), KEY),
    (("Sample switch is not in this build (R-902)",), KEY),
    (("iPhone release check (R-924, iPhone proof on every card)",), KEY),
    (("Set up Node",), KEY),
    (("Install JS dependencies",), KEY),
    (("Exercise pictures (RepDB, fetched at build time)",), KEY),
    ((PREBUILD,), KEY),
    (("CocoaPods",), KEY),
    (("Write the API key to a temporary file",), KEY),
    (("Drop the unused push entitlement (R-900)", "Show the push entitlement in the project (F444)"), KEY),
    ((ARCHIVE,), KEY),
    (("Check the archive kept the app's entitlements",), KEY),
    ((UPLOAD,), KEY),
    (("Remove the key file",), "always() && " + KEY),
]


def load(path):
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f)


def bash(script, **env):
    """One step's shell part, run for real. -> (exit code, all that was printed)."""
    r = subprocess.run([shutil.which("bash"), "-e", "-o", "pipefail", "-c", script], env={**os.environ, **env},
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    return r.returncode, r.stdout


class BuildNumber(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.steps = load(FILE)["jobs"]["upload"]["steps"]
        cls.names = [s.get("name") for s in cls.steps]

    def step(self, name):
        self.assertEqual(self.names.count(name), 1, name)
        return self.steps[self.names.index(name)]

    def test_the_number_is_written_directly_after_prebuild(self):
        s = self.step(WRITE)
        self.assertEqual(self.names.index(WRITE), self.names.index(PREBUILD) + 1)
        self.assertLess(self.names.index(WRITE), self.names.index("CocoaPods"))
        self.assertEqual(s["if"], KEY)
        self.assertEqual(s["run"].strip(),
                         'python3 scripts/ci/build_number.py write apps/mobile/ios "${{ github.run_number }}"')

    def test_the_number_is_read_back_before_the_upload(self):
        s = self.step(READ)
        self.assertLess(self.names.index(ARCHIVE), self.names.index(READ))
        self.assertLess(self.names.index(READ), self.names.index(UPLOAD))
        self.assertEqual(s["if"], KEY)
        self.assertEqual(s["run"].strip(), 'python3 scripts/ci/build_number.py read "$RUNNER_TEMP/MettleUp.xcarchive" '
                                           '"${{ github.run_number }}"')

    def test_xcodebuild_gets_the_number_too(self):
        # An extension with no number in its own file gets it from here.
        self.assertIn('CURRENT_PROJECT_VERSION="${{ github.run_number }}"', self.step(ARCHIVE)["run"])

    def test_a_re_run_stops_before_the_checkout(self):
        s = self.step(AGAIN)
        self.assertEqual(self.names.index(AGAIN), self.names.index(STOP) + 1)
        self.assertLess(self.names.index(AGAIN), self.names.index("Checkout"))
        self.assertEqual(s["if"], KEY + " && github.run_attempt > 1")
        self.assertNotIn("continue-on-error", s)

    def test_a_re_run_ends_red_and_says_what_to_do(self):
        code, out = bash(self.step(AGAIN)["run"], GITHUB_RUN_NUMBER="57", GITHUB_REF_NAME="v0.87.0")
        self.assertEqual(code, 1, out)
        self.assertEqual(len(out.splitlines()), 1, "GitHub shows only the line that begins with ::error::")
        self.assertTrue(out.startswith("::error::"), out)
        self.assertIn("Look in TestFlight for build 57.", out)
        self.assertIn("gh workflow run ios-release.yml --ref v0.87.0", out)

    def test_a_re_run_of_another_job_is_not_stopped(self):
        # GitHub counts the attempt for the whole run: a step like this in watch-after would stop its re-run too.
        for name, job in load(FILE)["jobs"].items():
            if name != "upload":
                self.assertNotIn("run_attempt", str(job), name)

    def test_a_wrong_number_stops_the_run(self):
        for name in (WRITE, READ):
            self.assertNotIn("continue-on-error", self.step(name))

    def test_the_steps_of_before_stand_in_their_order(self):
        last = -1
        for names, condition in STEPS:
            with self.subTest(step=names[0]):
                there = [n for n in names if n in self.names]
                self.assertEqual(len(there), 1, "exactly one of these steps must be there")
                self.assertEqual(self.step(there[0])["if"], condition)
                self.assertGreater(self.names.index(there[0]), last)
                last = self.names.index(there[0])


class BetaReview(unittest.TestCase):
    """Task 2.6: ios-beta-review.yml waits until the newest watch build is checked."""

    def test_an_unchecked_watch_build_stops_the_beta_review_before_it_sends(self):
        steps = load(BETA)["jobs"]["beta"]["steps"]
        names = [s.get("name") for s in steps]
        at = names.index("No Apple Watch test build is in the way (R-1275)")
        self.assertEqual(steps[at]["run"], "python3 scripts/ci/watch_app_stays.py --settled")
        self.assertNotIn("continue-on-error", steps[at])
        self.assertLess(at, names.index("Notes, group and Beta App Review"))
        # Reading only and the link limit go on without it, as they go on without the iPhone release check.
        check = next(s for s in steps if (s.get("name") or "").startswith("iPhone release check"))
        self.assertEqual(steps[at]["if"], check["if"])
        self.assertEqual(steps[at]["if"], "inputs.read_only != 'true' && inputs.link_limit == ''")

    def test_the_beta_review_can_ask_github_which_builds_are_watch_builds(self):
        steps = {s.get("name"): s for s in load(BETA)["jobs"]["beta"]["steps"]}
        self.assertEqual(steps["Notes, group and Beta App Review"]["env"]["GITHUB_TOKEN"], "${{ github.token }}")


class AppleWatch(unittest.TestCase):
    """Task 2.6: the input `watch`. off, or no input at all, is the normal upload."""

    @classmethod
    def setUpClass(cls):
        cls.flow = load(FILE)
        cls.jobs = cls.flow["jobs"]
        cls.steps = {s.get("name"): s for s in cls.jobs["upload"]["steps"]}

    def test_the_input(self):
        watch = self.flow[True]["workflow_dispatch"]["inputs"]["watch"]  # yaml reads the key `on` as True
        self.assertEqual((watch["type"], watch["options"], watch["default"]), ("choice", ["off", "try", "upload"], "off"))

    def test_the_title_and_the_groups(self):
        self.assertEqual(self.flow["name"], TITLE)
        self.assertEqual(self.flow["run-name"], "${{ " + WATCH + " && format('Apple Watch test build for Aakash, {0}', "
                                                "inputs.watch) || '" + TITLE + "' }}")
        self.assertEqual(self.flow["concurrency"], {
            "group": "${{ " + WATCH + " && 'ios-release-watch' || 'ios-release' }}", "cancel-in-progress": False})

    def test_the_jobs_and_when_they_run(self):
        self.assertEqual(list(self.jobs), ["watch-first", "upload", "watch-after"])
        self.assertEqual(self.jobs["watch-first"]["if"], "${{ " + WATCH + " }}")
        self.assertEqual(self.jobs["upload"]["needs"], "watch-first")
        self.assertEqual(self.jobs["upload"]["if"], "${{ !cancelled() && (needs.watch-first.result == 'success' || "
                                                    "needs.watch-first.result == 'skipped') }}")
        self.assertEqual(self.jobs["watch-after"]["needs"], ["watch-first", "upload"])
        self.assertEqual(self.jobs["watch-after"]["if"],
                         "${{ always() && inputs.watch == 'upload' && needs.upload.result != 'skipped' }}")

    def test_the_switch_is_on_only_in_a_watch_build(self):
        env = self.jobs["upload"]["env"]
        self.assertEqual(env["METTLEUP_WATCH"], "${{ " + WATCH + " && '1' || '' }}")
        self.assertEqual(env["APPLE_WATCH_MODE"], "${{ inputs.watch }}")

    def test_five_steps_ask_for_the_watch(self):
        asks = {name: s["if"] for name, s in self.steps.items()
                if "METTLEUP_WATCH" in s.get("if", "") or "APPLE_WATCH_MODE" in s.get("if", "")}
        self.assertEqual(asks, {
            "Does this upload take the Apple Watch app away (R-1275)": KEY + " && env.METTLEUP_WATCH != '1'",
            "Apple Watch, the package that makes the watch app": KEY + " && env.METTLEUP_WATCH == '1'",
            NO_WATCH: KEY + " && env.METTLEUP_WATCH != '1'",
            "Apple Watch, the watch app is in the archive (R-1275)": KEY + " && env.METTLEUP_WATCH == '1'",
            "Apple Watch, what Apple signed (R-1275)": KEY + " && env.APPLE_WATCH_MODE == 'try'"})

    def options(self, watch, mode):
        """The real shell of the upload step up to `set +e` -> the ExportOptions.plist that it writes."""
        script, found, _ = self.steps[UPLOAD]["run"].partition("set +e\n")
        self.assertTrue(found)
        with tempfile.TemporaryDirectory() as tmp:
            code, out = bash(script, RUNNER_TEMP=tmp.replace(os.sep, "/"), TEAM_ID="6LR22K4WZ9", METTLEUP_WATCH=watch,
                             APPLE_WATCH_MODE=mode)
            self.assertEqual(code, 0, out)
            with open(os.path.join(tmp, "ExportOptions.plist"), "rb") as f:
                return f.read().decode()

    def test_a_normal_upload_has_the_export_options_of_before(self):
        for mode in ("", "off"):
            with self.subTest(mode=mode):
                self.assertEqual(self.options("", mode), OPTIONS)

    def test_a_watch_build_is_marked_and_a_try_sends_nothing(self):
        marked = OPTIONS.replace("<false/>", "<false/><key>testFlightInternalTestingOnly</key><true/>")
        self.assertEqual(self.options("1", "upload"), marked)
        self.assertEqual(self.options("1", "try"), marked.replace("<string>upload</string>", "<string>export</string>"))

    def export(self, watch, mode, *ends):
        """The whole upload step with a pretend Xcode that ends with these numbers, one after the other -> (code, out, calls)."""
        with tempfile.TemporaryDirectory() as tmp:
            tmp = tmp.replace(os.sep, "/")
            fake = ("sleep() { :; }\npython3() { echo WHY; }\n"
                    'xcodebuild() { n=$(cat "$RUNNER_TEMP/n" 2>/dev/null || echo 0); n=$((n + 1)); echo $n > "$RUNNER_TEMP/n"; '
                    'echo "EXPORT $n $(grep -c testFlightInternalTestingOnly "$5")"; set -- ' + " ".join(map(str, ends)) +
                    '; shift $((n - 1)); return "$1"; }\n')
            code, out = bash(fake + self.steps[UPLOAD]["run"], RUNNER_TEMP=tmp, TMPDIR=tmp, TEAM_ID="6LR22K4WZ9", KEY_PATH="k",
                             ASC_KEY_ID="i", ASC_ISSUER_ID="s", METTLEUP_WATCH=watch, APPLE_WATCH_MODE=mode)
        return code, out, [line for line in out.splitlines() if line.startswith("EXPORT")]

    def test_an_upload_never_sends_two_times(self):
        for watch, mode in (("", "off"), ("", ""), ("1", "upload")):
            with self.subTest(mode=mode):
                code, out, calls = self.export(watch, mode, 70, 0)
                self.assertEqual((code, len(calls), out.count("WHY")), (70, 1, 1), out)
                self.assertEqual(self.export(watch, mode, 0)[0], 0)

    def test_a_red_try_asks_again_and_names_the_cause(self):
        code, out, calls = self.export("1", "try", 0)
        self.assertEqual((code, len(calls), out.count("WHY")), (0, 1, 0), out)
        code, out, calls = self.export("1", "try", 70, 0)
        self.assertEqual((code, len(calls)), (0, 2), out)
        self.assertIn("::warning::The first export was red", out)
        # A good export without the mark or with a plain PATH never makes the try green.
        code, out, calls = self.export("1", "try", 70, 70, 0, 0)
        self.assertEqual((code, calls), (70, ["EXPORT 1 1", "EXPORT 2 1", "EXPORT 3 0", "EXPORT 4 1"]), out)
        self.assertIn("Without the mark internal only: end 0", out)
        self.assertIn("With only the tools of the Mac itself: end 0", out)

    def test_the_release_check_stops_only_a_normal_upload(self):
        refused = "git() { :; }; python3() { echo REFUSED; return 1; }\n"
        script = refused + self.steps["iPhone release check (R-924, iPhone proof on every card)"]["run"]
        for watch, wanted in (("", 1), ("1", 0)):
            with self.subTest(watch=watch):
                code, out = bash(script, METTLEUP_WATCH=watch, GITHUB_STEP_SUMMARY="x")
                self.assertEqual((code, out.strip()), (wanted, "REFUSED"))

    def test_a_re_run_names_the_same_kind_of_build(self):
        # Without it the command of a watch build would start a normal upload from its branch.
        for mode in ("off", "try", "upload"):
            with self.subTest(mode=mode):
                out = bash(self.steps[AGAIN]["run"], GITHUB_RUN_NUMBER="57", GITHUB_REF_NAME="b", APPLE_WATCH_MODE=mode)[1]
                self.assertTrue(out.rstrip().endswith(f"gh workflow run ios-release.yml --ref b -f watch={mode}"), out)

    def test_a_re_run_of_a_try_does_not_say_that_a_build_was_sent(self):
        code, out = bash(self.steps[AGAIN]["run"], GITHUB_RUN_NUMBER="57", GITHUB_REF_NAME="b", APPLE_WATCH_MODE="try")
        self.assertEqual((code, len(out.splitlines())), (1, 1), out)
        self.assertTrue(out.startswith("::error::"), out)
        self.assertIn("A try sends nothing", out)
        self.assertNotIn("TestFlight", out)

    def test_a_normal_archive_with_a_watch_app_is_red(self):
        names = list(self.steps)
        self.assertLess(names.index(ARCHIVE), names.index(NO_WATCH))
        self.assertLess(names.index(NO_WATCH), names.index(UPLOAD))
        self.assertNotIn("continue-on-error", self.steps[NO_WATCH])
        with tempfile.TemporaryDirectory() as tmp:
            app = os.path.join(tmp, "MettleUp.xcarchive", "Products", "Applications", "MettleUp.app")
            os.makedirs(app)
            for wanted in (0, 1):
                code, out = bash(self.steps[NO_WATCH]["run"], RUNNER_TEMP=tmp.replace(os.sep, "/"))
                self.assertEqual(code, wanted, out)
                self.assertEqual("::error::" in out, bool(wanted), out)
                if not wanted:
                    os.makedirs(os.path.join(app, "Watch"))

    def test_the_last_job_knows_how_the_upload_step_ended(self):
        self.assertEqual(self.steps[UPLOAD]["id"], "send")
        self.assertEqual(self.jobs["upload"]["outputs"], {"sent": "${{ steps.send.outcome }}"})
        self.assertEqual(self.after[self.mark]["env"]["UPLOAD"], "${{ needs.upload.outputs.sent }}")

    @property
    def after(self):
        return {s.get("name"): s for s in self.jobs["watch-after"]["steps"]}

    @property
    def mark(self):
        """The name of the step that watch_app_stays.py --settled looks for."""
        found = [n for n in self.after if n and n.startswith(was.MARK_STEP)]
        self.assertEqual(len(found), 1)
        return found[0]

    def test_mark_and_give_are_two_steps(self):
        self.assertTrue(self.jobs["watch-after"]["name"].startswith(was.AFTER))
        mark, give = self.after[self.mark], self.after["give (only Aakash gets it)"]
        self.assertEqual(mark["id"], "mark")
        self.assertNotIn("if", mark)
        self.assertEqual(mark["run"], 'python3 -u scripts/ci/asc_watch.py mark --number "$GITHUB_RUN_NUMBER" --upload "$UPLOAD"')
        self.assertEqual(give["if"], "steps.mark.outputs.give != 'no'")  # no answer at all: `give` looks itself
        self.assertEqual(give["run"], 'python3 -u scripts/ci/asc_watch.py give --number "$GITHUB_RUN_NUMBER" '
                                      '--notes docs/release/apple-watch-test.txt')
        names = list(self.after)
        self.assertLess(names.index(self.mark), names.index("give (only Aakash gets it)"))
        for step in (mark, give):
            self.assertNotIn("continue-on-error", step)
            self.assertEqual(step["env"]["GITHUB_TOKEN"], "${{ github.token }}")
        self.assertEqual(self.jobs["watch-after"]["permissions"], {"contents": "read", "actions": "read"})
        self.assertIn("python3 -u scripts/ci/asc_watch.py first", str(self.jobs["watch-first"]))

    def test_a_red_end_says_that_the_build_may_be_there(self):
        step = next(s for s in self.after.values() if s.get("if") == "failure()")
        for answer, how in (("echo 'gh run rerun --job 9'", "gh run rerun --job 9"),
                            ("return 1", "open this run at GitHub")):
            with self.subTest(how=how):
                code, out = bash("python3() { " + answer + "; }\n" + step["run"], GITHUB_RUN_NUMBER="57", GITHUB_RUN_ID="570")
                self.assertEqual((code, len(out.splitlines())), (0, 1), out)
                self.assertTrue(out.startswith("::error::Build 57 may be at Apple and is not checked, unless a line above"), out)
                self.assertIn("Start only this job again: " + how, out)
        self.assertIn('watch_app_stays.py --again "$GITHUB_RUN_ID"', step["run"])

    def test_the_warning_never_stops_a_normal_upload(self):
        s = self.steps["Does this upload take the Apple Watch app away (R-1275)"]
        self.assertIs(s["continue-on-error"], True)
        self.assertIn("scripts/ci/watch_app_stays.py", s["run"])
        self.assertNotIn("--stop", s["run"])

    def test_the_package_runs_no_script_beside_the_key(self):
        run = self.steps["Apple Watch, the package that makes the watch app"]["run"]
        self.assertIn("npm install --no-save --ignore-scripts @bacons/apple-targets@5.0.0\n", run)

    def test_his_address_is_only_in_the_two_small_jobs(self):
        self.assertEqual([n for n, job in self.jobs.items() if "TESTFLIGHT_EMAIL" in str(job)],
                         ["watch-first", "watch-after"])


if __name__ == "__main__":
    unittest.main()
