#!/usr/bin/env python3
"""Self-tests for the fix-me list (fix_me.py) and the release scope (release_scope.py), R-1050 (owner 13 Dec 2026).

Run: python3 -m unittest discover -s scripts/ci -p 'test_fix_me.py'   (ci.yml runs it). No network.
"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fix_me as fm  # noqa: E402
import release_scope as rs  # noqa: E402

CFG = rs.load_areas()
LOOK = "uat-rel-look.yaml"        # screens area: not protected
PAY = "uat-rel-f79-pay.yaml"      # money: protected
VERIFY = "uat-rel-r448-3-verify.yaml"  # TF-091/092: always protected


def setUpModule():
    # landing-train C.6: label_job (through fix_me.py) never reaches git for main's fault log in a test
    import qa_label
    qa_label._FAULT_ROWS = []


class FixMeList(unittest.TestCase):
    def test_red_then_green_unprotected_flow_joins_the_list_once(self):
        d = fm.blank()
        self.assertEqual(fm.add_flaky(d, LOOK, "ulook", 11, "2026-12-13", "abc", CFG), "added")
        self.assertEqual(fm.add_flaky(d, LOOK, "ulook", 12, "2026-12-14", "abd", CFG), "updated")
        self.assertEqual(len(d["entries"]), 1)
        e = d["entries"][0]
        self.assertEqual((e["runs"], e["area"], e["first_seen"]), ([11, 12], "screens", "2026-12-13"))

    def test_protected_flows_never_join_the_list(self):
        # Owner answer 3 / plan review A6: money, login, member data, workout logging ... and TF-091/092/059/084.
        d = fm.blank()
        for f in (PAY, VERIFY, "phase1-a.yaml", "ios-rest-alert.yaml", "zz-no-area.yaml"):
            self.assertEqual(fm.add_flaky(d, f, None, 1, "2026-12-13", "s", CFG), "protected", f)
        self.assertEqual(d["entries"], [])
        self.assertEqual(len(d["protected_reds"]), 5)
        # A flaky row with no readable flow is protected (unknown = the safe side).
        self.assertEqual(fm.add_flaky(d, None, "u9", 2, "2026-12-13", "s", CFG), "protected")

    def test_protected_red_then_green_twice_in_7_days_blocks(self):
        d = fm.blank()
        fm.add_flaky(d, PAY, None, 1, "2026-12-10", "s", CFG)
        self.assertEqual(fm.blockers(d, "2026-12-13"), [])
        fm.add_flaky(d, PAY, None, 1, "2026-12-10", "s", CFG)  # the same run again: not counted twice
        self.assertEqual(fm.blockers(d, "2026-12-13"), [])
        fm.add_flaky(d, PAY, None, 2, "2026-12-12", "s", CFG)
        self.assertTrue(any(PAY in b for b in fm.blockers(d, "2026-12-13")))
        # Negative: older than 7 days no longer counts.
        self.assertEqual(fm.blockers(d, "2026-12-25"), [])

    def test_a_protected_red_that_stayed_red_is_kept_but_does_not_block_alone(self):
        d = fm.blank()
        self.assertTrue(fm.add_protected_red(d, PAY, None, 5, "2026-12-13", "s", CFG))
        self.assertFalse(fm.add_protected_red(d, PAY, None, 5, "2026-12-13", "s", CFG))
        self.assertFalse(fm.add_protected_red(d, LOOK, None, 5, "2026-12-13", "s", CFG))
        self.assertEqual(fm.blockers(d, "2026-12-13"), [])

    def test_entry_older_than_7_days_blocks(self):
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-01", "s", CFG)
        self.assertEqual(fm.blockers(d, "2026-12-08"), [])
        self.assertTrue(any("flaky for 8 days" in b for b in fm.blockers(d, "2026-12-09")))

    def test_five_green_nights_remove_it_and_two_red_nights_block(self):
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-13", "s", CFG)
        fm.night(d, 100, "2026-12-13", {LOOK}, "owner", {"ulook"})
        fm.night(d, 100, "2026-12-13", {LOOK}, "owner", {"ulook"})  # the same night twice counts once
        self.assertEqual(fm.blockers(d, "2026-12-13"), [])
        fm.night(d, 101, "2026-12-14", {LOOK}, "owner", {"ulook"})
        self.assertTrue(any("2 nights in a row" in b for b in fm.blockers(d, "2026-12-14")))
        for i in range(4):
            self.assertEqual(fm.night(d, 200 + i, "2026-12-15", set(), "owner", {"ulook"}), [])
        self.assertEqual(fm.listed(d)[LOOK]["green_nights"], 4)
        self.assertEqual(fm.night(d, 300, "2026-12-16", set(), "owner", {"ulook"}), [LOOK])
        self.assertEqual(d["entries"], [])

    def test_a_red_night_resets_the_green_count(self):
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-13", "s", CFG)
        for i in range(4):
            fm.night(d, i, "2026-12-14", set(), "default", {"ulook"})
        fm.night(d, 9, "2026-12-15", {LOOK}, "default", {"ulook"})
        self.assertEqual(fm.listed(d)[LOOK]["green_nights"], 0)

    def test_red_nights_count_per_lane(self):
        # G5 review: one red default night and one red owner night are not "two nights in a row" of one lane.
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-13", "s", CFG)
        fm.night(d, 1, "2026-12-13", {LOOK}, "default", {"ulook"})
        fm.night(d, 2, "2026-12-13", {LOOK}, "owner", {"ulook"})
        self.assertEqual(fm.blockers(d, "2026-12-13"), [])
        fm.night(d, 3, "2026-12-14", {LOOK}, "owner", {"ulook"})
        self.assertTrue(any("2 nights in a row" in b for b in fm.blockers(d, "2026-12-14")))

    def test_a_skipped_part_is_not_a_green_night(self):
        # G5 review: fail fast stopped the shard before the flow's part: no green night, red count kept.
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-13", "s", CFG)
        fm.night(d, 1, "2026-12-13", {LOOK}, "owner", {"ulook"})
        fm.night(d, 2, "2026-12-14", set(), "owner", {"a", "b"})  # ulook never started
        fm.night(d, 3, "2026-12-15", set(), "owner", None)  # logs unreadable
        e = fm.listed(d)[LOOK]
        self.assertEqual((e["green_nights"], e["red_nights"]), (0, 1))
        fm.night(d, 4, "2026-12-16", {LOOK}, "owner", {"ulook"})
        self.assertTrue(any("2 nights in a row" in b for b in fm.blockers(d, "2026-12-16")))
        # Positive: the part ran green (found through the part map too) = a green night.
        fm.night(d, 5, "2026-12-17", set(), "owner", {"u5"}, {LOOK: {"u5"}})
        self.assertEqual(fm.listed(d)[LOOK]["green_nights"], 1)

    def test_parts_started_reads_the_runner_lines(self):
        log = "t [qa] part A start\nt [qa] gate part G1 begins\nt [qa] PART U9 FAILED (x.yaml)\n"
        self.assertEqual(fm.parts_started(log), {"a", "g1"})

    def test_flaky_events_from_the_runner_and_from_a_rerun_skip_machine_faults(self):
        labels = {"flaky": [{"part": "ulook", "first": "uat-rel-look.yaml: Element not found"}]}
        prev = [{"label": "CLOUD MACHINE", "flow": "x.yaml", "why": "emulator died"},
                {"label": "", "flow": "brand-theme.yaml", "why": "[qa] PART BR FAILED (brand-theme.yaml)"}]
        got = fm.flaky_events(labels, prev)
        self.assertEqual([g[0] for g in got], [LOOK, "brand-theme.yaml"])

    def test_report_prints_the_list_not_hides_it(self):
        d = fm.blank()
        self.assertEqual(fm.report_lines(d, "2026-12-13"), ["Fix-me list: empty."])
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-13", "s", CFG)
        self.assertIn(LOOK, "\n".join(fm.report_lines(d, "2026-12-13")))

    def test_load_and_save_round_trip(self):
        with tempfile.TemporaryDirectory() as t:
            p = os.path.join(t, "fix-me.json")
            self.assertEqual(fm.load(p)["entries"], [])
            d = fm.blank()
            fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-13", "s", CFG)
            fm.save(d, p)
            self.assertEqual(fm.load(p)["entries"][0]["flow"], LOOK)

    def test_the_committed_list_is_valid(self):
        d = fm.load()
        self.assertIsInstance(d["entries"], list)
        self.assertEqual(fm.list_problems(d, CFG), [])

    def test_a_panel_entry_is_valid_but_a_protected_phone_entry_is_not(self):
        """R-1075 (TF-140): a panel test name matches no area of the phone map, which reads as protected; design D3
        keeps panel entries out of that check. The phone rule (design D2) still catches a protected flow."""
        panel = {"kind": "panel", "flow": "bell-a-life-uat.spec.mjs > L3 offline for 3 minutes", "area": None}
        self.assertTrue(rs.is_protected_flow(panel["flow"], CFG))  # why the old check went red
        self.assertEqual(fm.list_problems({"entries": [panel], "protected_reds": []}, CFG), [])
        protected = "uat-rel-r957.yaml"  # a protected android flow (it sits in the committed protected_reds)
        self.assertTrue(rs.is_protected_flow(protected, CFG))
        for kind in ("android", "iphone"):
            bad = {"entries": [{"kind": kind, "flow": protected}], "protected_reds": []}
            self.assertEqual(len(fm.list_problems(bad, CFG)), 1, kind)
        self.assertEqual(len(fm.list_problems({"entries": [{"flow": protected}], "protected_reds": []}, CFG)), 1)
        self.assertEqual(len(fm.list_problems({"entries": [{"kind": "panel", "flow": "no-title.spec.mjs"}],
                                               "protected_reds": []}, CFG)), 1)
        self.assertEqual(len(fm.list_problems({"entries": [], "protected_reds": [{"kind": "panel", "flow": "x > y"}]},
                                              CFG)), 1)


REAL_LABELS = {  # run 49652586959 (15 Dec 2026, default phone, green): its qa-labels as the report job saved them
    "rows": [
        {"flow": "real-workout-w3-line", "wanted": "${LINE}", "start_state": False, "where": "info-w3l1f",
         "label": "UNKNOWN", "why": "wanted text '${LINE}': not on the saved screen (no after-failure look); the "
                                    "screen shows nothing readable", "shard": "4-workout"},
        {"label": "UNKNOWN", "flow": "check", "why": "PART U1023 FAILED (flows uatr1023a-c3)", "shard": "7-uat-d"}],
    "flaky": [{"part": "u1023", "first": "uat-rel-r1023-c-offline: UNKNOWN: wanted id 'join-quiet': not on the saved "
                                         "screen, nor after scrolling; the screen shows 'No internet. Try again when "
                                         "you're on...', 'Try again', 'Not your gym? Other ways to start'",
               "shard": "7-uat-d"}],
    "resets": 1}
NAMED = {"label": "UNKNOWN", "flow": "uat-a2", "where": "part-ua2", "why": "wanted id 'x': not on the saved screen"}


class RealLabels(unittest.TestCase):
    """R-1070 (F406 part 5): the fix-me list reads flows the way the runner and qa_label really write them."""

    def setUp(self):
        # critic find 12: the flow files these tests name sit in a folder of their own, not the live flow folder
        d = tempfile.mkdtemp()
        for n in ("uat-rel-r1023-c-offline", "real-workout-w3-line", "uat-a2"):
            open(os.path.join(d, n + ".yaml"), "w").close()
        saved = getattr(fm, "QA_DIR", None)
        self.addCleanup(lambda: setattr(fm, "QA_DIR", saved))
        fm.QA_DIR = d

    def test_flow_named_reads_the_runner_and_label_forms(self):
        self.assertEqual(fm.flow_named(REAL_LABELS["flaky"][0]["first"]), "uat-rel-r1023-c-offline.yaml")
        self.assertIsNone(fm.flow_of(REAL_LABELS["flaky"][0]["first"]), "the old reader found no flow here")
        self.assertEqual(fm.flow_named("PART UA2 FAILED (uat-a2.yaml: part-ua2.log)"), "uat-a2.yaml")
        self.assertEqual(fm.row_flow(NAMED), "uat-a2.yaml")
        self.assertIsNone(fm.row_flow(REAL_LABELS["rows"][1]), "'check' is not a flow file")
        self.assertIsNone(fm.flow_named("no-such-flow-xyz: red"))

    def test_information_only_checks_are_never_red_flows(self):
        # critic find 2: info-w3l1f "never fails the run", so it is never a red flow, a flake or a protected red
        info = REAL_LABELS["rows"][0]
        self.assertIsNone(fm.row_flow(info))
        self.assertEqual(fm.red_rows_flows([info]), set())
        self.assertEqual(fm.flaky_events({}, [dict(info, red_run=7)]), [])

    def test_a_red_row_that_names_no_flow_keeps_the_red_flows_unknown(self):
        # critic finds 4 and 15: a crash, a shell check or a job-level row may hide any flow: the release blocks
        crash = {"label": "APP BUG", "flow": "", "why": "the app crashed (the run's crash scan)"}
        job = {"label": "UNKNOWN", "flow": "uat-a2", "why": "an earlier WHY line", "job": "device-qa (7-uat-d)"}
        self.assertEqual(fm.red_rows_flows([NAMED]), {"uat-a2.yaml"})
        self.assertIsNone(fm.red_rows_flows([NAMED, crash]))
        self.assertIsNone(fm.red_rows_flows([NAMED, REAL_LABELS["rows"][1]]))
        self.assertIsNone(fm.red_rows_flows([job]), "a job-level row may name an earlier flow")
        self.assertEqual(fm.red_rows_flows([NAMED, crash], all_named=False), {"uat-a2.yaml"})

    def test_a_real_second_try_pass_is_kept(self):
        ev = fm.flaky_events(REAL_LABELS)
        self.assertEqual([(f, p) for f, p, _, _ in ev], [("uat-rel-r1023-c-offline.yaml", "u1023")])
        d = fm.blank()
        self.assertEqual(fm.add_flaky(d, ev[0][0], ev[0][1], 49652586959, "2026-12-15", "abc", CFG, ev[0][2]),
                         "protected")  # area login: protected, so it goes to protected_reds, never the list
        self.assertEqual(d["protected_reds"][0]["flow"], "uat-rel-r1023-c-offline.yaml")

    def test_one_red_run_is_counted_once(self):
        # critic find 5: two green runs on the commit both read red run 20 again: one red, not two
        d = fm.blank()
        for green in (21, 22):
            fm.add_flaky(d, PAY, None, green, "2026-12-15", "s", CFG, "red", 20)
        self.assertEqual(len(d["protected_reds"]), 1)
        self.assertEqual(fm.blockers(d, "2026-12-15"), [])
        fm.add_flaky(d, PAY, None, 22, "2026-12-15", "s", CFG, "red", 23)
        self.assertEqual(len(fm.blockers(d, "2026-12-15")), 1, "two red runs, then green: it blocks")

    def test_a_cloud_broken_piece_never_counts_against_a_flow(self):
        # critic find 6 (R-884): the piece the cloud-fault re-run ran again was the machine, not brand-theme
        import phone_gate
        logs = {1: "[qa] PART BR FAILED (brand-theme.yaml: the phone went away)\nerror: device offline\n",
                2: "[qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log)\n"}
        step = [{"name": "Set up job", "conclusion": "success"}, {"name": "Run the phone tests", "conclusion": "failure"}]

        class Pg:
            REPO = "o/r"
            failed_lines = staticmethod(phone_gate.failed_lines)
            job_log = staticmethod(lambda i: logs[i])

            @staticmethod
            def api(path):
                return {"jobs": [{"id": i, "name": f"device-qa ({i})", "conclusion": "failure", "steps": step}
                                 for i in (1, 2)]}

        self.assertEqual([r["flow"] for r in fm.attempt_red_rows(Pg, 9, 1)], ["uat-a2.yaml"])

    def fake_run(self, labels, olds=(), **over):
        run = dict({"id": 5, "conclusion": "success", "run_attempt": 1, "status": "completed", "head_sha": "abc",
                    "created_at": "2026-12-15T21:32:21Z", "display_title": "Device QA (Android emulator)",
                    "head_branch": "land/x", "path": ".github/workflows/qa-device.yml"}, **over)

        class Pg:
            REPO, TOKEN, QA_WORKFLOW = "o/r", "t", "qa-device.yml"
            job_log = staticmethod(lambda i: "[qa] part ulook start")

            @staticmethod
            def api(path):
                if "head_sha=" in path:
                    return {"workflow_runs": list(olds)}
                if path.endswith("/jobs?per_page=100"):
                    return {"jobs": [{"id": 1, "name": "device-qa (1-core)", "conclusion": "failure"}]}
                return run

            @staticmethod
            def partial_parts(title):
                return []

        saved = (fm._gh, fm.labels)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "labels", saved[1])))
        fm._gh = lambda: Pg
        fm.labels = labels
        return os.path.join(tempfile.mkdtemp(), "fix-me.json")

    def main_out(self, argv):
        import contextlib
        import io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = fm.main(argv)
        return rc, out.getvalue()

    def test_record_keeps_what_the_labels_show_and_says_what_it_read(self):
        path = self.fake_run(lambda pg, rid: REAL_LABELS)
        said = fm.record(5, path)
        self.assertIn("labels of run 5: 2 red row(s), 1 second-try pass(es)", said)
        self.assertIn("uat-rel-r1023-c-offline.yaml: protected", said)
        self.assertEqual(fm.load(path)["protected_reds"][0]["flow"], "uat-rel-r1023-c-offline.yaml")

    def test_a_run_with_no_labels_says_so_and_records_nothing(self):
        path = self.fake_run(lambda pg, rid: None)
        said = fm.record(5, path)
        self.assertIn("run 5 has no qa-labels (its report job did not run, or they expired)", said)
        d = fm.load(path)
        self.assertEqual((d["entries"], d["protected_reds"]), ([], []))

    def test_a_read_that_failed_ends_the_job_red_and_names_the_run(self):
        # critic find 1: the job must END RED (fix-me.yml keeps the exit code through "| tee"), nothing written
        def broken(pg, rid):
            raise RuntimeError(f"could not read the qa-labels of run {rid}: HTTPError: 401")

        path = self.fake_run(broken)
        rc, out = self.main_out(["record", "--run", "5", "--file", path])
        self.assertEqual(rc, 2)
        self.assertIn("::error::could not read the qa-labels of run 5", out)
        self.assertFalse(os.path.exists(path), "nothing is written from a run it could not read")

    def test_an_older_red_run_it_cannot_read_is_named_and_the_rest_is_kept(self):
        # critic find 13: one bad older run neither hides nor blocks the record of this run
        def lab(pg, rid):
            if rid == 4:
                raise RuntimeError("could not read the qa-labels of run 4: HTTPError: 500")
            return REAL_LABELS

        path = self.fake_run(lab, olds=[{"id": 4, "conclusion": "failure", "created_at": "2026-12-15T20:00:00Z",
                                         "display_title": "Device QA (Android emulator)"}])
        rc, out = self.main_out(["record", "--run", "5", "--file", path])
        self.assertEqual(rc, 3)
        self.assertIn("::error::could not read the qa-labels of older red run 4", out)
        self.assertEqual(fm.load(path)["protected_reds"][0]["flow"], "uat-rel-r1023-c-offline.yaml")

    def test_a_red_night_with_an_unnamed_red_row_gives_no_green_night(self):
        # critic find 4: the crash may be the listed flow's own failure, so that night proves nothing green
        lab = {"rows": [{"label": "APP BUG", "flow": "", "why": "the app crashed (the run's crash scan)"}], "flaky": []}
        path = self.fake_run(lambda pg, rid: lab, conclusion="failure", head_branch="main")
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-15", "s", CFG)
        d["entries"][0]["green_nights"] = 2
        fm.save(d, path)
        said = fm.record(5, path)
        self.assertTrue(any("red rows that name no flow (no green nights from this run)" in l for l in said), said)
        self.assertEqual(fm.load(path)["entries"][0]["green_nights"], 2)

    def test_backfill_records_every_finished_run_oldest_first(self):
        # critic find 10: the runs the broken download missed (13-17 Dec 2026) are recorded once, oldest first
        runs = [{"id": 3, "conclusion": "success", "created_at": "2026-12-14T01:00:00Z"},
                {"id": 1, "conclusion": "failure", "created_at": "2026-12-13T01:00:00Z"},
                {"id": 2, "conclusion": "cancelled", "created_at": "2026-12-13T05:00:00Z"}]

        class Pg:
            REPO, TOKEN, QA_WORKFLOW = "o/r", "t", "qa-device.yml"
            api = staticmethod(lambda path: {"workflow_runs": runs})

        saved = (fm._gh, fm.record)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "record", saved[1])))
        fm._gh = lambda: Pg
        seen = []

        def rec(rid, path):
            seen.append(rid)
            if rid == 3:
                raise RuntimeError("could not read the qa-labels of run 3: HTTPError: 500")
            return [f"recorded {rid}"]

        fm.record = rec
        said = fm.backfill("2026-12-13", "x.json")
        self.assertEqual(seen, [1, 3])
        self.assertIn("recorded 1", said)
        self.assertTrue(any(l.startswith("could not read the qa-labels of run 3") for l in said), said)

    def test_the_runner_names_only_this_parts_first_try(self):
        # critic find 3: a part that fails on a shell check writes no WHY line; its "first" was an earlier part's
        import json
        import shutil
        import subprocess
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("no bash on this machine (CI has it)")
        sh = open(os.path.join(fm.ROOT, "apps", "mobile", "qa", "run-device-qa.sh"), encoding="utf-8").read()
        i = sh.index("\nupart() {")
        fn = sh[i: sh.index("\n}\n", i) + 3]
        out = tempfile.mkdtemp().replace("\\", "/")
        script = ('OUT="$1"; PY="$2"; status=0; NO_RETRY=""\n'
                  'python3() { "$PY" "$@"; }\n'
                  'log() { echo "[qa] $*" >> "$OUT/timeline.txt"; }\n'
                  'phone_snapshot() { :; }; phone_restore() { :; }\n'
                  'part_a() { [ -f "$OUT/a1" ] || { touch "$OUT/a1"; status=1; }; }\n'
                  'part_b() { [ -f "$OUT/b1" ] || { touch "$OUT/b1"; log "WHY uat-b-own: UNKNOWN: its own red"; '
                  'status=1; }; }\n' + fn +
                  'log "WHY uat-earlier: UNKNOWN: an earlier part, green on its retry"\n'
                  'upart a part_a\nupart b part_b\n')
        subprocess.run([bash, "-c", script, "x", out, sys.executable.replace("\\", "/")], check=True, timeout=60)
        rows = [json.loads(l) for l in open(os.path.join(out, "flaky.jsonl"), encoding="utf-8")]
        self.assertEqual([(r["part"], r["first"]) for r in rows],
                         [("a", ""), ("b", "uat-b-own: UNKNOWN: its own red")])

    def test_the_fix_me_job_ends_red_when_a_record_fails_and_never_drops_a_run(self):
        # critic findings 1, 8 and 11: the exit code survives "| tee"; no concurrency group; qa_label tests in CI
        import shutil
        import subprocess
        wf = open(os.path.join(fm.ROOT, ".github", "workflows", "fix-me.yml"), encoding="utf-8").read()
        run = wf[wf.index("- name: Record the run on the fix-me list"):]
        self.assertLess(run.index("set -o pipefail"), run.index("fix_me.py record"))
        self.assertIn("exit $rc", run)
        self.assertNotIn("\nconcurrency:", wf, "GitHub keeps one waiting run per group: a third run's record was lost")
        line = next(l.strip() for l in run.splitlines() if "fix_me.py record" in l)
        self.assertTrue(line.endswith("|| rc=$?"), line)
        bash = shutil.which("bash")
        if bash:  # GitHub's default step shell is "bash -e": the record's exit code 2 must reach rc
            probe = ('set -o pipefail\npython3() { return 2; }\nGITHUB_STEP_SUMMARY=/dev/null; RUN_ID=5; rc=0\n'
                     + line + '\necho "rc=$rc"\n')
            r = subprocess.run([bash, "-e", "-c", probe], capture_output=True, text=True, timeout=30)
            self.assertIn("rc=2", r.stdout, r.stderr)
        ci = open(os.path.join(fm.ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8").read()
        self.assertIn("-p 'test_qa_label.py'", ci, "the qa-labels reader's tests run on every push, before landing")

    def test_no_workflow_joins_a_test_command_with_and(self):
        """TF-140: in GitHub's "bash -e" step shell a failing command on the left of "&&" (not the last line) does not
        stop the step, so "unittest A && unittest B" let test_fix_me.py go red inside a green step on main."""
        import re
        import shutil
        import subprocess
        wf = os.path.join(fm.ROOT, ".github", "workflows")
        runner = re.compile(r"(unittest|pytest|vitest|npm (run )?test|playwright test)\b.*&&")
        bad = []
        for name in sorted(os.listdir(wf)):
            if not name.endswith((".yml", ".yaml")):
                continue
            with open(os.path.join(wf, name), encoding="utf-8") as f:
                for i, line in enumerate(f, 1):
                    if runner.search(line.split(" #", 1)[0]):
                        bad.append(f"{name}:{i}: {line.strip()}")
        self.assertEqual(bad, [], "put each test command on its own line")
        bash = shutil.which("bash")
        if bash:  # the reason, shown: the step goes on when the left side fails
            r = subprocess.run([bash, "-e", "-c", "false && true\necho reached"], capture_output=True, text=True,
                               timeout=30)
            self.assertIn("reached", r.stdout)


def screens_cfg(*globs):
    """A copy of the real area map where these flow globs are in the unprotected screens area (R-1075 tests: today every
    iPhone flow is protected by the map, so an unprotected iPhone entry needs a made-up map)."""
    import copy
    cfg = copy.deepcopy(CFG)
    cfg["areas"]["screens"]["flows"] = list(cfg["areas"]["screens"].get("flows", [])) + list(globs)
    return cfg


PANEL_KEY = ('r448-uat.spec.mjs > R448-3 Verify with WhatsApp: coming back to the page > phone: the message says to '
             'come back; back on the page "Checking your number…" and no send look; 20 s later what to do')
# Run 50008469994 (17 Dec 2026, branch preview/f408-proof), job "check": its real lines around the panel second try.
PANEL_LOG = ("2026-12-17T08:59:25.1492898Z   1 flaky\n"
             "2026-12-17T08:59:25.1525270Z ##[notice]  1 flaky\n"
             "2026-12-17T08:59:25.2030710Z ##[group]Run python3 scripts/ci/playwright_flaky.py "
             "apps/dashboard/e2e/.results/results.json\n"
             "2026-12-17T08:59:25.2363344Z ##[warning]FLAKY " + PANEL_KEY + " passed on its second try\n"
             "2026-12-17T08:59:25.2364961Z Panel tests that passed on the second try: 1\n")
PANEL_LOG_NONE = "2026-12-17T09:16:13.0108128Z Panel tests that passed on the second try: 0\n"
# ios.yml group logs: the wrapper's own lines (run 49966409343 job 154028212357 for the script echo and FAILED TWICE
# lines, 17 Dec 2026); no real FLAKY line exists yet, so the FLAKY lines are written in the wrapper's exact form
# (echo "FLAKY $name"; the verdict cats flaky-lines.txt again; ::warning:: shows as ##[warning]).
IOS_SCRIPT_ECHO = ('2026-12-17T04:00:18.5809160Z \x1b[36;1m    if [ $rc -eq 0 ]; then echo "FLAKY $name"; echo "FLAKY '
                   '$name" >> "$RUNNER_TEMP/flaky-lines.txt"; echo "::warning::FLAKY $name passed on its second try"'
                   '\x1b[0m\n')
IOS_LOG_FLAKY = (IOS_SCRIPT_ECHO +
                 "2026-12-17T05:10:12.4879360Z FLAKY ios-r942-backup\n"
                 "2026-12-17T05:10:12.5338720Z ##[warning]FLAKY ios-r942-backup passed on its second try\n"
                 "2026-12-17T05:23:47.3267580Z ### Verdict (every flow), group join\n"
                 "2026-12-17T05:23:47.3269450Z FLAKY ios-r942-backup\n"
                 "2026-12-17T05:23:47.3270000Z Every flow ran and passed (second tries: 1 FLAKY lines)\n")
IOS_LOG_GREEN = ("2026-12-17T05:23:47.3267580Z ### Verdict (every flow), group join\n"
                 "2026-12-17T05:23:47.3270000Z Every flow ran and passed (second tries: 0 FLAKY lines)\n")
IOS_LOG_TWICE = (IOS_SCRIPT_ECHO +
                 "2026-12-17T04:10:12.4879360Z FAILED TWICE ios-first-screens\n"
                 "2026-12-17T04:10:12.5338720Z ##[error]FAILED TWICE ios-first-screens\n"
                 "2026-12-17T04:23:47.3269450Z - FAILED: ios-first-screens (step first_screens), log maestro.log\n")
IOS_BUILD_LOG = ("2026-12-17T03:49:16.0375880Z launch ,ios-first-screens,ios-save-to-gallery,ios-rest-alert,\n"
                 "2026-12-17T03:49:16.0375990Z join ,ios-r942,ios-r951,ios-r866,\n")


class PerKind(unittest.TestCase):
    """R-1075 (fixlist-per-kind): one list, three kinds; each release check reads only its own."""

    def old_of_each_kind(self):
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-01", "s", CFG)
        d["entries"].append({"kind": "iphone", "flow": "ios-r985-whole-words.yaml", "part": "ios-r985", "group": "workout",
                             "first_seen": "2026-12-01", "last_seen": "2026-12-01", "runs": [2], "green_dates": [],
                             "last_flaky_at": "2026-12-01T03:00:00Z"})
        fm.add_flaky(d, PANEL_KEY, None, 3, "2026-12-01", "s", CFG, "FLAKY", None, "panel", None, "2026-12-01T05:00:00Z")
        return d

    def test_each_release_check_reads_only_its_own_kind(self):
        d = self.old_of_each_kind()
        self.assertEqual(len(fm.blockers(d, "2026-12-17")), 3, "fix_me.py check reads every kind")
        for kind, word in (("android", LOOK), ("iphone", "ios-r985-whole-words.yaml"), ("panel", "r448-uat.spec.mjs")):
            got = fm.blockers(d, "2026-12-17", kind)
            self.assertEqual(len(got), 1, (kind, got))
            self.assertIn(word, got[0])

    def test_a_flaky_panel_test_never_blocks_the_app_release(self):
        d = fm.blank()
        fm.add_flaky(d, PANEL_KEY, None, 3, "2026-11-01", "s", CFG, "FLAKY", None, "panel", None, "2026-11-01T05:00:00Z")
        self.assertEqual(fm.blockers(d, "2026-12-17", "android"), [])
        self.assertEqual(fm.blockers(d, "2026-12-17", "iphone"), [])
        self.assertEqual(fm.report_lines(d, "2026-12-17", "android"), ["Fix-me list: empty."])
        self.assertEqual(fm.listed(d), {})
        self.assertTrue(any("admin panel r448-uat.spec.mjs" in b and "flaky for 46 days" in b
                            for b in fm.blockers(d, "2026-12-17", "panel")))

    def test_rows_written_before_this_change_are_android(self):
        d = fm.blank()
        d["entries"].append({"flow": LOOK, "part": "ulook", "first_seen": "2026-12-13", "runs": [1], "green_nights": 0,
                             "red_nights": 0})
        d["protected_reds"] += [{"flow": PAY, "run": r, "red_run": r, "date": "2026-12-14", "green_after": True}
                                for r in (5, 6)]
        self.assertEqual(fm.kind_of(d["entries"][0]), "android")
        self.assertIn(LOOK, fm.listed(d))
        self.assertEqual(fm.listed(d, "iphone"), {})
        self.assertEqual(len(fm.blockers(d, "2026-12-15", "android")), 1)
        self.assertEqual(fm.blockers(d, "2026-12-15", "iphone"), [])

    def test_the_android_words_stay_the_same(self):
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-01", "s", CFG)
        for r in (5, 6):
            fm.add_flaky(d, PAY, None, r, "2026-12-08", "s", CFG)
        self.assertEqual(fm.blockers(d, "2026-12-09", "android"), [
            "fix-me uat-rel-look.yaml has been flaky for 8 days (more than 7): fix the test",
            "protected flow uat-rel-f79-pay.yaml was red then green 2 times in 7 days (runs 5, 6): find the cause "
            "before releasing"])
        self.assertTrue(fm.report_lines(d, "2026-12-09", "android")[0].startswith(
            "Fix-me list (1 flaky flow(s); they do not block, they still run every night):"))

    def test_an_iphone_flow_is_protected_by_the_same_area_map_as_android(self):
        d = fm.blank()
        self.assertEqual(fm.add_flaky(d, "ios-full-workout.yaml", "ios-full-workout", 7, "2026-12-16", "s", CFG,
                                      "FLAKY ios-full-workout (group workout)", None, "iphone", "workout",
                                      "2026-12-16T03:17:00Z"), "protected")
        self.assertEqual((d["entries"], fm.kind_of(d["protected_reds"][0])), ([], "iphone"))
        self.assertEqual(fm.blockers(d, "2026-12-17", "iphone"), [], "once is not a block")
        fm.add_flaky(d, "ios-full-workout.yaml", "ios-full-workout", 8, "2026-12-17", "s", CFG, "", None, "iphone",
                     "workout", "2026-12-17T03:17:00Z")
        got = fm.blockers(d, "2026-12-17", "iphone")
        self.assertEqual(len(got), 1)
        self.assertTrue(got[0].startswith("protected iPhone flow ios-full-workout.yaml was red then green 2 times"), got)
        self.assertEqual(fm.blockers(d, "2026-12-17", "android"), [], "an iPhone flake never blocks the Android release")

    def test_the_same_flow_file_on_two_platforms_counts_apart(self):
        d = fm.blank()
        fm.add_flaky(d, "plus-monthly.yaml", None, 1, "2026-12-16", "s", CFG)
        fm.add_flaky(d, "plus-monthly.yaml", "ios-r899-plus", 2, "2026-12-16", "s", CFG, "", None, "iphone", "plus",
                     "2026-12-16T03:17:00Z")
        self.assertEqual(fm.blockers(d, "2026-12-17"), [], "one flake on each platform is not twice on one")

    def test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days(self):
        cfg = screens_cfg("ios-r985*")
        d = fm.blank()
        self.assertEqual(fm.add_flaky(d, "ios-r985-whole-words.yaml", "ios-r985", 7, "2026-12-16", "s", cfg, "FLAKY",
                                      None, "iphone", "workout", "2026-12-16T03:17:00Z"), "added")
        self.assertEqual(fm.listed(d, "iphone")["ios-r985-whole-words.yaml"]["group"], "workout")
        yes = lambda e: True  # noqa: E731
        self.assertEqual(fm.green_run(d, "iphone", "2026-12-16", "2026-12-16T03:00:00Z", yes), [])
        self.assertEqual(fm.listed(d, "iphone")["ios-r985-whole-words.yaml"]["green_dates"], [],
                         "a run that started before the FLAKY run is not a green day")
        for day in ("2026-12-17", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"):
            self.assertEqual(fm.green_run(d, "iphone", day, day + "T03:17:00Z", yes), [])
        self.assertEqual(len(fm.listed(d, "iphone")["ios-r985-whole-words.yaml"]["green_dates"]), 4,
                         "two green runs on one day are one green day")
        self.assertEqual(fm.green_run(d, "iphone", "2026-12-21", "2026-12-21T03:17:00Z", yes),
                         ["ios-r985-whole-words.yaml"])
        self.assertEqual(d["entries"], [])

    def test_a_new_flaky_run_clears_the_green_days(self):
        d = fm.blank()
        fm.add_flaky(d, PANEL_KEY, None, 1, "2026-12-16", "s", CFG, "", None, "panel", None, "2026-12-16T01:00:00Z")
        for day in ("2026-12-17", "2026-12-18"):
            fm.green_run(d, "panel", day, day + "T01:00:00Z", lambda e: True)
        self.assertEqual(fm.add_flaky(d, PANEL_KEY, None, 9, "2026-12-19", "s", CFG, "", None, "panel", None,
                                      "2026-12-19T01:00:00Z"), "updated")
        e = fm.listed(d, "panel")[PANEL_KEY]
        self.assertEqual((e["green_dates"], e["runs"], e["first_seen"]), ([], [1, 9], "2026-12-16"))
        # Negative: a green run that did not run the entry's tests gives no green day.
        fm.green_run(d, "panel", "2026-12-20", "2026-12-20T01:00:00Z", lambda e: False)
        self.assertEqual(fm.listed(d, "panel")[PANEL_KEY]["green_dates"], [])
        # The same FLAKY run read again (a re-run of it is read per try) never clears the days earned since.
        fm.green_run(d, "panel", "2026-12-21", "2026-12-21T01:00:00Z", lambda e: True)
        fm.add_flaky(d, PANEL_KEY, None, 9, "2026-12-19", "s", CFG, "", None, "panel", None, "2026-12-19T01:00:00Z")
        self.assertEqual(fm.listed(d, "panel")[PANEL_KEY]["green_dates"], ["2026-12-21"])

    def test_phone_nights_never_touch_iphone_or_panel_rows(self):
        d = self.old_of_each_kind()
        before = [dict(e) for e in d["entries"] if fm.kind_of(e) != "android"]
        fm.night(d, 100, "2026-12-13", {"ios-r985-whole-words.yaml", PANEL_KEY}, "default", {"ulook"})
        self.assertEqual([e for e in d["entries"] if fm.kind_of(e) != "android"], before)

    def test_the_report_names_each_kind(self):
        d = self.old_of_each_kind()
        self.assertEqual(fm.report_lines(fm.blank(), "2026-12-17"), ["Fix-me list: empty."])
        self.assertEqual(fm.report_lines(fm.blank(), "2026-12-17", "iphone"), ["Fix-me list (iPhone): empty."])
        ios = fm.report_lines(d, "2026-12-17", "iphone")
        self.assertTrue(ios[0].startswith("Fix-me list (iPhone) (1 flaky flow(s);"), ios)
        self.assertIn("ios-r985-whole-words.yaml (group workout, since 2026-12-01, runs 2, green days 0/5)", ios[1])
        self.assertTrue(ios[-1].startswith("BLOCKS: fix-me iPhone ios-r985-whole-words.yaml has been flaky"), ios)
        every = "\n".join(fm.report_lines(d, "2026-12-17"))
        for word in ("Fix-me list (1 flaky flow(s)", "Fix-me list (iPhone)", "Fix-me list (admin panel) (1 flaky test(s)"):
            self.assertIn(word, every)

    def test_the_report_shows_protected_iphone_reds_and_runs_not_read(self):
        """Critic B2: every iPhone flow is protected today, so the iPhone part shows its protected reds of 7 days."""
        d = fm.blank()
        fm.add_flaky(d, "ios-full-workout.yaml", "ios-full-workout", 7, "2026-12-16", "s", CFG, "", None, "iphone",
                     "workout", "2026-12-16T03:17:00Z")
        d["unread"] = {"iphone": {"44.1": "could not read the log of job 'checks (gym)' of run 44: HTTPError"}}
        ios = fm.report_lines(d, "2026-12-17", "iphone")
        self.assertEqual(ios, ["Protected iPhone flows red then green in the last 7 days (2 times blocks):",
                               "  ios-full-workout.yaml: 1 time(s), runs 7",
                               "Not read (iPhone): 1 run(s) the sweep could not read; read them again with fix_me.py "
                               "sweep --since <their day>:",
                               "  run 44.1: could not read the log of job 'checks (gym)' of run 44: HTTPError"])
        self.assertEqual(fm.report_lines(d, "2026-12-30", "iphone")[0][:8], "Not read", "a red older than 7 days drops")
        self.assertEqual(fm.report_lines(d, "2026-12-17", "android"), ["Fix-me list: empty."])

    def test_the_list_file_says_which_kinds_it_holds(self):
        with tempfile.TemporaryDirectory() as t:
            p = os.path.join(t, "fix-me.json")
            fm.save({"_about": "old words", "entries": [], "protected_reds": [], "nights": []}, p)
            d = fm.load(p)
            self.assertIn("iphone", d["_about"])
            self.assertEqual(d["read"], {})


class KindReaders(unittest.TestCase):
    """R-1075: the readers of the iPhone and panel logs, on the lines the workflows really print."""

    def test_the_iphone_reader_reads_the_second_try_lines(self):
        self.assertEqual(fm.ios_flaky_names(IOS_LOG_FLAKY), ["ios-r942-backup"])
        self.assertEqual(fm.ios_second_tries(IOS_LOG_FLAKY), 1)
        self.assertEqual((fm.ios_flaky_names(IOS_LOG_GREEN), fm.ios_second_tries(IOS_LOG_GREEN)), ([], 0))
        # Negative: a flow red on both tries, the wrapper's own script lines and ::warning:: lines are no FLAKY flow.
        self.assertEqual((fm.ios_flaky_names(IOS_LOG_TWICE), fm.ios_second_tries(IOS_LOG_TWICE)), ([], None))

    def test_the_panel_reader_reads_the_real_lines(self):
        self.assertEqual(fm.panel_flaky_tests(PANEL_LOG), ([PANEL_KEY], 1, 1))
        self.assertEqual(fm.panel_flaky_tests(PANEL_LOG_NONE), ([], 0, 0))
        self.assertEqual(fm.panel_flaky_tests("2026-12-17T09:16:13Z No panel report\n"), ([], 0, None))

    def test_the_panel_reader_reads_what_playwright_flaky_prints(self):
        # Round trip: the real playwright_flaky.py prints, GitHub shows "::warning::" as "##[warning]", fix_me reads it.
        import contextlib
        import io
        import json
        import playwright_flaky
        report = {"suites": [{"title": "a.spec.mjs", "file": "a.spec.mjs", "specs": [
            {"title": "J1 sells a plan", "file": "a.spec.mjs", "tests": [{"status": "flaky"}]},
            {"title": "J2 stays", "file": "a.spec.mjs", "tests": [{"status": "expected"}]}]}]}
        with tempfile.TemporaryDirectory() as t:
            p = os.path.join(t, "results.json")
            with open(p, "w", encoding="utf-8") as f:
                json.dump(report, f)
            out = io.StringIO()
            saved = os.environ.pop("GITHUB_STEP_SUMMARY", None)
            try:
                with contextlib.redirect_stdout(out):
                    playwright_flaky.main(["x", p])
            finally:
                if saved is not None:
                    os.environ["GITHUB_STEP_SUMMARY"] = saved
        log = "".join(f"2026-12-17T09:16:13.0000000Z {l.replace('::warning::', '##[warning]')}\n"
                      for l in out.getvalue().splitlines())
        self.assertEqual(fm.panel_flaky_tests(log), (["a.spec.mjs > J1 sells a plan"], 1, 1))

    def test_each_run_is_read_by_its_workflow(self):
        self.assertEqual(fm.run_kind({"path": ".github/workflows/qa-device.yml"}), "android")
        self.assertEqual(fm.run_kind({"path": ".github/workflows/ios.yml"}), "iphone")
        self.assertEqual(fm.run_kind({"path": ".github/workflows/ci.yml"}), "panel")
        self.assertEqual(fm.run_kind({}), "android")
        self.assertIsNone(fm.run_kind({"path": ".github/workflows/qa-journeys.yml"}))

    def test_the_readers_still_fit_the_workflows(self):
        # A reworded line must turn this test red, never make the list read nothing (R-1070: CHECKER-READS-NOTHING).
        def src(*p):
            with open(os.path.join(fm.ROOT, *p), encoding="utf-8") as f:
                return f.read()
        ios, ci, pf = src(".github", "workflows", "ios.yml"), src(".github", "workflows", "ci.yml"), \
            src("scripts", "ci", "playwright_flaky.py")
        for word in ('echo "FLAKY $name"', 'Every flow ran and passed (second tries: $n FLAKY lines)',
                     "name: checks (${{ matrix.group }})", "\n  build:\n", "name: Check groups (R-963)"):
            self.assertIn(word, ios)
        self.assertIn(f"name: {fm.PANEL_STEP}\n", ci)
        self.assertIn("scripts/ci/playwright_flaky.py", ci)
        for word in ('f"FLAKY {file} > {title}"', 'passed on its second try', 'Panel tests that passed on the second try: '):
            self.assertIn(word, pf)


class KindRecords(unittest.TestCase):
    """R-1075: recording one iPhone run or build check on main (a fake GitHub; no network)."""

    def fake(self, run, jobs, logs):
        class Pg:
            REPO, TOKEN = "o/r", "t"
            import phone_gate as _pg
            ios_groups_from_log = staticmethod(_pg.ios_groups_from_log)
            run_jobs = staticmethod(lambda rid: jobs)

            @staticmethod
            def job_log(i):
                if isinstance(logs[i], Exception):
                    raise logs[i]
                return logs[i]

            @staticmethod
            def api(path):
                return run

        saved = (fm._gh, fm.labels)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "labels", saved[1])))
        fm._gh = lambda: Pg

        def no_labels(*a):
            raise AssertionError("an iPhone run or build check has no phone-test labels to read")
        fm.labels = no_labels
        return Pg, os.path.join(tempfile.mkdtemp(), "fix-me.json")

    IOS_RUN = {"id": 40, "path": ".github/workflows/ios.yml", "head_branch": "main", "event": "schedule",
               "status": "completed", "conclusion": "failure", "created_at": "2026-12-17T03:17:00Z", "head_sha": "abc",
               "display_title": "iPhone build (simulator)"}

    def ios_jobs(self, join="success", launch="failure"):
        return [{"id": 1, "name": "build", "conclusion": "success"},
                {"id": 2, "name": "checks (launch)", "conclusion": launch, "run_attempt": 1},
                {"id": 3, "name": "checks (join)", "conclusion": join, "run_attempt": 1}]

    def test_an_iphone_run_records_its_flaky_flow_and_counts_green_groups(self):
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: IOS_LOG_FLAKY})
        d = fm.blank()
        d["entries"].append({"kind": "iphone", "flow": "ios-r951-active.yaml", "part": "ios-r951", "group": "join",
                             "first_seen": "2026-12-16", "runs": [30], "green_dates": [],
                             "last_flaky_at": "2026-12-16T03:17:00Z"})
        d["entries"].append({"kind": "iphone", "flow": "ios-first-screens.yaml", "part": "ios-first-screens",
                             "group": "launch", "first_seen": "2026-12-16", "runs": [30], "green_dates": [],
                             "last_flaky_at": "2026-12-16T03:17:00Z"})
        fm.save(d, path)
        said = fm.record(40, path)
        self.assertIn("iPhone ios-r942-backup.yaml: protected", said)  # member data: protected, never the list
        d = fm.load(path)
        r = d["protected_reds"][0]
        self.assertEqual((r["kind"], r["flow"], r["part"], r["run"]), ("iphone", "ios-r942-backup.yaml", "ios-r942", 40))
        ios = fm.listed(d, "iphone")
        self.assertEqual(ios["ios-r951-active.yaml"]["green_dates"], ["2026-12-17"], "its group passed on its first try")
        self.assertEqual(ios["ios-first-screens.yaml"]["green_dates"], [], "its group was red")
        self.assertEqual(d["read"]["iphone"], ["40.1"])
        self.assertEqual(fm.record(40, path), ["iphone run 40.1: already read"])

    def test_a_group_whose_verdict_and_flaky_lines_disagree_stops_the_read(self):
        """Critic B5: the count must equal the FLAKY names, not only zero against not zero."""
        half = IOS_LOG_FLAKY.replace("second tries: 1", "second tries: 2")
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: half})
        with self.assertRaises(RuntimeError):
            fm.record(40, path)
        bad = IOS_LOG_GREEN.replace("second tries: 0", "second tries: 2")
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: bad})
        with self.assertRaises(RuntimeError) as cm:
            fm.record(40, path)
        self.assertIn("the reader no longer fits ios.yml", str(cm.exception))
        self.assertFalse(os.path.exists(path), "nothing is saved, so the next sweep reads the run again")

    def test_an_iphone_run_whose_build_failed_is_read_and_changes_nothing(self):
        jobs = [{"id": 1, "name": "build", "conclusion": "failure"}]
        pg, path = self.fake(self.IOS_RUN, jobs, {})
        self.assertEqual(fm.record(40, path), ["iPhone run 40: its build job did not pass, so no flow ran"])
        self.assertEqual(fm.load(path)["read"]["iphone"], ["40.1"])

    def test_a_group_cancelled_before_it_started_is_skipped(self):
        """Run 49818635680 (16 Dec 2026): 4 of 5 groups were cancelled with no step and no log (GitHub answers 404)."""
        jobs = self.ios_jobs(launch="cancelled")
        jobs[1]["steps"] = []
        pg, path = self.fake(self.IOS_RUN, jobs, {1: IOS_BUILD_LOG, 3: IOS_LOG_GREEN})  # no log 2: reading it fails
        d = fm.blank()
        d["entries"].append({"kind": "iphone", "flow": "ios-r951-active.yaml", "part": "ios-r951", "group": "join",
                             "first_seen": "2026-12-16", "runs": [30], "green_dates": [],
                             "last_flaky_at": "2026-12-16T03:17:00Z"})
        fm.save(d, path)
        said = fm.record(40, path)
        self.assertIn("iPhone run 40: group launch was cancelled before it started (no log): not read", said)
        self.assertEqual(fm.listed(fm.load(path), "iphone")["ios-r951-active.yaml"]["green_dates"], ["2026-12-17"])

    def test_a_log_it_cannot_read_names_the_run(self):
        pg, path = self.fake(self.IOS_RUN, self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE,
                                                             3: OSError("HTTP Error 500")})
        with self.assertRaises(RuntimeError) as cm:
            fm.record(40, path)
        self.assertIn("could not read the log of job 'checks (join)' of run 40", str(cm.exception))

    def test_only_main_and_land_branches_are_read(self):
        """Critic A1: the robot's iPhone trials run only on land/ branches, and a branch that lands without a rebase
        gets no build check on main. preview/, plan/ and pull-request runs are never read."""
        for branch, event in (("preview/x", "push"), ("plan/x", "push"), ("land/x", "pull_request")):
            pg, path = self.fake(dict(self.IOS_RUN, head_branch=branch, event=event), self.ios_jobs(), {})
            self.assertEqual(fm.record(40, path), [f"iphone run 40 is on {branch} ({event}): the iPhone and panel "
                                                   "lists read main and land/ branches only"])
            self.assertFalse(os.path.exists(path))
        pg, path = self.fake(dict(self.IOS_RUN, head_branch="land/x", event="workflow_dispatch", run_attempt=2),
                             self.ios_jobs(), {1: IOS_BUILD_LOG, 2: IOS_LOG_TWICE, 3: IOS_LOG_GREEN})
        fm.record(40, path)
        self.assertEqual(fm.load(path)["read"]["iphone"], ["40.2"], "each try of a run is read once")

    CI_RUN = {"id": 50, "path": ".github/workflows/ci.yml", "head_branch": "main", "event": "push",
              "status": "completed", "conclusion": "success", "created_at": "2026-12-17T08:40:00Z", "head_sha": "abc"}

    @staticmethod
    def panel_job(i, name, concl="success", attempt=1):
        return {"id": i, "name": name, "run_attempt": attempt,
                "steps": [{"name": "Build (dashboard/CRM)", "conclusion": "success"},
                          {"name": fm.PANEL_STEP, "conclusion": concl},
                          {"name": "Panel tests that passed on the second try", "conclusion": "success"}]}

    def test_a_build_check_in_three_parts_records_flaky_tests_and_green_days(self):
        # Change 3's layout: the admin journeys run in jobs "journeys (1 of 3)" .. "journeys (3 of 3)".
        jobs = [{"id": 9, "name": "scope", "steps": [{"name": "Full or light", "conclusion": "success"}]}] + [
            self.panel_job(i, f"journeys ({i} of 3)") for i in (1, 2, 3)]
        pg, path = self.fake(self.CI_RUN, jobs, {1: PANEL_LOG_NONE, 2: PANEL_LOG, 3: PANEL_LOG_NONE})
        d = fm.blank()
        fm.add_flaky(d, "b.spec.mjs > J7 freeze", None, 20, "2026-12-16", "s", CFG, "", None, "panel", None,
                     "2026-12-16T01:00:00Z")
        fm.save(d, path)
        said = fm.record(50, path)
        self.assertIn("panel " + PANEL_KEY + ": added", said)
        panel = fm.listed(fm.load(path), "panel")
        self.assertEqual(panel[PANEL_KEY]["runs"], [50])
        self.assertEqual(panel["b.spec.mjs > J7 freeze"]["green_dates"], ["2026-12-17"])
        self.assertEqual(panel[PANEL_KEY]["green_dates"], [], "flaky in this very run: no green day")
        self.assertEqual(fm.blockers(fm.load(path), "2026-12-17", "android"), [])

    def test_the_old_one_job_layout_is_read_too(self):
        pg, path = self.fake(self.CI_RUN, [self.panel_job(1, "check")], {1: PANEL_LOG})
        self.assertIn("panel " + PANEL_KEY + ": added", fm.record(50, path))

    def test_a_light_build_check_is_read_and_changes_nothing(self):
        jobs = [{"id": 1, "name": "check", "steps": [{"name": fm.PANEL_STEP, "conclusion": "skipped"}]},
                {"id": 2, "name": "journeys (1 of 3)", "conclusion": "skipped", "steps": []}]
        pg, path = self.fake(self.CI_RUN, jobs, {})
        self.assertEqual(fm.record(50, path), ["build check 50: no admin journeys ran to the end (a light run, or they "
                                               "were cancelled)"])
        self.assertEqual(fm.load(path)["read"]["panel"], ["50.1"])

    def test_red_or_rerun_admin_journeys_give_no_green_day(self):
        d = fm.blank()
        fm.add_flaky(d, "b.spec.mjs > J7 freeze", None, 20, "2026-12-16", "s", CFG, "", None, "panel", None,
                     "2026-12-16T01:00:00Z")
        for jobs in ([self.panel_job(1, "journeys (1 of 3)", "failure"), self.panel_job(2, "journeys (2 of 3)")],
                     [self.panel_job(1, "journeys (1 of 3)", attempt=2), self.panel_job(2, "journeys (2 of 3)")]):
            pg, path = self.fake(self.CI_RUN, jobs, {1: "x No panel report\n" if jobs[0]["steps"][1]["conclusion"]
                                                     == "failure" else PANEL_LOG_NONE, 2: PANEL_LOG_NONE})
            fm.save(d, path)
            said = fm.record(50, path)
            self.assertEqual(fm.listed(fm.load(path), "panel")["b.spec.mjs > J7 freeze"]["green_dates"], [], said)

    def test_a_panel_count_that_does_not_match_stops_the_read(self):
        bad = PANEL_LOG.replace("second try: 1", "second try: 2")
        pg, path = self.fake(self.CI_RUN, [self.panel_job(1, "check")], {1: bad})
        with self.assertRaises(RuntimeError) as cm:
            fm.record(50, path)
        self.assertIn("the reader no longer fits playwright_flaky.py", str(cm.exception))
        # A passed step with no count line at all: the step was renamed or dropped.
        pg, path = self.fake(self.CI_RUN, [self.panel_job(1, "check")], {1: "nothing here\n"})
        with self.assertRaises(RuntimeError):
            fm.record(50, path)

    def test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read(self):
        lists = {"ios.yml": [dict(self.IOS_RUN, id=42, created_at="2026-12-17T05:00:00Z"),
                             dict(self.IOS_RUN, id=41, created_at="2026-12-16T05:00:00Z")],
                 "ci.yml": [dict(self.CI_RUN, id=51), dict(self.CI_RUN, id=52),
                            dict(self.CI_RUN, id=53, head_branch="preview/x")]}
        asked = []

        class Pg:
            REPO, TOKEN = "o/r", "t"

            @staticmethod
            def api(path):
                asked.append(path)
                return {"workflow_runs": lists[path.split("/workflows/")[1].split("/")[0]]}

        saved = (fm._gh, fm.record_other)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "record_other", saved[1])))
        fm._gh = lambda: Pg
        seen = []

        def rec(pg, run, kind, cfg, path):
            seen.append((kind, run["id"]))
            if run["id"] == 52:
                raise RuntimeError("could not read panel run 52: HTTPError: 502")
            return [f"read {run['id']}"]

        fm.record_other = rec
        path = os.path.join(tempfile.mkdtemp(), "fix-me.json")
        d = fm.blank()
        d["read"] = {"panel": ["51.1"]}
        fm.save(d, path)
        import contextlib
        import io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = fm.main(["sweep", "--since", "2026-12-14", "--file", path])
        self.assertEqual(seen, [("iphone", 41), ("iphone", 42), ("panel", 52)])
        self.assertEqual(rc, 3)
        self.assertIn("::error::could not read panel run 52", out.getvalue())
        unread = fm.load(path)["unread"]["panel"]
        self.assertEqual(list(unread), ["52.1"], "a run it cannot read is kept, never dropped after 3 days")
        self.assertIn("Not read (admin panel): 1 run(s)", "\n".join(fm.report_lines(fm.load(path), "2026-12-17")))
        self.assertTrue(all("?status=completed&created=%3E%3D2026-12-17" in a for a in asked),
                        "never before SWEEP_FIRST_DAY: older iPhone runs have no second-try lines")
        asked.clear()
        with contextlib.redirect_stdout(io.StringIO()):
            fm.main(["sweep", "--since", "2026-12-19", "--file", path])
        self.assertTrue(asked and all("created=%3E%3D2026-12-19" in a for a in asked), asked)

    def told_sweep(self, ios_list, told, argv_run="9"):
        """landing-train H (task 8.4): the sweep fakes of the test above, plus GET runs/<id> answering `told`. The
        fake record writes the run's key under read.<kind>, as the real one does."""
        asked = []

        class Pg:
            REPO, TOKEN = "o/r", "t"

            @staticmethod
            def api(path):
                asked.append(path)
                if "/actions/runs/" in path:
                    return told
                return {"workflow_runs": ios_list if "/workflows/ios.yml/" in path else []}

        saved = (fm._gh, fm.record_other)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "record_other", saved[1])))
        fm._gh = lambda: Pg
        seen = []

        def rec(pg, run, kind, cfg, path):
            seen.append((kind, run["id"]))
            data = fm.load(path)
            data.setdefault("read", {}).setdefault(kind, []).append(fm.run_key(run))
            fm.save(data, path)
            return [f"read {run['id']}"]

        fm.record_other = rec
        path = os.path.join(tempfile.mkdtemp(), "fix-me.json")
        fm.save(fm.blank(), path)
        import contextlib
        import io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = fm.main(["sweep", "--since", "2026-12-17", "--file", path]
                         + (["--run", argv_run] if argv_run else []))
        return rc, out.getvalue(), seen, asked, path

    def test_the_told_iphone_run_missing_from_the_finished_list_is_read_and_recorded(self):
        told = dict(self.IOS_RUN, id=9, head_branch="land/x", event="workflow_dispatch",
                    created_at="2026-12-17T09:00:00Z")
        rc, out, seen, asked, path = self.told_sweep([dict(self.IOS_RUN, id=41)], told)
        self.assertEqual(rc, 0, out)
        self.assertIn(("iphone", 9), seen)
        self.assertIn("iPhone run 9: recorded", out)
        self.assertIn("9.1", fm.load(path)["read"]["iphone"])
        self.assertIn("/repos/o/r/actions/runs/9", asked)

    def test_the_told_iphone_run_is_read_first_and_never_cut_by_sweep_max(self):
        older = [dict(self.IOS_RUN, id=100 + i, created_at=f"2026-12-17T0{i % 9}:{i % 60:02d}:00Z")
                 for i in range(fm.SWEEP_MAX + 5)]
        told = dict(self.IOS_RUN, id=9, created_at="2026-12-17T23:00:00Z")
        rc, out, seen, asked, path = self.told_sweep(older + [told], told)
        self.assertEqual(seen[0], ("iphone", 9))
        self.assertEqual(len(seen), fm.SWEEP_MAX)
        self.assertIn("iPhone run 9: recorded", out)
        self.assertNotIn("/repos/o/r/actions/runs/9", asked, "a run in the finished list is not fetched again")

    def test_a_told_iphone_run_not_finished_ends_the_sweep_red(self):
        told = dict(self.IOS_RUN, id=9, status="in_progress", conclusion=None)
        rc, out, seen, asked, path = self.told_sweep([], told)
        self.assertEqual(rc, 3)
        self.assertNotIn(("iphone", 9), seen)
        self.assertIn("could not read iphone run 9: it was not recorded (not finished or not readable); the next "
                      "sweep tries again", out)

    def test_a_told_iphone_run_on_another_branch_is_named_and_not_red(self):
        told = dict(self.IOS_RUN, id=9, head_branch="preview/x")
        rc, out, seen, asked, path = self.told_sweep([], told)
        self.assertEqual(rc, 0, out)
        self.assertNotIn(("iphone", 9), seen)
        self.assertIn("iPhone run 9 is on preview/x: the list reads only main and land/ branches", out)

    def test_the_timer_sweep_never_fetches_a_told_run(self):
        rc, out, seen, asked, path = self.told_sweep([dict(self.IOS_RUN, id=41)], {}, argv_run=None)
        self.assertEqual(rc, 0, out)
        self.assertFalse([a for a in asked if "/actions/runs/" in a], asked)
        self.assertNotIn("iPhone run 9", out)

    def test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed(self):
        with open(os.path.join(fm.ROOT, ".github", "workflows", "fix-me.yml"), encoding="utf-8") as f:
            wf = f.read()
        self.assertIn("cron: '41 */2 * * *'", wf)
        job = wf[wf.index("\n  sweep:\n"):]
        self.assertIn("github.event_name == 'schedule' ||", job)
        self.assertLess(job.index("set -o pipefail"), job.index("fix_me.py sweep"))
        line = next(l.strip() for l in job.splitlines() if "fix_me.py sweep" in l)
        self.assertTrue(line.endswith("|| rc=$?"), line)
        self.assertIn("exit $rc", job)
        loop = job[job.index("for i in 1 2 3 4 5; do"):]
        self.assertLess(loop.index("git reset -q --hard origin/main"), loop.index("fix_me.py sweep"),
                        "a push that lost the race reads main again and sweeps again")
        self.assertNotIn("\nconcurrency:", wf)
        rec = wf[wf.index("  record:"):wf.index("\n  sweep:\n")]
        self.assertIn("(github.event_name == 'workflow_dispatch' && inputs.sweep != 'true') ||", rec,
                      "a schedule never starts the record job")
        import ci_scope
        self.assertTrue(ci_scope.is_paper("docs/qa/fix-me.json"),
                        "the sweep's push to main is paperwork: the landing robot never re-tests a land/ branch for it")

    def test_an_iphone_run_end_starts_the_sweep_and_never_the_record(self):
        # landing-train H: run_end.py starts fix-me.yml with sweep "true" at the end of each iPhone run
        with open(os.path.join(fm.ROOT, ".github", "workflows", "fix-me.yml"), encoding="utf-8") as f:
            wf = f.read()
        rec = wf[wf.index("  record:"):wf.index("\n  sweep:\n")]
        job = wf[wf.index("\n  sweep:\n"):]
        self.assertIn("inputs.sweep == 'true'", job)
        self.assertIn("github.event.workflow_run.name == 'iPhone build (simulator)'", job)
        self.assertIn("inputs.sweep != 'true'", rec)
        self.assertIn("github.event.workflow_run.name == 'Device QA (Android emulator)'", rec)
        self.assertIn('workflows: ["Device QA (Android emulator)", "iPhone build (simulator)"]', wf)
        lines = wf.splitlines()
        i = lines.index("      sweep:")
        self.assertIn('default: "false"', "\n".join(lines[i + 1:i + 9]))
        # negative: an iPhone run never starts a record of an Android run
        self.assertNotIn("iPhone build (simulator)", rec)
        # negative: the sweep job never answers an Android run's end
        self.assertNotIn("Device QA (Android emulator)", job)
        self.assertIn("Wait until the iPhone run has finished (landing-train H)", job)
        self.assertIn('run_end.py wait "$RUN_ID" --max 900 --strict --ends success,failure', job)
        self.assertIn("steps.done.outputs.go == 'true'", job)
        self.assertIn('${RUN_ID:+--run "$RUN_ID"}', job)
        # negative: the timer sweep never waits
        wait = job[job.index("Wait until the iPhone run has finished (landing-train H)"):]
        wait = wait[:wait.index("\n      - name:")]
        self.assertIn("if: github.event_name != 'schedule'", wait)


class ReleaseScope(unittest.TestCase):
    PMAP = {"uat-rel-look.yaml": {"ulook"}, "uat-rel-f79-pay.yaml": {"u79"}, "store-a.yaml": {"ustore"},
            "phase1-a.yaml": {"a"}}

    def decide(self, files, rep=None, patch=None):
        rep = rep or {"flows": {}, "parts": [], "broad": [], "unmapped": [], "ios": []}
        return rs.decide(files, CFG, rep, self.PMAP, patch)

    def test_a_screen_change_runs_only_its_parts(self):
        rep = {"flows": {LOOK: ["changed word"]}, "parts": ["ulook"], "broad": [], "unmapped": [], "ios": []}
        d = self.decide(["apps/mobile/src/app/stats.tsx", "docs/x.md"], rep)
        self.assertEqual((d["whole"], d["parts"], d["protected"]), ([], ["ulook"], []))

    def test_shared_native_and_unmapped_files_need_the_whole_run(self):
        # Plan review A1.
        for f in ("apps/mobile/src/db/repos/x.ts", "apps/mobile/android/app/build.gradle", "package-lock.json",
                  "apps/mobile/babel.config.js", "deploy/worker.ts", "apps/mobile/src/engine/e.ts",
                  "apps/mobile/src/services/s.ts", "apps/mobile/modules/m/index.ts", "apps/mobile/src/lib/new.ts",
                  "apps/mobile/qa/run-device-qa.sh", "packages/theme/x.ts"):
            self.assertTrue(self.decide([f])["whole"], f)

    def test_app_json_only_the_version_line_is_free(self):
        v = '-  "version": "0.84.0",\n+  "version": "0.85.0",\n'
        self.assertEqual(self.decide(["apps/mobile/app.json"], patch=v)["whole"], [])
        plug = v + '+    "plugins": ["x"],\n'
        self.assertTrue(self.decide(["apps/mobile/app.json"], patch=plug)["whole"])

    def test_a_protected_area_runs_every_part_of_that_area(self):
        d = self.decide(["apps/mobile/src/shop/cart.ts"])
        self.assertEqual(d["protected"], ["money"])
        self.assertEqual(d["parts"], ["u79", "ustore"])

    def test_a_protected_flow_reached_by_words_brings_its_whole_area(self):
        rep = {"flows": {PAY: ["changed word"]}, "parts": ["u79"], "broad": [], "unmapped": [], "ios": []}
        d = self.decide(["apps/mobile/src/app/stats.tsx"], rep)
        self.assertIn("money", d["protected"])
        self.assertIn("ustore", d["parts"])

    def test_common_file_and_unmapped_flow_need_the_whole_run(self):
        # Plan review A2: never just printed.
        rep = {"flows": {}, "parts": [], "broad": ["components/Row.tsx (its words are in 200 flows)"],
               "unmapped": ["uat-orphan.yaml"], "ios": [], "ios_missing": ["ios-new.yaml"]}
        d = self.decide(["apps/mobile/src/components/charts/BarChart.tsx"], rep)
        self.assertEqual(len(d["whole"]), 2)
        self.assertEqual(len(d["ios_whole"]), 1)

    def test_shared_screen_parts_are_whole_run_and_data_screens_are_protected(self):
        # G5 review: the page frame, theme and error screen are on every screen; backup, join and watch cards
        # touch member data, sign-in and the watch.
        for f in ("apps/mobile/src/components/ui/Screen.tsx", "apps/mobile/src/theme/colors.ts",
                  "apps/mobile/src/components/ScreenErrorBoundary.tsx", "apps/mobile/src/components/NewCard.tsx"):
            self.assertEqual(rs.classify(f, CFG)[0], "whole", f)
        want = {"apps/mobile/src/components/settings/BackupCard.tsx": "member_data",
                "apps/mobile/src/components/settings/CloudCard.tsx": "member_data",
                "apps/mobile/src/components/RestoreChoiceHost.tsx": "member_data",
                "apps/mobile/src/components/settings/JoinGymCard.tsx": "login",
                "apps/mobile/src/components/feedback/WatchLogSwitch.tsx": "watch_sync",
                "apps/mobile/src/plan/playBilling.ts": "money",
                "apps/mobile/src/app/settings/workouts.tsx": "workout_logging"}
        for f, area in want.items():
            self.assertEqual(rs.classify(f, CFG), ("area", area), f)
            self.assertTrue(CFG["areas"][area]["protected"], area)
        # Negative: a single read-only screen stays unprotected.
        self.assertEqual(rs.classify("apps/mobile/src/components/charts/BarChart.tsx", CFG), ("area", "screens"))

    def test_large_text_parts_are_retired(self):
        rep = {"flows": {"phase7-bigtext.yaml": ["x"]}, "parts": ["p7"], "broad": [], "unmapped": [], "ios": []}
        self.assertNotIn("p7", self.decide(["apps/mobile/src/app/stats.tsx"], rep)["parts"])

    def test_server_code_asks_for_sign_in_money_and_journeys_never_a_whole_round(self):
        # 23 Dec 2026: each panel change asked for 2 whole Android rounds and a whole iPhone run, though the phone build
        # holds none of that code. The night's whole rounds still run everything against the live server.
        cfg = rs.load_areas()
        self.assertEqual(rs.classify("deploy/panel/phoneInbound.js", cfg), ("area", "server"))
        self.assertTrue(cfg["areas"]["server"]["protected"] and cfg["areas"]["server"]["journeys"])
        for a in ("login", "money"):
            self.assertLessEqual(set(cfg["areas"][a]["flows"]), set(cfg["areas"]["server"]["flows"]))
        self.assertEqual(rs.flow_area("apps/mobile/qa/plus-monthly.yaml", cfg), "money")
        self.assertEqual(rs.classify("deploy/panel/helpArticles.js", cfg), ("area", "admin_panel"))
        # Second review A to C: member pop-ups, the app's door to the server, and the must-pass names of both phones.
        for p in ("deploy/hq/push.js", "deploy/panel/proxy.js", "deploy/panel/worker.js"):
            self.assertEqual(rs.classify(p, cfg)[0], "whole", p)
        d = self.decide(["deploy/panel/phoneCode.js"])
        with open(os.path.join(os.path.dirname(rs.AREAS_PATH), "must_pass.json"), encoding="utf-8") as fh:
            must = json.load(fh)["headings"]
        for h in ("sign_up", "gym_join", "money"):
            self.assertLessEqual(set(must[h]["iphone"]), set(d["ios"]), h)
        self.assertLessEqual(set(must["member_and_desk"]["android"]), set(d["parts"]))
        for p in ("deploy/panel/hosts.test.mjs", "supabase/tests/security.sql", "deploy/hq/worker.js"):
            self.assertEqual(rs.classify(p, cfg)[0], "skip", p)
        self.assertEqual(rs.classify("supabase/migrations/0172_x.sql", cfg)[0], "whole")

    def test_admin_panel_change_needs_the_journeys_not_phone_parts(self):
        d = self.decide(["apps/dashboard/src/crm/Sell.tsx"])
        self.assertEqual((d["whole"], d["parts"]), ([], []))
        self.assertTrue(d["journeys"])

    def test_always_protected_flows(self):
        for f in ("uat-rel-r448-3-verify.yaml", "uat-rel-sell-membership.yaml", "ios-rest-alert.yaml"):
            self.assertTrue(rs.is_protected_flow(f, CFG), f)
        self.assertFalse(rs.is_protected_flow("brand-theme.yaml", CFG))
        self.assertTrue(rs.is_protected_flow("zz-nothing-matches.yaml", CFG))


class GreenBase(unittest.TestCase):
    """Plan review A3: flows_to_check.green_base pages, takes only whole green runs on main, and fails loudly."""

    def setUp(self):
        import io
        import json
        import flows_to_check as ftc
        self.ftc = ftc
        self.pages = []
        self.anc = set()
        saved = (ftc.urllib.request.urlopen, ftc.subprocess.run, os.environ.get("GITHUB_REPOSITORY"))
        os.environ["GITHUB_REPOSITORY"] = "o/r"

        def urlopen(req, timeout=0):
            if not self.pages:
                raise OSError("api down")
            return io.BytesIO(json.dumps({"workflow_runs": self.pages.pop(0)}).encode())

        class Done:
            def __init__(self, rc):
                self.returncode = rc

        ftc.urllib.request.urlopen = urlopen
        ftc.subprocess.run = lambda args, cwd=None: Done(0 if args[-2] in self.anc else 1)

        def back():
            ftc.urllib.request.urlopen, ftc.subprocess.run = saved[0], saved[1]
            if saved[2] is None:
                os.environ.pop("GITHUB_REPOSITORY", None)
            else:
                os.environ["GITHUB_REPOSITORY"] = saved[2]
        self.addCleanup(back)

    def whole(self, sha, title="Device QA (Android emulator)", branch="main"):
        return {"conclusion": "success", "head_branch": branch, "display_title": title, "head_sha": sha}

    def test_skips_partials_other_branches_and_reads_page_two(self):
        first = [self.whole("P", "Device QA (partial a, api 34, profile default)"), self.whole("L", branch="land/x")]
        first += [self.whole(f"X{i}") for i in range(98)]
        self.pages = [first, [self.whole("G")]]
        self.anc = {"P", "L", "G"}
        self.assertEqual(self.ftc.green_base("default", "HEAD"), "G")

    def test_api_error_fails_never_falls_back(self):
        with self.assertRaises(SystemExit):
            self.ftc.green_base("default", "HEAD")

    def test_none_found_is_none(self):
        self.pages = [[self.whole("Z")]]
        self.assertIsNone(self.ftc.green_base("default", "HEAD"))


if __name__ == "__main__":
    unittest.main()
