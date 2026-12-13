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
