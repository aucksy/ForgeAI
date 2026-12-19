"""The try-out report (R-1099 12a A1.7; task 1.12; F438 reds 2 to 7, TF-031, TF-088).

A round's commands*.json files and the softener's manifest give one verdict per flow and phone profile and one text
line per fault: what the step wanted, what the screen showed, and at most 2 pictures. A warning right after a warning
in the same section is a follow-on, not a new fault. The word "PASSED" never appears. Seconds, no network.
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
FIX = os.path.join(HERE, "tryout_fixtures")
sys.path.insert(0, HERE)

import tryout_report as R  # noqa: E402

LINES = os.path.join(ROOT, "openspec", "changes", "new-flow-preflight", "evidence", "maestro-error-lines.txt")
PROBE = "apps/mobile/qa/tryout-samples/probe-wrap.yaml"


def load(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return json.load(f)


def wrapper(label, status, depth=0, shot=None):
    md = {"status": status, "depth": depth}
    if shot:
        md["artifacts"] = [{"type": "SCREENSHOT", "path": shot}]
    return {"command": {"runFlowCommand": {"label": label, "optional": True, "commands": []}}, "metadata": md}


def step(kind, status, depth=1, message=None, tree=None, shot=None, optional=False):
    md = {"status": status, "depth": depth}
    if message is not None:
        md["error"] = {"message": message}
    arts = []
    if tree:
        arts.append({"type": "SCREEN_HIERARCHY", "path": tree})
    if shot:
        arts.append({"type": "SCREENSHOT", "path": shot})
    if arts:
        md["artifacts"] = arts
    return {"command": {kind: {"optional": optional}}, "metadata": md}


def manifest(flow, steps, tried=None):
    return {"tried": [flow] if tried is None else tried,
            "flows": {flow: {"steps": steps, "sections": []}}}


def mstep(label, line, section=1, name="start", when=None):
    return {"label": label, "line": line, "end_line": line, "section": section, "section_name": name,
            "text": label, "changed": True, "when": when}


class Round:
    """A temp round folder: qa-out-1-tryout-owner/<flow stem>/commands-(<stem>).json per call."""

    def __init__(self):
        self.d = tempfile.mkdtemp()

    def add(self, stem, cmds, profile="owner", files=None):
        sub = os.path.join(self.d, f"qa-out-1-tryout-{profile}", stem)
        os.makedirs(sub, exist_ok=True)
        with open(os.path.join(sub, f"commands-({stem}).json"), "w", encoding="utf-8") as f:
            json.dump(cmds, f)
        for rel, data in (files or {}).items():
            p = os.path.join(sub, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w", encoding="utf-8") as f:
                json.dump(data, f)
        return sub

    def close(self):
        shutil.rmtree(self.d, ignore_errors=True)


class Want(unittest.TestCase):
    def test_every_real_maestro_line_matches_a_pattern(self):
        with open(LINES, encoding="utf-8") as f:
            lines = [ln.rstrip("\n") for ln in f if ln.strip() and not ln.startswith("#")]
        self.assertGreaterEqual(len(lines), 25)
        for ln in lines:
            self.assertNotEqual(R.parse_want(ln)[0], "raw", ln)

    def test_hand_lines(self):
        self.assertEqual(R.parse_want("Element not found: Text matching regex: Done")[:2],
                         ("old-find", "Text matching regex: Done"))
        k, w, neg = R.parse_want('Assertion is false: "Done" is visible\nDeviceServerDiedException')
        self.assertEqual((k, w, neg), ("look", "Done", False))
        self.assertEqual(R.parse_want('Assertion is false: "Up next" is not visible'), ("look", "Up next", True))
        self.assertEqual(R.parse_want("No visible element found: id: body-part-chest")[:2],
                         ("find-id", "body-part-chest"))
        self.assertEqual(R.parse_want("")[0], "raw")
        self.assertEqual(R.parse_want("Something new went wrong")[0], "raw")

    def test_raw_words(self):
        self.assertEqual(R.want_text(""), "(Maestro gave no message)")
        self.assertIn("Something new went wrong", R.want_text("Something new went wrong"))
        self.assertEqual(R.want_text('Assertion is false: "Up next: .*" is visible'), 'wanted "Up next: .*" visible')


class Probe(unittest.TestCase):
    def setUp(self):
        self.r = Round()
        self.r.add("probe-wrap", load("probe-commands.json"))
        self.out = R.report(self.r.d, load("probe-manifest.json"))
        self.text = "\n".join(self.out["lines"])

    def tearDown(self):
        self.r.close()

    def test_two_faults_first_at_t2(self):
        v = self.out["verdicts"][(PROBE, "owner")]
        self.assertTrue(v.startswith("2 faults found, first at step T2 (one), line 5"), v)

    def test_follow_ons_and_skipped_are_listed_not_counted(self):
        self.assertEqual(self.text.count("then failed after it"), 2)
        self.assertIn("T3 probe words the app never shows", self.text)
        self.assertIn("T4 probe words the app never shows", self.text)
        self.assertRegex(self.text, r"T5 probe words the app never shows.*skipped")
        self.assertIn("T6 tap a missing id, line 10: wanted Id matching regex: tryout-probe-no-such-id", self.text)

    def test_never_passed(self):
        self.assertNotIn("PASSED", self.text)
        self.assertNotIn("PASSED", json.dumps(self.out["records"]))


class Verdicts(unittest.TestCase):
    def setUp(self):
        self.r = Round()

    def tearDown(self):
        self.r.close()

    def test_designed_optional_step_is_not_a_fault(self):
        flow = "apps/mobile/qa/uat-x.yaml"
        self.r.add("uat-x", [wrapper("T1 launchApp", "COMPLETED"), step("launchAppCommand", "COMPLETED"),
                             step("tapOnElement", "WARNED", depth=0, message="No visible element found: \"Skip\"",
                                  optional=True)])
        out = R.report(self.r.d, manifest(flow, [mstep("T1 launchApp", 3)]))
        self.assertEqual(out["verdicts"][(flow, "owner")], "clean")

    def test_no_commands_is_a_machine_fault(self):
        flow = "apps/mobile/qa/uat-x.yaml"
        os.makedirs(os.path.join(self.r.d, "qa-out-1-tryout-owner"))
        out = R.report(self.r.d, manifest(flow, [mstep("T1 launchApp", 3)]))
        self.assertEqual(out["verdicts"][(flow, "owner")], "not tried (machine)")

    def test_no_t_label_is_not_tried(self):
        flow = "apps/mobile/qa/uat-x.yaml"
        self.r.add("uat-x", [step("launchAppCommand", "COMPLETED", depth=0)])
        out = R.report(self.r.d, manifest(flow, [mstep("T1 launchApp", 3)]))
        self.assertEqual(out["verdicts"][(flow, "owner")], "not tried (report found no softened steps)")

    def test_untried_flow_is_not_judged(self):
        flow, other = "apps/mobile/qa/uat-x.yaml", "apps/mobile/qa/gate-demo.yaml"
        self.r.add("uat-x", [wrapper("T1 launchApp", "COMPLETED"), step("launchAppCommand", "COMPLETED")])
        self.r.add("gate-demo", [step("tapOnElement", "FAILED", depth=0, message="No visible element found: \"Go\"")])
        out = R.report(self.r.d, manifest(flow, [mstep("T1 launchApp", 3)]))
        self.assertEqual(out["verdicts"][(flow, "owner")], "clean")
        self.assertEqual(out["verdicts"][(other, "owner")], "not judged (not this branch's flow)")

    def test_a_depth0_failure_stops_the_flow(self):
        flow = "apps/mobile/qa/uat-x.yaml"
        steps = [mstep("T1 launchApp", 3, 1, "one"), mstep("T2 tap Go", 5, 2, "two")]
        self.r.add("uat-x", [wrapper("T1 launchApp", "COMPLETED"), step("launchAppCommand", "COMPLETED"),
                             step("evalScriptCommand", "FAILED", depth=0, message="ReferenceError: x")])
        out = R.report(self.r.d, manifest(flow, steps))
        text = "\n".join(out["lines"])
        self.assertTrue(out["verdicts"][(flow, "owner")].startswith("1 fault found"))
        self.assertIn("the flow stopped", text)
        self.assertIn("sections not tried: two", text)

    def test_fault_line_format_and_variants(self):
        flow = "apps/mobile/qa/uat-x.yaml"
        tree = {"attributes": {"text": "", "bounds": "[0,0][1080,2400]"}, "children": [
            {"attributes": {"text": "Workout", "bounds": "[0,80][1080,160]"}},
            {"attributes": {"text": "Done: New routine", "bounds": "[0,600][1080,700]"}},
            {"attributes": {"accessibilityText": "", "hintText": "", "bounds": "[0,900][1080,950]"}}]}
        cmds = [wrapper("T40 open it", "COMPLETED", shot="screenshots/step-1.png"), step("tapOnElement", "COMPLETED"),
                wrapper("T41 (j) a routine, started twice", "WARNED"),
                step("assertConditionCommand", "FAILED", message='Assertion is false: "Up next: .*" is visible',
                     tree="screen-hierarchy/step-3.json", shot="screenshots/step-3.png")]
        self.r.add("uat-x", cmds, files={"screen-hierarchy/step-3.json": tree})
        steps = [mstep("T40 open it", 590, 1, "(j)"), mstep("T41 (j) a routine, started twice", 598, 1, "(j)")]
        out = R.report(self.r.d, manifest(flow, steps))
        self.assertIn('T41 (j) a routine, started twice, line 598: wanted "Up next: .*" visible; the screen showed '
                      '"Done: New routine" (title "Workout"); pictures: T41.png, before-T41.png', out["lines"])
        out = R.report(self.r.d, manifest(flow, steps), variants={flow: {"598": ["Up next", "Done"]}})
        self.assertIn("Up next is one of 2 variants", "\n".join(out["lines"]))

    def test_records_per_flow_and_profile(self):
        flow = "apps/mobile/qa/uat-x.yaml"
        for prof in ("owner", "default"):
            self.r.add("uat-x", [wrapper("T1 launchApp", "COMPLETED"), step("launchAppCommand", "COMPLETED")],
                       profile=prof)
        out = R.report(self.r.d, manifest(flow, [mstep("T1 launchApp", 3)]))
        recs = sorted((r["test"], r["profile"], r["verdict"]) for r in out["records"])
        self.assertEqual(recs, [(flow, "default", "clean"), (flow, "owner", "clean")])

    def test_main_writes_the_summary(self):
        self.r.add("probe-wrap", load("probe-commands.json"))
        with open(os.path.join(self.r.d, "tryout-manifest.json"), "w", encoding="utf-8") as f:
            json.dump(load("probe-manifest.json"), f)
        summ = os.path.join(self.r.d, "summary.md")
        import io
        from contextlib import redirect_stdout
        with redirect_stdout(io.StringIO()):
            rc = R.main(["tryout_report.py", self.r.d, "--summary", summ])
        self.assertEqual(rc, 0)
        with open(summ, encoding="utf-8") as f:
            s = f.read()
        self.assertIn("2 faults found, first at step T2 (one)", s)
        self.assertNotIn("PASSED", s)


class LongWait(unittest.TestCase):
    """Task 1.15 (a): a wait over 45 minutes for a machine warns and gets a summary line."""

    def job(self, name, wait_min):
        return {"name": name, "created_at": "2026-12-19T10:00:00Z",
                "started_at": "2026-12-19T10:%02d:00Z" % wait_min if wait_min < 60 else "2026-12-19T11:00:00Z"}

    def test_46_minutes_warns_44_does_not(self):
        warn, lines = R.wait_lines([self.job("ios / build", 46), self.job("android-owner / device-qa (u1)", 44)])
        self.assertEqual(warn, ["::warning::waiting over 45 minutes for a machine: ios / build"])
        self.assertEqual(lines, ["waiting over 45 minutes for a machine: ios / build"])
        self.assertEqual(R.wait_lines([self.job("a", 44), self.job("b", 45)]), ([], []))
        self.assertEqual(R.wait_lines([{"name": "queued", "created_at": "2026-12-19T10:00:00Z", "started_at": None}]),
                         ([], []))

    def test_main_reads_the_jobs_file(self):
        tmp = tempfile.mkdtemp()
        try:
            jobs = os.path.join(tmp, "jobs.json")
            with open(jobs, "w", encoding="utf-8") as f:
                json.dump({"jobs": [self.job("ios / build", 46)]}, f)
            summary = os.path.join(tmp, "s.md")
            import contextlib
            import io
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                R.main(["x", tmp, "--jobs", jobs, "--summary", summary])
            self.assertIn("::warning::waiting over 45 minutes for a machine: ios / build", out.getvalue())
            with open(summary, encoding="utf-8") as f:
                self.assertIn("waiting over 45 minutes for a machine: ios / build", f.read())
        finally:
            shutil.rmtree(tmp)


class LaneCheck(unittest.TestCase):
    """Task 1.16 (b): with lane_changed, the round fails when a sample's verdict differs from the expected one."""

    def recs(self, bad_verdict="2 faults found, first at step T2 (one)", bad_faults=2):
        out = []
        for base, profiles in (("apps/mobile/qa/tryout-samples/", ("owner", "default")),
                               (".maestro/ios/tryout-samples/", ("big", "small"))):
            for pr in profiles:
                out.append({"test": base + "good.yaml", "profile": pr, "verdict": "clean", "faults": 0})
                out.append({"test": base + "bad.yaml", "profile": pr, "verdict": bad_verdict, "faults": bad_faults})
        return out

    def test_expected_verdicts_pass(self):
        self.assertEqual(R.lane_check(self.recs()), [])

    def test_a_bad_sample_read_clean_fails_naming_it(self):
        errs = R.lane_check(self.recs(bad_verdict="clean", bad_faults=0))
        self.assertEqual(len(errs), 4)
        self.assertTrue(all("bad.yaml" in e for e in errs))

    def test_a_missing_sample_fails(self):
        errs = R.lane_check([r for r in self.recs() if r["profile"] != "small"])
        self.assertEqual(sorted(errs), sorted(
            ["lane check: .maestro/ios/tryout-samples/good.yaml (small): no verdict, expected clean",
             "lane check: .maestro/ios/tryout-samples/bad.yaml (small): no verdict, expected 2 faults found"]))

    def test_manifests_of_every_call_are_merged(self):
        tmp = tempfile.mkdtemp()
        try:
            for d, tried in (("qa-out-1-tryout-owner", ["apps/mobile/qa/a.yaml"]),
                             ("iphone-screens-x", [".maestro/ios/b.yaml"])):
                os.makedirs(os.path.join(tmp, d))
                with open(os.path.join(tmp, d, "tryout-manifest.json"), "w", encoding="utf-8") as f:
                    json.dump({"tried": tried, "flows": {tried[0]: {"steps": [], "sections": []}}}, f)
            m = R.merged_manifest(tmp)
            self.assertEqual(sorted(m["tried"]), [".maestro/ios/b.yaml", "apps/mobile/qa/a.yaml"])
            self.assertEqual(sorted(m["flows"]), [".maestro/ios/b.yaml", "apps/mobile/qa/a.yaml"])
        finally:
            shutil.rmtree(tmp)


class Stage2(unittest.TestCase):
    """Task 1.18 (b): stage 1's one-line verdict, and the strict reading of an unsoftened flow in a whole run."""

    def setUp(self):
        self.r = Round()

    def tearDown(self):
        self.r.close()

    def verdict_only(self):
        import io
        from contextlib import redirect_stdout
        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = R.main(["tryout_report.py", "--verdict-only", self.r.d])
        return rc, buf.getvalue()

    def two_flows(self, bad=False):
        flows = ["apps/mobile/qa/uat-a.yaml", "apps/mobile/qa/uat-b.yaml"]
        with open(os.path.join(self.r.d, "tryout-manifest.json"), "w", encoding="utf-8") as f:
            # Each flow's own step words (the report finds a flow by its labels first).
            json.dump({"tried": flows, "flows": {fl: {"steps": [mstep(f"T1 launchApp {fl[-6]}", 3, 1, "one"),
                                                                mstep(f"T2 tap Go {fl[-6]}", 5, 2, "two")]}
                                                 for fl in flows}}, f)
        x = "a"
        self.r.add("uat-a", [wrapper(f"T1 launchApp {x}", "COMPLETED"), step("launchAppCommand", "COMPLETED"),
                             wrapper(f"T2 tap Go {x}", "COMPLETED"), step("tapOnElement", "COMPLETED")])
        x = "b"
        if bad:
            self.r.add("uat-b", [wrapper(f"T1 launchApp {x}", "WARNED"),
                                 step("assertConditionCommand", "FAILED", message='Assertion is false: "A" is visible'),
                                 wrapper(f"T2 tap Go {x}", "WARNED"),
                                 step("tapOnElement", "FAILED", message='Element not found: Text matching regex: B')])
        else:
            self.r.add("uat-b", [wrapper(f"T1 launchApp {x}", "COMPLETED"), step("launchAppCommand", "COMPLETED"),
                                 wrapper(f"T2 tap Go {x}", "COMPLETED"), step("tapOnElement", "COMPLETED")])

    def test_verdict_only_clean(self):
        self.two_flows()
        self.assertEqual(self.verdict_only(), (0, "clean=true\n"))

    def test_verdict_only_two_faults(self):
        self.two_flows(bad=True)
        self.assertEqual(self.verdict_only(), (0, "clean=false\n"))

    def test_verdict_only_machine_is_false(self):
        self.two_flows()
        shutil.rmtree(os.path.join(self.r.d, "qa-out-1-tryout-owner", "uat-b"))
        self.assertEqual(self.verdict_only(), (0, "clean=false\n"))

    def test_verdict_only_leaves_the_samples_to_the_lane_check(self):
        # A branch made from a lane change carries the samples into every round (lane_changed); bad.yaml's planted
        # faults are judged by --lane, never by stage 1, else a tool edit could never reach stage 2.
        self.two_flows()
        good, bad = "apps/mobile/qa/tryout-samples/good.yaml", "apps/mobile/qa/tryout-samples/bad.yaml"
        with open(os.path.join(self.r.d, "qa-out-1-tryout-owner", "tryout-manifest.json"), "w",
                  encoding="utf-8") as f:
            json.dump({"tried": [good, bad], "flows": {bad: {"steps": [mstep("T1 bad one", 3, 1, "one")]},
                                                       good: {"steps": [mstep("T1 good one", 3, 1, "start")]}}}, f)
        self.r.add("good", [wrapper("T1 good one", "COMPLETED"), step("launchAppCommand", "COMPLETED")])
        self.r.add("bad", [wrapper("T1 bad one", "WARNED"),
                           step("assertConditionCommand", "FAILED", message='Assertion is false: "X" is visible')])
        self.assertEqual(self.verdict_only(), (0, "clean=true\n"))

    def test_verdict_only_samples_alone_is_true_no_manifest_is_false(self):
        self.assertEqual(self.verdict_only(), (0, "clean=false\n"))
        bad = "apps/mobile/qa/tryout-samples/bad.yaml"
        sub = os.path.join(self.r.d, "qa-out-1-tryout-owner")
        os.makedirs(sub)
        with open(os.path.join(sub, "tryout-manifest.json"), "w", encoding="utf-8") as f:
            json.dump({"tried": [bad], "flows": {bad: {"steps": [mstep("T1 bad one", 3, 1, "one")]}}}, f)
        self.r.add("bad", [wrapper("T1 bad one", "WARNED"),
                           step("assertConditionCommand", "FAILED", message='Assertion is false: "X" is visible')])
        self.assertEqual(self.verdict_only(), (0, "clean=true\n"))

    def whole(self, cmds):
        sub = os.path.join(self.r.d, "qa-out-1-tryout-owner-whole", "uat-y")
        os.makedirs(sub)
        with open(os.path.join(sub, "commands-(uat-y).json"), "w", encoding="utf-8") as f:
            json.dump(cmds, f)
        p = os.path.join(self.r.d, "apps", "mobile", "qa", "uat-y.yaml")
        os.makedirs(os.path.dirname(p))
        with open(p, "w", encoding="utf-8") as f:
            f.write('appId: com.mettleup.app\n---\n- launchApp\n- assertVisible: "Up next"\n')
        return R.report(self.r.d, {"tried": [], "flows": {}}, whole=True, root=self.r.d)

    def test_whole_unlabelled_clean(self):
        out = self.whole([step("launchAppCommand", "COMPLETED", depth=0),
                          step("assertConditionCommand", "COMPLETED", depth=0)])
        self.assertEqual(out["verdicts"][("apps/mobile/qa/uat-y.yaml", "owner")], "clean")

    def test_whole_unlabelled_strict_fault(self):
        out = self.whole([step("launchAppCommand", "COMPLETED", depth=0),
                          step("assertConditionCommand", "FAILED", depth=0,
                               message='Assertion is false: "Up next" is visible')])
        self.assertEqual(out["verdicts"][("apps/mobile/qa/uat-y.yaml", "owner")],
                         '1 fault found, first at step assertVisible: "Up next" (strict), line 4')
        rec = [r for r in out["records"] if r["test"] == "apps/mobile/qa/uat-y.yaml"][0]
        self.assertEqual((rec["faults"], rec["profile"]), (1, "owner"))

    def test_without_whole_an_unlabelled_flow_is_not_judged(self):
        out = self.whole([step("assertConditionCommand", "FAILED", depth=0,
                               message='Assertion is false: "Up next" is visible')])
        out = R.report(self.r.d, {"tried": [], "flows": {}})
        self.assertEqual(out["verdicts"][("apps/mobile/qa/uat-y.yaml", "owner")],
                         "not judged (not this branch's flow)")


class OwnPhone(unittest.TestCase):
    """Round 50423205277: the Android and iPhone copies of a sample share step labels, and a tie went to the first
    tried flow, so the Android results were credited to the iPhone flows. A result matches only flows of its own
    phone (owner, default: Android; big, small: iPhone), and a tie is broken by the result file's name."""

    def setUp(self):
        self.r = Round()

    def tearDown(self):
        self.r.close()

    def add_ios(self, stem, cmds, size):
        sub = os.path.join(self.r.d, "iphone-screens", f"maestro-tryout-{stem}-{size}")
        os.makedirs(sub, exist_ok=True)
        with open(os.path.join(sub, f"commands-({stem}).json"), "w", encoding="utf-8") as f:
            json.dump(cmds, f)

    def test_android_and_iphone_copies_with_the_same_labels(self):
        andr, ios = "apps/mobile/qa/tryout-samples/bad.yaml", ".maestro/ios/tryout-samples/bad.yaml"
        steps = [mstep("T1 launchApp", 3, 1, "one"), mstep("T2 assertVisible", 4, 1, "one")]
        ok = [wrapper("T1 launchApp", "COMPLETED"), step("launchAppCommand", "COMPLETED"),
              wrapper("T2 assertVisible", "COMPLETED"), step("assertConditionCommand", "COMPLETED")]
        bad = [wrapper("T1 launchApp", "COMPLETED"), step("launchAppCommand", "COMPLETED"),
               wrapper("T2 assertVisible", "WARNED"),
               step("assertConditionCommand", "FAILED", message='Assertion is false: "Go" is visible')]
        for tried in ([ios, andr], [andr, ios]):
            r = Round()
            self.r, old = r, self.r
            try:
                self.r.add("bad", ok, profile="owner")
                self.r.add("bad", ok, profile="default")
                self.add_ios("bad", bad, "big")
                self.add_ios("bad", bad, "small")
                m = {"tried": tried, "flows": {andr: {"steps": steps, "sections": []},
                                               ios: {"steps": steps, "sections": []}}}
                v = R.report(self.r.d, m)["verdicts"]
                self.assertEqual(v.get((andr, "owner")), "clean", tried)
                self.assertEqual(v.get((andr, "default")), "clean", tried)
                self.assertTrue(v.get((ios, "big"), "").startswith("1 fault found"), (tried, v))
                self.assertTrue(v.get((ios, "small"), "").startswith("1 fault found"), (tried, v))
                self.assertNotIn((ios, "owner"), v)
                self.assertNotIn((andr, "big"), v)
            finally:
                self.r = old
                r.close()

    def test_a_tie_on_one_phone_goes_by_the_file_name(self):
        a, b = "apps/mobile/qa/uat-a.yaml", "apps/mobile/qa/uat-b.yaml"
        steps = [mstep("T1 launchApp", 3)]
        self.r.add("uat-b", [wrapper("T1 launchApp", "COMPLETED"), step("launchAppCommand", "COMPLETED")])
        m = {"tried": [a, b], "flows": {a: {"steps": steps, "sections": []}, b: {"steps": steps, "sections": []}}}
        v = R.report(self.r.d, m)["verdicts"]
        self.assertEqual(v.get((b, "owner")), "clean")
        self.assertEqual(v.get((a, "owner")), "not tried (machine)")


class WholeRealLayout(unittest.TestCase):
    """Round 50424036934: a whole run writes <part>/<time>/<flow>/commands.json (no flow name in the file name), so
    every file became its own "flow" named by its path, with "line ?"; and the runner's information-only check
    folders (info-*, "never fails the run") were counted as faults."""

    def setUp(self):
        self.r = Round()
        p = os.path.join(self.r.d, "apps", "mobile", "qa", "uat-y.yaml")
        os.makedirs(os.path.dirname(p))
        with open(p, "w", encoding="utf-8") as f:
            f.write('appId: com.mettleup.app\n---\n- launchApp\n- assertVisible: "Up next"\n')

    def tearDown(self):
        self.r.close()

    def put(self, part, flow, cmds):
        sub = os.path.join(self.r.d, "qa-out-7-uat-d-tryout-owner-whole", part, "2026-12-19_031404", flow)
        os.makedirs(sub)
        with open(os.path.join(sub, "commands.json"), "w", encoding="utf-8") as f:
            json.dump(cmds, f)

    def test_the_flow_is_named_by_its_folder(self):
        bad = [step("launchAppCommand", "COMPLETED", depth=0),
               step("assertConditionCommand", "FAILED", depth=0, message='Assertion is false: "Up next" is visible')]
        self.put("part-uaty", "uat-y", bad)
        out = R.report(self.r.d, {"tried": [], "flows": {}}, whole=True, root=self.r.d)
        self.assertEqual(out["verdicts"].get(("apps/mobile/qa/uat-y.yaml", "owner")),
                         '1 fault found, first at step assertVisible: "Up next" (strict), line 4', out["verdicts"])

    def test_an_information_only_check_is_not_judged(self):
        self.put("info-w3l1f", "real-workout-w3-line",
                 [step("assertConditionCommand", "FAILED", depth=0, message='Assertion is false: "x" is visible')])
        self.put("part-uaty", "uat-y", [step("launchAppCommand", "COMPLETED", depth=0)])
        out = R.report(self.r.d, {"tried": [], "flows": {}}, whole=True, root=self.r.d)
        self.assertEqual(out["verdicts"].get(("apps/mobile/qa/uat-y.yaml", "owner")), "clean")
        self.assertNotIn("apps/mobile/qa/real-workout-w3-line.yaml", [r["test"] for r in out["records"]])
        self.assertTrue(all(r["verdict"] == "clean" for r in out["records"]), out["records"])


if __name__ == "__main__":
    unittest.main()
