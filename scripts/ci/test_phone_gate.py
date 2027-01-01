#!/usr/bin/env python3
"""Self-tests for the release's phone-test gate (phone_gate.py): which runs count, and that ONE whole
phone run (the default emulator) and the cross-role journeys must have passed. Owner, 4 Dec 2026, "Yes to
both. Go ahead" (R-890): one full phone run per release; the owner-phone profile folds into it.

Run: python3 -m unittest discover -s scripts/ci -p 'test_*.py'   (release-apk.yml runs it)

No network: the GitHub API is replaced by a small table of made-up runs and commits.
"""
import datetime
import json
import os
import pathlib
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone_gate as pg  # noqa: E402

MUST_PASS = pg.must_pass  # the real list; the Android verdict tests use a fake one


def setUpModule():
    """R-1070 back-fill (17 Dec 2026): docs/qa/fix-me.json now holds real blocks (uat-r1014-declined.yaml,
    uat-rel-r482-d-swap.yaml), and every release check read it, so these tests went red (ci.yml run 50014044831).
    A test never reads the live fix list: here it reads an empty one; a test that names its own file still reads it."""
    import fix_me
    global _REAL_FIX_ME_LOAD
    _REAL_FIX_ME_LOAD = fix_me.load
    fix_me.load = lambda path=None: (fix_me.blank() if path in (None, fix_me.LIST_PATH)
                                     else _REAL_FIX_ME_LOAD(path))


def tearDownModule():
    import fix_me
    fix_me.load = _REAL_FIX_ME_LOAD

DEFAULT = "Device QA (Android emulator)"
DEFAULT_EXTRA = "Device QA (Android emulator, + mk)"
OWNER = "Device QA (owner phone, api 34)"
OWNER_EXTRA = "Device QA (owner phone, api 34, + mk)"
PARTIAL_OWNER = "Device QA (partial a,b, api 34, profile owner)"
PARTIAL_API = "Device QA (partial whole run, api 36, profile default)"
JOURNEYS = "Cross-role journeys (owner phone, api 34)"


class RunKind(unittest.TestCase):
    def test_whole_default_runs(self):
        self.assertEqual(pg.run_kind(DEFAULT), "default")
        self.assertEqual(pg.run_kind(DEFAULT_EXTRA), "default")

    def test_whole_owner_runs(self):
        self.assertEqual(pg.run_kind(OWNER), "owner")
        self.assertEqual(pg.run_kind(OWNER_EXTRA), "owner")

    def test_partial_runs_never_count(self):
        self.assertIsNone(pg.run_kind(PARTIAL_OWNER))
        self.assertIsNone(pg.run_kind(PARTIAL_API))
        # The old name of a whole owner run (before 16 Oct 2026) was a partial one.
        self.assertIsNone(pg.run_kind("Device QA (partial whole run, api 34, profile owner, + mk)"))


class Gate(unittest.TestCase):
    """main() against a fake API: commits A (tested) <- B (tag)."""

    TITLE = {"default": DEFAULT, "owner": OWNER_EXTRA}

    # R-375 (owner, 6 Nov 2026, option A): a fix to a phone-test file after a whole run needs only a
    # partial run of the fixed parts on the release commit, on the release phone (R-890: the default).
    FLOW = ["apps/mobile/qa/real-workout-w1.yaml"]
    P_OWNER = "Device QA (partial w, api 34, profile owner)"
    P_DEFAULT = "Device QA (partial w, api 34, profile default)"

    def test_partial_kind(self):
        self.assertEqual(pg.partial_kind(self.P_OWNER), "owner")
        self.assertEqual(pg.partial_kind(self.P_DEFAULT), "default")
        self.assertIsNone(pg.partial_kind("Device QA (partial w, api 35, profile owner)"))
        self.assertIsNone(pg.partial_kind(OWNER))

    # 30 Dec 2026: u1405real refuses the live server, and a run on the small server never counted, so nothing could prove it.
    def test_the_small_server_proves_only_a_part_that_can_run_nowhere_else(self):
        name = "Device QA (partial {}, own server on Android {}, profile {})"
        self.assertEqual(pg.partial_kind(name.format("u1405real noaffected", "34", "owner")), "owner")
        self.assertEqual(pg.partial_kind(name.format("u1405real", "34", "default")), "default")
        for p in ("u1422real", "ufeedreal"):  # TF-688
            self.assertEqual(pg.partial_kind(name.format(p + " noaffected", "34", "owner")), "owner")
        self.assertEqual(pg.partial_parts(name.format("u1405real noaffected", "34", "owner")), {"u1405real", "noaffected"})
        for title in (name.format("u704", "34", "owner"), name.format("u1405real,u704", "34", "owner"),
                      name.format("u1405real", "35", "owner"), name.format("noaffected", "34", "owner"),
                      name.format("whole run", "34", "owner")):
            self.assertIsNone(pg.partial_kind(title), title)
            self.assertIsNone(pg.run_kind(title), title)

    def test_a_part_of_the_small_server_really_refuses_the_live_one(self):
        root = pathlib.Path(pg.__file__).resolve().parents[2] / "apps/mobile/qa"
        runner = (root / "run-device-qa.sh").read_text(encoding="utf-8")
        # TF-688: the runner says which parts begin with "is this the small server?"; each of them is in the list, no other is.
        parts = {b.split("() {", 1)[0]: b.split("\n}\n", 1)[0] for b in runner.split("\npart_")[1:]}
        small = {p: m.group(1) for p, body in parts.items() if (m := re.search(r"\{ (\w+_server) ready && ", body))}
        self.assertIn("u1422real", small)
        self.assertEqual(set(small) | {"ufeedreal"}, pg.OWN_SERVER_ONLY)  # ufeedreal: its part comes with the Gym feed
        for p, server in small.items():  # its first step says no to the live server
            self.assertIn("REFUSED: this app does not point to the phone test's own small server",
                          (root / f"{server}.py").read_text(encoding="utf-8"), p)

    # 12 Nov 2026: the partial runs must have run every flow the changed files reach.
    def test_partial_parts(self):
        self.assertEqual(pg.partial_parts("Device QA (partial u401,u438, api 34, profile owner)"), {"u401", "u438"})
        self.assertEqual(pg.partial_parts(self.P_OWNER), {"w"})
        self.assertEqual(pg.partial_parts(OWNER), set())

# T-13 (R-885, owner 4 Dec 2026: "I just don't want time wasted in incorrect test cases"): a whole run that failed
# ONLY on flows a phone-test-only fix then changed is finished by partial runs of its red and cancelled pieces on
# the release commit. The fixture is the real 0.81.0 owner run 47228675128 on d292f966 (read from the API); since
# R-890 only the default phone is required, so the fixture's failed whole run is named as the default phone's.
REAL_MATRIX_LINE = ('2026-12-03T23:35:40.8743264Z {"include": [{"shard": "0-canary", "parts": "", "only": "u444 u401", '
                    '"extra": ""}, {"shard": "1-history-routines", "parts": "a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n '
                    'p9 r", "only": "", "extra": ""}, {"shard": "2-gym-backup", "parts": "br inv invf p0 m uh ur", "only": '
                    '"", "extra": ""}, {"shard": "3-uat-a", "parts": "un ud ue ubk ub uf ua uv ug uk", "only": "", "extra": ""}'
                    ', {"shard": "4-workout", "parts": "w", "only": "", "extra": ""}]}')
REAL_JOBS = [
    {"id": 144689648970, "name": "plan", "conclusion": "success"},
    {"id": 144689649539, "name": "build", "conclusion": "success"},
    {"id": 144697294070, "name": "device-qa (2-gym-backup)", "conclusion": "cancelled"},
    {"id": 144697294108, "name": "device-qa (0-canary)", "conclusion": "success"},
    {"id": 144697294176, "name": "device-qa (4-workout)", "conclusion": "success"},
    {"id": 144697294199, "name": "device-qa (1-history-routines)", "conclusion": "cancelled"},
    {"id": 144697294210, "name": "device-qa (3-uat-a)", "conclusion": "failure"},
    {"id": 144721900889, "name": "report", "conclusion": "failure"},
]
REAL_FAILED_LOG = (
    "2026-12-04T00:37:01.0Z [qa] part ua2 start\n"
    "2026-12-04T00:39:22.4081527Z [qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log, ua2-failed.png)\n"
    "2026-12-04T00:39:34.4999252Z [qa] FAIL FAST: a part failed (the FAILED line above); this emulator stops here, "
    "before the next part.\n")
REAL_CANCELLED_LOG = "2026-12-04T00:30:00.0Z [qa] part H1D start\n"
FIX = ["apps/mobile/qa/uat-a2.yaml"]
SHARD1 = "a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r"
SHARD2 = "br inv invf p0 m uh ur"
SHARD3 = "un ud ue ubk ub uf ua uv ug uk"


def partial(only, kind="owner", extra=""):
    return f"Device QA (partial {only}, api 34, profile {kind}{extra})"


class TestSourcesArePaperwork(unittest.TestCase):
    """R-897: test-only files never change the installed app; what ships still needs the phone run."""

    def test_android_unit_test_folders_of_any_variant_are_paperwork(self):
        for p in ("apps/mobile/android/wear/src/test/java/com/forgeai/wear/WatchNewsLinesTest.kt",
                  "apps/mobile/android/wear/src/testDebug/java/com/forgeai/wear/WatchNewsResourceTest.kt",
                  "apps/mobile/android/app/src/androidTest/java/X.kt",
                  "apps/mobile/modules/forge-rest/android/src/test/java/Y.kt",
                  "apps/dashboard/test/legal/dataFlowsScan.ts", ".github/workflows/wear-build.yml"):
            self.assertTrue(pg.is_paperwork_path(p), p)

    def test_what_ships_is_never_paperwork(self):
        for p in ("apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchNews.kt",
                  "apps/mobile/android/wear/src/debug/res/values/watch_news_probe.xml",
                  "apps/mobile/android/app/src/main/AndroidManifest.xml",
                  "apps/mobile/android/app/src/testimonials/x.kt", "apps/mobile/src/lib/whatsNew.ts",
                  "apps/dashboard/src/crm/logic/receiptDoc.ts", ".github/workflows/release-apk.yml",
                  ".github/workflows/play-upload.yml", ".github/workflows/ios-release.yml"):
            self.assertFalse(pg.is_paperwork_path(p), p)


class RoundLogs(unittest.TestCase):
    def test_matrix_is_read_from_the_plan_log(self):
        m = pg.matrix_from_plan_log("noise\n" + REAL_MATRIX_LINE + "\nmore noise\n")
        self.assertEqual([e["shard"] for e in m], ["0-canary", "1-history-routines", "2-gym-backup", "3-uat-a", "4-workout"])
        self.assertIsNone(pg.matrix_from_plan_log("no matrix here"))
        self.assertIsNone(pg.matrix_from_plan_log('x {"include": [broken'))

    def test_piece_parts(self):
        self.assertEqual(pg.piece_parts({"parts": "", "only": "u444 u401", "extra": ""}), {"u444", "u401"})
        self.assertEqual(pg.piece_parts({"parts": "none", "only": "", "extra": "u401 u199"}), {"u401", "u199"})

    def test_the_fail_fast_line_is_not_a_failure(self):
        self.assertEqual(pg.failed_lines(REAL_FAILED_LOG),
                         ["[qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log, ua2-failed.png)"])
        self.assertEqual(pg.failed_lines(REAL_CANCELLED_LOG), [])

    def test_the_retry_summary_line_is_not_a_failure(self):
        # R-1043, 0.84 default run 49088205412: a part that fails, retries and fails again ends with a summary line
        # that names no flow; the per-try lines above it name the flow and stay counted.
        log = ("2026-12-13T12:15:11Z [qa] PART UATR750B FAILED (uat-rel-r750-big-text.yaml: part-uatr750b.log)\n"
               "2026-12-13T12:40:02Z [qa] PART UATR750B FAILED (uat-rel-r750-big-text.yaml: part-uatr750b.log)\n"
               "2026-12-13T12:40:05Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n")
        self.assertEqual(pg.failed_lines(log),
                         ["[qa] PART UATR750B FAILED (uat-rel-r750-big-text.yaml: part-uatr750b.log)"] * 2)
        # Negative: a plain FAILED line with no flow is still reported (a runner fault is never hidden).
        self.assertEqual(pg.failed_lines("x [qa] PART U9 FAILED\n"), ["[qa] PART U9 FAILED"])


def rerun(listed, concl, again, log):
    """The parts of one piece that its log does not prove (R-1099: every finished log has its scan line)."""
    _, states, _ = pg.read_piece(listed, log if log is None else "Z [qa] SCAN CLEAN\n" + log, concl, again)
    return {p for p, s in states.items() if s not in pg.GOOD}


def round_need(run, pieces, matrix, logs):
    """The parts a round needs again, or None = a whole round. A green piece with no log here gets a real green one."""
    full = dict(logs)
    for e in matrix:
        s, parts = e["shard"], " ".join(sorted(pg.piece_parts(e)))
        if pieces.get(s) == ("success", False):
            full[s] = (logs.get(s) or "") + log_of(parts)
        elif logs.get(s):
            full[s] = logs[s] + "Z [qa] SCAN CLEAN\n"
    recs, named = pg.round_records(dict(run, id=1), (pieces, matrix, full))
    return None if named is None else named | {p for r in recs for p, s in r["states"].items() if s not in pg.GOOD}


class RoundParts(unittest.TestCase):
    """R-1069 (owner 16 Dec 2026): each part's newest result, read from the runner's own u-part end lines. Real round
    47228675128 (0.81.0): pieces 1 and 2 cancelled, piece 3 failed."""

    PIECE9 = {"shard": "9-uat-f", "parts": "none", "only": "", "extra": "u750 u702 u439 clip"}
    LOG9 = ("2026-12-16T01:00:00.1Z [qa] gate part U750 begins\n"
            "2026-12-16T01:20:00.1Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
            "2026-12-16T01:21:00.1Z [qa] gate part U702 begins\n"
            "2026-12-16T01:40:00.1Z [qa] FLAKY U702: failed on the first try, passed when the whole part ran again\n"
            "2026-12-16T01:41:00.1Z [qa] gate part U439 begins\n"
            "2026-12-16T01:44:00.1Z [qa] PART U439 PASSED on its first try\n"
            "2026-12-16T01:45:00.1Z [qa] gate part CLIP begins\n")
    END9 = ("2026-12-16T02:00:00.1Z [qa] PART CLIP FAILED TWICE (the first try is kept in try1/)\n"
            "2026-12-16T02:01:00.1Z [qa] status outside the u-parts: 0 (red u-parts: u750 clip)\n")
    OUT0 = "2026-12-16T02:01:00.1Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n"

    def setUp(self):
        self.matrix = pg.matrix_from_plan_log(REAL_MATRIX_LINE)

    def test_the_runner_prints_the_green_end_line_the_gate_reads(self):
        import flows_to_check as ftc
        runner = (ftc.QA / "run-device-qa.sh").read_text(encoding="utf-8")
        self.assertIn('then log "PART $up PASSED on its first try"; UPART=""; status=$prev; return 0; fi', runner)
        self.assertIn('log "FLAKY $up: failed on the first try', runner)
        self.assertIn('log "PART $up FAILED TWICE', runner)
        self.assertIn('log "NO RETRY $up: the first try', runner)
        # Critic round 2: A1, the run's end says whether anything outside the u-parts failed (a red u-part keeps the
        # run's own status as it was); A3, a part function the runner cannot find is red, on each try.
        self.assertIn('log "status outside the u-parts: $status (red u-parts:${UPART_REDS:- none})"', runner)
        self.assertEqual(runner.count('UPART_REDS="$UPART_REDS $n"; status=$prev'), 3)
        self.assertEqual(runner.count('[ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not '
                                      'found (exit 127)"; }'), 3)
        self.assertIn('log "PART $up PASSED on its first try (it never runs twice)"', runner)
        self.assertIn('log "NO RETRY $up: red on its only try', runner)
        # Critic round 3: a command or function the shell cannot find anywhere leaves a line; the run's end turns red.
        self.assertIn('command_not_found_handle() {\n  echo "[qa] COMMAND NOT FOUND: $1"', runner)
        self.assertIn('if [ -s "$OUT/not-found.txt" ]; then\n  status=1; log "COMMAND NOT FOUND in this run:', runner)
        self.assertLess(runner.index('rm -f "$OUT/not-found.txt"'), runner.index("\nupart() {"))
        self.assertLess(runner.index('if [ -s "$OUT/not-found.txt" ]'), runner.index('log "status outside the u-parts:'))
        line = "2026-12-16T01:00:00.1Z [qa] PART U782B PASSED on its first try\n"
        self.assertEqual(rerun(["u782b", "u750"], "failure", False, line + self.OUT0), {"u750"})

    def test_round_pieces_of_the_real_round(self):
        why, pieces = pg.round_pieces(REAL_JOBS, self.matrix, {})
        self.assertIsNone(why)
        self.assertEqual(pieces["3-uat-a"], ("failure", False))
        self.assertEqual(pieces["1-history-routines"], ("cancelled", False))
        jobs = [j for j in REAL_JOBS if j["name"] != "device-qa (4-workout)"]
        self.assertEqual(pg.round_pieces(jobs, self.matrix, {})[1]["4-workout"], ("unknown", False), "critic 4")
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        self.assertIsNotNone(pg.round_pieces(bad, self.matrix, {})[0])
        self.assertIsNotNone(pg.round_pieces(REAL_JOBS, None, {})[0])

    def test_only_a_upart_with_its_own_green_end_counts(self):
        listed = sorted(pg.piece_parts(self.PIECE9))
        # u750 red end; u702 FLAKY = passed; u439 green end; clip red end; the runner ended with nothing red outside.
        self.assertEqual(rerun(listed, "failure", False, self.LOG9 + self.END9), {"u750", "clip"})
        # A1: clip began and the runner stopped (no end-of-run line, so its crash scan never ran): every part again.
        self.assertEqual(rerun(listed, "failure", False, self.LOG9), set(listed))
        self.assertEqual(rerun(listed, "success", False, ""), set(listed), "R-1099: a green piece owes its lines too")
        self.assertEqual(rerun(listed, "success", False, log_of("u750 u702 u439 clip")), set())
        for concl, again, log in (("cancelled", False, self.LOG9), ("timed_out", False, self.LOG9),
                                  ("failure", True, self.LOG9), ("failure", False, None), ("success", True, "")):
            self.assertEqual(rerun(listed, concl, again, log), set(listed), (concl, again))
        # A round older than R-1069 prints no green end line: every part of its red piece runs again.
        old = "[qa] gate part U439 begins\n[qa] gate part U702 begins\n[qa] PART U750 FAILED TWICE (x)\n"
        self.assertEqual(rerun(listed, "failure", False, old), set(listed))
        no_retry = "[qa] gate part U702 begins\n[qa] NO RETRY U702: the first try showed an APP BUG\n"
        self.assertEqual(rerun(["u702"], "failure", False, no_retry), {"u702"})
        both = "[qa] PART U702 PASSED on its first try\n[qa] PART U702 FAILED TWICE (x)\n"
        self.assertEqual(rerun(["u702"], "failure", False, both), {"u702"}, "a red end always wins")

    def test_a_failure_outside_the_uparts_reruns_every_part(self):
        # Critic round 2, A1: upart() judged each part by its own status, so the green end lines held while the piece
        # was red for a reason outside every part. Only the run's own end line says whether that happened.
        listed = ["u439", "u702", "u750"]
        parts = ("Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
                 "Z [qa] PART U439 PASSED on its first try\nZ [qa] PART U702 PASSED on its first try\n")
        self.assertEqual(rerun(listed, "failure", False, parts + self.OUT0), {"u750"})
        crash = parts + ("Z FATAL EXCEPTION in com.mettleup.app (part-u439/logcat)\n"
                         "Z [qa] status outside the u-parts: 1 (red u-parts: u750)\n")
        self.assertEqual(rerun(listed, "failure", False, crash), set(listed), "the end-of-run crash scan")
        profile = ("Z [qa] PROFILE owner FAILED: font scale not set\n" + parts
                   + "Z [qa] status outside the u-parts: 1 (red u-parts: u750)\n")
        self.assertEqual(rerun(listed, "failure", False, profile), set(listed), "the phone set-up")
        self.assertEqual(rerun(listed, "failure", False, parts), set(listed), "the runner did not finish")
        self.assertEqual(rerun(listed, "failure", False, parts + self.OUT0 + self.OUT0), set(listed),
                         "two end lines are not one finished run")
        gone = parts.replace("PART U439 PASSED", "COMMAND NOT FOUND: tap_helper\nZ [qa] PART U439 PASSED")
        self.assertEqual(rerun(listed, "failure", False, gone + self.OUT0), set(listed),
                         "critic round 3: a helper the runner could not find inside u439")

    def test_a_red_chain_part_brings_only_what_its_log_does_not_prove(self):
        _, pieces = pg.round_pieces(REAL_JOBS, self.matrix, {})
        need = round_need({"conclusion": "failure"}, pieces, self.matrix, {})
        self.assertTrue(set(SHARD1.split()) <= need and set(SHARD2.split()) <= need and set(SHARD3.split()) <= need)
        one = {e["shard"]: ("success", False) for e in self.matrix}
        one["1-history-routines"] = ("failure", False)
        need = round_need({"conclusion": "failure"}, one, self.matrix, {"1-history-routines": "x"})
        self.assertEqual(need, set(SHARD1.split()), "no end lines: nothing is proven")
        need = round_need({"conclusion": "failure"}, one, self.matrix,
                          {"1-history-routines": log_of(SHARD1.replace(" link", ""), reds="link")})
        self.assertEqual(need, {"link"}, "D2: the chain parts with a green end line stay passed")

    def test_a_red_round_with_no_red_piece_needs_a_whole_round(self):
        green = {e["shard"]: ("success", False) for e in self.matrix}
        self.assertIsNone(round_need({"conclusion": "failure"}, green, self.matrix, {}), "critic 1")
        self.assertEqual(round_need({"conclusion": "success"}, green, self.matrix, {}), set())

    def test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary(self):
        def run(i, sha, ts, c="failure"):
            return {"id": i, "head_sha": sha, "conclusion": c, "run_attempt": 1, "status": "completed",
                    "head_commit": {"timestamp": ts}, "created_at": "2026-12-0%dT00:00:00Z" % i}
        old_green = run(1, "A", "2026-12-01T00:00:00Z", "success")
        red = run(2, "B", "2026-12-02T00:00:00Z")
        stopped = run(3, "C", "2026-12-03T00:00:00Z", "cancelled")
        late_on_old = run(4, "A", "2026-12-01T00:00:00Z")  # made last, but on older code
        read = lambda r: (REAL_JOBS, self.matrix, {})
        yes = lambda a, b: True
        base, info, cut, notes = pg.newest_round([old_green, red, stopped, late_on_old], "D", yes, read)
        self.assertEqual((base["id"], [r["id"] for r, _ in cut]), (2, [3]))
        self.assertIn("u444 u401 must pass again", notes[0])
        base, info, cut, _ = pg.newest_round([old_green], "D", yes, read)
        self.assertEqual((base["id"], cut), (1, []))
        self.assertIsNotNone(info, "R-1099: a green round is read too")
        self.assertEqual(pg.newest_round([old_green, red], "D", lambda a, b: a != "B", read)[0]["id"], 1)
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        base, _, _, notes = pg.newest_round([old_green, red], "D", yes, lambda r: (bad if r["id"] == 2 else REAL_JOBS, self.matrix, {}))
        self.assertEqual(base["id"], 1)
        self.assertTrue(any("build" in n for n in notes))

        def broken(r):
            raise OSError("api down")

        base, info, _, _ = pg.newest_round([old_green, red], "D", yes, broken)
        self.assertEqual(base["id"], 2)
        self.assertIn("api down", info)

    def test_reruns_pack_into_at_most_three_runs_side_by_side(self):
        self.assertEqual(pg.pack_runs([]), [])
        self.assertEqual(pg.pack_runs(["u1405real"]), ["u1405real"])
        self.assertEqual(pg.pack_runs(["u1405real", "u750"]), ["u750", "u1405real"], "the small server: a run of its own")
        self.assertEqual(pg.pack_runs(["u1422real", "u1405real", "u750"]), ["u750", "u1405real", "u1422real"],
                         "TF-688: one run for each of them; nobody tried two of them on one small server")
        self.assertEqual(pg.pack_runs(["j", "c", "u750"], k=3), ["c,j", "u750"])
        runs = pg.pack_runs(["uatc", "u725", "u344", "u701", "u942", "w"], k=3)
        self.assertEqual(len(runs), 3)
        self.assertEqual(runs[0], "uatc")  # the longest part opens the first run
        self.assertEqual(sorted(p for r in runs for p in r.split(",")), sorted(["uatc", "u725", "u344", "u701", "u942", "w"]))
        big = ["uatc", "u725", "u344", "u788", "u792", "u366", "u952", "u673", "u576", "u782", "u194", "u454", "u891"]
        self.assertIsNone(pg.pack_runs(big, k=1), "one run over 240 min: a whole round instead")
        self.assertIsNotNone(pg.pack_runs(big, k=3), "three runs of ~116 min")

    def test_github_pro_allows_six_reruns_per_phone(self):
        # machine-wait (F406 change 10): GitHub Pro runs 40 jobs at once (18 Dec 2026); 6 re-runs per phone keep
        # the share of the account that 3 of 20 had
        self.assertEqual(pg.RERUN_RUNS, 6)
        big = ["uatc", "u725", "u344", "u788", "u792", "u366", "u952", "u673", "u576", "u782", "u194", "u454", "u891"]
        runs = pg.pack_runs(big)
        self.assertIsNotNone(runs)
        self.assertTrue(1 <= len(runs) <= 6, runs)
        self.assertEqual(sorted(p for r in runs for p in r.split(",")), sorted(big))


class IosRound(unittest.TestCase):
    """What one iPhone run proves (R-1099 2.2). The lines are those of real run 50984956156 (22 Dec 2026) and of the
    verdict step of ios.yml, which prints one line for each name."""

    LOG = ("2026-12-16T01:00:00.1234567Z launch ,ios-first-screens,ios-save-to-gallery,ios-rest-alert,\n"
           "2026-12-16T01:00:00.2234567Z gym ,ios-gate-qr,ios-share-r858,ios-r783-cards,ios-r862-help,ios-r878-camera,\n"
           "2026-12-16T01:00:00.3234567Z plus ,ios-r899-plus,\n")

    def test_groups_are_read_from_the_build_log(self):
        g = pg.ios_groups_from_log(self.LOG)
        self.assertEqual(sorted(g), ["gym", "launch", "plus"])
        self.assertEqual(g["plus"], ["ios-r899-plus"])

    def test_the_verdict_lines_say_what_each_name_did(self):
        names = ["ios-first-screens", "ios-rest-alert", "ios-save-to-gallery"]
        real = ("2026-12-22T07:28:26.9963680Z ok      ios-rest-alert\n"  # one of the four files of the name
                "2026-12-22T07:33:24.4470550Z ##[error]ios-rest-alert-closed failed (exit 1), see maestro-x.log\n"
                "2026-12-22T07:37:38.8714290Z ### Verdict (every flow), group launch\n"
                "2026-12-22T07:37:38.8715480Z - FAILED: ios-rest-alert (step rest_alert_flows), log maestro-x*.log\n")
        why, states, finds = pg.read_ios_group(names, real + "ok      ios-first-screens\n", "failure")
        self.assertEqual((why, finds), (None, []))
        self.assertEqual(states, {"ios-first-screens": "green", "ios-rest-alert": "red", "ios-save-to-gallery": "none"},
                         "no line = not proven")
        cut = real.splitlines()[0]  # the job stopped after the first file
        for c in ("timed_out", "failure"):
            why, states, _ = pg.read_ios_group(names, cut, c)
            self.assertTrue(why)
            self.assertEqual(set(states.values()), {"none"})

    def test_a_flow_file_counts_for_its_name(self):
        def read(names, word, flow, c="success"):
            return pg.read_ios_group(names, ios_log(names, extra=f"{word} {flow}\n"), c)[1]
        self.assertEqual(read(["ios-r866", "ios-r917"], "FLAKY", "ios-r866-verify"),
                         {"ios-r866": "flaky", "ios-r917": "green"})
        self.assertEqual(read(["ios-r866", "ios-r917"], "FAILED TWICE", "ios-r917-join"),
                         {"ios-r866": "green", "ios-r917": "red"})
        self.assertEqual(read(["ios-r899-plus"], "FLAKY", "f438b-routine"), {"ios-r899-plus": "flaky"},
                         "a file on no list is never lost")

    def test_a_group_that_proves_nothing(self):
        for log, c, again in ((None, "cancelled", False), (ios_log(["ios-r866"]), "cancelled", False),
                              (ios_log(["ios-r866"]), "failure", False), (ios_log(["ios-r866"]), "success", True)):
            why, states, _ = pg.read_ios_group(["ios-r866"], log, c, again)
            self.assertTrue(why)
            self.assertEqual(states, {"ios-r866": "none"})

    def test_a_crash_line_is_found_and_the_printed_script_is_not(self):
        def finds(line):
            return pg.read_ios_group(["ios-r866"], ios_log(["ios-r866"], extra=line + "\n"))[2]
        at = "2026-12-22T07:00:00.1Z "
        for line in ("##[error]MettleUp crashed: crash report MettleUp-2026-12-22-070000.ips",
                     "##[error]MettleUp crashed during Save to phone gallery: x (crash reports in the artifact).",
                     "MettleUp crashed after launch: the flows after it did not run (crash reports in the artifact).",
                     "##[error]MettleUp is not running 40 s after launch (crash?). See crash reports in the artifact."):
            self.assertEqual([k for k, _ in finds(at + line)], ["crash"], line)
        self.assertEqual(finds(at + '\x1b[36;1m[ "${CRASHED:-0}" = 1 ] && { echo "::error::MettleUp crashed (x)"; }\x1b[0m'), [])
        self.assertEqual(finds(at + "##[warning]MettleUp is not running after Save to phone gallery, but there is no "
                                    "crash report"), [])

    def test_ios_yml_prints_the_lines_the_check_reads(self):
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".github", "workflows", "ios.yml"), encoding="utf-8") as f:
            text = f.read()
        verdict = text[text.index("- name: Verdict (every flow)"):text.index("\n  screens:")]
        self.assertIn('echo "### Verdict (every flow), group ${{ matrix.group }}"', verdict)
        self.assertIn('echo "- FAILED: $flow (step $sid), log $log"', verdict)
        self.assertIn('echo "ok      $n"', verdict)
        self.assertIn('echo "::error::MettleUp crashed: crash report $(basename "$f")"', text)
        import flows_to_check as ftc
        for n in ftc.IOS_TRIAL:
            self.assertRegex(verdict, r'"\w+\|' + n + r"\|", "every name has its row in the verdict step")

    def test_a_cancelled_job_with_no_log_counts_as_unread(self):
        # Build find, 17 Dec 2026 (run 49818635680): four check groups cancelled before a runner took them have no
        # log. A cancelled or skipped job's missing log is None (its names or parts run again); a failed job's
        # missing log still blocks (critic 9: the gate names the round as unreadable).
        import io
        import urllib.error
        saved = pg.job_log
        self.addCleanup(lambda: setattr(pg, "job_log", saved))

        def gone(job_id):
            raise urllib.error.HTTPError("u", 404, "The specified blob does not exist.", {}, io.BytesIO(b""))
        pg.job_log = gone
        self.assertIsNone(pg.job_log_or_none({"id": 1, "conclusion": "cancelled"}))
        self.assertIsNone(pg.job_log_or_none({"id": 1, "conclusion": "skipped"}))
        with self.assertRaises(urllib.error.HTTPError):
            pg.job_log_or_none({"id": 1, "conclusion": "failure"})
        self.assertEqual(rerun(["u1", "u2"], "cancelled", False, None), {"u1", "u2"})


def ios_log(ok=(), red=(), extra=""):
    """A group job's log: `extra` (what the flows print), then the verdict step."""
    return (extra + "### Verdict (every flow), group g\n" + "".join(f"- FAILED: {n} (step s), log x\n" for n in red)
            + "".join(f"ok      {n}\n" for n in ok))


RUNNER_OLD = """#!/bin/bash
log() {
  echo "[qa] $*"
}
install_app() {
  adb install app.apk
}
upart() {  # $1 = u-part name, $2 = its function
  local n="$1" fn="${2:-part_$1}"
  "$fn"
}
OLD_PARTS="a b"
GATE_PARTS="u461 u702 uat"
part_u461() {
  log "u461 starts"
  u461_helper
}
u461_helper() {
  log "u461 helper"
}
part_u702() {
  log "u702"
}
part_uat() {
  part_u702
}
install_app
if qa_runs a; then
  log "part a"
fi
qa_runs u461 && ! qa_runs uat && { upart u461 part_u461; }
qa_runs u702 && ! qa_runs uat && { upart u702 part_u702; }
qa_runs uat && part_uat
"""


class RunnerScope(unittest.TestCase):
    """R-1069 D15 (owner, 17 Dec 2026: "if it keeps changing the test runner ... we are back into the full runs again
    and again. So let's ensure that's not happening"): a runner edit re-runs only the parts its lines belong to."""

    def scope(self, new, old=RUNNER_OLD):
        import difflib
        import release_scope as rs
        patch = "\n".join(difflib.unified_diff(old.splitlines(), new.splitlines(), "a", "b", n=0, lineterm=""))
        return rs.runner_scope(patch, old, new)

    def test_a_new_part_reruns_only_that_part(self):
        new = RUNNER_OLD.replace('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u461 u702 u1051 uat"').replace(
            "install_app\n", 'part_u1051() {\n  log "u1051"\n}\ninstall_app\n').replace(
            "qa_runs uat && part_uat", "qa_runs u1051 && ! qa_runs uat && { upart u1051 part_u1051; }\n"
                                       "qa_runs uat && part_uat")
        r = self.scope(new)
        self.assertEqual((r["parts"], r["shared"]), ({"u1051"}, []))
        self.assertGreaterEqual(r["part_only"], 1)

    def test_one_parts_lines_rerun_only_that_part(self):
        r = self.scope(RUNNER_OLD.replace('log "u461 starts"', 'log "u461 starts again"'))
        self.assertEqual((r["parts"], r["shared"], r["part_only"], r["shared_n"]), ({"u461"}, [], 1, 0))

    def test_a_helper_only_one_part_calls_counts_as_that_part(self):
        self.assertEqual(self.scope(RUNNER_OLD.replace('log "u461 helper"', 'log "u461 helper 2"'))["parts"], {"u461"})

    def test_a_uat_chain_call_line_is_the_part_it_calls(self):
        new = RUNNER_OLD.replace("part_uat() {\n  part_u702\n}", "part_uat() {\n  part_u702\n  part_u461\n}")
        self.assertEqual(self.scope(new)["parts"], {"u461"}, "never the whole uat chain")

    def test_a_changed_or_removed_start_line_is_shared(self):
        # Critic round 2, A3: each of these can stop a part from running while every partial run of it stays green;
        # only a whole round's part check shows it. ("! qa_runs uat" is not part uat: the new-part test above.)
        for old, new in (("{ upart u702 part_u702; }", "{ upart u702 part_u702 || true; }"),
                         ("qa_runs u702 && ! qa_runs uat && { upart u702 part_u702; }\n", ""),
                         ("if qa_runs a; then", 'if qa_runs a && [ -n "${X:-}" ]; then'),
                         ("part_u461() {", "part_u461b() {")):  # renamed: its call finds no function (exit 127)
            r = self.scope(RUNNER_OLD.replace(old, new))
            self.assertTrue(r["shared"], new or old)
            self.assertEqual(r["shared_n"], 1, new or old)

    def test_the_uat_chain_is_asked_as_uatc_never_uat(self):
        # Critic round 2, B1: only=uat runs the chain AND every u-part (hours); a whole round runs the chain as uatc.
        old = (RUNNER_OLD.replace("part_uat() {\n  part_u702\n}",
                                  'part_uat() {\n  part_uat_core\n  part_u702\n}\npart_uat_core() {\n  core_helper\n}\n'
                                  'core_helper() {\n  log "core"\n}')
               .replace('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u461 u702 uat uatc"')
               .replace("qa_runs uat && part_uat", 'qa_runs uat && part_uat\n'
                        'qa_runs uatc && ! qa_runs uat && { log "gate part UATC begins"; part_uat_core; }'))
        for a, b in (('log "core"', 'log "core 2"'),
                     ("part_uat() {\n  part_uat_core\n", "part_uat() {\n  log x\n  part_uat_core\n")):
            r = self.scope(old.replace(a, b), old)
            self.assertEqual((r["parts"], r["shared"]), ({"uatc"}, []), b)

    def test_a_runner_diff_git_could_not_give_is_shared(self):
        # Critic round 2, B4: release_scope.git() returns "" on an error; no diff must never mean "no change".
        import release_scope as rs
        for patch, old, new in (("", RUNNER_OLD, RUNNER_OLD + "x\n"), ("@@ -1 +1 @@\n-a\n+b\n", "", RUNNER_OLD),
                                ("@@ -1 +1 @@\n-a\n+b\n", RUNNER_OLD, "")):
            self.assertTrue(rs.runner_scope(patch, old, new)["shared"], (patch, len(old), len(new)))

    def test_shared_lines_need_the_whole_round_and_name_them(self):
        for old, new in (("adb install app.apk", "adb install -r app.apk"),            # install (shared)
                         ("install_app\nif", "install_app\nsleep 5\nif"),               # a top-level wait
                         ('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u702 u461 uat"')):  # list order moved
            r = self.scope(RUNNER_OLD.replace(old, new))
            self.assertTrue(r["shared"], new)
            self.assertEqual(r["shared_n"], 1, new)
        # A helper a few parts call counts for each of them (the real upart() has more than RUNNER_PARTS_MAX callers).
        r = self.scope(RUNNER_OLD.replace('local n="$1" fn="${2:-part_$1}"', 'local n="$1" fn="$2"'))
        self.assertEqual((r["parts"], r["shared"]), ({"u461", "u702"}, []))

    def test_a_function_nothing_calls_and_a_helper_many_parts_call_are_shared(self):
        self.assertTrue(self.scope(RUNNER_OLD.replace("install_app\n", 'orphan() {\n  log x\n}\ninstall_app\n',
                                                      1))["shared"], "only a name built at run time reaches it")
        many = "".join(f'part_u9{i:02d}() {{\n  common\n}}\nqa_runs u9{i:02d} && {{ upart u9{i:02d} part_u9{i:02d}; }}\n'
                       for i in range(13))
        old = RUNNER_OLD + 'common() {\n  log "c"\n}\n' + many
        import release_scope as rs
        self.assertGreater(13, rs.RUNNER_PARTS_MAX)
        self.assertTrue(self.scope(old.replace('log "c"', 'log "c2"'), old)["shared"])

    def test_comments_and_blank_lines_change_nothing(self):
        r = self.scope(RUNNER_OLD.replace("install_app\n", "# a note\n\ninstall_app\n", 1))
        self.assertEqual((r["parts"], r["shared"], r["comments"]), (set(), [], 1))

    def test_the_real_runner_reads(self):
        import flows_to_check as ftc
        import release_scope as rs
        text = (ftc.QA / "run-device-qa.sh").read_bytes().decode("utf-8")  # no newline translation (_lines)
        regions = rs.runner_regions(text)
        lines = rs._lines(text)
        self.assertEqual(len(regions), len(lines))
        self.assertEqual(len(lines), text.count("\n"))
        uparts = [i for i, l in enumerate(lines) if l.startswith("qa_runs u") and "{ upart " in l]
        self.assertGreater(len(uparts), 30)
        for i in uparts:
            self.assertEqual(regions[i][0], "part", lines[i])
            self.assertNotIn("uat", regions[i][1], lines[i])
        names = rs.runner_part_names(text)
        self.assertTrue({p.lower() for p in ftc.expected_order()} <= names)

    def test_lines_are_counted_as_git_counts_them(self):
        # Replay of 9a76c3528 (17 Dec 2026): a literal CR inside a line split it in two, so a changed line further
        # down was read one line off per CR and could land in the part before it.
        import difflib
        import release_scope as rs
        old = RUNNER_OLD.replace('log "u461 helper"', "x=$(echo a | tr -d '\r') y=$(echo b | tr -d '\r')")
        new = old.replace('log "u702"', 'log "u702 b"')
        patch = "\n".join(difflib.unified_diff(old.split("\n"), new.split("\n"), "a", "b", n=0, lineterm=""))
        self.assertEqual(rs.runner_scope(patch, old, new)["parts"], {"u702"})

    def test_decide_asks_only_for_the_parts_and_never_for_journeys_or_iphone(self):
        import release_scope as rs
        cfg, rep = rs.load_areas(), {"parts": [], "flows": {}, "broad": [], "unmapped": [], "ios": []}
        part_only = self.scope(RUNNER_OLD.replace('log "u702"', 'log "u702 b"'))
        d = rs.decide([rs.RUNNER], cfg, rep, {}, runner=part_only)
        self.assertEqual((d["whole"], d["parts"], d["journeys"], d["ios_whole"]), ([], ["u702"], [], []))
        self.assertEqual(d["runner"]["parts"], ["u702"])
        shared = self.scope(RUNNER_OLD.replace("adb install app.apk", "adb install -r app.apk"))
        d = rs.decide([rs.RUNNER], cfg, rep, {}, runner=shared)
        self.assertTrue(d["whole"] and rs.RUNNER in d["whole"][0])
        self.assertEqual((d["journeys"], d["ios_whole"]), ([], []))
        self.assertTrue(rs.decide([rs.RUNNER], cfg, rep, {})["whole"], "no runner scope: a whole run, as before")
        self.assertTrue(rs.decide(["apps/mobile/src/db/repos/sets.ts"], cfg, rep, {})["whole"], "still works")


class ReportJob(unittest.TestCase):
    """R-1069 D5 (owner, 17 Dec 2026: "why a whole run is needed when the newest whole run broke only in its final
    report step? ... let's ensure that's not happening"): a failed report job re-runs only the parts it names."""

    M = [{"shard": "8-x", "parts": "u750 u439", "only": "", "extra": ""},
         {"shard": "9-y", "parts": "u702 u461", "only": "", "extra": ""},
         {"shard": "10-z", "parts": "u344 u355", "only": "", "extra": ""}]
    GREEN = {"8-x": ("success", False), "9-y": ("success", False), "10-z": ("success", False)}
    RED = {"conclusion": "failure"}
    OK = "Z shard check: every shard finished green and ran every part of the whole run (120 parts) and its extras\n"
    # A real report job log (round 49954327954, report job 154086105022, 17 Dec 2026): its two check steps as the jobs
    # API gives them, with the script lines GitHub prints before each step's output (env lines left out).
    REAL = "\n".join([
        "2026-12-17T06:04:59.5824187Z ##[group]Run [ -f qa-labels/labels.json ] || exit 0",
        "2026-12-17T06:04:59.5824669Z \x1b[36;1m[ -f qa-labels/labels.json ] || exit 0\x1b[0m",
        "2026-12-17T06:04:59.5825242Z \x1b[36;1mn=$(python3 -c 'import json; print(json.load(open(\"qa-labels/labels.json\"))"
        ".get(\"resets\", 0))')\x1b[0m",
        "2026-12-17T06:04:59.5825823Z \x1b[36;1mecho \"start-state resets in this round: $n\"\x1b[0m",
        "2026-12-17T06:04:59.5826517Z \x1b[36;1m[ \"$n\" -le 2 ] || { echo \"::error::$n start-state resets in this round "
        "(more than 2): parts keep starting away from the home tabs\"; exit 1; }\x1b[0m",
        "2026-12-17T06:04:59.5859650Z shell: /usr/bin/bash -e {0}",
        "2026-12-17T06:04:59.5860505Z ##[endgroup]",
        "2026-12-17T06:04:59.6117172Z start-state resets in this round: 1",
        "2026-12-17T06:04:59.6177479Z ##[group]Run if [ -n \"\" ]; then",
        "2026-12-17T06:04:59.6177859Z \x1b[36;1mif [ -n \"\" ]; then\x1b[0m",
        "2026-12-17T06:04:59.6178288Z \x1b[36;1m  echo \"Partial run: one piece; its own job decides the result.\"\x1b[0m",
        "2026-12-17T06:04:59.6178744Z \x1b[36;1m  [ \"failure\" = \"success\" ]\x1b[0m",
        "2026-12-17T06:04:59.6179076Z \x1b[36;1melse\x1b[0m",
        "2026-12-17T06:04:59.6179509Z \x1b[36;1m  python3 scripts/ci/qa_shards.py check qa-out \"\" | tee qa-out/shard-check.txt"
        "\x1b[0m",
        "2026-12-17T06:04:59.6180032Z \x1b[36;1m  [ \"${PIPESTATUS[0]}\" -eq 0 ] || exit 1\x1b[0m",
        "2026-12-17T06:04:59.6180560Z \x1b[36;1m  [ \"failure\" = \"success\" ] || { echo \"::error::A shard failed (see its "
        "summary).\"; exit 1; }\x1b[0m",
        "2026-12-17T06:04:59.6181048Z \x1b[36;1mfi\x1b[0m",
        "2026-12-17T06:04:59.6209901Z shell: /usr/bin/bash -e {0}",
        "2026-12-17T06:04:59.6210753Z ##[endgroup]",
        "2026-12-17T06:04:59.6530404Z SHARD CHECK FAILED: shard 8-uat-e ended with a failure (parts=none extra=u482 u709 "
        "u344 u436 u858 u878 u203 u729 u705 upic status=1 stopped=fail-fast)",
        "2026-12-17T06:04:59.6577579Z ##[error]Process completed with exit code 1.", ""])

    def test_a_part_that_never_ran_reruns_only_that_part(self):
        log = "2026-12-17T01:00:00.1Z SHARD CHECK FAILED: parts never run: u702\n"
        self.assertEqual(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), {"u702"})

    def test_resets_rerun_every_part_of_each_piece_that_had_one(self):
        log = ("Z start-state resets in this round: 3\n"
               "Z ##[error]3 start-state resets in this round (more than 2): parts keep starting away\n" + self.OK)
        logs = {pg.REPORT_LOG: log, "8-x": "Z [qa] START-STATE RESET 1: f did not begin on the home tabs\n",
                "9-y": "Z [qa] START-STATE RESET 1: g did not begin\nZ [qa] START-STATE RESET 2: h did not begin\n",
                "10-z": "Z [qa] PART U344 PASSED on its first try\n"}
        self.assertEqual(round_need(self.RED, self.GREEN, self.M, logs), {"u750", "u439", "u702", "u461"})
        self.assertIsNone(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log.replace(self.OK, "")}),
                          "resets with no part check (an older round): only a whole round can tell")

    def test_a_red_piece_and_a_part_that_never_ran_in_a_green_piece(self):
        pieces = dict(self.GREEN, **{"8-x": ("failure", False)})
        logs = {"8-x": "Z [qa] PART U750 FAILED TWICE (x)\nZ [qa] PART U439 PASSED on its first try\n"
                       "Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n",
                pg.REPORT_LOG: "Z ##[error]A shard failed (see its summary).\n"
                               "Z SHARD CHECK FAILED: shard 8-x ended with a failure (status=1)\n"
                               "Z SHARD CHECK FAILED: parts never run: u461\n"}
        self.assertEqual(round_need(self.RED, pieces, self.M, logs), {"u750", "u461"})

    def test_a_green_piece_with_wrong_evidence_reruns_all_its_parts(self):
        log = "Z SHARD CHECK FAILED: shard 10-z has no shard-done.txt (it did not finish, or its evidence is missing)\n"
        self.assertEqual(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), {"u344", "u355"})

    def test_a_red_piece_whose_parts_all_passed_reruns_all_its_parts(self):
        log = ("Z [qa] PART U439 PASSED on its first try\nZ [qa] PART U750 PASSED on its first try\n"
               "Z [qa] START-STATE RESETS FAILED: 3 resets on this emulator (more than 2)\n")
        self.assertEqual(rerun(["u439", "u750"], "failure", False, log), {"u439", "u750"})

    def test_an_unknown_report_cause_needs_a_whole_round(self):
        for log in ("Z ##[error]Unable to download artifact(s): Artifact not found\n",
                    "Z SHARD CHECK FAILED: part u9 is in more than one shard\n"):
            self.assertIsNone(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), log)

    def test_the_printed_step_script_is_not_the_part_check(self):
        # Critic round 2, A2: GitHub prints each step's script in the job log, so "A shard failed (see its summary)"
        # is there whenever the step started; only the part check's own output says it ran.
        m = [{"shard": "8-uat-e", "parts": "none", "only": "", "extra": "u482 u709"},
             {"shard": "9-y", "parts": "u702 u461", "only": "", "extra": ""}]
        pieces = {"8-uat-e": ("failure", False), "9-y": ("success", False)}
        steps = {s: "success" for s in pg.EVIDENCE_STEPS}
        self.assertEqual(pg.report_red_parts(self.REAL, pieces, m, {pg.REPORT_STEPS: steps}), set(),
                         "the real check ran and named only the red piece (left to piece_red_parts)")
        script_only = "\n".join(l for l in self.REAL.splitlines() if "SHARD CHECK FAILED" not in l)
        self.assertIn("A shard failed (see its summary)", script_only)
        self.assertIsNone(pg.report_red_parts(script_only, pieces, m, {pg.REPORT_STEPS: steps}),
                          "the check printed nothing (Checkout failed, qa_shards.py crashed): a whole round")
        self.assertIsNone(pg.RESETS_RED.search(self.REAL), "the printed '$n start-state resets' is no count")

    def test_evidence_that_did_not_arrive_needs_a_whole_round(self):
        # Critic round 2, B2: after a failed download or gather the check names every shard and every part: no cause.
        steps = {s: "success" for s in pg.EVIDENCE_STEPS}
        one = "Z SHARD CHECK FAILED: parts never run: u702\n"
        self.assertEqual(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: steps}),
                         {"u702"})
        for s in pg.EVIDENCE_STEPS:
            bad = dict(steps, **{s: "failure"})
            self.assertIsNone(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: bad}), s)
        self.assertIsNone(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: {}}),
                          "a renamed step: no proof the evidence arrived")
        gone = "".join(f"Z SHARD CHECK FAILED: shard {e['shard']} has no shard-done.txt (it did not finish, or its "
                       "evidence is missing)\n" for e in self.M) + "Z SHARD CHECK FAILED: parts never run: u344 u355\n"
        self.assertIsNone(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: gone, pg.REPORT_STEPS: steps}))
        # Critic round 3: the canary and affected pieces are no shards of the part check: never a shard-done line.
        m0 = [{"shard": "0-canary", "parts": "", "only": "u444 u401", "extra": ""},
              {"shard": "0-affected", "parts": "", "only": "u750", "extra": ""}] + self.M
        g0 = dict(self.GREEN, **{"0-canary": ("success", False), "0-affected": ("success", False)})
        self.assertIsNone(round_need(self.RED, g0, m0, {pg.REPORT_LOG: gone, pg.REPORT_STEPS: steps}))

    def test_the_report_job_has_the_steps_the_gate_reads(self):
        import flows_to_check as ftc
        wf = (ftc.QA.parents[2] / ".github" / "workflows" / "qa-device.yml").read_text(encoding="utf-8")
        rep = wf[wf.index("\n  report:"):]
        for s in pg.EVIDENCE_STEPS:
            self.assertIn(f"- name: {s}\n", rep)
        self.assertIn("- name: Every shard green, every part run\n        if: ${{ !cancelled() }}\n", rep, "C3")

    def test_an_upload_failure_after_the_checks_passed_needs_nothing(self):
        log = "Z start-state resets in this round: 1\n" + self.OK + "Z ##[error]Failed to upload the artifact\n"
        self.assertEqual(round_need(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), set())

    def test_round_reader_reads_the_report_and_every_piece_on_resets(self):
        saved = {n: getattr(pg, n) for n in ("run_jobs", "job_log", "matrix_from_plan_log")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        jobs = [{"id": 1, "name": "plan", "conclusion": "success"}, {"id": 2, "name": "build", "conclusion": "success"},
                {"id": 3, "name": "device-qa (8-x)", "conclusion": "success"},
                {"id": 4, "name": "device-qa (9-y)", "conclusion": "success"},
                {"id": 5, "name": "report", "conclusion": "failure"}]
        texts = {1: "plan", 3: "[qa] START-STATE RESET 1: f\n", 4: "",
                 5: "##[error]3 start-state resets in this round (more than 2): x\n" + self.OK}
        read = []
        pg._ROUNDS.clear()
        self.addCleanup(pg._ROUNDS.clear)
        pg.run_jobs = lambda rid: jobs
        pg.matrix_from_plan_log = lambda log: self.M[:2]
        pg.job_log = lambda jid: read.append(jid) or texts[jid]
        _, _, logs = pg.round_reader({"id": 9, "conclusion": "failure"})
        self.assertEqual(sorted(k for k in logs), sorted([pg.REPORT_LOG, pg.REPORT_STEPS, "8-x", "9-y"]))
        texts[5] = "##[error]A shard failed (see its summary).\n"
        read.clear()
        pg._ROUNDS.clear()
        _, _, logs = pg.round_reader({"id": 9, "conclusion": "failure"})
        self.assertEqual((sorted(logs), sorted(read)), (sorted(["8-x", "9-y", pg.REPORT_LOG, pg.REPORT_STEPS]), [1, 3, 4, 5]),
                         "R-1099: every piece is read, for its scan and end lines")
        jobs[4]["conclusion"] = "success"
        pg._ROUNDS.clear()
        self.assertEqual(sorted(pg.round_reader({"id": 9, "conclusion": "success"})[2]), ["8-x", "9-y"])
        # B5 (critic round 2): the wait's later passes read nothing again; a new attempt is read afresh.
        read.clear()
        pg.round_reader({"id": 9, "conclusion": "success"})
        self.assertEqual(read, [], "same run, same attempt: read once")
        self.addCleanup(setattr, pg, "api", pg.api)
        pg.api = lambda path: {"jobs": jobs}
        pg.round_reader({"id": 9, "run_attempt": 2, "conclusion": "success"})
        self.assertEqual(read, [1, 3, 4], "'Re-run failed jobs' made attempt 2: read again")

    def test_a_failed_report_step_the_log_does_not_explain_needs_a_whole_round(self):
        # Critic round 3: the reset step can fail before it prints its count (a bad labels.json); the part check's
        # own green line then explains nothing.
        steps = {s: "success" for s in pg.EVIDENCE_STEPS + ("Why the round failed", pg.RESET_STEP) + pg.MAY_FAIL_STEPS}
        logs = {"8-x": "Z [qa] START-STATE RESET 1: f\n", "9-y": "", "10-z": ""}
        count = ("Z start-state resets in this round: 3\n"
                 "Z ##[error]3 start-state resets in this round (more than 2): parts keep starting away\n")
        reset_red = dict(steps, **{pg.RESET_STEP: "failure"})
        self.assertEqual(round_need(self.RED, self.GREEN, self.M,
                                            dict(logs, **{pg.REPORT_LOG: count + self.OK, pg.REPORT_STEPS: reset_red})),
                         {"u750", "u439"}, "the reset step failed with its count: its pieces again")
        self.assertIsNone(round_need(self.RED, self.GREEN, self.M,
                                             dict(logs, **{pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: reset_red})),
                          "the reset step failed with no count line")
        for s in ("Why the round failed", "Set up job", "Complete job"):
            bad = dict(steps, **{s: "failure"})
            self.assertIsNone(round_need(self.RED, self.GREEN, self.M,
                                                 {pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: bad}), s)
        for s in pg.MAY_FAIL_STEPS:
            ok = dict(steps, **{s: "failure"})
            self.assertEqual(round_need(self.RED, self.GREEN, self.M,
                                                {pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: ok}), set(), s)

    def test_a_report_job_that_did_not_fail_or_pass_needs_a_whole_round(self):
        # Critic round 3: a report job that timed out, was cancelled or is missing never ran its part check, so a
        # red piece alone does not say which parts never ran.
        saved = {n: getattr(pg, n) for n in ("run_jobs", "job_log", "matrix_from_plan_log")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(pg._ROUNDS.clear)
        pg.matrix_from_plan_log = lambda log: self.M
        red8 = ("Z [qa] PART U750 FAILED TWICE (x)\nZ [qa] PART U439 PASSED on its first try\n"
                "Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n")
        pg.job_log = lambda jid: {1: "plan", 3: red8}.get(jid, "")
        pieces = dict(self.GREEN, **{"8-x": ("failure", False)})
        for i, rep in enumerate(({"conclusion": "timed_out"}, {"conclusion": "cancelled"}, None)):
            jobs = [{"id": 1, "name": "plan", "conclusion": "success"},
                    {"id": 3, "name": "device-qa (8-x)", "conclusion": "failure"}]
            if rep is not None:
                jobs.append(dict(rep, id=5, name="report", steps=[{"name": "Checkout", "conclusion": "success"}]))
            pg.run_jobs = lambda rid, jobs=jobs: jobs
            _, matrix, logs = pg.round_reader({"id": 20 + i, "conclusion": "failure"})
            self.assertEqual(logs[pg.REPORT_LOG], "", rep)
            self.assertIsNone(round_need({"conclusion": "failure"}, pieces, matrix, logs), rep)
        pg.run_jobs = lambda rid: [{"id": 1, "name": "plan", "conclusion": "success"},
                                   {"id": 3, "name": "device-qa (8-x)", "conclusion": "failure"},
                                   {"id": 5, "name": "report", "conclusion": "success"}]
        _, matrix, logs = pg.round_reader({"id": 30, "conclusion": "failure"})
        self.assertNotIn(pg.REPORT_LOG, logs, "a green report job: the pieces alone")
        self.assertEqual(round_need({"conclusion": "failure"}, pieces, matrix, logs), {"u750"})
class G5Review(unittest.TestCase):
    """Fresh code review G5 of R-1050 (13 Dec 2026)."""

    def setUp(self):
        import release_scope as rs
        self.cfg = rs.load_areas()
        saved = {n: getattr(pg, n) for n in ("api", "only_paperwork", "say")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        pg.say = lambda m: None
        pg._HEADS.clear()

    def test_paperwork_heads_walk_stops_at_the_first_code_commit(self):
        parents = {"R": "V", "V": "C", "C": "X"}
        pg.api = lambda path: {"parents": [{"sha": parents[path.rsplit("/", 1)[-1]]}]}
        pg.only_paperwork = lambda base, head, build_check=False: build_check and base in ("V",)
        self.assertEqual(pg.paperwork_heads("R"), ["R", "V"])

    def heads_over(self, *files):
        """The release R on top of the tested commit T, with these files changed between them."""
        def api(path):
            if "/compare/" in path:
                base = path.rsplit("/", 1)[-1].split("...")[0]
                return {"status": "ahead", "ahead_by": 1, "files": [
                    {"filename": f, "status": "modified"} for f in (files if base == "T" else ("apps/mobile/src/a.ts",))]}
            return {"parents": [{"sha": {"R": "T", "T": "old"}[path.rsplit("/", 1)[-1]]}]}
        pg.api = api
        return pg.paperwork_heads("R")

    def test_a_change_of_this_check_keeps_the_round_before_it(self):
        """26 Dec 2026: the check changed on top of 9d3bb1607, and its full round of that morning would count nowhere."""
        self.assertEqual(self.heads_over(*pg.CHECK_ITSELF, "docs/LANDING.md"), ["R", "T"])
        self.assertFalse(any(pg.is_build_paperwork_path(f) for f in pg.CHECK_ITSELF), "ci.yml must still test them")

    def test_any_other_script_or_app_file_beside_it_drops_the_round(self):
        for f in ("scripts/ci/release_scope.py", "scripts/ci/qa_shards.py", "scripts/ci/release_areas.json",
                  "scripts/ci/must_pass.json", "apps/mobile/src/phone_gate.py", "scripts/phone_gate.py",
                  "apps/mobile/qa/run-device-qa.sh", "apps/mobile/src/a.ts", "apps/mobile/android/app/build.gradle",
                  ".github/workflows/qa-device.yml", "apps/mobile/test/a.test.ts"):
            pg._HEADS.clear()
            self.assertEqual(self.heads_over("scripts/ci/phone_gate.py", f), ["R"], f)

    def test_the_build_check_of_the_tested_app_never_covers_a_changed_check(self):
        """ci.yml must be green on the changed check itself: only the tested commit T has a green one here."""
        saved = pg.ci_runs
        self.addCleanup(lambda: setattr(pg, "ci_runs", saved))
        green = {"id": 1, "html_url": "u", "status": "completed", "conclusion": "success"}
        pg.ci_runs = lambda sha: [green] if sha == "T" else []
        for files, covers in ((sorted(pg.CHECK_ITSELF)[:1], None), (["docs/LANDING.md"], ("T", green))):
            pg._CI_ANCESTOR.clear()
            pg._HEADS.clear()
            self.assertEqual(self.heads_over(*files), ["R", "T"], files)
            self.assertEqual(pg.ci_ancestor("R"), covers, files)
        pg._CI_ANCESTOR.clear()


class PlansArePaperwork(unittest.TestCase):
    """R-1076 (openspec/changes/plans-are-paperwork): a plan saved after a run never asks the release for a new run."""

    def test_a_plan_is_release_paperwork_and_build_paperwork(self):
        for p in ("openspec/changes/x/proposal.md", "openspec/changes/x/.openspec.yaml", "openspec/config.yaml"):
            self.assertTrue(pg.is_paperwork_path(p), p)
            self.assertTrue(pg.is_build_paperwork_path(p), p)

    def test_a_look_alike_is_not_paperwork(self):
        for p in ("openspecs/a.md", "apps/mobile/src/openspec.ts"):
            self.assertFalse(pg.is_paperwork_path(p), p)
            self.assertFalse(pg.is_build_paperwork_path(p), p)

    def test_a_plan_after_the_tested_commit_needs_no_new_run(self):
        saved_api, saved_say = pg.api, pg.say
        self.addCleanup(setattr, pg, "api", saved_api)
        self.addCleanup(setattr, pg, "say", saved_say)
        pg.say = lambda m: None
        files = [{"filename": "openspec/changes/x/tasks.md", "status": "added"},
                 {"filename": "openspec/config.yaml", "status": "modified"}]
        pg.api = lambda path: {"status": "ahead", "ahead_by": 1, "files": files}
        self.assertIs(pg.only_paperwork("A", "B"), True)
        self.assertIs(pg.only_paperwork("A", "B", build_check=True), True)
        pg.api = lambda path: {"status": "ahead", "ahead_by": 1,
                               "files": files + [{"filename": "apps/mobile/src/lib/whatsNew.ts", "status": "modified"}]}
        self.assertIs(pg.only_paperwork("A", "B"), False)  # a plan with app code still needs the run

    def test_a_plan_asks_for_no_phone_run_at_release(self):
        import release_scope as rs
        cfg = rs.load_areas()
        for p in ("openspec/config.yaml", "openspec/changes/x/.openspec.yaml", "openspec/changes/x/tasks.md"):
            self.assertEqual(rs.classify(p, cfg)[0], "skip", p)
        self.assertNotEqual(rs.classify("apps/mobile/src/lib/whatsNew.ts", cfg)[0], "skip")

    def test_every_paperwork_folder_is_paperwork_in_every_list(self):
        # R-1076 stage fix (gap type NEW-FOLDER-UNSORTED, critic B8 and B9): a folder the build check calls paperwork is
        # paperwork for the release check, the build-paperwork rule and the release scope too. The path also matches
        # the whole-run list's "*/wear/*".
        import ci_scope as cs
        import release_scope as rs
        cfg = rs.load_areas()
        for d in cs.PAPER_DIRS:
            p = d + "specs/wear/spec.md"
            self.assertTrue(pg.is_paperwork_path(p), p)
            self.assertTrue(pg.is_build_paperwork_path(p), p)
            self.assertEqual(rs.classify(p, cfg)[0], "skip", p)
        self.assertEqual(rs.classify("apps/mobile/android/wear/src/x.kt", cfg)[0], "whole")  # the watch code still is


class ReadsFromGitHub(unittest.TestCase):
    """R-1099 review, 23 Dec 2026, findings 1, 3 and 8: one retry for every read, and no list read twice for nothing."""

    def setUp(self):
        import io
        import urllib.error
        self.answers, self.asked, self.naps = [], [], []

        def urlopen(req, timeout=0):
            self.asked.append(req.full_url.replace(pg.API, ""))
            got = self.answers.pop(0) if isinstance(self.answers, list) else self.answers(self.asked[-1])
            if isinstance(got, tuple):
                raise urllib.error.HTTPError(req.full_url, got[0], "x", got[1], None)
            if isinstance(got, Exception):
                raise got
            return io.BytesIO(json.dumps(got).encode())

        for mod, name, fake in ((pg.urllib.request, "urlopen", urlopen), (pg.time, "sleep", self.naps.append),
                                (pg, "_ANC", {}), (pg, "REPO", "o/r"), (pg, "say", lambda m: None)):
            self.swap(mod, name, fake)

    def swap(self, mod, name, fake):
        self.addCleanup(setattr, mod, name, getattr(mod, name))
        setattr(mod, name, fake)

    def test_a_read_is_tried_three_times(self):
        self.answers = [(503, {}), OSError("reset"), {"ok": 1}]
        self.assertEqual((pg.api("/x"), len(self.naps)), ({"ok": 1}, 2))
        self.answers = [(503, {})] * 3
        with self.assertRaises(pg.urllib.error.HTTPError):
            pg.api("/x")
        self.answers = [(404, {}), {"ok": 1}]
        with self.assertRaises(pg.urllib.error.HTTPError):
            pg.api("/x")
        self.assertEqual(len(self.answers), 1, "a 404 is an answer: asked once")

    def test_a_limit_waits_as_long_as_the_server_says_up_to_a_minute(self):
        self.answers = [(429, {"Retry-After": "31"}), (403, {"Retry-After": "900"}), {"ok": 1}]
        self.assertEqual((pg.api("/x"), self.naps), ({"ok": 1}, [31, 60]))
        self.naps.clear()
        reset = {"x-ratelimit-remaining": "0", "x-ratelimit-reset": str(int(pg.time.time()) + 3000)}
        self.answers = [(403, {}), (403, reset), {"ok": 1}]
        self.assertEqual((pg.api("/x"), self.naps), ({"ok": 1}, [20, 60]))

    def test_a_server_error_is_never_not_an_ancestor(self):
        self.answers = [(503, {})] * 3
        with self.assertRaises(pg.urllib.error.HTTPError):
            pg.is_ancestor("a", "b")
        self.answers = [{"status": "ahead"}]
        self.assertTrue(pg.is_ancestor("a", "b"), "the error was not remembered")
        self.answers = [(404, {})]
        self.assertFalse(pg.is_ancestor("gone", "b"))

    def test_a_round_whose_place_cannot_be_read_stops_the_check(self):
        run = {"id": 9, "head_sha": "A", "status": "completed", "conclusion": "failure"}
        base, info, _, _ = pg.newest_round([run], "B", lambda a, b: 1 / 0, None)
        self.assertEqual(base["id"], 9)
        self.assertIn("ZeroDivisionError", info)

    def test_only_a_manual_run_on_a_branch_may_skip(self):
        env, argv = dict(os.environ), sys.argv
        self.addCleanup(lambda: (os.environ.clear(), os.environ.update(env), setattr(sys, "argv", argv)))
        for name, fake in (("gate", lambda sha, on_tag=False: 1), ("write_report", lambda sha: None),
                           ("tag_commit", lambda ref, sha: sha), ("summary", lambda ok, h: None)):
            self.swap(pg, name, fake)
        sys.argv = ["phone_gate.py"]
        os.environ.update(GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_SHA="S", GITHUB_REF_NAME="v1", SKIP_PHONE_GATE="true")
        for ref_type, rc in (("tag", 1), ("branch", 0)):
            os.environ["GITHUB_REF_TYPE"] = ref_type
            self.assertEqual(pg.main(), rc, ref_type)

    def test_finished_lists_are_kept_while_it_waits_and_the_last_look_is_fresh(self):
        import types
        old = [{"id": i, "status": "completed", "conclusion": "success", "head_branch": "main", "head_sha": "x"}
               for i in range(100)]
        newest = [dict(r, id=r["id"] + 900) for r in old]
        newest[0]["status"] = "in_progress"
        self.answers = lambda path: {"workflow_runs": newest if path.endswith("&page=1") else
                                     old if path.endswith("&page=2") else []}
        going = [True, True, False, False]

        def verdict(sha):
            self.asked.append("look")
            pg.main_runs("default"), pg.main_runs("owner")
            return {"default": {"need": ["x"], "fix": [], "runs": [], "soft": [], "unread": False}}, [], [], "2026-12-23"

        for name, fake in (("android_verdict", verdict), ("running_runs", lambda sha, k: going.pop(0)),
                           ("ci_runs", lambda sha: [{"status": "completed", "conclusion": "success"}])):
            self.swap(pg, name, fake)
        saved = sys.modules.get("database_job")
        self.addCleanup(lambda: sys.modules.pop("database_job") if saved is None else
                        sys.modules.update(database_job=saved))
        sys.modules["database_job"] = types.SimpleNamespace(check=lambda sha: None)
        self.assertEqual(pg.gate("S"), 1)
        calls = [len(p.split()) for p in " ".join(self.asked).split("look")[1:]]
        self.assertEqual(calls, [4, 2, 2, 4], "page 1 has a running run: read each time; the others once, and at the end")
        self.asked.clear()
        pg.main_runs("default"), pg.main_runs("default")
        self.assertEqual(len(self.asked), 6, "outside the wait nothing is kept")


# ------------------------------------------------------------------ R-1099: one verdict per part (D2 to D6, D13, D16)
# Real round 51010032162 (22 Dec 2026, 0.86.0, default phone): only piece 2-gym-backup was red, only in u1014 (job
# 157484337795). The runner writes the end lines of the old parts and the scan line since 96065cb48; the round is older,
# so END_LINES adds them as that commit prints them.
REAL_2GYM = (
    "2026-12-22T09:45:53.0204327Z [qa] PART U704 PASSED on its first try\n"
    "2026-12-22T09:58:50.3045240Z [qa] PART U782B PASSED on its first try\n"
    "2026-12-22T10:05:33.6888251Z [qa] PART UATR1014D3 FAILED (uat-r1014-declined.yaml: part-uatr1014d3.log)\n"
    "2026-12-22T10:14:48.0664047Z [qa] PART U1014 FAILED TWICE (the first try is kept in try1/)\n"
    "2026-12-22T10:32:37.7295179Z [qa] PART LONGREST PASSED on its first try\n"
    "2026-12-22T10:36:03.5503324Z [qa] status outside the u-parts: 0 (red u-parts: u1014)\n")
END_LINES = "".join(f"Z [qa] PART {p.upper()} PASSED on its first try\n" for p in SHARD2.split()) + "Z [qa] SCAN CLEAN\n"
GREEN_END = "Z [qa] SCAN CLEAN\nZ [qa] status outside the u-parts: 0 (red u-parts: none)\n"


def log_of(greens="", reds="", flaky="", end=GREEN_END):
    return ("".join(f"Z [qa] PART {p.upper()} PASSED on its first try\n" for p in greens.split())
            + "".join(f"Z [qa] PART {p.upper()} FAILED\n" for p in reds.split())
            + "".join(f"Z [qa] FLAKY {p.upper()}: failed on the first try, passed\n" for p in flaky.split()) + end)


def row(verdict, run, what, **more):
    return {"id": "TF-900", "date": "2026-12-23", "verdict": verdict, "runs": [run], "signature": "", "what": what, **more}


class SameFiles(unittest.TestCase):
    """Question 81 = A (his words, 29 Dec 2026 21:08): a run on exactly the same files proves the release."""

    BASE = {"docs/a.md": "1", "scripts/ci/phone_gate.py": "1", "apps/mobile/app.json": 'x\n  "version": "0.89.0",\ny',
            "apps/mobile/src/a.ts": "1", "apps/mobile/qa/run.sh": "1"}

    def setUp(self):
        for n in ("api", "say", "run_list", "is_ancestor"):
            self.addCleanup(setattr, pg, n, getattr(pg, n))
        for c in (pg._HEADS, pg._TWINS, pg._TREES):
            c.clear()
            self.addCleanup(c.clear)
        self.commits, self.parents, self.cut, self.said = {"S": dict(self.BASE)}, {}, set(), []
        self.runs, self.calls, self.api_down = [], [], False
        pg.say, pg.api = self.said.append, self.api
        pg.run_list = lambda path: self.runs if "/qa-device.yml/" in path and "head_sha=" not in path else []
        pg.is_ancestor = lambda a, b: a == b

    def ran(self, sha, conclusion="success", **files):
        self.commits[sha] = {k: v for k, v in {**self.BASE, **files}.items() if v is not None}
        self.runs.append({"id": len(self.runs), "head_sha": sha, "status": "completed", "conclusion": conclusion,
                          "head_branch": "land/x", "created_at": f"2026-12-30T1{len(self.runs)}:00:00Z",
                          "head_commit": {"tree_id": self.key(sha, ""), "timestamp": "2026-12-30T09:00:00Z"}})

    def found(self, kind="default"):
        return [(r["id"], r["head_sha"]) for r in pg.runs_on(["S"], kind)]

    def folder(self, sha, at):
        out = {}
        for f, text in self.commits[sha].items():
            if f.startswith(at):
                name, _, rest = f[len(at):].partition("/")
                out.setdefault(name, []).append((rest, text))
        return out

    def key(self, sha, at):
        """Like git: the same content has the same id."""
        return at + "|" + repr(sorted((f, t) for f, t in self.commits[sha].items() if f.startswith(at)))

    def api(self, path):
        import base64
        if self.api_down:
            raise OSError("HTTP 403")
        self.calls.append(path)
        kind = next((k for k in ("commits", "blobs", "trees") if f"/{k}/" in path), "")
        last = path.split(f"/{kind}/", 1)[-1]
        if "/runs?head_sha=" in path:
            return {"workflow_runs": []}
        if kind == "commits":
            return {"parents": [{"sha": p} for p in self.parents.get(last, ["m1", "m2"])],
                    "commit": {"tree": {"sha": self.key(last, "")}, "committer": {"date": "2026-12-30T08:00:00Z"}}}
        if kind == "blobs":
            return {"content": base64.b64encode(last.split("=", 1)[1].encode()).decode()}
        if kind == "trees":
            at = last.split("|", 1)[0]
            sha = next(s for s in self.commits if self.key(s, at) == last)
            return {"truncated": sha in self.cut, "tree": [
                {"path": n, "type": "blob", "mode": "100644", "sha": "b=" + got[0][1]} if got[0][0] == "" else
                {"path": n, "type": "tree", "mode": "040000", "sha": self.key(sha, at + n + "/")}
                for n, got in self.folder(sha, at).items()]}
        raise AssertionError(path)

    def test_the_same_files_with_other_parents_count(self):
        self.ran("T")
        self.runs[0]["head_branch"] = "check/any"  # the same tree id: any branch, and no folder is read
        self.assertEqual(self.found(), [(0, "S")])
        self.assertFalse([c for c in self.calls if "/git/" in c])
        self.assertEqual(self.found("journeys"), [], "each workflow has its own runs")

    def test_a_red_there_counts_and_the_newest_result_wins(self):
        """Fresh review of 30 Dec 2026: a twin that was committed later hid a newer red of the release itself."""
        self.ran("T", "failure")
        self.ran("U")
        self.runs[0]["head_commit"]["timestamp"] = "2026-12-30T23:00:00Z"
        got = sorted(pg.runs_on(["S"], "default"), key=pg.round_order, reverse=True)
        self.assertEqual([(r["id"], r["conclusion"]) for r in got], [(1, "success"), (0, "failure")])
        self.assertEqual({r["head_commit"]["timestamp"] for r in got}, {"2026-12-30T08:00:00Z"})
        self.assertEqual(self.runs[0]["head_sha"], "T", "the list itself is not changed")

    def test_a_commit_of_the_line_is_not_taken_twice(self):
        self.ran("T")
        self.assertEqual([r["id"] for r in pg.runs_on(["S", "T"], "default")], [])  # its own read is faked empty

    def test_notes_the_version_line_and_this_check_may_differ(self):
        self.ran("T", **{"docs/a.md": "2", "docs/new/b.md": "1", "scripts/ci/phone_gate.py": "2",
                         "apps/mobile/app.json": 'x\n  "version": "0.88.0",\ny'})
        self.assertEqual(self.found(), [(0, "S")])

    def test_any_other_difference_does_not_count(self):
        for n, change in enumerate(({"apps/mobile/src/a.ts": "2"}, {"apps/mobile/src/b.ts": "1"},
                                    {"apps/mobile/src/a.ts": None}, {"apps/mobile/qa/run.sh": "2"},
                                    {"scripts/ci/qa_shards.py": "1"}, {".github/workflows/qa-device.yml": "1"},
                                    {"apps/mobile/app.json": 'x\n  "version": "0.89.0",\nz'},
                                    {"apps/mobile/src/docs/a.md": "1"})):
            self.ran(f"T{n}", **change)
        self.assertEqual(self.found(), [])
        self.assertFalse([m for m in self.said if "stopped" in m], self.said)

    def test_the_look_has_an_end(self):
        for n in range(pg.TWIN_LOOK + 5):
            self.ran(f"T{n}", **{"apps/mobile/src/a.ts": f"{n}x"})
        self.ran("LATE", **{"docs/a.md": "9"})  # not looked at: too many before it
        self.ran("SAME")  # the same tree id is always seen
        self.assertEqual(self.found(), [(pg.TWIN_LOOK + 6, "S")])

    def test_a_list_cut_short_or_a_github_that_says_no_proves_nothing(self):
        self.ran("T", **{"docs/a.md": "2"})
        self.cut.add("T")
        self.assertEqual(self.found(), [])
        self.assertTrue([m for m in self.said if "stopped" in m], self.said)
        pg._TWINS.clear()
        self.cut.clear()
        self.api_down = True
        self.assertEqual(pg.twin_runs("S", "default", ["S"]), [])

    def test_a_running_run_is_no_proof_yet(self):
        self.ran("T")
        self.runs[0].update(status="in_progress", conclusion=None)
        self.assertEqual(self.found(), [])

    def test_a_commit_that_changes_no_file_is_paperwork(self):
        self.commits["T"] = dict(self.BASE)
        api = self.api
        pg.api = lambda path: {"status": "ahead", "ahead_by": 1, "files": []} if "/compare/" in path else api(path)
        self.assertIs(pg.only_paperwork("T", "S", build_check="round"), True)
        self.commits["T"]["apps/mobile/src/a.ts"] = "2"  # GitHub names no file, but they are not the same: no proof
        self.assertIs(pg.only_paperwork("T", "S", build_check="round"), False)


class Fakes(unittest.TestCase):
    """Fake runs, rows, items and lists. Commit R = the round's, S = the release."""

    PIECES = {"2-gym-backup": SHARD2 + " longrest u782b u704 u1014", "9-uat-f": "u942 clip u439", "1-chain": SHARD1}

    def setUp(self):
        import types
        import card_ready
        import fix_me
        self.bug_in = card_ready.bug_in
        import flows_to_check as ftc
        self.logs = {"2-gym-backup": END_LINES + REAL_2GYM, "9-uat-f": log_of("u942 clip u439"), "1-chain": log_of(SHARD1)}
        self.jobs = {}
        self.round = {"id": 51010032162, "head_sha": "R", "conclusion": "failure", "status": "completed",
                      "created_at": "2026-12-22T08:00:00Z", "display_title": DEFAULT}
        self.here, self.partials, self.rows, self.items = [], {}, [row("CLOUD", 1, "x")], []
        self.tries = []  # the jobs of attempt 1 of a run that ran again
        self.scope = {"whole": [], "parts": [], "journeys": []}
        self.fixes = {}  # fix commit -> the commits that hold it
        self.journeys = [{"id": 70, "head_sha": "R", "conclusion": "success", "created_at": "2026-12-22T08:00:00Z"}]
        self.list = {"items": [], "text": "Nothing is known to be broken."}
        self.softs, self.db = None, None
        strict = "w a b link longrest u709 uf m ue ub ubk ud uh u942 u1014 u782b inv invf".split()
        fakes = {"must_pass": lambda kind: {"crash", "anr", "app_error"} if kind == "scan" else
                 set(strict) & set(" ".join(self.PIECES.values()).split()) if kind == "android" else set(),
                 "paperwork_heads": lambda sha: [sha], "release_scope_of": lambda base, sha: self.scope,
                 "lane_runs": lambda lane: self.journeys if lane == "journeys" else [self.round],
                 "runs_on": lambda heads, kind: self.here if kind != "journeys" else [],
                 "api": lambda path: {"jobs": self.tries if "/attempts/1/jobs?" in path else 1 / 0},
                 "round_reader": self.read_round, "run_jobs": lambda rid: [{"id": rid, "name": "device-qa (only)",
                                                                            "conclusion": self.partials[rid][0], "run_attempt": max(r.get("run_attempt", 1) for r in self.here if r["id"] == rid)}],
                 "job_log": lambda jid: self.partials[jid][1], "fault_rows": lambda: self.rows,
                 "is_ancestor": lambda a, b: b in self.fixes[a] if a in self.fixes else True,
                 "say": lambda m: self.said.append(m), "summary": lambda ok, h: None, "ci_ok": lambda sha: True,
                 "ci_runs": lambda sha: [{"status": "completed", "conclusion": "success", "id": 1, "html_url": ""}],
                 "running_runs": lambda sha, kind: [], "TAG": {"message": "", "version": ""}}
        self.said = []
        for name, fake in fakes.items():
            self.addCleanup(setattr, pg, name, getattr(pg, name))
            setattr(pg, name, fake)
        for mod, name, fake in ((ftc, "expected_order", lambda: " ".join(self.PIECES.values()).split() + ["u9new"]),
                                (fix_me, "today_ist", lambda: "2026-12-23")):
            self.addCleanup(setattr, mod, name, getattr(mod, name))
            setattr(mod, name, fake)
        mods = {"card_ready": types.SimpleNamespace(release_items=lambda sha: self.items, fixed_in=card_ready.fixed_in),
                "not_working": types.SimpleNamespace(build=self.build_list, go_missing=lambda sha, m, version, items: (
                    None if "Go with known" in (m or "") else "Go with known problems ...")),
                "database_job": types.SimpleNamespace(check=lambda sha: self.db)}
        saved = {m: sys.modules.get(m) for m in mods}
        self.addCleanup(lambda: [sys.modules.pop(m) if s is None else sys.modules.__setitem__(m, s)
                                 for m, s in saved.items()])
        sys.modules.update(mods)
        pg._PARTIALS.clear()
        pg.lines.clear()

    def build_list(self, sha, softs, rows, today):
        self.softs = softs
        if isinstance(self.list, str):
            raise SystemExit(self.list)
        return self.list

    def read_round(self, run):
        jobs = [{"name": "plan", "conclusion": "success"}, {"name": "build", "conclusion": "success"}]
        for s, log in self.logs.items():
            red = "FAILED" in (log or "") or "outside the u-parts: 1" in (log or "")
            jobs.append({"name": f"device-qa ({s})", "conclusion": "failure" if red else "success", **self.jobs.get(s, {})})
        return jobs, [{"shard": s, "parts": p, "only": "", "extra": ""} for s, p in self.PIECES.items()], self.logs

    def partial(self, rid, only, log, sha="S", c="success", at="2026-12-23T01:00:00Z", **more):
        self.partials[rid] = (c, log)
        self.here.append({"id": rid, "head_sha": sha, "conclusion": c, "status": "completed", "created_at": at,
                          "display_title": partial(only, "default"), **more})


class Verdict(Fakes):
    """judge(), judge_journeys() and gate()."""

    def judge(self):
        pg._PARTIALS.clear()
        rows, _, strict, _ = pg.bugs_and_items("S", "2026-12-23", "parts")
        return pg.judge("S", "default", strict, rows)

    def all_green(self):
        self.round["conclusion"] = "success"
        self.logs["2-gym-backup"] = log_of(self.PIECES["2-gym-backup"])

    # 2.1: the real round
    def test_the_real_round_asks_only_for_u1014(self):
        v = self.judge()
        self.assertEqual(v["runs"], ["u1014"], v)
        self.assertIn("u1014 is red", v["need"][0])
        self.assertEqual(v["fix"], ["default: u1014 was red in run 51010032162: write a cause row that names run "
                                    "51010032162 and part u1014"])

    def test_red_then_green_asks_for_the_row_and_not_for_a_run(self):
        self.partial(5, "u1014", log_of("u1014"))
        v = self.judge()
        self.assertEqual((v["need"], v["runs"], len(v["fix"])), ([], [], 1), v)
        for bad in (row("WRONG_TEST", 51010032162, "u782b tapped too early"), row("WRONG_TEST", 4, "u1014 too early"),
                    row("UNKNOWN", 51010032162, "u1014 is red")):
            self.rows = [bad]
            self.assertEqual(len(self.judge()["fix"]), 1, bad)
        self.rows = [row("WRONG_TEST", 51010032162, "u1014 tapped too early")]
        self.assertEqual(self.judge()["fix"], [])

    def test_green_then_red_on_the_release_is_still_red(self):
        self.rows = [row("WRONG_TEST", 51010032162, "u1014"), row("WRONG_TEST", 6, "u1014")]
        self.partial(5, "u1014", log_of("u1014"))
        self.partial(6, "u1014", log_of(reds="u1014"), c="failure", at="2026-12-23T02:00:00Z")
        self.assertEqual(self.judge()["runs"], ["u1014"])

    def test_the_second_try_of_the_runner_and_a_rerun_need_a_row(self):
        self.all_green()
        self.logs["9-uat-f"] = log_of("clip", flaky="u942 u439")
        v = self.judge()
        self.assertEqual((v["need"], len(v["fix"])), ([], 1), "u942 is on the list, u439 is not")
        self.logs["9-uat-f"] = log_of("u942 clip u439")
        self.partial(5, "u942,clip", log_of("u942 clip"), run_attempt=2)
        self.assertEqual([f[:22] for f in self.judge()["fix"]], ["default: u942 was red "])

    # "Re-run failed jobs" (TF-138, TF-210): real job times of run 50219836127, one piece ran again
    def rerun_round(self, first, second):
        self.all_green()
        read, old, new = pg._read_round, "2026-12-18T04:13:23Z", "2026-12-18T07:08:48Z"
        self.round.update(run_attempt=2, run_started_at="2026-12-18T07:08:27Z")
        self.tries = [{"id": s, "name": f"device-qa ({s})", "conclusion": "success", "run_attempt": 1, "started_at": old}
                      for s in self.PIECES]
        jobs = [dict(j, run_attempt=2) for j in self.tries]
        logs = {**self.logs, "first": first, "second": second, "plan": ""}
        for some, j in ((self.tries, {"id": "first", "conclusion": "failure"}),
                        (jobs, {"id": "second", "started_at": new, "conclusion": "failure" if "FAILED" in second else "success"})):
            next(x for x in some if "9-uat-f" in x["name"]).update(j)
        jobs += [{"id": n, "name": n, "conclusion": "success", "run_attempt": 2, "started_at": old} for n in ("plan", "build")]
        matrix = [{"shard": s, "parts": p, "only": "", "extra": ""} for s, p in self.PIECES.items()]
        for name, fake in (("run_jobs", lambda rid: jobs if rid == self.round["id"] else [{"id": rid, "name": "device-qa (only)",
                                                                                           "conclusion": self.partials[rid][0]}]),
                           ("job_log", lambda jid: self.partials[jid][1] if jid in self.partials else logs[jid]),
                           ("matrix_from_plan_log", lambda log: matrix), ("round_reader", read)):
            self.addCleanup(setattr, pg, name, getattr(pg, name))
            setattr(pg, name, fake)

    def test_a_rerun_never_hides_the_first_try(self):
        self.rerun_round(log_of("clip u439", reds="u942"), log_of("u942 clip u439"))
        v = self.judge()
        self.assertEqual(v["runs"], ["u942"], "the copied pieces and the green parts of the first try stand")
        self.assertIn("u942 was red in run 51010032162", v["fix"][0])
        self.partial(5, "u942", log_of("u942"))
        self.assertEqual((self.judge()["need"], len(self.judge()["fix"])), ([], 1), "green now: the row is still owed")
        self.rows = [row("CLOUD", 51010032162, "u942")]
        self.assertEqual((self.judge()["need"], self.judge()["fix"]), ([], []))

    def test_a_crash_of_the_first_try_and_a_red_of_the_second_count(self):
        crash = "Z [qa] SCAN FOUND app_error: database is locked\nZ [qa] status outside the u-parts: 1 (red u-parts: none)\n"
        self.rerun_round(log_of("u942 clip u439", end=crash), log_of("u942 clip u439"))
        self.assertIn("found app_error: database is locked", self.judge()["fix"][0])
        self.rerun_round(log_of("u942 u439", reds="clip"), log_of("clip u439", reds="u942"))
        v = self.judge()
        self.assertEqual((v["runs"], len(v["fix"]), [x["part"] for x in v["soft"]]), (["u942"], 1, ["clip"]))

    def test_a_partial_run_that_ran_again_shows_its_first_try(self):
        self.all_green()
        self.partial(5, "u942", log_of("u942"), run_attempt=2)
        self.partials[6] = ("failure", log_of(reds="u942 clip"))
        self.tries = [{"id": 6, "name": "device-qa (only)", "conclusion": "failure", "started_at": "x"}]
        v = self.judge()
        self.assertEqual((v["need"], {f[:22] for f in v["fix"]}, [x["part"] for x in v["soft"]]),
                         ([], {"default: u942 was red "}, ["clip"]))

    def test_a_red_in_a_piece_that_timed_out_owes_its_row(self):
        self.all_green()
        self.logs["9-uat-f"], self.jobs["9-uat-f"] = log_of("clip", reds="u942", end=""), {"conclusion": "timed_out"}
        self.partial(5, "clip,u439,u942", log_of("u942 clip u439"))
        self.assertEqual((self.judge()["need"], len(self.judge()["fix"])), ([], 1))

    def test_a_red_off_the_list_never_blocks_and_goes_on_his_list(self):
        self.all_green()
        self.logs["9-uat-f"] = log_of("u942 u439", reds="clip")
        v = self.judge()
        self.assertEqual((v["fix"], v["need"]), ([], []))
        self.assertEqual(v["soft"], [{"platform": "android", "phone": "default", "part": "clip", "run": 51010032162,
                                      "url": ""}])

    def test_a_red_part_of_a_release_item_blocks(self):
        self.all_green()
        self.logs["9-uat-f"] = log_of("u942 u439", reds="clip")
        self.items = [{"id": "R-1", "title": "chart fix", "parts": {"clip"}, "journeys": False, "ios": set(), "bugs": [],
                       "problem": None}]
        v = self.judge()
        self.assertEqual((v["runs"], len(v["fix"]), v["soft"]), (["clip"], 1, []))

    # no scan line, no end, a cancelled piece, a piece that ran again: nothing is proven, on the list or not
    def test_a_piece_that_proves_nothing_runs_again(self):
        self.all_green()
        green = "Z [qa] PART U942 PASSED on its first try\nZ [qa] PART CLIP PASSED on its first try\nZ [qa] PART U439 PASSED on its first try\n"
        out = "Z [qa] status outside the u-parts: 0 (red u-parts: none)\n"
        for log, job in ((green + out, {}), (green + "Z [qa] SCAN CLEAN\n", {}), (log_of("u942 clip u439"),
                         {"conclusion": "cancelled"}), (log_of("u942 clip u439"), {"run_attempt": 2}), (None, {}),
                         (green + "Z [qa] SCAN NOT DONE: no device log was saved\n" + out, {}),
                         (green + "Z [qa] SCAN CLEAN\nZ [qa] status outside the u-parts: 1 (red u-parts: none)\n", {})):
            self.logs["9-uat-f"], self.jobs["9-uat-f"] = log, job
            v = self.judge()
            self.assertEqual(sorted(p for r in v["runs"] for p in r.split(",")), ["clip", "u439", "u942"], log)
            self.assertEqual(v["fix"], [])
        self.partial(5, "clip,u439,u942", log_of("u942 u439", reds="clip"), c="failure")
        v = self.judge()
        self.assertEqual((v["need"], [s["part"] for s in v["soft"]]), ([], ["clip"]), "clip finished: that is enough")

    def test_a_part_with_no_end_line_is_not_proven(self):
        self.all_green()
        self.logs["9-uat-f"] = log_of("clip u439")
        self.assertEqual(self.judge()["runs"], ["u942"])

    def test_a_red_chain_part_is_asked_alone(self):
        self.all_green()
        self.logs["1-chain"] = log_of(SHARD1.replace(" link", ""), reds="link")
        self.rows = [row("WRONG_TEST", 51010032162, "part link scrolled too far")]
        self.assertEqual((self.judge()["runs"], self.judge()["fix"]), (["link"], []))
        self.rows = [row("WRONG_TEST", 51010032162, "the link of part u942 was late")]
        self.assertEqual(len(self.judge()["fix"]), 1, "the word link is not part link")

    # D5
    def test_a_crash_blocks_in_every_part_until_a_fix_and_a_green_run(self):
        self.all_green()
        for kind in ("crash", "anr", "app_error"):
            self.logs["9-uat-f"] = log_of("u942 clip u439", end=f"Z [qa] SCAN FOUND {kind}: CAUGHT ERROR (U439): database "
                                          "is locked\nZ [qa] status outside the u-parts: 1 (red u-parts: none)\n")
            self.rows = [row("APP_BUG", 51010032162, "clip is red", fix="abcdef1")]
            v = self.judge()
            self.assertIn(f"found {kind}", v["fix"][0], "a row for another part of the round does not clear a crash")
        self.rows = [row("APP_BUG", 51010032162, "SCAN FOUND app_error: database is locked", fix="abcdef1")]
        self.fixes = {"abcdef1": {"R", "S"}}
        self.assertEqual(len(self.judge()["fix"]), 1, "the fix was already in the tested commit")
        self.fixes = {"abcdef1": {"S"}}
        v = self.judge()
        self.assertEqual((v["fix"], sorted(p for r in v["runs"] for p in r.split(","))), ([], ["clip", "u439", "u942"]))
        self.partial(5, "clip,u439,u942", log_of("clip u439 u942"))
        self.assertEqual(self.judge()["need"], [])

    def test_an_anr_of_the_cloud_phone_clears_with_its_row_and_a_later_green_run(self):
        """Review 23 Dec 2026, finding 7: a cloud fault has no fix commit, so it could never clear."""
        self.all_green()
        for kind in ("anr", "crash"):
            self.logs["9-uat-f"] = log_of("u942 clip u439", end=f"Z [qa] SCAN FOUND {kind}: MettleUp is not responding\n"
                                          "Z [qa] status outside the u-parts: 1 (red u-parts: none)\n")
            self.rows = [row("CLOUD", 51010032162, f"SCAN FOUND {kind}: the cloud phone stood still")]
            v = self.judge()
            self.assertEqual(len(v["fix"]), 0 if kind == "anr" else 1, "a crash always needs a fix")
        self.logs["9-uat-f"] = self.logs["9-uat-f"].replace("crash", "anr")
        self.rows = [row("CLOUD", 51010032162, "u942 was late")]
        self.assertEqual(len(self.judge()["fix"]), 1, "the row must name the anr")
        self.rows = [row("CLOUD", 51010032162, "SCAN FOUND anr: the cloud phone stood still")]
        v = self.judge()
        self.assertEqual(sorted(p for r in v["runs"] for p in r.split(",")), ["clip", "u439", "u942"])
        self.assertEqual([x["part"] for x in v["soft"]], ["anr"], "it is shown on his list")
        self.partial(5, "clip,u439,u942", log_of("clip u439 u942"))
        self.assertEqual((self.judge()["need"], self.judge()["fix"]), ([], []))

    def test_an_older_green_never_clears_a_crash_find(self):
        """Second review D: the run that stood still did not finish, so the green before it was the last word."""
        def rec(run, at, state):
            return {"run": run, "url": "", "sha": "s", "why": None, "again": False, "at": at, "states": {"u942": state}, "finds": []}
        old, new = rec(1, "2026-12-23T01:00:00Z", "green"), rec(3, "2026-12-23T03:00:00Z", "green")
        stood = rec(2, "2026-12-23T02:00:00Z", "none")
        at = {"u942": stood["at"]}
        self.assertTrue(pg.part_open("u942", [old, stood], None, ["s"], {"u942"}, set(), set(), at))
        self.assertIsNone(pg.part_open("u942", [old, stood, new], None, ["s"], {"u942"}, set(), set(), at))

    def test_a_network_find_needs_its_cloud_row_for_the_parts_on_the_list(self):
        self.all_green()
        self.logs["9-uat-f"] = log_of("u942 clip u439", end="Z [qa] SCAN FOUND network: SERVER OR NETWORK DOWN\n"
                                      "Z [qa] status outside the u-parts: 1 (red u-parts: none)\n")
        self.assertEqual(self.judge()["runs"], ["u942"])
        self.rows = [row("CLOUD", 51010032162, "the server was down")]
        self.assertEqual((self.judge()["need"], self.judge()["fix"]), ([], []))

    # D6
    def test_a_touched_part(self):
        self.all_green()
        self.scope["parts"] = ["clip", "u942"]
        self.assertEqual(sorted(self.judge()["runs"]), ["clip", "u942"])
        self.partial(5, "clip,u942", log_of(reds="clip u942"), c="failure")
        self.rows = [row("WRONG_TEST", 5, "u942 too early")]
        self.assertEqual(self.judge()["runs"], ["u942"], "off the list it must only finish; on the list it must pass")
        self.here[0]["display_title"] = partial("clip,u942", "owner")
        self.assertEqual(sorted(self.judge()["runs"]), ["clip", "u942"], "the other phone proves nothing here")
        self.here[0]["display_title"] = partial("clip,u942", "default", ", env X=1")
        self.assertEqual(sorted(self.judge()["runs"]), ["clip", "u942"], "a row for another Android neither")

    def test_a_new_part_of_an_item_that_the_round_never_ran_is_asked(self):
        self.all_green()
        self.items = [{"id": "R-1", "title": "t", "parts": {"u9new"}, "journeys": False, "ios": set(), "bugs": [],
                       "problem": None}]
        self.assertEqual(self.judge()["runs"], ["u9new"])

    # 30 Dec 2026, R-1293: u1405real runs only on the phone test's own small server, so only a run there can prove it.
    def own_server_item(self, *parts):
        import flows_to_check as ftc
        order = ftc.expected_order
        self.all_green()
        ftc.expected_order = lambda: order() + ["u1405real", "u1405"]
        self.items = [{"id": "R-1405", "title": "t", "parts": set(parts or ("u1405real",)), "journeys": False, "ios": set(),
                       "bugs": [], "problem": None}]

    def own_server_run(self, rid, only, log, lane="default", **more):
        self.partial(rid, only, log, **more)
        self.here[-1]["display_title"] = f"Device QA (partial {only}, own server on Android 34, profile {lane})"

    def asked(self, lane="default"):
        pg._PARTIALS.clear()
        if lane == "owner":
            self.round["display_title"] = OWNER
        rows, _, strict, _ = pg.bugs_and_items("S", "2026-12-23", "parts")
        return pg.judge("S", lane, strict, rows)

    def test_u1405real_with_no_green_run_at_all_is_still_a_no(self):
        self.own_server_item()
        v = self.asked()
        self.assertEqual(v["runs"], ["u1405real"], v)
        self.assertIn("u1405real is not proven", v["need"][0])

    def test_u1405real_green_on_the_small_server_counts_for_its_own_phone_size_only(self):
        self.own_server_item()
        self.own_server_run(5, "u1405real noaffected", log_of("u1405real"))
        v = self.asked()
        self.assertEqual((v["need"], v["runs"], v["fix"]), ([], [], []), v)
        self.assertEqual(self.asked("owner")["runs"], ["u1405real"], "the other size still asks")
        self.own_server_run(6, "u1405real noaffected", log_of("u1405real"), "owner")
        self.assertEqual(self.asked("owner")["runs"], [])

    def test_u1405real_red_cancelled_or_green_on_a_second_try_does_not_count(self):
        for log, more, want in ((log_of(reds="u1405real"), {"c": "failure"}, (["u1405real"], 1)),
                                (log_of("u1405real"), {"c": "cancelled"}, (["u1405real"], 0)),
                                (log_of("u1405real"), {"run_attempt": 2}, ([], 1))):  # like every part: a cause row first
            with self.subTest(more):
                self.here.clear()
                self.own_server_item()
                self.own_server_run(5, "u1405real noaffected", log, **more)
                v = self.asked()
                self.assertEqual((v["runs"], len(v["fix"])), want, v)

    def test_u1405real_on_a_commit_with_another_app_does_not_count(self):
        self.own_server_item()
        self.own_server_run(5, "u1405real noaffected", log_of("u1405real"), sha="OLD")
        pg.runs_on = lambda heads, kind: [r for r in self.here if r["head_sha"] in heads]  # like GitHub: only these commits
        self.assertEqual(self.asked()["runs"], ["u1405real"])
        pg.paperwork_heads = lambda sha: [sha, "OLD"]  # only paperwork between them: the same app
        self.assertEqual(self.asked()["runs"], [])

    def test_no_other_part_is_proven_by_the_small_server(self):
        self.own_server_item("u1405real", "u1405")
        self.own_server_run(5, "u1405 noaffected", log_of("u1405"))
        self.assertEqual(sorted(",".join(self.asked()["runs"]).split(",")), ["u1405", "u1405real"])
        self.own_server_run(6, "u1405real,u1405", log_of("u1405real u1405"))  # a mixed run proves nothing at all
        self.assertEqual(sorted(",".join(self.asked()["runs"]).split(",")), ["u1405", "u1405real"])
        self.own_server_run(7, "u1405real noaffected", log_of("u1405 u1405real"))  # a part that the runner ran first
        self.assertEqual(self.asked()["runs"], ["u1405"])

    def test_a_touched_part_that_ran_on_the_small_server_is_still_asked(self):
        for log, c in ((log_of("u1405real u704"), "success"), (log_of("u1405real", reds="u704"), "failure"),
                       (log_of("u1405real", flaky="u704"), "success")):  # any end there would be "it has finished"
            with self.subTest(log[:90]):
                self.here.clear()
                self.own_server_item()
                self.scope["parts"] = ["u704"]
                self.own_server_run(5, "u1405real", log, c=c)
                v = self.asked()
                self.assertEqual((v["runs"], v["fix"]), (["u704"], []), v)

    def test_shared_code_no_round_and_an_unreadable_round(self):
        self.all_green()
        self.scope["whole"] = ["apps/mobile/src/db/x.ts is shared or native code"]
        v = self.judge()
        self.assertEqual(v["runs"], [""])
        self.assertIn("a whole round", v["need"][0])
        self.assertIn("no finished whole round", self.with_round(None)["need"][0])
        pg.round_reader = lambda run: 1 / 0
        v = self.with_round(self.round)
        self.assertTrue(v["unread"] and "could not be read" in v["need"][0])

    def with_round(self, r):
        pg.lane_runs = lambda lane: [r] if r else []
        return self.judge()

    # R-1293 task 1.11 (26 Dec 2026): the round of a landing is a base too. That night a robot paper moved main while
    # bafd26af6 was in its round, so the commit that landed was a join on top of the tested one.
    def landed(self, branch="land/watch-small-faults-3"):
        self.asked = []
        round_ = {**self.round, "head_branch": branch, "path": ".github/workflows/qa-device.yml",
                  "display_title": DEFAULT + " [land f0d7071bfd4b]"}
        self.swap_runs(lambda path: [] if "branch=main" in path else [round_])
        return self.judge()

    def swap_runs(self, answer):
        for name, fake in (("lane_runs", LANE_RUNS), ("run_list", lambda path: self.asked.append(path) or answer(path))):
            self.addCleanup(setattr, pg, name, getattr(pg, name))
            setattr(pg, name, fake)

    def test_the_whole_round_of_a_landing_is_the_base(self):
        self.all_green()
        v = self.landed()
        self.assertEqual((v["fix"], v["need"], v["runs"]), ([], [], []), v)
        self.assertEqual(sum("branch=main" not in a for a in self.asked), 1, "a short first page is the last one")
        self.scope["parts"] = ["u942"]
        self.assertEqual(self.judge()["runs"], ["u942"], "what changed after the round runs again")

    def test_a_red_landing_round_keeps_its_red(self):
        v = self.landed()
        self.assertEqual(v["runs"], ["u1014"], v)
        self.assertIn("u1014 was red in run 51010032162", v["fix"][0])

    def two_lines(self, holds=()):
        """Main is red at A (u1014 and clip); the newer landing round at B is green. holds: the commits that hold A."""
        red, green = dict(self.logs), {s: log_of(ps) for s, ps in self.PIECES.items()}
        red["9-uat-f"] = log_of("u942 u439", reds="clip")
        at = lambda t: {"head_commit": {"timestamp": t}, "path": ".github/workflows/qa-device.yml"}
        a = {**self.round, "id": 40, "head_sha": "A", "head_branch": "main", **at("2026-12-22T01:00:00Z")}
        b = {**self.round, "id": 41, "head_sha": "B", "head_branch": "land/x", "conclusion": "success",
             **at("2026-12-22T02:00:00Z")}
        self.fixes["A"] = ["S", "A", *holds]
        real = self.read_round

        def reader(run):
            self.logs = red if run["id"] == 40 else green
            return real(run)

        self.asked = []
        self.swap_runs(lambda path: [a] if "branch=main" in path else [b])
        pg.round_reader = reader
        return self.judge()

    def test_a_red_on_main_that_a_newer_landing_round_does_not_hold_stays_red(self):
        v = self.two_lines()
        self.assertEqual((v["runs"], [x["part"] for x in v["soft"]]), (["u1014"], ["clip"]), v)
        self.assertIn("u1014 was red in run 40", v["fix"][0])
        self.partial(5, "u1014", log_of("u1014"))
        self.rows = [row("WRONG_TEST", 40, "u1014 tapped too early")]
        v = self.judge()
        self.assertEqual((v["fix"], v["need"]), ([], []), v)

    def test_a_landing_round_that_holds_the_red_commit_is_the_newer_answer(self):
        v = self.two_lines(holds=["B"])
        self.assertEqual((v["fix"], v["need"], v["soft"]), ([], [], []), v)

    def test_a_stopped_landing_round_with_no_red_asks_for_nothing(self):
        import qa_shards
        self.addCleanup(setattr, qa_shards, "CANARY", qa_shards.CANARY)
        qa_shards.CANARY = "u942"  # a part that these small rounds have
        self.all_green()
        cut = {**self.round, "id": 90, "head_sha": "Q", "conclusion": "cancelled", "head_branch": "land/x",
               "created_at": "2026-12-22T20:00:00Z"}
        pg.lane_runs = lambda lane: [cut, self.round]
        self.assertEqual(self.judge()["runs"], [])
        cut["head_branch"] = "main"
        self.assertEqual(self.judge()["runs"], ["u942"], "on main nobody stops a round, so its canary was red")

    def test_a_round_that_did_not_land_or_of_another_branch_is_no_base(self):
        self.all_green()
        self.fixes["R"] = []  # R is no ancestor of the release
        self.assertIn("no finished whole round", self.landed()["need"][0])
        del self.fixes["R"]
        for branch in ("check/watch-small-faults-3", "build/x", "lab/land/x", None):
            self.assertIn("no finished whole round", self.landed(branch)["need"][0], branch)

    # Review 23 Dec 2026, finding 5: a cancelled run shows its reds and proves nothing
    def test_a_cancelled_newer_round_keeps_its_reds_and_proves_no_green(self):
        self.all_green()
        cut = {**self.round, "id": 90, "head_sha": "Q", "conclusion": "cancelled", "created_at": "2026-12-22T20:00:00Z"}
        pg.lane_runs = lambda lane: [cut, self.round]
        logs = {"9-uat-f": log_of("u942", reds="clip"), "2-gym-backup": log_of(self.PIECES["2-gym-backup"]
                                                                              .replace("u1014", ""), reds="u1014"), "1-chain": None}
        read = self.read_round

        def reader(run):
            jobs, matrix, old = read(run)
            return (jobs, matrix, logs if run["id"] == 90 else old)

        pg.round_reader = reader
        v = self.judge()
        self.assertIn("u1014 was red in run 90", v["fix"][0])
        self.assertEqual((len(v["fix"]), v["runs"], [x["part"] for x in v["soft"]]), (1, ["u1014"], ["clip"]))
        self.partial(5, "u1014", log_of("u1014"))
        self.rows = [row("CLOUD", 90, "u1014")]
        v = self.judge()
        self.assertEqual((v["fix"], v["need"]), ([], []))
        self.assertIn("round 90 was cancelled", " ".join(self.said))
        logs["9-uat-f"] = log_of("u942 clip u439", end="Z [qa] SCAN FOUND crash: X\nZ [qa] status outside the u-parts: 1 (red u-parts: none)\n")
        self.assertIn("run 90 () found crash", self.judge()["fix"][0])

    def test_a_cancelled_partial_run_keeps_its_reds_and_proves_no_green(self):
        self.all_green()
        self.scope["parts"] = ["u942"]
        self.partial(5, "u942,clip", log_of("u942", reds="clip"), c="cancelled")
        v = self.judge()
        self.assertEqual((v["runs"], v["fix"], [x["part"] for x in v["soft"]]), (["u942"], [], ["clip"]))
        self.partial(6, "u942", log_of(reds="u942"), c="cancelled", at="2026-12-23T02:00:00Z")
        self.partial(7, "u942", log_of("u942"), at="2026-12-23T03:00:00Z")
        v = self.judge()
        self.assertEqual((v["need"], len(v["fix"])), ([], 1), "red, then green: the row is owed")
        self.assertIn("u942 was red in run 6", v["fix"][0])

    def test_a_cancelled_journeys_run_keeps_its_red(self):
        self.journeys.append({"id": 73, "head_sha": "S", "conclusion": "cancelled", "created_at": "2026-12-22T11:00:00Z"})
        steps = []
        pg.run_jobs = lambda rid: [{"name": "journeys", "conclusion": "cancelled", "steps": steps}]
        j = lambda: pg.judge_journeys("S", self.rows, "2026-12-23")
        self.assertEqual((j()["fix"], j()["need"]), ([], []), "stopped before any red: the older green run stands")
        steps.append({"name": "Run the cross-role journeys", "conclusion": "failure"})
        pg._CUT_RED.clear()
        self.assertIn("names run 73", j()["fix"][0])
        self.assertIn("run 73 is red", j()["need"][0])

    # the phone conditions (no internet, a stalled line)
    def test_conditions(self):
        runs, logs = [], {}
        pg.runs_on = lambda heads, kind: runs if kind == "conditions" else []
        pg.run_jobs = lambda rid: [{"id": rid, "name": "conditions"}, {"id": 0, "name": "build (new)"}]
        pg.job_log = lambda jid: logs[jid]
        def add(rid, *said, **more):
            runs.append({"id": rid, "created_at": f"2026-12-22T{rid}:00:00Z", "conclusion": "failure", **more})
            logs[rid] = 'Z   echo "| $p | ${PNAME[$p]} | $r |"\n' + "".join(f"Z | {p} | words, more | {r} |\n" for p, r in said)
        j = lambda *want: (lambda v: (len(v["fix"]), v["need"]))(pg.judge_conditions("S", set(want), self.rows))
        need = lambda *c: [f"conditions: {', '.join(c)} not proven; start 'qa-conditions.yml' on S"]
        self.assertEqual(j("C2e", "C2f"), (0, need("C2e", "C2f")), "it never ran")
        add(10, ("C2e", "PASS (3 steps)"), ("C2f", "FAILED at 1 (words)"), ("C5", "FAILED at 2"))
        self.assertEqual(j("C2e"), (0, []), "C5 is no test of a release item")
        self.assertEqual(j("C2e", "C2f"), (1, need("C2f")))
        self.rows.append(row("WRONG_TEST", 10, "conditions, part C2f"))
        self.assertEqual(j("C2e", "C2f"), (0, need("C2f")), "the cause is known, a green one is still owed")
        add(11, ("C2f", "PASS (1 steps)"), run_attempt=2)
        self.assertEqual(j("C2f"), (0, need("C2f")), "a run that ran again")
        add(12, ("C2f", "PASS with expected fails (1)"))
        self.assertEqual(j("C2f"), (0, need("C2f")), "an expected fail is no proof of a new test")
        add(13, ("C2f", "PASS (1 steps)"))
        self.assertEqual(j("C2e", "C2f"), (0, []))

    def test_conditions_are_asked_for_only_when_an_item_has_them(self):
        self.all_green()
        self.assertNotIn("conditions", pg.android_verdict("S")[0])
        self.items = [{"id": "R-1", "title": "t", "parts": set(), "journeys": False, "ios": set(), "conditions": {"C2e"},
                       "bugs": [], "problem": None}]
        self.here = []
        self.assertIn("C2e not proven", pg.android_verdict("S")[0]["conditions"]["need"][0])

    # the journeys
    def test_journeys(self):
        j = lambda: pg.judge_journeys("S", self.rows, "2026-12-23")
        self.assertEqual((j()["fix"], j()["need"]), ([], []))
        self.scope["journeys"] = ["journey J4 uses 'Sell membership'"]
        self.assertIn("Sell membership", j()["need"][0])
        self.scope["journeys"] = []
        self.journeys.append({"id": 71, "head_sha": "S", "conclusion": "failure", "created_at": "2026-12-22T09:00:00Z"})
        self.assertEqual((len(j()["fix"]), len(j()["need"])), (1, 1))
        self.journeys.append({"id": 72, "head_sha": "S", "conclusion": "success", "created_at": "2026-12-22T10:00:00Z"})
        self.assertEqual((len(j()["fix"]), j()["need"]), (1, []), "red then green: the row is still owed")
        self.rows = [row("CLOUD", 71, "the server was down")]
        self.assertEqual(j()["fix"], [])

    # the whole gate
    def gate(self, tag="", on_tag=True):
        pg.TAG["message"] = tag
        pg.lines.clear()
        pg.REPORT.update({"missing": [], "partial": {}, "ci": ""})
        return pg.gate("S", on_tag), " | ".join(pg.lines)

    def test_a_clean_release_passes_with_no_run(self):
        self.all_green()
        self.assertEqual(self.gate(), (0, ""))

    def test_the_report_names_the_runs_for_the_release_helper(self):
        rc, said = self.gate()
        self.assertEqual(rc, 1)
        self.assertEqual(pg.REPORT["partial"], {"default": "u1014", "owner": "u1014"})
        self.assertEqual(pg.REPORT["missing"], ["default", "owner", "cause rows or fixes"])

    def test_known_problems_need_his_go_in_the_tag_and_it_opens_no_must_pass_red(self):
        self.all_green()
        self.list = {"items": ["a chart bug"], "text": "A chart shows the wrong week."}
        rc, said = self.gate()
        self.assertEqual((rc, "Go with known problems" in said), (1, True))
        self.assertEqual(self.gate('Release\nGo with known problems: "yes" (23 Dec 2026 10:00)'), (0, ""))
        self.assertEqual(self.gate(on_tag=False), (0, ""), "before the tag the list is printed, not demanded")
        self.logs["2-gym-backup"] = END_LINES + REAL_2GYM
        self.assertEqual(self.gate('Go with known problems: "yes"')[0], 1)
        self.list = "TF-901 has no member_sees"
        self.assertIn("TF-901", self.gate('Go with known problems: "yes"')[1])

    def test_a_coming_tag_is_judged_with_its_message_before_it_exists(self):
        got = []
        saved = {n: getattr(pg, n) for n in ("gate", "ios_gate", "write_report")}
        self.addCleanup(lambda: [setattr(pg, n, f) for n, f in saved.items()])
        pg.gate = lambda sha, on_tag=False: got.append((sha, on_tag, pg.TAG["message"], pg.TAG["version"])) or 0
        pg.ios_gate, pg.write_report = pg.gate, lambda sha: None
        env, argv = dict(os.environ), sys.argv
        self.addCleanup(lambda: (os.environ.clear(), os.environ.update(env), setattr(sys, "argv", argv)))
        os.environ.update(GITHUB_REF_TYPE="branch", GITHUB_REF_NAME="release-command", GITHUB_SHA="S",
                          GITHUB_EVENT_NAME="push", SKIP_PHONE_GATE="false")
        for more in ([], ["--ios"]):
            sys.argv = ["phone_gate.py"] + more
            for message in ("", "Release 0.85.0"):
                os.environ["TAG_MESSAGE"], pg.TAG["message"] = message, ""
                pg.main()
        self.assertEqual(got, [("S", False, "", "release-command"), ("S", True, "Release 0.85.0", "0.85.0")] * 2)
        self.assertEqual(pg.tag_version("v0.87.0", "after 0.86.0"), "0.87.0", "a tag: its own name")

    # step 2: only the report job is red
    def test_a_round_red_only_in_its_report_job_is_run_again_there(self):
        self.all_green()
        self.round["conclusion"] = "failure"
        self.logs[pg.REPORT_LOG] = ""
        read = self.read_round
        def with_report(run):
            jobs, matrix, logs = read(run)
            return [j for j in jobs if "@" not in j["name"]], matrix, logs
        pg.round_reader = with_report
        v = self.judge()
        self.assertEqual(v["runs"], [], "no phone run is needed")
        self.assertIn("press 'Re-run failed jobs' on round 51010032162", v["need"][0])
        self.assertNotIn("whole round", v["need"][0])
        self.assertEqual(self.gate()[0], 1)
        self.assertEqual((pg.REPORT["missing"], pg.REPORT["partial"]), (["re-check"], {}), "the helper starts nothing")
        self.scope["parts"] = ["u439"]
        v = self.judge()
        self.assertEqual((v["runs"], len(v["need"])), (["u439"], 2), "a touched part still runs on its own")
        self.scope["parts"] = []
        self.round["run_attempt"] = 2  # it was red there twice: the same button does not help
        self.assertIn("a whole round", self.judge()["need"][0])
        self.round["run_attempt"] = 1
        # a red phone part: never that button
        self.logs["2-gym-backup"] = END_LINES + REAL_2GYM
        v = self.judge()
        self.assertNotIn("press 'Re-run", " ".join(v["need"]))
        self.assertEqual(v["runs"], [""])

    def test_the_report_job_run_again_and_green_needs_no_new_round(self):
        self.rerun_round(log_of("u942 clip u439"), "")
        green, new = log_of("u942 clip u439"), "2026-12-18T07:08:48Z"
        jobs = [dict(j, conclusion="success", run_attempt=2) for j in self.tries] + [
            {"id": n, "name": n, "conclusion": "success", "run_attempt": 2, "started_at": self.tries[0]["started_at"]}
            for n in ("plan", "build")] + [
            {"id": "report", "name": "report", "conclusion": "success", "run_attempt": 2, "started_at": new}]
        self.tries = [dict(j, conclusion="success") for j in self.tries] + [
            {"id": "r1", "name": "report", "conclusion": "failure", "run_attempt": 1, "started_at": "2026-12-18T06:00:00Z"}]
        pg.run_jobs = lambda rid: jobs
        pg.job_log = lambda jid: green if jid == "first" else self.logs.get(jid, "")
        v = self.judge()
        self.assertEqual((v["fix"], v["need"], v["runs"]), ([], [], []))

    def test_a_known_bug_is_never_silent_after_a_green_second_try(self):
        """TF-161, 088, 121, 216 with the real list: a must-pass bug has its row, and its fix waits on another branch."""
        import importlib.util
        saved = {m: sys.modules[m] for m in ("not_working", "card_ready")}
        self.addCleanup(sys.modules.update, saved)
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "not_working.py")
        spec = importlib.util.spec_from_file_location("not_working", path)
        real = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(real)
        real.not_proven, real.last_release = dict, lambda sha: datetime.datetime(2026, 12, 22, tzinfo=real.IST)
        real._now = lambda: datetime.datetime(2026, 12, 24, 12, tzinfo=real.IST)
        pg.TAG["version"] = "0.87.0"
        sys.modules["not_working"] = real
        fake = sys.modules["card_ready"]
        fake.bug_in = lambda r, sha: self.bug_in(r, sha, lambda x, y: pg.fixed_in(x, y))
        self.partial(5, "u1014", log_of("u1014"))
        self.here.append(dict(self.here[0], id=6, display_title=partial("u1014")))
        self.partials[6] = self.partials[5]
        self.fixes = {"abcdef1": set()}
        self.rows = [row("APP_BUG", 51010032162, "u1014 card wrong offline", fix="abcdef1")]
        rc, said = self.gate()
        self.assertEqual(rc, 1)
        self.assertIn("could not be made: The list is not complete", said)  # hole 6: ListStopped blocks, naming the row
        self.assertIn("TF-900 (member_sees, phone, reach)", said)
        self.assertEqual(self.gate(on_tag=False)[0], 1, "also before the tag")
        self.rows[0].update(member_sees="The gym card is wrong offline.", phone="Android", reach="Members offline.")
        rc, said = self.gate()
        self.assertEqual((rc, "this version has known problems" in said), (1, True))
        self.assertIn("The gym card is wrong offline.", " ".join(self.said))
        line = re.search(r'Go with known problems 0\.87\.0 \[\w{6}\]: "<his words>" \(date time\)', said)[0]
        go = line.replace("<his words>", "yes go").replace("date time", "24 Dec 2026, 10:15 IST")
        self.assertEqual(self.gate(go)[0], 0)
        self.assertEqual(self.gate(go.replace("0.87.0", "0.86.0"))[0], 1, "his go for another version")
        self.assertEqual(self.gate(go.replace("yes go", "not go, stop it"))[0], 1)
        self.fixes = {"abcdef1": {"S"}}
        self.assertEqual(self.gate()[0], 0, "the fix is in the release")

    def test_serious_and_item_bugs_the_database_job_and_the_fault_log(self):
        self.all_green()
        self.db = "the database job was red"
        self.assertIn("the database job was red", self.gate()[1])
        self.db = None
        self.rows = [row("APP_BUG", 3, "x", fix="open:R-5", serious=True, member_sees="a lost workout")]
        self.assertIn("a lost workout", self.gate()[1])
        self.rows[0].update(fix="abcdef1")
        self.fixes = {"abcdef1": {"S"}}
        self.assertEqual(self.gate()[0], 0)
        self.fixes = {"abcdef1": set()}
        self.assertEqual(self.gate()[0], 1, "its fix is not in this release")
        self.rows = [row("APP_BUG", 3, "x", fix="open:R-5", serious=False)]
        self.assertEqual(self.gate()[0], 0)
        self.items = [{"id": "R-5", "title": "charts", "parts": set(), "journeys": False, "ios": set(), "bugs": ["TF-900"],
                       "problem": None}]
        self.assertIn("open bug TF-900", self.gate()[1])
        self.items[0].update(bugs=[], problem="its card could not be read")
        self.assertIn("could not be read", self.gate()[1])
        self.items = []
        self.rows = [row("UNKNOWN", 3, "u942"), row("UNKNOWN", 4, "u942 again")]
        self.assertIn("u942 has two UNKNOWN rows", self.gate()[1])
        self.rows[0]["date"] = "2026-12-16"
        self.assertEqual(self.gate()[0], 0, "8 days old")
        self.rows = []
        self.assertIn("could not be read from main", self.gate()[1])

    def test_a_running_repair_is_waited_for_and_a_missing_row_is_not(self):
        pg.running_runs = lambda sha, kind: [{"id": 5}] if kind == "default" else []
        naps = []
        for mod, name, fake in ((pg.time, "sleep", lambda s: (naps.append(s), self.partial(
                5, "u1014", log_of("u1014")), self.here.append(dict(self.here[0], id=6, display_title=partial("u1014"))),
                self.partials.update({6: self.partials[5]}))), (pg, "PHONE_WAIT_SECONDS", 3600)):
            self.addCleanup(setattr, mod, name, getattr(mod, name))
            setattr(mod, name, fake)
        self.assertEqual((self.gate()[0], naps), (1, []), "a row is owed: stop at once")
        self.rows = [row("WRONG_TEST", 51010032162, "u1014 too early")]
        self.assertEqual((self.gate()[0], len(naps)), (0, 1))


LANE_RUNS = pg.lane_runs  # the real one; Fakes puts a list in its place


class IosAsks(unittest.TestCase):
    """R-1098: a trial whose test build has a switch runs alone in ios.yml, so the release check asks for it alone."""

    def test_a_trial_with_a_switch_is_asked_alone(self):
        self.assertEqual(pg.ios_asks(["ios-r917", "ios-f444", "ios-r1132", "ios-r1140"]),
                         ["ios-f444", "ios-r1132", "ios-r1140,ios-r917"])


class IosVerdict(Fakes):
    """ios_gate() with fake runs: the whole run on R, the three night trials on R, the release is S."""

    WHOLE = {"launch": ["ios-first-screens", "ios-save-to-gallery", "ios-rest-alert"], "workout": ["ios-full-workout"],
             "gym": ["ios-gate-qr", "ios-share-r858", "ios-r783-cards", "ios-r862-help", "ios-r878-camera"],
             "plus": ["ios-r899-plus"], "join": ["ios-r866"]}
    NIGHT = ("ios-r950", "ios-r1014", "ios-r998,ios-r917,ios-r1023,ios-r951,ios-r942,ios-update")

    def setUp(self):
        super().setUp()
        import nightly
        self.addCleanup(setattr, nightly, "IOS_NIGHT", nightly.IOS_NIGHT)
        nightly.IOS_NIGHT = self.NIGHT
        self.ios = {}
        self.run_ios(80, None, {g: ios_log(ns) for g, ns in self.WHOLE.items()}, groups=self.WHOLE)
        for i, only in enumerate(self.NIGHT, 81):
            self.run_ios(i, only)
        self.scope = {"ios_whole": [], "ios": []}
        fakes = {"must_pass": MUST_PASS, "main_runs": lambda kind: [r["run"] for r in self.ios.values() if r["main"]],
                 "landing_runs": lambda kind: [r["run"] for r in self.ios.values() if r["run"]["head_branch"] != "main"],
                 "runs_on": lambda heads, kind: [r["run"] for r in self.ios.values() if r["run"]["head_sha"] in heads],
                 "run_jobs": lambda rid: self.ios[rid]["jobs"], "job_log": self.ios_job_log, "_IOS": {}}
        for name, fake in fakes.items():
            self.addCleanup(setattr, pg, name, getattr(pg, name))
            setattr(pg, name, fake)

    def ios_job_log(self, job_id):
        rid, g = job_id
        if g != "build":
            return self.ios[rid]["logs"][g]
        return "".join(f"{n} ,{','.join(ns)},\n" for n, ns in self.ios[rid]["groups"].items())

    def run_ios(self, rid, only, logs=None, groups=None, sha="R", at="2026-12-22T09:00:00Z", main=True, attempt=1,
                build="success", **ends):
        groups = groups or {"join": only.split(",")}
        logs = logs or {g: ios_log(ns) for g, ns in groups.items()}
        ends = {g: ends.get(g, "failure" if "- FAILED" in logs[g] else "success") for g in groups}
        self.ios[rid] = {"main": main, "groups": groups, "logs": logs, "run": {
            "id": rid, "head_sha": sha, "status": "completed", "created_at": at, "html_url": f"u/{rid}", "run_attempt": attempt,
            "head_branch": "main", "conclusion": "failure" if "failure" in ends.values() else "success",
            "display_title": f"iPhone trial only={only}" if only else "iPhone build (simulator)"},
            "jobs": [{"id": (rid, "build"), "name": "build", "conclusion": build}] + [
                {"id": (rid, g), "name": f"checks ({g})", "conclusion": c, "run_attempt": attempt}
                for g, c in ends.items()]}

    def red_in_whole(self, group, name, **more):
        self.ios[80]["logs"][group] = ios_log([n for n in self.WHOLE[group] if n != name], [name], **more)
        self.ios[80]["jobs"] = [dict(j, conclusion="failure") if j["name"] == f"checks ({group})" else j
                                for j in self.ios[80]["jobs"]]

    def trial(self, rid, only, red=(), at="2026-12-23T01:00:00Z", **more):
        ns = only.split(",")
        self.run_ios(rid, only, {"g": ios_log([n for n in ns if n not in red], red)}, {"g": ns}, "S", at, False, **more)

    def check(self, on_tag=False, tag=""):
        pg._IOS.clear()
        pg.TAG["message"], self.softs = tag, None
        self.said.clear()
        rc = pg.ios_gate("S", on_tag)
        return rc, " | ".join(s for s in self.said if s.startswith("::error::"))

    def reds(self):
        return sorted((s["platform"], s["phone"], s["part"], s["run"]) for s in self.softs)

    def test_a_clean_release_passes(self):
        self.assertEqual(self.check(), (0, ""))
        self.assertEqual(self.softs, [])

    def test_a_must_pass_red_blocks(self):
        self.red_in_whole("join", "ios-r866")
        rc, said = self.check()
        self.assertEqual(rc, 1)
        self.assertIn("ios-r866 is red", said)
        self.assertIn("`only` = ios-r866", said)
        self.assertEqual(self.softs, [])

    def test_red_then_green_blocks_without_its_row_and_passes_with_it(self):
        self.red_in_whole("join", "ios-r866")
        self.trial(90, "ios-r866")
        rc, said = self.check()
        self.assertEqual((rc, "write a cause row that names run 80 and part ios-r866" in said), (1, True), said)
        self.rows = [row("UNKNOWN", 80, "ios-r866")]
        self.assertIn("still UNKNOWN", self.check()[1])
        self.rows = [row("WRONG_TEST", 80, "ios-gate-qr")]
        self.assertEqual(self.check()[0], 1, "a row for another name does not clear it")
        self.rows = [row("WRONG_TEST", 80, "ios-r866 tapped too early")]
        self.assertEqual(self.check(), (0, ""))
        self.trial(91, "ios-r866", red=["ios-r866"], at="2026-12-23T02:00:00Z")
        self.rows.append(row("WRONG_TEST", 91, "ios-r866"))
        self.assertIn("ios-r866 is red", self.check()[1], "the newest result counts")

    def test_a_second_try_and_a_rerun_need_a_row(self):
        self.ios[80]["logs"]["workout"] = ios_log(["ios-full-workout"], extra="FLAKY ios-full-workout\n")
        self.assertIn("part ios-full-workout", self.check()[1])
        self.rows = [row("CLOUD", 80, "ios-full-workout")]
        self.assertEqual(self.check()[0], 0)
        self.trial(90, "ios-r951", attempt=2)
        self.assertIn("run 90 and part ios-r951", self.check()[1])

    def test_a_rerun_of_the_whole_run_keeps_the_first_try(self):
        self.red_in_whole("join", "ios-r866")
        self.tries = [dict(j, id=(80, "try1")) for j in self.ios[80]["jobs"] if j["name"] == "checks (join)"]
        self.ios[80]["logs"].update(try1=self.ios[80]["logs"]["join"], join=ios_log(["ios-r866"]))
        self.ios[80]["run"].update(run_attempt=2, run_started_at="2026-12-22T11:00:00Z", conclusion="success")
        self.ios[80]["jobs"] = [dict(j, conclusion="success", run_attempt=2, started_at="2026-12-22T1%d:30:00Z" % (
            j["name"] == "checks (join)")) for j in self.ios[80]["jobs"]]
        said = self.check()[1]
        self.assertIn("names run 80 and part ios-r866", said)
        self.assertIn("`only` = ios-r866", said)
        self.assertNotIn("a whole iPhone run", said)
        self.assertNotIn("ios-gate-qr", said, "a copied group keeps its own result")

    def test_the_keyboard_fault_tf183_is_seen(self):
        """f438b-routine sees the iPhone keyboard over the set box; it runs inside the must-pass name ios-r899-plus."""
        self.ios[80]["logs"]["plus"] = ios_log(["ios-r899-plus"], extra="FLAKY f438b-routine\n")
        self.assertIn("names run 80 and part ios-r899-plus", self.check()[1], "a second-try pass needs its row")
        self.red_in_whole("plus", "ios-r899-plus", extra="##[error]f438b-routine failed (exit 1), see maestro-x.log\n")
        self.assertIn("ios-r899-plus is red", self.check()[1])

    def test_another_red_is_soft_and_goes_to_the_owner(self):
        self.red_in_whole("gym", "ios-r862-help")
        self.assertEqual(self.check(), (0, ""))
        self.assertEqual(self.reds(), [("iphone", "iphone", "ios-r862-help", 80)])
        self.list = {"items": ["x"], "text": "The help page did not open."}
        self.assertEqual(self.check()[0], 0, "before the tag the list is printed, not demanded")
        self.assertIn("The help page did not open.", self.said)
        self.assertIn("Go with known problems", self.check(on_tag=True)[1])
        self.assertEqual(self.check(on_tag=True, tag='Go with known problems: "yes" (x)')[0], 0)

    def test_a_red_name_of_a_release_item_blocks(self):
        self.items = [{"id": "R-1", "title": "help", "parts": set(), "journeys": False, "ios": {"ios-r862-help"},
                       "bugs": [], "problem": None}]
        self.assertEqual(self.check(), (0, ""))
        self.red_in_whole("gym", "ios-r862-help")
        self.assertIn("ios-r862-help is red", self.check()[1])
        self.items[0]["ios"] = {"ios-new"}
        self.assertIn("ios-new is not proven", self.check()[1], "a name no run ever ran")

    def test_a_name_with_no_result_line(self):
        self.ios[80]["logs"]["gym"] = ios_log(["ios-gate-qr"])
        self.assertEqual(self.check(), (0, ""))
        self.assertEqual([r[2] for r in self.reds()], ["ios-r783-cards", "ios-r862-help", "ios-r878-camera", "ios-share-r858"])
        self.ios[80]["logs"]["gym"] = ios_log(["ios-share-r858"])
        self.assertIn("ios-gate-qr is not proven", self.check()[1])
        del self.ios[83]
        self.assertIn("ios-r1023, ios-r917, ios-r942, ios-r951, ios-r998, ios-update", self.check()[1], "a night trial never ran")

    def test_a_crash_blocks_until_a_fix_and_a_green_run(self):
        crash = "##[error]MettleUp crashed: crash report MettleUp-1.ips\n"
        self.ios[80]["logs"]["gym"] = ios_log(self.WHOLE["gym"], extra=crash)
        self.assertIn("run 80 (u/80) found crash", self.check()[1])
        self.trial(90, ",".join(self.WHOLE["gym"]))
        self.rows = [row("APP_BUG", 80, "ios-gate-qr", fix="abcdef1")]
        self.fixes = {"abcdef1": {"S"}}
        self.assertEqual(self.check()[0], 1, "the row of a red name clears no crash")
        self.rows = [row("APP_BUG", 80, "SCAN FOUND crash on the gym page", fix="abcdef1")]
        self.assertEqual(self.check(), (0, ""))
        del self.ios[90]
        self.assertIn("ran in the piece of a crash", self.check()[1])

    def test_a_cancelled_run_keeps_its_reds_and_proves_no_green(self):
        """Review 23 Dec 2026, finding 5: a cancelled whole run, newer than the base; one group had no Mac yet."""
        logs = {g: ios_log(ns) for g, ns in self.WHOLE.items()}
        logs["join"], logs["gym"] = ios_log([], ["ios-r866"]), ios_log(self.WHOLE["gym"][:3], ["ios-r862-help"])
        self.run_ios(90, None, logs, self.WHOLE, at="2026-12-22T20:00:00Z")
        self.ios[90]["run"]["conclusion"] = "cancelled"
        self.ios[90]["jobs"] = [j for j in self.ios[90]["jobs"] if j["name"] != "checks (plus)"]
        rc, said = self.check()
        self.assertIn("names run 90 and part ios-r866", said)
        self.assertIn("`only` = ios-r866", said)
        self.assertNotIn("a whole iPhone run", said, "the older whole run stands for the rest")
        self.assertEqual(self.reds(), [("iphone", "iphone", "ios-r862-help", 90)])
        self.trial(91, "ios-r866")
        self.rows = [row("CLOUD", 90, "ios-r866")]
        self.assertEqual(self.check(), (0, ""))
        self.trial(92, "ios-r866", at="2026-12-23T02:00:00Z", red=["ios-r866"])
        self.ios[92]["run"]["conclusion"] = "cancelled"
        self.assertIn("names run 92 and part ios-r866", self.check()[1])
        self.scope["ios"] = ["ios-r950"]
        self.trial(93, "ios-r950")
        self.ios[93]["run"]["conclusion"] = "cancelled"
        self.assertIn("ios-r950 was touched", self.check()[1], "a green in a cancelled run proves nothing")

    def test_a_changed_file_asks_for_its_names_again(self):
        self.scope = {"ios_whole": [], "ios": ["ios-r950", "ios-r862-help"]}
        said = self.check()[1]
        self.assertIn("ios-r950 was touched", said)
        self.assertIn("ios-r862-help was touched and has not finished", said)
        self.assertIn("`only` = ios-r950; `only` = ios-r862-help", said, "ios-r950 runs alone")
        self.trial(90, "ios-r950")
        self.trial(91, "ios-r862-help", red=["ios-r862-help"])
        self.assertEqual(self.check(), (0, ""))
        self.assertEqual(self.reds(), [("iphone", "iphone", "ios-r862-help", 91)])

    def test_shared_code_needs_a_whole_run_and_the_night_names(self):
        self.scope = {"ios_whole": ["apps/mobile/src/db/x.ts is shared"], "ios": []}
        said = self.check()[1]
        self.assertIn("x.ts is shared: run ios.yml with `only` empty", said)
        self.assertIn("`only` = ios-r1014; `only` = ios-r950; `only` = ios-r1023,ios-r917", said)
        self.assertNotIn("ios-r866", said, "the whole run runs it")
        self.run_ios(90, None, {g: ios_log(ns) for g, ns in self.WHOLE.items()}, self.WHOLE, "S", "2026-12-23T01:00:00Z")
        for i, only in enumerate(self.NIGHT, 91):
            self.run_ios(i, only, sha="S", at="2026-12-23T01:00:00Z")
        self.assertEqual(self.check(), (0, ""))

    def test_the_runs_of_a_landing_count_when_their_commit_is_in_the_release(self):
        for r in self.ios.values():  # R-1293 task 1.11: the same runs, made on the land/ branch, with the robot's key
            r["main"], r["run"]["head_branch"] = False, "land/x"
            if r["run"]["display_title"].startswith("iPhone trial"):
                r["run"]["display_title"] += " [land f0d7071bfd4b]"
        self.assertEqual(self.check(), (0, ""))
        self.red_in_whole("join", "ios-r866")
        self.assertIn("ios-r866 is red", self.check()[1])
        self.fixes["R"] = []  # its commit never landed
        self.assertIn("no finished whole run on main or of a landing covers this commit", self.check()[1])

    def test_a_red_on_main_that_a_newer_landing_run_does_not_hold_stays_red(self):
        self.red_in_whole("join", "ios-r866")
        self.ios[80]["run"]["head_commit"] = {"timestamp": "2026-12-22T01:00:00Z"}
        self.run_ios(85, None, {g: ios_log(ns) for g, ns in self.WHOLE.items()}, self.WHOLE, "B", main=False)
        self.ios[85]["run"].update(head_branch="land/x", head_commit={"timestamp": "2026-12-22T02:00:00Z"})
        self.fixes["R"] = ["S", "R"]
        rc, said = self.check()
        self.assertIn("part ios-r866", said)
        self.assertIn("`only` = ios-r866", said)
        self.fixes["R"].append("B")
        self.assertEqual(self.check(), (0, ""), "the landing run holds the red commit, so it is the newer answer")

    def test_no_whole_run_a_failed_build_and_an_unreadable_run(self):
        # 17 Dec 2026, run 50024339001: a build that did not pass has no log (HTTP 404); the run is passed over.
        self.run_ios(95, None, {g: ios_log() for g in self.WHOLE}, self.WHOLE, at="2026-12-22T20:00:00Z", build="cancelled")
        self.assertEqual(self.check(), (0, ""))
        self.assertTrue(any("passed over run 95: its build job did not pass" in s for s in self.said))
        del self.ios[80]
        self.assertIn("no finished whole run on main or of a landing covers this commit", self.check()[1])
        pg.job_log = lambda jid: (_ for _ in ()).throw(OSError("HTTP Error 500"))
        self.assertIn("could not be read (OSError: HTTP Error 500)", self.check()[1])

    def test_bugs_the_database_job_and_the_fault_log(self):
        self.db = "the database job was red"
        self.assertIn("the database job was red", self.check()[1])
        self.db = None
        self.rows = [row("APP_BUG", 3, "x", fix="open:R-5", serious=True, member_sees="a lost workout")]
        self.assertIn("a lost workout", self.check()[1])
        self.rows = [row("UNKNOWN", 3, "ios-r942"), row("UNKNOWN", 4, "ios-r942 again")]
        self.assertIn("ios-r942 has two UNKNOWN rows", self.check()[1])
        self.rows = []
        self.assertIn("could not be read from main", self.check()[1])

    def test_the_fix_list_is_printed_and_never_blocks(self):
        import fix_me
        saved = fix_me.report_lines
        self.addCleanup(setattr, fix_me, "report_lines", saved)
        fix_me.report_lines = lambda data, today, kind: [f"BLOCKS: an old {kind} entry"]
        self.assertEqual(self.check(), (0, ""))
        self.assertIn("iPhone: BLOCKS: an old iphone entry", self.said)


class ScopeD6(unittest.TestCase):
    def test_whats_new_and_the_version_line_touch_no_part_and_uat_is_never_asked(self):
        import flows_to_check as ftc
        import release_scope as rs
        seen = []
        files = ["apps/mobile/src/lib/whatsNew.ts", "apps/mobile/app.json"]
        patch = '-    "version": "0.86.0",\n+    "version": "0.87.0",\n'
        fakes = ((ftc, "changed_files", lambda b, h: files), (rs, "git", lambda *a: patch),
                 (ftc, "report", lambda b, h, f: seen.append(list(f)) or {"files": f, "flows": {}, "parts": ["uat", "ulook"]}),
                 (ftc, "journeys_reached", lambda f, h: {}))
        for mod, name, fake in fakes:
            self.addCleanup(setattr, mod, name, getattr(mod, name))
            setattr(mod, name, fake)
        sc = rs.scope("a", "b")
        self.assertEqual((seen, sc["parts"], sc["whole"], sc["areas"]), ([[]], ["ulook"], [], []))
        patch = '-    "scheme": "x",\n+    "scheme": "y",\n'
        self.assertIn("more than its version line", rs.scope("a", "b")["whole"][0])


if __name__ == "__main__":
    unittest.main()
