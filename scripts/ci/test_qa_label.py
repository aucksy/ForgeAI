"""Tests for qa_label.py (R-884, TEST-SYSTEM-REVIEW T-01/T-02/T-03/T-05): every red phone flow gets a label
(APP BUG / WRONG TEST / CLOUD MACHINE / UNKNOWN) with the line that proves it. The fixtures are real:
  qa_label_fixtures/ua2/            run 47228675128 job 144697294210, part UA2 (owner size): Maestro's own
                                    commands.json and the failing step's screen tree (slimmed to the
                                    text/id/bounds attributes). The wanted 'Paused at ...' line was above the
                                    top edge, so it is NOT in the tree (Android trees hold only drawn rows).
  job-144689667176-zipfile.log      run 47228679753 (Cross-role journeys): the system image download broke.
  job-144697294210-ua2.log          the same UA2 failure as the job log shows it.
Other real lines are quoted from the cards: R-878 (iPhone 'Take a photo' crash; unit test), R-874 ('iOS
driver not ready in time'), R-862 (no Mac runner).
Run: python3 -m unittest discover -s scripts/ci -p 'test_qa_label.py'   (seconds, stdlib only)
"""
import contextlib
import http.client
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import unittest.mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import only_red  # noqa: E402
import qa_label  # noqa: E402

FIX = os.path.join(HERE, "qa_label_fixtures")
UA2 = os.path.join(FIX, "ua2", "part-ua2")
ROOT = os.path.dirname(os.path.dirname(HERE))
QA = os.path.join(ROOT, "apps", "mobile", "qa")

# landing-train: real log lines copied 18 Dec 2026 (tasks.md header, R1 R6 R7 R8), byte for byte.
R1 = ("12-17 09:28:37.985 W/ReactNativeJS( 9241): '[ForgeErr] our server address https://app.mettleup.fit/sb failed "
      "(no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been "
      "canceled] cause: undefined }")
R6 = ("12-17 21:11:40.983 W/ReactNativeJS(18853): '[ForgeErr] our server address https://app.mettleup.fit/sb failed "
      "(no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been "
      "canceled] cause: undefined }")
R7 = ("12-17 21:11:40.983 18853 18901 W ReactNativeJS: '[ForgeErr] our server address https://app.mettleup.fit/sb "
      "failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request "
      "has been canceled] cause: undefined }")
R8 = ("12-17 19:03:48.924 W/ReactNativeJS(12858): '[ForgeErr] start/account', { [Error: Call to function "
      "'NativeDatabase.prepareAsync' has been rejected.")
SCAN_HEAD = "[qa] CRASH / ANR / JS-ERROR SCAN: 1 finding(s)\n"
DOWN_LINE = ("[qa]   SERVER OR NETWORK DOWN? (P3): 3 server fallback events in this test piece (at most 2 allowed): x")
RERUN_TAIL = "; check app.mettleup.fit, then re-run: gh run rerun <id> --failed"


TF_LINE = (r"CAUGHT ERROR \([^)]*\): .*'\[ForgeErr\] our server address "
           r"https://(app\.mettleup\.fit|forgeai\.aakashpahuja\.in)/sb failed \(no answer")  # design.md F
TF138 = {"id": "TF-138", "verdict": "WRONG_TEST", "line": TF_LINE}


def setUpModule():
    # landing-train C.6: no test reaches git for main's fault log (the main_fault_rows tests set "unread" themselves)
    qa_label._FAULT_ROWS = []


def label_scan(text):
    """label_dir on a temp folder holding only scan.txt = text."""
    tmp = tempfile.mkdtemp()
    try:
        with open(os.path.join(tmp, "scan.txt"), "w", encoding="utf-8") as f:
            f.write(text)
        return qa_label.label_dir(tmp)
    finally:
        shutil.rmtree(tmp)


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return f.read()


class Ua2(unittest.TestCase):
    """The UA2 example: 'Paused at ...' off-screen = WRONG TEST, once the after-failure look saw it."""

    def test_without_the_look_the_saved_tree_alone_cannot_prove_it(self):
        got = qa_label.label_flow(UA2)
        self.assertEqual(got["label"], qa_label.UNKNOWN)
        self.assertEqual(got["flow"], "uat-a2")
        self.assertIn("Paused at", got["wanted"])
        # The proof line says what the screen DID show, so one look decides.
        self.assertIn("not on the saved screen", got["why"])
        self.assertIn("Paused", got["why"])

    def test_with_the_after_failure_look_it_is_a_wrong_test(self):
        tmp = tempfile.mkdtemp()
        try:
            dst = os.path.join(tmp, "part-ua2")
            shutil.copytree(UA2, dst)
            # What the run's after-failure look (swipe down 3, up 6) records: the line one swipe up.
            with open(os.path.join(dst, qa_label.PROBE_NAME), "w", encoding="utf-8") as f:
                f.write("text\tPaused\n"
                        "text\tPaused at 7:22 AM: no sets for an hour. Tick a set to carry on, or finish the workout.\n"
                        "text\tBarbell Bench Press\n")
            got = qa_label.label_flow(dst)
            self.assertEqual(got["label"], qa_label.WRONG_TEST)
            self.assertIn("after scrolling", got["why"])
        finally:
            shutil.rmtree(tmp)

    def test_the_job_log_shows_the_part_failed(self):
        got = qa_label.label_log(read("job-144697294210-ua2.log"))
        # No WHY line in a log from before R-884: the log alone is UNKNOWN, never a guess.
        self.assertEqual(got["label"], qa_label.UNKNOWN)
        self.assertIn("PART UA2 FAILED", got["why"])

    def test_nothing_but_checks_ran_before_the_failing_step(self):
        cmds, failed = qa_label.load_commands(UA2)
        self.assertTrue(qa_label.nothing_done_before(cmds, failed))


class JobLogLabelLines(unittest.TestCase):
    # landing-train G2: the job-log reader reads crash-scan labels (flow names with a space). L1 is the whole F408
    # label line as GitHub's job log holds it (log line 1493 of job 154285743726), copied 18 Dec 2026.
    L1 = ("2026-12-17T15:42:48.9908757Z [label] APP BUG crash scan: CAUGHT ERROR (UATPICS): 12-17 19:03:48.924 "
          "W/ReactNativeJS(12858): '[ForgeErr] start/account', { [Error: Call to function "
          "'NativeDatabase.prepareAsync' has been rejected.")
    ERR = "2026-12-17T15:42:48.3605931Z ##[error]The process '/usr/bin/sh' failed with exit code 1\n"

    def test_a_crash_scan_app_bug_label_is_read(self):
        got = qa_label.label_log(self.L1 + "\n" + self.ERR)
        self.assertEqual(got["label"], qa_label.APP_BUG)
        self.assertEqual(got["flow"], "crash scan")
        self.assertIn("NativeDatabase.prepareAsync", got["why"])

    def test_a_crash_scan_wrong_test_label_is_not_an_app_bug(self):
        line = self.L1.replace("[label] APP BUG crash scan:", "[label] WRONG TEST crash scan: known faulty test: TF-138:")
        got = qa_label.label_log(line + "\n" + self.ERR)
        self.assertEqual(got["label"], qa_label.WRONG_TEST)
        self.assertEqual(got["flow"], "crash scan")

    def test_a_job_log_keeps_the_labels_the_run_printed(self):
        # landing-train part 10 review fix 1 (SERIOUS): the run printed two APP BUG crash-scan labels, a known-faulty
        # CAUGHT ERROR first, then a real JS ERROR. label_job must not run known_faulty again on the first one and
        # call the whole job WRONG TEST (that re-ran a job holding a real app bug).
        log = ("2026-12-17T21:20:00.0000000Z [label] APP BUG crash scan: CAUGHT ERROR (UATF203): " + R6 + "\n"
               "2026-12-17T21:20:00.1000000Z [label] APP BUG crash scan: JS ERROR (UATF203): 12-17 21:12:00.000 "
               "E/ReactNativeJS(18853): TypeError: undefined is not an object (evaluating 'x.y')\n" + self.ERR)
        job = {"name": "device-qa (8-uat-e)", "conclusion": "failure",
               "steps": [{"name": "Set up job", "conclusion": "success"},
                         {"name": "Run the phone test", "conclusion": "failure"}]}
        old = qa_label._FAULT_ROWS
        qa_label._FAULT_ROWS = [TF138]
        try:
            got = qa_label.label_job(job, log)
        finally:
            qa_label._FAULT_ROWS = old
        self.assertEqual(got["label"], qa_label.APP_BUG, got)
        self.assertNotIn("known faulty test", got["why"])
        self.assertFalse(qa_label.should_rerun([got["label"]], 1, "failure", False, "land/x", "qa-device.yml"))

    def test_still_works_a_printed_wrong_test_label_in_a_job(self):
        # negative: a label the run itself printed as WRONG TEST stays WRONG TEST through label_job
        line = self.L1.replace("[label] APP BUG crash scan:", "[label] WRONG TEST crash scan: known faulty test: TF-138:")
        job = {"name": "device-qa (8-uat-e)", "conclusion": "failure",
               "steps": [{"name": "Run the phone test", "conclusion": "failure"}]}
        got = qa_label.label_job(job, line + "\n" + self.ERR)
        self.assertEqual(got["label"], qa_label.WRONG_TEST)

    def test_still_works_a_one_word_flow_label(self):
        got = qa_label.label_log("2026-12-17T10:00:00.0000000Z [label] UNKNOWN uat-a2: wanted text 'x'\n" + self.ERR)
        self.assertEqual(got["label"], qa_label.UNKNOWN)
        self.assertEqual(got["flow"], "uat-a2")

    def test_still_works_a_qa_why_line(self):
        got = qa_label.label_log("[qa] WHY u401: WRONG TEST: tapped too early\n" + self.ERR)
        self.assertEqual(got["label"], qa_label.WRONG_TEST)
        self.assertEqual(got["flow"], "u401")


class KeyStaysOnGitHub(unittest.TestCase):
    """R-1070 (F406 part 5): GitHub sends a download on to its file store; the key must not go there (it answers
    401, and the fix-me list stayed empty from 13 to 17 Dec 2026)."""

    def req(self):
        import urllib.request
        return urllib.request.Request("https://api.github.com/repos/o/r/actions/artifacts/1/zip",
                                      headers={"Authorization": "Bearer t", "User-Agent": "qa-label"})

    def test_the_key_never_follows_a_redirect_to_another_host(self):
        h = qa_label._KeyStaysOnGitHub()
        new = h.redirect_request(self.req(), None, 302, "Found", {},
                                 "https://productionresultssa13.blob.core.windows.net/a?sig=1")
        self.assertFalse(new.has_header("Authorization"))
        self.assertEqual(new.get_header("User-agent"), "qa-label")
        same = h.redirect_request(self.req(), None, 302, "Found", {}, "https://api.github.com/repos/o/r/other")
        self.assertEqual(same.get_header("Authorization"), "Bearer t")

    def test_api_downloads_through_that_handler(self):
        import inspect
        self.assertTrue(any(isinstance(h, qa_label._KeyStaysOnGitHub) for h in qa_label._OPENER.handlers))
        self.assertIn("_OPENER.open(", inspect.getsource(qa_label.api))

    def fake_api(self, fail):
        saved = (qa_label.api, qa_label.time.sleep)
        self.addCleanup(lambda: (setattr(qa_label, "api", saved[0]), setattr(qa_label.time, "sleep", saved[1])))
        qa_label.time.sleep = lambda s: None
        tries = []

        def api(path, token, method="GET", raw=False):
            if raw:
                tries.append(path)
                raise fail(path)
            return {"artifacts": [
                {"archive_download_url": "https://api.github.com/old", "created_at": "2026-12-15T01:00:00Z",
                 "expired": False},
                {"archive_download_url": "https://api.github.com/new", "created_at": "2026-12-15T03:00:00Z",
                 "expired": False}]}

        qa_label.api = api
        return tries

    def test_a_strict_read_never_returns_nothing(self):
        import urllib.error
        tries = self.fake_api(lambda p: urllib.error.HTTPError(p, 401, "Unauthorized", {}, None))
        self.assertIsNone(qa_label.labels_of_run("o/r", 1, "t"))
        with self.assertRaises(RuntimeError) as c:
            qa_label.labels_of_run("o/r", 1, "t", strict=True)
        self.assertIn("could not read the qa-labels of run 1", str(c.exception))
        self.assertEqual(len(tries), 1 + 3)
        qa_label.api = lambda path, token, method="GET", raw=False: {"artifacts": []}
        self.assertIsNone(qa_label.labels_of_run("o/r", 1, "t", strict=True), "no report job ran: nothing to read")

    def test_a_broken_download_is_a_read_error_and_the_newest_labels_are_read(self):
        # critic finds 9 and 14: a cut download (IncompleteRead) is not a crash; a re-run run's newest labels win
        import http.client
        tries = self.fake_api(lambda p: http.client.IncompleteRead(b""))
        self.assertIsNone(qa_label.labels_of_run("o/r", 1, "t"))
        self.assertEqual(tries, ["https://api.github.com/new"])
        with self.assertRaises(RuntimeError) as c:
            qa_label.labels_of_run("o/r", 1, "t", strict=True)
        self.assertIn("IncompleteRead", str(c.exception))


class CloudMachine(unittest.TestCase):
    def test_bad_system_image_download_is_cloud(self):
        got = qa_label.label_log(read("job-144689667176-zipfile.log"))
        self.assertEqual(got["label"], qa_label.CLOUD)
        self.assertIn("ZipFile unknown archive", got["why"])

    def test_the_harmless_early_emulator_lines_are_not_a_label(self):
        # 'emulator download failed (try 1)' and 'sdkmanager: command not found' are printed by a step
        # that PASSED; only lines next to the failure count.
        log = ("2026-12-03T23:58:08Z line 2: sdkmanager: command not found\n"
               "2026-12-03T23:58:08Z emulator download failed (try 1); waiting 20 s\n" + "x\n" * 300 +
               "2026-12-04T00:39:22Z [qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log, ua2-failed.png)\n"
               "2026-12-04T00:39:41Z ##[error]The process '/usr/bin/sh' failed with exit code 1\n")
        self.assertEqual(qa_label.label_log(log)["label"], qa_label.UNKNOWN)

    def test_ios_driver_not_ready(self):
        # R-874 run 47075173103: Maestro's iPhone helper never started before the first step.
        log = ("Running on iPhone 17\n"
               "[Failed] ios-gate-qr (5m 2s) (iOS driver not ready in time)\n"
               "##[error]Process completed with exit code 1.\n")
        got = qa_label.label_log(log)
        self.assertEqual(got["label"], qa_label.CLOUD)
        self.assertIn("iOS driver not ready in time", got["why"])

    def test_no_runner_picked_the_job(self):
        # R-862 run 47074737517 / R-878 run 47112527861: no Mac runner, no step ran.
        got = qa_label.label_job({"name": "simulator", "conclusion": "failure", "steps": []}, log_text="")
        self.assertEqual(got["label"], qa_label.CLOUD)
        self.assertIn("no runner", got["why"])
        log = "The job was not acquired by Runner of type hosted even after multiple attempts\n"
        self.assertEqual(qa_label.label_log(log)["label"], qa_label.CLOUD)

    def test_driver_death_in_a_flow_is_cloud(self):
        tmp = tempfile.mkdtemp()
        try:
            flow = os.path.join(tmp, "part-x", "2026", "x")
            os.makedirs(flow)
            with open(os.path.join(flow, "commands.json"), "w", encoding="utf-8") as f:
                json.dump([{"command": {"launchAppCommand": {"appId": "com.mettleup.app"}},
                            "metadata": {"status": "FAILED", "error": {
                                "message": "DeviceServerDiedException: device server died during 'deviceInfo'"}}}], f)
            self.assertEqual(qa_label.label_flow(os.path.join(tmp, "part-x"))["label"], qa_label.CLOUD)
        finally:
            shutil.rmtree(tmp)

    def test_port_refused(self):
        log = "Failed to bind to address 0.0.0.0/0.0.0.0:7001\n##[error]Process completed with exit code 1.\n"
        self.assertEqual(qa_label.label_log(log)["label"], qa_label.CLOUD)

    def test_device_server_died_17_dec_is_a_cloud_fault(self):
        # machine-wait (F406 change 10): run 50126116294 (part u775 flow b, 17 Dec 2026): newer Maestro names the
        # driver death in words, before any step ran
        log = ("Device server died during 'deviceInfo' on emulator-5554 (1104ms since last byte): "
               "StatusRuntimeException: UNAVAILABLE\n##[error]Process completed with exit code 1.\n")
        got = qa_label.label_log(log)
        self.assertEqual(got["label"], qa_label.CLOUD)
        self.assertIn("Maestro's phone driver died or did not start", got["why"])


class AppBug(unittest.TestCase):
    def test_iphone_take_a_photo_crash(self):
        # R-878 run 47161235395: the app closed. A crash outranks any cloud line after it (review A4).
        log = ("MettleUp[4242:1] *** Terminating app due to uncaught exception 'NSInvalidArgumentException', "
               "reason: 'Source type 1 not available'\n"
               "[Failed] ios-r878-camera-b (1m 2s) (iOS driver not ready in time)\n"
               "##[error]Process completed with exit code 1.\n")
        got = qa_label.label_log(log)
        self.assertEqual(got["label"], qa_label.APP_BUG)
        self.assertIn("Source type 1 not available", got["why"])

    def test_android_crash_in_the_flows_device_log(self):
        tmp = tempfile.mkdtemp()
        try:
            dst = os.path.join(tmp, "part-ua2")
            shutil.copytree(UA2, dst)
            logs = os.path.join(dst, "2026-12-04_003644", "uat-a2", "logs")
            os.makedirs(logs)
            with open(os.path.join(logs, "device-logcat.txt"), "w", encoding="utf-8") as f:
                f.write("12-04 07:21:01.000  1234  1234 E AndroidRuntime: FATAL EXCEPTION: main\n"
                        "12-04 07:21:01.000  1234  1234 E AndroidRuntime: Process: com.mettleup.app, PID: 1234\n"
                        "12-04 07:21:01.000  1234  1234 E AndroidRuntime: java.lang.IllegalStateException: boom\n")
            got = qa_label.label_flow(dst)
            self.assertEqual(got["label"], qa_label.APP_BUG)
            self.assertIn("FATAL EXCEPTION", got["why"])
        finally:
            shutil.rmtree(tmp)

    def test_another_apps_crash_is_not_ours(self):
        log = ("E AndroidRuntime: FATAL EXCEPTION: main\nE AndroidRuntime: Process: com.android.systemui, PID: 9\n"
               "##[error]Process completed with exit code 1.\n")
        self.assertNotEqual(qa_label.label_log(log)["label"], qa_label.APP_BUG)

    def test_unit_test_of_the_app_failed(self):
        # R-878 run 47116933243: the unit test caught a real app fault.
        log = ("##[group]Run npm test --workspace apps/mobile\n"
               " FAIL  test/shop/r878CameraGuard.test.ts > photo screens with no camera at all\n"
               "AssertionError: expected false to be true\n"
               "##[error]Process completed with exit code 1.\n")
        got = qa_label.label_log(log, failed_step="Unit tests (mobile)")
        self.assertEqual(got["label"], qa_label.APP_BUG)
        self.assertIn("r878CameraGuard", got["why"])


def tree(*nodes):
    """A tiny Maestro screen tree: (text, bounds) pairs under one 1080x2400 root."""
    return {"attributes": {"bounds": "[0,0][1080,2400]"},
            "children": [{"attributes": dict(a, bounds=b)} for a, b in nodes]}


def flow_dir(tmp, command, status_before=(), tree_json=None):
    d = os.path.join(tmp, "part-t", "2026", "t")
    os.makedirs(os.path.join(d, "screen-hierarchy"))
    cmds = [{"command": c, "metadata": {"status": "COMPLETED"}} for c in status_before]
    art = []
    if tree_json is not None:
        with open(os.path.join(d, "screen-hierarchy", "step.json"), "w", encoding="utf-8") as f:
            json.dump(tree_json, f)
        art = [{"type": "SCREEN_HIERARCHY", "path": "screen-hierarchy/step.json"}]
    cmds.append({"command": command, "metadata": {"status": "FAILED", "artifacts": art,
                                                  "error": {"message": "Assertion is false"}}})
    with open(os.path.join(d, "commands.json"), "w", encoding="utf-8") as f:
        json.dump(cmds, f)
    return os.path.join(tmp, "part-t")


def visible(regex):
    return {"assertConditionCommand": {"condition": {"visible": {"textRegex": regex}}}}


class WrongTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def test_present_but_below_the_edge(self):
        d = flow_dir(self.tmp, visible("Save"), tree_json=tree(({"text": "Save"}, "[0,2600][1080,2700]")))
        got = qa_label.label_flow(d)
        self.assertEqual(got["label"], qa_label.WRONG_TEST)
        self.assertIn("off the screen", got["why"])

    def test_on_the_saved_screen(self):
        d = flow_dir(self.tmp, visible("Save"), tree_json=tree(({"text": "Save"}, "[0,200][1080,300]")))
        got = qa_label.label_flow(d)
        self.assertEqual(got["label"], qa_label.WRONG_TEST)
        self.assertIn("on the saved screen", got["why"])

    def test_found_twice_for_a_tap(self):
        tap = {"tapOnElement": {"selector": {"textRegex": "Done"}}}
        d = flow_dir(self.tmp, tap, tree_json=tree(({"text": "Done"}, "[0,200][500,300]"),
                                                   ({"text": "Done"}, "[0,900][500,1000]")))
        got = qa_label.label_flow(d)
        self.assertEqual(got["label"], qa_label.WRONG_TEST)
        self.assertIn("2 times", got["why"])

    def test_matching_is_whole_text_like_maestro(self):
        # Review A2: 'Save' must not match 'Save workout' (Maestro needs the whole text): a changed
        # wording is not proof of a wrong test.
        d = flow_dir(self.tmp, visible("Save"), tree_json=tree(({"text": "Save workout"}, "[0,200][1080,300]")))
        self.assertEqual(qa_label.label_flow(d)["label"], qa_label.UNKNOWN)

    def test_id_selector(self):
        cmd = {"assertConditionCommand": {"condition": {"visible": {"idRegex": "live-total"}}}}
        d = flow_dir(self.tmp, cmd, tree_json=tree(({"resource-id": "live-total"}, "[0,-300][1080,-200]")))
        self.assertEqual(qa_label.label_flow(d)["label"], qa_label.WRONG_TEST)

    def test_must_not_show_and_it_shows_is_an_app_bug(self):
        cmd = {"assertConditionCommand": {"condition": {"notVisible": {"textRegex": "New record"}}}}
        d = flow_dir(self.tmp, cmd, tree_json=tree(({"text": "New record"}, "[0,200][1080,300]")))
        got = qa_label.label_flow(d)
        self.assertEqual(got["label"], qa_label.APP_BUG)
        self.assertIn("must not show", got["why"])

    def test_start_state(self):
        # The part's first wait for the home tabs, nothing done before it: the part did not start home.
        d = flow_dir(self.tmp, visible("^Profile$"),
                     status_before=[{"defineVariablesCommand": {}}, {"applyConfigurationCommand": {}}],
                     tree_json=tree(({"text": "Barbell Bench Press"}, "[0,200][1080,300]")))
        got = qa_label.label_flow(d)
        self.assertEqual(got["label"], qa_label.WRONG_TEST)
        self.assertTrue(got["start_state"])
        self.assertIn("start", got["why"])

    def test_not_start_state_after_a_tap(self):
        d = flow_dir(self.tmp, visible("^Profile$"),
                     status_before=[{"tapOnElement": {"selector": {"textRegex": "Finish"}}}],
                     tree_json=tree(({"text": "Barbell Bench Press"}, "[0,200][1080,300]")))
        got = qa_label.label_flow(d)
        self.assertFalse(got["start_state"])
        self.assertEqual(got["label"], qa_label.UNKNOWN)


class Probe(unittest.TestCase):
    def test_probe_keeps_only_our_apps_rows(self):
        # Review A1: the notification shade's workout card can carry the wanted words.
        xml = ('<hierarchy><node text="Paused at 7:22" content-desc="" resource-id="" package="com.android.systemui"/>'
               '<node text="Bench" content-desc="Open bench" resource-id="card" package="com.mettleup.app"/></hierarchy>')
        tmp = tempfile.mkdtemp()
        try:
            p = os.path.join(tmp, "d.xml")
            with open(p, "w", encoding="utf-8") as f:
                f.write(xml)
            rows = qa_label.probe_rows([p], "com.mettleup.app")
            self.assertIn(("text", "Bench"), rows)
            self.assertIn(("desc", "Open bench"), rows)
            self.assertIn(("id", "card"), rows)
            self.assertNotIn(("text", "Paused at 7:22"), rows)
        finally:
            shutil.rmtree(tmp)


class DirAndReport(unittest.TestCase):
    def test_dir_labels_every_failed_flow_and_reads_flaky_lines(self):
        tmp = tempfile.mkdtemp()
        try:
            shutil.copytree(UA2, os.path.join(tmp, "part-ua2"))
            # A first try kept under try1/ is not a second red row.
            shutil.copytree(UA2, os.path.join(tmp, "try1", "part-ua2"))
            with open(os.path.join(tmp, "flaky.jsonl"), "w", encoding="utf-8") as f:
                f.write(json.dumps({"part": "u401", "first": "UNKNOWN: wanted 'x'"}) + "\n")
            with open(os.path.join(tmp, "timeline.txt"), "w", encoding="utf-8") as f:
                f.write("[qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log, ua2-failed.png)\n"
                        "[qa] REST APP RING FAILED: no 'channel-rings' answer\n"
                        "[qa] START-STATE RESET 1: part c\n")
            res = qa_label.label_dir(tmp)
            flows = [r for r in res["rows"] if r["flow"] == "uat-a2"]
            self.assertEqual(len(flows), 1)
            self.assertEqual(res["flaky"][0]["part"], "u401")
            self.assertEqual(res["resets"], 1)
            # A failed check that is not a Maestro flow still gets a row (never silently dropped).
            self.assertTrue(any("REST APP RING FAILED" in r["why"] for r in res["rows"]))
            md = qa_label.markdown(res)
            self.assertIn("UNKNOWN", md)
            self.assertIn("u401", md)
        finally:
            shutil.rmtree(tmp)

    def test_an_info_part_is_never_a_red_row(self):
        # landing-train C.4: a failed flow under an info-* folder is information only, never a red row.
        tmp = tempfile.mkdtemp()
        try:
            shutil.copytree(UA2, os.path.join(tmp, "info-w3l1f"))
            res = qa_label.label_dir(tmp)
            self.assertEqual(res["rows"], [])
            self.assertEqual(len(res["info"]), 1)
            self.assertIn("**INFO** (information only, never fails the run): ", qa_label.markdown(res))
        finally:
            shutil.rmtree(tmp)
        # negative: the same flow under part-ua2/ is still one red row and no info row
        tmp = tempfile.mkdtemp()
        try:
            shutil.copytree(UA2, os.path.join(tmp, "part-ua2"))
            res = qa_label.label_dir(tmp)
            self.assertEqual(len(res["rows"]), 1)
            self.assertEqual(res["info"], [])
        finally:
            shutil.rmtree(tmp)

    def test_a_clean_crash_scan_is_no_app_bug(self):
        # Run 47260622636 (lbl, default): "[qa] crash / ANR / JS-error scan: clean" was labelled APP BUG.
        tmp = tempfile.mkdtemp()
        try:
            with open(os.path.join(tmp, "scan.txt"), "w", encoding="utf-8") as f:
                f.write("[qa] device logs scanned: 3 (every part's log + the final logcat + dropbox)\n"
                        "[qa] crash / ANR / JS-error scan: clean\n"
                        "[qa] JS warnings (not failing): 1\n"
                        "[qa]   JS ERROR something only warned\n")
            self.assertEqual(qa_label.label_dir(tmp)["rows"], [])
            with open(os.path.join(tmp, "scan.txt"), "w", encoding="utf-8") as f:
                f.write("[qa] CRASH / ANR / JS-ERROR SCAN: 1 finding(s)\n"
                        "[qa]   APP CRASH (part-u15.log): FATAL EXCEPTION in com.mettleup.app\n")
            rows = qa_label.label_dir(tmp)["rows"]
            self.assertEqual([r["label"] for r in rows], [qa_label.APP_BUG])
        finally:
            shutil.rmtree(tmp)

    def test_setup_step_failed_before_the_test(self):
        tmp = tempfile.mkdtemp()
        try:
            res = qa_label.label_dir(tmp, steps=["Install the Android emulator=failure"])
            self.assertEqual(res["rows"][0]["label"], qa_label.CLOUD)
        finally:
            shutil.rmtree(tmp)

    def test_fix_list_needs_two_flaky_runs_in_7_days(self):
        runs = [{"run": 1, "flaky": [{"part": "u401"}]}, {"run": 2, "flaky": [{"part": "u401"}, {"part": "u439"}]},
                {"run": 3, "flaky": [{"part": "u401"}]}]
        self.assertEqual(qa_label.fix_list(runs), [("u401", 3)])

    def test_rerun_decision(self):
        C, A = qa_label.CLOUD, qa_label.APP_BUG
        self.assertTrue(qa_label.should_rerun([C], attempt=1, conclusion="failure", newer=False))
        self.assertFalse(qa_label.should_rerun([C, A], attempt=1, conclusion="failure", newer=False))
        self.assertFalse(qa_label.should_rerun([C], attempt=2, conclusion="failure", newer=False))
        # Review A5: a rerun of an older whole run would cancel the newer one (same concurrency group).
        self.assertFalse(qa_label.should_rerun([C], attempt=1, conclusion="failure", newer=True))
        self.assertFalse(qa_label.should_rerun([C], attempt=1, conclusion="cancelled", newer=False))
        self.assertFalse(qa_label.should_rerun([], attempt=1, conclusion="failure", newer=False))


class TryoutReport(unittest.TestCase):
    """R-1099 12a A1.3/A1.9 (task 1.14 b): report --tryout asks for no fault-log row; without it nothing moves."""

    def run_report(self, root, *extra):
        out = io.StringIO()
        env = {k: v for k, v in os.environ.items() if k not in ("GITHUB_TOKEN", "GITHUB_REPOSITORY", "RUN_ID",
                                                                "GITHUB_RUN_ID")}
        with unittest.mock.patch.dict(os.environ, env, clear=True), contextlib.redirect_stdout(out):
            rc = qa_label.main(["report", root, *extra])
        return rc, out.getvalue()

    def test_same_fixture_with_and_without_tryout(self):
        tmp = tempfile.mkdtemp()
        try:
            shutil.copytree(UA2, os.path.join(tmp, "shard", "part-ua2"))
            res = qa_label.label_dir(os.path.join(tmp, "shard"))
            with open(os.path.join(tmp, "shard", qa_label.LABELS_JSON), "w", encoding="utf-8") as f:
                json.dump(res, f)
            want = qa_label.markdown(qa_label.report(tmp),
                                     title="Why the round failed (R-884): every red flow of every shard") + "\n"
            rc, plain = self.run_report(tmp)
            self.assertEqual(rc, 0)
            self.assertEqual(plain, want, "without --tryout the output is byte for byte as before")
            self.assertNotIn("Try-out round", plain)
            rc, tried = self.run_report(tmp, "--tryout")
            self.assertEqual(rc, 0)
            self.assertEqual(tried.count("Try-out round: no fault-log row is asked for"), 1)
            self.assertNotIn(qa_label.FAULT_LOG_UNREAD, tried)
            self.assertNotIn("known faulty test", tried)
        finally:
            shutil.rmtree(tmp)


class RerunTable(unittest.TestCase):
    """landing-train G1: one subTest per cell of design.md's re-run table ("Decision tables", re-run robot)."""
    LAND_QA = ("land/x", "qa-device.yml")
    LAND_OTHER = (("land/x", "ios.yml"), ("land/x", "qa-journeys.yml"))
    MAIN_QA = ("main", "qa-device.yml")

    def test_every_cell(self):
        C, W, U, A = qa_label.CLOUD, qa_label.WRONG_TEST, qa_label.UNKNOWN, qa_label.APP_BUG
        # (row, labels, keyword arguments, land/x qa-device.yml, land/x ios.yml or qa-journeys.yml, other branch)
        table = [
            ("none", [], {}, True, False, False),
            ("CLOUD only", [C], {}, True, True, True),
            ("WRONG TEST only", [W], {}, True, False, False),
            ("UNKNOWN only", [U], {}, True, False, False),
            ("CLOUD + WRONG TEST + UNKNOWN", [C, W, U], {}, True, False, False),
            ("any APP BUG", [A, W], {}, False, False, False),
            ("log not read", [U], {"unread": True}, False, False, False),
            ("attempt 2", [C], {"attempt": 2}, False, False, False),
            ("newer run: later, same kind", [C], {"newer": True}, False, False, False),
            ("newer run: later, different change key", [C], {"newer": True}, False, False, False),
            ("conclusion cancelled", [C], {"conclusion": "cancelled"}, False, False, False),
        ]
        for name, labels, kw, land_qa, land_other, other in table:
            args = {"attempt": 1, "conclusion": "failure", "newer": False, **kw}
            cells = [(self.LAND_QA, land_qa)] + [(c, land_other) for c in self.LAND_OTHER] + [(self.MAIN_QA, other)]
            for (branch, workflow), want in cells:
                with self.subTest("%s / branch %s, workflow %s" % (name, branch, workflow)):
                    self.assertEqual(qa_label.should_rerun(list(labels), branch=branch, workflow=workflow, **args), want)
        # the other profile's later run of the same key is not newer: land/x qa-device.yml only (the rest: not applicable)
        with self.subTest("later run of the other profile, same key / branch land/x, workflow qa-device.yml"):
            self.assertTrue(qa_label.should_rerun([W], attempt=1, conclusion="failure", newer=False,
                                                  branch="land/x", workflow="qa-device.yml"))


class NewerRun(unittest.TestCase):
    """landing-train G1b: on a land/ branch a later run is newer when its change key differs or its title without
    the key is the same; on other branches only a later run of the same title is newer."""
    K1, K2 = "aaaaaaaaaaaa", "bbbbbbbbbbbb"
    EMU = "Device QA (Android emulator)"

    def run_(self, title, created="2026-12-18T10:00:00Z", branch="land/x", id_=7):
        return {"id": id_, "display_title": title, "created_at": created, "head_branch": branch}

    def test_land_branch(self):
        red = self.run_("%s [land %s]" % (self.EMU, self.K1))
        later = lambda t: self.run_(t, "2026-12-18T10:05:00Z", id_=8)  # noqa: E731
        self.assertTrue(qa_label.newer_run(red, [red, later("%s [land %s]" % (self.EMU, self.K1))]))
        self.assertTrue(qa_label.newer_run(red, [red, later("%s [land %s]" % (self.EMU, self.K2))]))
        # negative: the other profile's run of the same key
        self.assertFalse(qa_label.newer_run(red, [red, later("Device QA (owner phone, api 34) [land %s]" % self.K1)]))
        # negative: an earlier run with another key
        earlier = self.run_("%s [land %s]" % (self.EMU, self.K2), "2026-12-18T09:55:00Z", id_=6)
        self.assertFalse(qa_label.newer_run(red, [red, earlier]))

    def test_main_keeps_the_same_title_rule(self):
        red = self.run_(self.EMU, branch="main")
        self.assertTrue(qa_label.newer_run(red, [red, self.run_(self.EMU, "2026-12-18T10:05:00Z", "main", 8)]))
        self.assertFalse(qa_label.newer_run(red, [red, self.run_("Device QA (owner phone, api 34)",
                                                                 "2026-12-18T10:05:00Z", "main", 8)]))


class CloudRetry(unittest.TestCase):
    """landing-train G1, G1a, G1b, G3: cloud_retry with the GitHub API and job logs faked."""
    REPO = "aucksy/ForgeAI"
    WRONG = JobLogLabelLines.L1.replace("[label] APP BUG crash scan:",
                                        "[label] WRONG TEST crash scan: known faulty test: TF-138:")
    APP = JobLogLabelLines.L1
    LAND_STARTED = "**Re-run started** (land/ branch: no red job is an app bug)"
    NOT_CLOUD = "a red job is not the cloud machine (only Android phone runs on land/ branches re-run other reds)"
    NEWER = "a newer run started (a later run of the same kind, or one for a newer change key)"

    tip, lost = "c" * 40, None  # the branch's newest commit; what reading its file raises

    def go(self, log, run=None, job=None, others=None, small=(None, "")):
        r = {"id": 7, "run_attempt": 1, "conclusion": "failure", "event": "workflow_dispatch",
             "head_repository": {"full_name": self.REPO}, "head_branch": "land/x",
             "path": ".github/workflows/qa-device.yml", "display_title": "Device QA (Android emulator) [land aaaaaaaaaaaa]",
             "created_at": "2026-12-18T10:00:00Z", "workflow_id": 1, "head_sha": "c" * 40}
        r.update(run or {})
        j = {"id": 1, "name": "device-qa (8-uat-e)", "conclusion": "failure",
             "steps": [{"name": "Set up job", "conclusion": "success"},
                       {"name": "Run the phone test", "conclusion": "failure"}]}
        j.update(job or {})
        posts = []

        def api(path, token, method="GET", raw=False, data=None, accept=None):
            if method == "POST":
                posts.append(path if data is None else (path, data))
                return {}
            if path.endswith("/actions/runs/7"):
                return r
            if path.endswith("/git/ref/heads/land/x"):
                return {"object": {"sha": self.tip}}
            if path.endswith("/contents/scripts/ci/qa_shards.py?ref=" + "c" * 40):
                if self.lost:
                    raise self.lost
                return b"SHARDS = [('1', 'a b'), ('2', 'c')]\nUAT_SPLIT = {}\nGATE_SPLIT = {}\n"
            if "/actions/runs/7/jobs" in path:
                return {"jobs": [j]}
            if "/actions/workflows/" in path:
                return {"workflow_runs": [r] + list(others or [])}
            raise AssertionError("unexpected API call: " + path)

        out = io.StringIO()
        with unittest.mock.patch.object(qa_label, "api", api), \
                unittest.mock.patch.object(qa_label, "job_log", lambda repo, jid, token: log), \
                unittest.mock.patch.object(only_red, "small_try", side_effect=[small]) as asked, \
                contextlib.redirect_stdout(out):
            got = qa_label.cloud_retry(self.REPO, 7, "t")
        self.asked = asked.call_args
        return got, out.getvalue(), posts

    def test_a_an_app_bug_row_never_reruns(self):
        got, text, posts = self.go(self.APP + "\n" + JobLogLabelLines.ERR)
        self.assertFalse(got)
        self.assertIn("No re-run: an APP BUG row: a crash that passes once is still a bug.", text)
        self.assertEqual(posts, [])

    def test_b_a_wrong_test_red_on_land_reruns_once(self):
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR)
        self.assertTrue(got, text)
        self.assertEqual(len(posts), 1)
        self.assertTrue(posts[0].endswith("/actions/runs/7/rerun-failed-jobs"), posts)
        self.assertIn(self.LAND_STARTED, text)

    def test_b2_only_the_red_parts_run_again(self):
        # R-1293, 26 Dec 2026: the group of 2 hours 34 minutes ran again for one red part
        only = {"only": "u728,noaffected", "api": "34", "profile": "owner", "key": "a" * 12}
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, small=(only, ""))
        self.assertTrue(got, text)
        self.assertEqual(posts, [(f"/repos/{self.REPO}/actions/workflows/qa-device.yml/dispatches",
                                  {"ref": "land/x", "inputs": only})])
        self.assertIn("**Second try started** (land/ branch: no red job is an app bug): only u728.", text)
        self.assertEqual(sorted(self.asked.args[2]), ["a", "b", "c"])  # the parts of the branch's own round

    def test_b5_a_moved_branch_or_an_unreadable_file_goes_as_before(self):
        only = {"only": "u728,noaffected", "api": "34", "profile": "owner", "key": "a" * 12}
        for tip, lost in (("d" * 40, None), ("c" * 40, http.client.IncompleteRead(b""))):
            self.tip, self.lost = tip, lost
            got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, small=(only, ""))
            self.assertTrue(got, text)
            self.assertIsNone(self.asked)
            self.assertTrue(posts[0].endswith("/actions/runs/7/rerun-failed-jobs"), posts)

    def test_b6_the_start_sends_its_inputs(self):
        with unittest.mock.patch.object(qa_label._OPENER, "open") as sent:
            sent.return_value.__enter__.return_value.read.return_value = b""
            qa_label.api("/x", "t", method="POST", data={"ref": "land/x"})
        self.assertEqual(json.loads(sent.call_args.args[0].data), {"ref": "land/x"})

    def test_b3_no_third_try(self):
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, small=(None, "second"))
        self.assertFalse(got)
        self.assertIn("No re-run: its red parts already had their second try.", text)
        self.assertEqual(posts, [])

    def test_b4_a_run_without_a_landing_key_goes_as_before(self):
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR,
                                   run={"display_title": "Device QA (Android emulator)"})
        self.assertTrue(got, text)
        self.assertIsNone(self.asked)
        self.assertTrue(posts[0].endswith("/actions/runs/7/rerun-failed-jobs"), posts)

    def test_c_not_on_main(self):
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, run={"head_branch": "main"})
        self.assertFalse(got)
        self.assertIn(self.NOT_CLOUD, text)
        self.assertEqual(posts, [])

    def test_d_not_for_iphone_or_journeys(self):
        for path in (".github/workflows/ios.yml", ".github/workflows/qa-journeys.yml"):
            with self.subTest(path):
                got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, run={"path": path})
                self.assertFalse(got)
                self.assertIn(self.NOT_CLOUD, text)
                self.assertEqual(posts, [])

    def test_e_still_works_iphone_and_journeys_rerun_a_cloud_red(self):
        for path in (".github/workflows/ios.yml", ".github/workflows/qa-journeys.yml"):
            with self.subTest(path):
                got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, run={"path": path},
                                           job={"steps": []})
                self.assertTrue(got, text)
                self.assertEqual(len(posts), 1)
                self.assertNotIn(self.LAND_STARTED, text)

    def test_f_not_a_fork(self):
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR,
                                   run={"head_repository": {"full_name": "other/ForgeAI"}})
        self.assertFalse(got)
        self.assertIn("not this repository's own dispatch, schedule or push", text)
        self.assertEqual(posts, [])

    def test_g_not_a_second_attempt(self):
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, run={"run_attempt": 2})
        self.assertFalse(got)
        self.assertIn("not the first attempt", text)
        self.assertEqual(posts, [])

    def test_h_not_when_a_newer_change_key_started(self):
        later = {"id": 8, "display_title": "Device QA (Android emulator) [land bbbbbbbbbbbb]",
                 "created_at": "2026-12-18T10:05:00Z", "head_branch": "land/x"}
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, others=[later])
        self.assertFalse(got)
        self.assertIn(self.NEWER, text)
        self.assertEqual(posts, [])

    def test_i_the_other_profile_of_the_same_key_is_not_newer(self):
        later = {"id": 8, "display_title": "Device QA (owner phone, api 34) [land aaaaaaaaaaaa]",
                 "created_at": "2026-12-18T10:05:00Z", "head_branch": "land/x"}
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, others=[later])
        self.assertTrue(got, text)
        self.assertEqual(len(posts), 1)

    def test_j_an_unread_log_never_reruns(self):
        for branch in ("land/x", "main"):
            with self.subTest(branch):
                got, text, posts = self.go(None, run={"head_branch": branch})
                self.assertFalse(got)
                self.assertEqual(text.count("log could not be read: no automatic re-run"), 2, text)
                self.assertEqual(posts, [])

    def test_k_not_a_cancelled_run(self):
        got, text, posts = self.go(self.WRONG + "\n" + JobLogLabelLines.ERR, run={"conclusion": "cancelled"})
        self.assertFalse(got)
        self.assertIn("the run was not 'failure' (cancelled? a red canary stops its round: re-run it by hand)", text)
        self.assertEqual(posts, [])

    def test_the_retry_workflow_states_the_rules(self):
        text = open(os.path.join(ROOT, ".github", "workflows", "qa-cloud-retry.yml"), encoding="utf-8").read()
        said = " ".join(l.strip()[2:] for l in text.splitlines() if l.strip().startswith("# "))
        for words in ("for an Android phone run (qa-device.yml) on a land/ branch when no red job is an APP BUG",
                      "An app bug never re-runs, on any branch", "An unread log never re-runs",
                      "every Android red-then-green goes on the fix-me list",
                      "only its red parts, in a small run with the same landing key"):
            self.assertIn(words, said)
        for words in ("sparse-checkout: scripts/ci", "types: [completed]", "timeout-minutes: 15"):
            self.assertIn(words, text)


class ServerDown(unittest.TestCase):
    """landing-train C.5: a "SERVER OR NETWORK DOWN?" scan finding is UNKNOWN with the re-run hint, never APP BUG."""

    def test_a_down_line_is_one_unknown_row_with_the_rerun_hint(self):
        rows = label_scan(SCAN_HEAD + DOWN_LINE + "\n")["rows"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["label"], qa_label.UNKNOWN)
        self.assertEqual(rows[0]["flow"], "crash scan")
        self.assertTrue(rows[0]["why"].endswith(RERUN_TAIL), rows[0]["why"])
        self.assertNotIn("outage alarm", rows[0]["why"])

    def test_the_fallback_count_and_allowed_lines_give_no_row(self):
        res = label_scan(SCAN_HEAD + DOWN_LINE + "\n"
                         "[qa] Server fallbacks: 2 (the app moved to its next address)\n"
                         "[qa]   SERVER FALLBACK (INV): y\n")
        self.assertEqual(len(res["rows"]), 1)
        self.assertTrue(res["rows"][0]["why"].startswith("SERVER OR NETWORK DOWN?"))
        self.assertEqual(res["info"], [])

    def test_scan_find_ends_with_no_word_character_next(self):
        # build answer 18 Dec 2026: the trailing \b became (?!\w); "\b" never matched after "DOWN?" + space.
        m = qa_label.SCAN_FIND.search(DOWN_LINE)
        self.assertIsNotNone(m)
        self.assertEqual(m.group(1), "SERVER OR NETWORK DOWN?")
        # negative: an existing phrase followed by a letter still does not match (as with \b)
        self.assertIsNone(qa_label.SCAN_FIND.search("[qa]   CAUGHT ERRORS were none"))
        self.assertIsNotNone(qa_label.SCAN_FIND.search("[qa]   CAUGHT ERROR (UATPICS): " + R8))


class FallbackInFailedPart(unittest.TestCase):
    """landing-train C.4 (critic 2 finding 3): a fallback line from a failed part is an INFO row, never a red row."""

    INFO_HEAD = "INFO: server fallback line in a failed part (not the cause): "

    def test_a_failed_parts_fallback_line_is_info(self):
        res = label_scan(SCAN_HEAD + "[qa]   CAUGHT ERROR (UATF203): " + R6 + "\n")
        self.assertEqual(res["rows"], [])
        self.assertEqual(len(res["info"]), 1)
        self.assertTrue(res["info"][0]["why"].startswith(self.INFO_HEAD + "12-17 21:11:40.983"), res["info"][0]["why"])
        self.assertIn("**INFO** (information only, never fails the run): crash scan: INFO: server fallback",
                      qa_label.markdown(res))

    def test_the_final_logcat_copy_of_a_failed_part_is_info(self):
        res = label_scan(SCAN_HEAD + "[qa]   CAUGHT ERROR (final logcat, copy of UATF203): " + R7 + "\n")
        self.assertEqual(res["rows"], [])
        self.assertEqual(len(res["info"]), 1)
        self.assertTrue(res["info"][0]["why"].startswith(self.INFO_HEAD + "12-17 21:11:40.983 18853 18901"),
                        res["info"][0]["why"])

    def test_both_lines_give_two_info_rows(self):
        res = label_scan(SCAN_HEAD + "[qa]   CAUGHT ERROR (UATF203): " + R6 + "\n"
                         "[qa]   CAUGHT ERROR (final logcat, copy of UATF203): " + R7 + "\n")
        self.assertEqual(res["rows"], [])
        self.assertEqual(len(res["info"]), 2)

    def test_a_plain_final_logcat_fallback_line_stays_an_app_bug(self):
        res = label_scan(SCAN_HEAD + "[qa]   CAUGHT ERROR (final logcat): " + R7 + "\n")
        self.assertEqual([r["label"] for r in res["rows"]], [qa_label.APP_BUG])
        self.assertEqual(res["info"], [])

    def test_the_f408_line_stays_an_app_bug(self):
        res = label_scan(SCAN_HEAD + "[qa]   CAUGHT ERROR (UATPICS): " + R8 + "\n")
        self.assertEqual([r["label"] for r in res["rows"]], [qa_label.APP_BUG])
        self.assertEqual(res["info"], [])

    def test_the_copy_of_the_pattern_matches_qa_report(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "qa_report_copy", os.path.join(qa_label.ROOT, "apps", "mobile", "qa", "qa_report.py"))
        qa_report = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(qa_report)
        self.assertEqual(qa_report.SERVER_FALLBACK.pattern, qa_label.SERVER_FALLBACK.pattern)


class KnownFaulty(unittest.TestCase):
    """landing-train C.6: a CAUGHT ERROR row that main's fault log names as a faulty test becomes WRONG TEST."""

    R6_WHY = "CAUGHT ERROR (UATF203): " + R6

    def one(self, label, why, log_rows, failed_parts=()):
        return qa_label.known_faulty([qa_label.row(label, "crash scan", why)], log_rows, failed_parts)[0]

    def test_a_known_faulty_line_becomes_wrong_test(self):
        r = self.one(qa_label.APP_BUG, self.R6_WHY, [TF138])
        self.assertEqual(r["label"], qa_label.WRONG_TEST)
        self.assertTrue(r["why"].startswith("known faulty test: TF-138: CAUGHT ERROR (UATF203): "), r["why"])

    def test_a_server_down_row_keeps_unknown(self):
        why = ("SERVER OR NETWORK DOWN? (P3): 3 server fallback events in this test piece (at most 2 allowed): " + R1)
        r = self.one(qa_label.UNKNOWN, why, [TF138])
        self.assertEqual((r["label"], r["why"]), (qa_label.UNKNOWN, qa_label.short(why, 300)))

    def test_a_crash_is_never_relabelled(self):
        why = "APP CRASH (UATA1): 10-17 18:00:06.000  1234  1234 E AndroidRuntime: FATAL EXCEPTION: main"
        r = self.one(qa_label.APP_BUG, why, [{"id": "TF-900", "verdict": "WRONG_TEST", "line": "APP CRASH.*"}])
        self.assertEqual(r["label"], qa_label.APP_BUG)

    def test_the_f408_line_keeps_app_bug(self):
        r = self.one(qa_label.APP_BUG, "CAUGHT ERROR (UATPICS): " + R8, [TF138])
        self.assertEqual(r["label"], qa_label.APP_BUG)

    def test_a_broken_or_too_broad_line_is_skipped(self):
        for line in (".*", "("):
            r = self.one(qa_label.APP_BUG, self.R6_WHY, [{"id": "TF-901", "verdict": "WRONG_TEST", "line": line}])
            self.assertEqual(r["label"], qa_label.APP_BUG, line)

    def test_a_cloud_row_is_ignored(self):
        r = self.one(qa_label.APP_BUG, self.R6_WHY, [dict(TF138, verdict="CLOUD")])
        self.assertEqual(r["label"], qa_label.APP_BUG)

    def test_a_failed_parts_row_is_skipped(self):
        r = self.one(qa_label.APP_BUG, self.R6_WHY, [TF138], failed_parts={"UATF203"})
        self.assertEqual((r["label"], r["why"]), (qa_label.APP_BUG, self.R6_WHY))
        # negative: only the named part is skipped
        r = self.one(qa_label.APP_BUG, self.R6_WHY, [TF138], failed_parts={"INV"})
        self.assertEqual(r["label"], qa_label.WRONG_TEST)

    def test_through_label_dir_a_failed_part_is_info_not_wrong_test(self):
        tmp = tempfile.mkdtemp()
        old = qa_label._FAULT_ROWS
        try:
            with open(os.path.join(tmp, "part-uatf203.xml"), "w", encoding="utf-8") as f:
                f.write('<testsuite name="UATF203" tests="1" failures="1"></testsuite>\n')
            with open(os.path.join(tmp, "scan.txt"), "w", encoding="utf-8") as f:
                f.write(SCAN_HEAD + "[qa]   CAUGHT ERROR (UATF203): " + R6 + "\n")
            qa_label._FAULT_ROWS = [TF138]
            res = qa_label.label_dir(tmp)
            self.assertFalse([r for r in res["rows"] if r["label"] == qa_label.WRONG_TEST])
            self.assertNotIn("known faulty test", json.dumps(res["rows"]))
            self.assertEqual(len(res["info"]), 1)
        finally:
            qa_label._FAULT_ROWS = old
            shutil.rmtree(tmp)


class MainFaultRows(unittest.TestCase):
    """landing-train C.6: main's fault log comes from FETCH_HEAD, read once; any failure = None (nothing relabelled)."""

    def setUp(self):
        self.old = qa_label._FAULT_ROWS
        qa_label._FAULT_ROWS = "unread"

    def tearDown(self):
        qa_label._FAULT_ROWS = self.old

    def fake(self, shallow="false", code=0, out=""):
        calls = []

        def run(args, **kw):
            calls.append(list(args))
            if args[:2] == ["git", "rev-parse"]:
                return subprocess.CompletedProcess(args, 0, shallow + "\n", "")
            return subprocess.CompletedProcess(args, code, out, "")
        return calls, run

    def test_a_failed_git_gives_none_and_the_summary_says_so(self):
        calls, run = self.fake(code=1)
        with unittest.mock.patch.object(qa_label.subprocess, "run", run):
            self.assertIsNone(qa_label.main_fault_rows())
        self.assertIn(qa_label.FAULT_LOG_UNREAD, qa_label.markdown({"rows": [], "fault_log_unread": True}))
        self.assertNotIn(qa_label.FAULT_LOG_UNREAD, qa_label.markdown({"rows": []}))

    def test_one_row_is_read(self):
        calls, run = self.fake(out=json.dumps(TF138) + "\n")
        with unittest.mock.patch.object(qa_label.subprocess, "run", run):
            self.assertEqual(qa_label.main_fault_rows(), [TF138])
            self.assertEqual(qa_label.main_fault_rows(), [TF138])
        self.assertEqual(len(calls), 3)  # read once a run

    def test_a_broken_line_gives_none(self):
        calls, run = self.fake(out=json.dumps(TF138) + "\nnot json\n")
        with unittest.mock.patch.object(qa_label.subprocess, "run", run):
            self.assertIsNone(qa_label.main_fault_rows())

    def test_the_fetch_commands(self):
        for shallow, depth in (("true", ["--depth=1"]), ("false", [])):
            qa_label._FAULT_ROWS = "unread"
            calls, run = self.fake(shallow=shallow)
            with unittest.mock.patch.object(qa_label.subprocess, "run", run):
                qa_label.main_fault_rows()
            self.assertEqual(calls[0], ["git", "rev-parse", "--is-shallow-repository"])
            self.assertEqual(calls[1], ["git", "fetch", "--quiet", "--no-tags"] + depth + ["origin", "main"])
            self.assertEqual(calls[2], ["git", "show", "FETCH_HEAD:docs/qa/test-faults.jsonl"])
            # negative: no ref is written, so no fetch is ever refused
            self.assertFalse([a for c in calls for a in c if "refs/remotes/origin/main" in a or a.startswith("+")])


class RetryList(unittest.TestCase):
    """T-03 reruns a whole u-part once. A part that changes the phone outside the app in shell code
    (clock, permissions, settings, disk, network) is never rerun: its setup may not be put back (review A3).
    The list is read from run-device-qa.sh, so a new such part must be added to NO_RETRY by name."""

    def test_every_part_that_changes_the_phone_is_on_the_no_retry_list(self):
        text = open(os.path.join(QA, "run-device-qa.sh"), encoding="utf-8").read()
        no_retry = qa_label.script_no_retry(text)
        risky = qa_label.parts_that_change_the_phone(text)
        self.assertTrue(risky, "the scan found no part at all: the scan is broken")
        self.assertEqual(sorted(set(risky) - set(no_retry)), [],
                         "these u-parts change the phone in shell code; add them to NO_RETRY in run-device-qa.sh")

    def test_every_driver_death_word_is_in_the_runner_and_the_labeller(self):
        # machine-wait (F406 change 10), family fix: a driver word added to one side only turns this red
        text = open(os.path.join(QA, "run-device-qa.sh"), encoding="utf-8").read()
        i = text.index("\nmaestro() {")
        wrapper = text[i:text.index("\n}\n", i)]
        rule = dict(qa_label.CLOUD_RULES)["Maestro's phone driver died or did not start"]
        for word in ("DeviceServerDiedException", "MaestroDriverStartupException", "Device server died"):
            self.assertIn(word, wrapper, word)
            self.assertTrue(re.search(rule, word), word)

    def test_every_no_retry_part_names_itself(self):
        # machine-wait (F406 change 10): the uat chain calls these parts straight, not through upart, so each part
        # declares QA_ONE_TRY_PART on its own first `local` line; maestro() reads it
        text = open(os.path.join(QA, "run-device-qa.sh"), encoding="utf-8").read()
        no_retry = qa_label.script_no_retry(text)
        self.assertTrue(no_retry)
        for p in no_retry:
            i = text.index(f"\npart_{p}() {{\n")
            first_local = next(ln for ln in text[i + 1:].splitlines()[1:] if ln.strip().startswith("local "))
            self.assertIn(f"QA_ONE_TRY_PART={p}", first_local, p)


class MaestroWrapperRetries(unittest.TestCase):
    """machine-wait (F406 change 10): maestro() from run-device-qa.sh, run by bash with a fake maestro that fails."""
    DIED = ("Device server died during 'deviceInfo' on emulator-5554 (1104ms since last byte): "
            "StatusRuntimeException: UNAVAILABLE")  # run 50126116294, 17 Dec 2026

    def wrapper(self, said, one_try="", step=False, tod=True):
        """(calls of the fake maestro, everything the script printed)."""
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("no bash on this machine (CI has it)")
        t = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, t, True)
        text = open(os.path.join(QA, "run-device-qa.sh"), encoding="utf-8").read()
        i = text.index("\nmaestro() {")
        fn = text[i + 1:text.index("\n}\n", i) + 2]
        os.makedirs(os.path.join(t, "bin"))
        os.makedirs(os.path.join(t, "tod"))
        files = {"said.txt": said + "\n",
                 os.path.join("bin", "maestro"): '#!/bin/bash\necho call >> "$PWD/calls"\ncat "$PWD/said.txt"\nexit 1\n'}
        if step:
            files[os.path.join("tod", "commands-flow.json")] = '{"metadata": {"status" : "COMPLETED"}}\n'
        call = 'maestro test --test-output-dir "$PWD/tod" "$PWD/flow.yaml"' if tod else 'maestro test "$PWD/flow.yaml"'
        files["run.sh"] = "\n".join([
            'log() { echo "LOG: $*"; }', "exact_on() { :; }", "free_maestro() { echo FREED; }",
            "qa_why() { WHY_START=0; }", "RESETS=0", 'OUT="$PWD/out"', 'PATH="$PWD/bin:$PATH"', fn, call, ""])
        for name, body in files.items():
            with open(os.path.join(t, name), "w", encoding="utf-8", newline="\n") as f:
                f.write(body)
        os.chmod(os.path.join(t, "bin", "maestro"), 0o755)
        r = subprocess.run([bash, "run.sh"], cwd=t, capture_output=True, text=True, timeout=60,
                           env=dict(os.environ, QA_ONE_TRY_PART=one_try))
        calls = os.path.join(t, "calls")
        n = len(open(calls, encoding="utf-8").read().splitlines()) if os.path.exists(calls) else 0
        return n, r.stdout + r.stderr

    def test_device_server_died_is_retried(self):
        n, said = self.wrapper(self.DIED)
        self.assertEqual(n, 2, said)
        self.assertIn("FREED", said)
        self.assertIn("freeing it and running the part once more", said)

    def test_failed_to_bind_is_retried(self):
        n, said = self.wrapper("Failed to bind to address 127.0.0.1:7001")
        self.assertEqual(n, 2, said)
        self.assertIn("FREED", said)

    def test_one_try_part_after_a_step_is_not_retried(self):
        n, said = self.wrapper(self.DIED, one_try="u12", step=True)
        self.assertEqual(n, 1, said)
        self.assertIn("it is not run again", said)
        self.assertNotIn("FREED", said)

    def test_one_try_part_before_any_step_is_retried(self):
        n, said = self.wrapper(self.DIED, one_try="u12")
        self.assertEqual(n, 2, said)
        self.assertIn("this one-try part runs the flow once more because nothing on the phone changed", said)

    def test_one_try_part_with_no_record_is_not_retried(self):
        n, said = self.wrapper(self.DIED, one_try="u12", tod=False)
        self.assertEqual(n, 1, said)
        self.assertIn("with no step record to read", said)

    def test_a_real_failed_step_is_never_retried(self):
        n, said = self.wrapper('Assertion is false: "Done" is visible\nDeviceServerDiedException')
        self.assertEqual(n, 1, said)
        self.assertNotIn("FREED", said)


if __name__ == "__main__":
    unittest.main()
