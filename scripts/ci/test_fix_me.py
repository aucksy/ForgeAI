#!/usr/bin/env python3
"""Self-tests for the fix-me list (fix_me.py) and the release scope (release_scope.py), R-1050 (owner 13 Dec 2026).

Run: python3 -m unittest discover -s scripts/ci -p 'test_fix_me.py'   (ci.yml runs it). No network.
"""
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
        for e in d["entries"]:
            self.assertFalse(rs.is_protected_flow(e["flow"], CFG), e["flow"])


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
