"""R-1044 nightly release tests: which runs belong to which lane, the morning table, and the never-cancel and
never-repeat rules of the nightly start (scripts/ci/nightly.py, scripts/ci/qa_dispatch.py --nightly)."""
import datetime as dt
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nightly as n  # noqa: E402
import qa_dispatch as qd  # noqa: E402

DEV = ".github/workflows/qa-device.yml"
JRN = ".github/workflows/qa-journeys.yml"
IOS = ".github/workflows/ios.yml"


def run(i, path, title, sha="a" * 40, status="completed", conclusion="success", created="2026-12-13T20:11:00Z"):
    return {"id": i, "path": path, "display_title": title, "head_sha": sha, "status": status,
            "conclusion": conclusion, "created_at": created, "html_url": f"https://x/{i}", "head_branch": "main"}


class Lanes(unittest.TestCase):
    def test_lane_of(self):
        self.assertEqual(n.lane_of(run(1, DEV, "Device QA (Android emulator)")), "default")
        self.assertEqual(n.lane_of(run(1, DEV, "Device QA (Android emulator, + mk)")), "default")
        self.assertEqual(n.lane_of(run(1, DEV, "Device QA (owner phone, api 34)")), "owner")
        self.assertIsNone(n.lane_of(run(1, DEV, "Device QA (partial u198, api 34, profile owner)")))
        self.assertIsNone(n.lane_of(run(1, DEV, "Device QA (partial whole run, api 35, profile default)")))
        self.assertEqual(n.lane_of(run(1, JRN, "Cross-role journeys (owner phone, api 34)")), "journeys")
        self.assertEqual(n.lane_of(run(1, IOS, "iPhone build (simulator)")), "iphone")
        self.assertIsNone(n.lane_of(run(1, IOS, "iPhone trial only=ios-r951")))
        self.assertIsNone(n.lane_of(run(1, ".github/workflows/ci.yml", "CI")))

    def test_ist(self):
        self.assertEqual(n.ist("2026-12-13T20:11:04Z"), "14 Dec 01:41 IST")
        self.assertEqual(n.ist(None), "?")


class Report(unittest.TestCase):
    def test_red_night_turns_red_and_names_the_fault_log(self):
        runs = [run(1, DEV, "Device QA (Android emulator)", conclusion="failure"),
                run(2, DEV, "Device QA (Android emulator)", created="2026-12-12T20:11:00Z"),
                run(3, DEV, "Device QA (owner phone, api 34)", status="in_progress", conclusion=None),
                run(4, JRN, "Cross-role journeys (owner phone, api 34)", sha="b" * 40)]
        lines, red = n.report_rows(runs, "a" * 40)
        text = "\n".join(lines)
        self.assertTrue(red)
        self.assertIn("| Phone tests, default phone (Android 14) | **RED** |", text)
        self.assertIn("still running", text)
        self.assertIn("main has moved on since", text)
        self.assertIn("no run found", text)  # no iPhone run in the list
        self.assertIn("test-faults.jsonl", text)

    def test_green_night_is_green(self):
        runs = [run(1, DEV, "Device QA (Android emulator)"), run(2, DEV, "Device QA (owner phone, api 34)"),
                run(3, JRN, "Cross-role journeys (owner phone, api 34)"), run(4, IOS, "iPhone build (simulator)"),
                run(5, DEV, "Device QA (partial u1, api 34, profile default)", conclusion="failure",
                    created="2026-12-14T00:00:00Z")]
        lines, red = n.report_rows(runs, "a" * 40)
        self.assertFalse(red)
        self.assertNotIn("test-faults", "\n".join(lines))


class IphoneNightSets(unittest.TestCase):
    """R-1099 D7: must-pass names that no whole iPhone run has are started each night."""
    ONLY = n.IOS_NIGHT[0]

    def test_decision(self):
        t, a = n.night_title(self.ONLY), "a" * 40
        self.assertEqual(n.ios_night_decision([], a, self.ONLY), (True, "started"))
        for r, go in ((run(9, IOS, t, conclusion="failure"), False), (run(9, IOS, t, conclusion="cancelled"), True),
                      (run(9, IOS, t, sha="b" * 40), True), (run(9, IOS, "iPhone trial only=ios-r866"), True),
                      (run(9, IOS, t, sha="b" * 40, status="queued", conclusion=None), False)):
            self.assertEqual(n.ios_night_decision([r], a, self.ONLY)[0], go, r)

    def start(self, broken=None):
        posts = []

        class Pg:
            REPO, JOURNEY_WORKFLOW = "o/r", "qa-journeys.yml"
            api = staticmethod(lambda p: {"sha": "a" * 40} if "/commits/" in p else {"workflow_runs": []})

            @staticmethod
            def api_post(path, body):
                if (body.get("inputs") or {}).get("only") == broken and broken:
                    raise OSError("no")
                posts.append((path.split("/workflows/")[1], body))
        with mock.patch.object(n, "_setup", lambda: Pg), mock.patch.object(qd, "main", lambda a: 0), \
                mock.patch.object(n, "_summary", lambda x: None), mock.patch("builtins.print"):
            return n.start("main"), posts

    def test_start_sends_one_run_per_set(self):
        rc, posts = self.start()
        self.assertEqual(rc, 0)
        self.assertEqual([b["inputs"]["only"] for w, b in posts if w == "ios.yml/dispatches"], list(n.IOS_NIGHT))

    def test_one_broken_set_does_not_stop_the_others(self):
        rc, posts = self.start(broken=n.IOS_NIGHT[0])
        self.assertEqual(rc, 1)
        self.assertEqual(len([1 for w, _b in posts if w == "ios.yml/dispatches"]), len(n.IOS_NIGHT) - 1)

    def test_ios_yml_knows_each_name_and_the_run_name(self):
        with open(os.path.join(n.HERE, "..", "..", ".github", "workflows", "ios.yml"), encoding="utf-8") as f:
            text = f.read()
        self.assertIn("iPhone trial only={0}", text)
        known = text.split("trial_only = {", 1)[1].split("}", 1)[0]
        for name in ",".join(n.IOS_NIGHT).split(","):
            self.assertIn(f'"{name}"', known)

    def test_a_red_night_set_turns_the_morning_red(self):
        lines, red = n.report_rows([run(1, IOS, n.night_title(self.ONLY), conclusion="failure")], "a" * 40)
        self.assertTrue(red)
        self.assertIn(f"| iPhone night set: {self.ONLY} | **RED** |", "\n".join(lines))


class NotWorkingList(unittest.TestCase):
    """R-1099 D13: the owner's list is under the morning table."""

    def test_list_or_a_plain_word(self):
        with mock.patch("not_working.list_now", lambda s, pg: {"text": "LIST", "read": "READ"}):
            self.assertIn("LIST", n.not_working_lines("a" * 40, None))

        def stop(_s, _pg):
            raise ValueError("TF-9 needs words")
        with mock.patch("not_working.list_now", stop):
            self.assertIn("could not be made: TF-9 needs words", "\n".join(n.not_working_lines("a" * 40, None)))

    def test_the_morning_run_has_the_whole_history(self):
        with open(os.path.join(n.HERE, "..", "..", ".github", "workflows", "red-flows.yml"), encoding="utf-8") as f:
            self.assertIn("fetch-depth: 0", f.read())


class WaitsForANewerVersion(unittest.TestCase):
    """26 Dec 2026: the night started on the old main while the release version was in its full round."""
    MAIN, NEW = "a" * 40, "b" * 40
    NOW = dt.datetime(2026, 12, 26, 20, 11)

    def night(self, day, profile="default", conclusion="success", title=None):
        title = title or {"default": "Device QA (Android emulator)", "owner": "Device QA (owner phone, api 34)"}[profile]
        return run(100 + day, DEV, title, sha="d" * 40, conclusion=conclusion, created=f"2026-12-{day}T20:11:00Z")

    def round(self, title="Device QA (owner phone, api 34)", sha=None, status="in_progress", branch="try/release-087"):
        return dict(run(9, DEV, title, sha=sha or self.NEW, status=status, conclusion=None), head_branch=branch)

    def test_which_round_makes_the_night_wait(self):
        holds = lambda a, b: (a, b) == (self.MAIN, self.NEW)
        for r, waits in ((self.round(), True), (self.round(status="queued"), True),
                         (self.round("Device QA (Android emulator) [land f0d7071bfd4b]"), True),
                         (self.round(status="completed"), False), (self.round(sha="c" * 40), False),
                         (self.round(sha=self.MAIN), False),
                         (self.round("Device QA (partial u728, api 34, profile owner)"), False)):
            got = [n.newer_in_test([r], self.MAIN, holds, p) is not None for p in ("default", "owner")]
            self.assertEqual(any(got), waits, r)
            self.assertFalse(all(got), "a round of one phone never holds the other phone")

    def start(self, runs, is_ancestor, nights=()):
        posts, phones = [], []

        class Pg:
            REPO, JOURNEY_WORKFLOW = "o/r", "qa-journeys.yml"
            api = staticmethod(lambda p: {"sha": "a" * 40} if "/commits/" in p else
                               {"workflow_runs": [] if "qa-device.yml" not in p else
                                list(nights) if "branch=main" in p else runs})
            api_post = staticmethod(lambda path, body: posts.append(path))
        Pg.is_ancestor = staticmethod(is_ancestor)
        with mock.patch.object(n, "_setup", lambda: Pg), mock.patch.object(qd, "main", lambda a: phones.append(a) or 0), \
                mock.patch.object(n, "_summary", lambda x: None), mock.patch("builtins.print"):
            code = n.start("main", now=self.NOW)
        return code, len(posts), [a[a.index("--profile") + 1] for a in phones]

    REST = 1 + len(n.IOS_NIGHT)  # the journeys and the iPhone night sets: a phone round tests none of them

    def test_only_the_phone_in_that_round_waits(self):
        both = [self.round(), self.round("Device QA (Android emulator)")]
        last = [self.night(25), self.night(25, "owner")]
        yes = lambda a, b: True
        self.assertEqual(self.start(both, yes, last), (0, self.REST, []))
        self.assertEqual(self.start([self.round()], yes, last), (0, self.REST, ["default"]))
        self.assertEqual(self.start([], yes, last), (0, self.REST, ["default", "owner"]))

    def test_no_phone_waits_two_nights_in_a_row(self):
        yes, both = (lambda a, b: True), [self.round(), self.round("Device QA (Android emulator)")]
        for last in ([], [self.night(24), self.night(24, "owner")],
                     [self.night(25, conclusion="cancelled"), self.night(25, "owner", conclusion="cancelled")],
                     [self.night(25, title="Device QA (partial u728, api 34)")]):
            self.assertEqual(self.start(both, yes, last), (0, self.REST, ["default", "owner"]), last)
        self.assertEqual(self.start(both, yes, [self.night(25), self.night(24, "owner")]), (0, self.REST, ["owner"]))

    def test_the_morning_table_names_a_phone_without_a_night(self):
        for last, red in ((self.night(26), False), (self.night(25), False), (self.night(24), True),
                          (self.night(26, conclusion="cancelled"), True)):
            old = [] if last["conclusion"] == "success" else [self.night(23)]
            lines, got = n.report_rows([last, *old, self.night(26, "owner")], "d" * 40,
                                       now=dt.datetime(2026, 12, 27, 2, 30))
            self.assertEqual(got, red, last)
            self.assertEqual("no finished night for 2 days" in "\n".join(lines), red, last)
        lines, got = n.report_rows([self.night(26)], "d" * 40, now=dt.datetime(2026, 12, 27, 2, 30))
        self.assertTrue(got)
        self.assertIn("owner's phone (Android 14): no finished night for 2 days (none found)", "\n".join(lines))

    def test_when_github_does_not_answer_the_night_runs(self):
        def broken(a, b):
            raise OSError("no answer")
        self.assertEqual(self.start([self.round()], broken, [self.night(25), self.night(25, "owner")]),
                         (0, self.REST, ["default", "owner"]))


class LateStart(unittest.TestCase):
    """27 Dec 2026: GitHub sent the 03:47 IST start at 07:01 IST, and the whole night round ran by day."""

    def test_only_a_clock_start_in_the_night_runs(self):
        for event, day, hour, minute, late in (
                ("schedule", 26, 20, 11, False), ("schedule", 26, 22, 17, False), ("schedule", 27, 0, 29, False),
                ("schedule", 27, 0, 30, True), ("schedule", 27, 1, 31, True), ("schedule", 27, 12, 0, True),
                ("workflow_dispatch", 27, 1, 31, False), (None, 27, 1, 31, False)):
            self.assertEqual(n.too_late(event, dt.datetime(2026, 12, day, hour, minute)), late, (event, hour, minute))

    def test_a_late_start_touches_nothing_and_says_so(self):
        said = []
        with mock.patch.object(n, "_setup", side_effect=AssertionError("asked GitHub")), \
                mock.patch.object(qd, "main", side_effect=AssertionError("started a phone run")), \
                mock.patch.object(n, "_summary", said.extend), mock.patch("builtins.print"):
            self.assertEqual(n.start("main", now=dt.datetime(2026, 12, 27, 1, 31), event="schedule"), 0)
        self.assertIn("nothing started", said[0])
        self.assertIn("27 Dec 07:01 IST", "\n".join(said))

    def test_the_command_passes_the_event_of_the_run(self):
        for event in ("schedule", "workflow_dispatch"):
            with mock.patch.dict(os.environ, {"GITHUB_EVENT_NAME": event}), mock.patch.object(n, "start") as go:
                n.main(["start", "--ref", "main"])
            go.assert_called_once_with("main", event=event)


class NeverCancelNeverRepeat(unittest.TestCase):
    def test_nightly_sees_a_land_branch_journeys_run(self):
        land_run = {"id": 9, "path": ".github/workflows/qa-journeys.yml", "status": "in_progress", "head_sha": "b" * 40,
                    "display_title": "Cross-role journeys (owner phone, api 34) [land 0123456789ab]"}
        go, why = n.journeys_decision([land_run], "a" * 40)
        self.assertFalse(go)
        self.assertIn("still running", why)
        src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "nightly.py"), encoding="utf-8").read()
        self.assertIn("R-1067: a journeys run going on any branch", src)

    def test_journeys_wait_for_a_running_one(self):
        go, why = n.journeys_decision([run(9, JRN, "Cross-role journeys (owner phone, api 34)", sha="c" * 40,
                                           status="in_progress", conclusion=None)], "a" * 40)
        self.assertFalse(go)
        self.assertIn("still running", why)

    def test_journeys_skip_a_tested_commit_but_not_a_cancelled_one(self):
        j = "Cross-role journeys (owner phone, api 34)"
        self.assertFalse(n.journeys_decision([run(9, JRN, j, conclusion="failure")], "a" * 40)[0])
        self.assertTrue(n.journeys_decision([run(9, JRN, j, conclusion="cancelled")], "a" * 40)[0])
        self.assertTrue(n.journeys_decision([run(9, JRN, j, sha="d" * 40)], "a" * 40)[0])

    def test_dispatch_already_ran(self):
        key = qd.want_key("", "owner")
        rs = [run(1, DEV, "Device QA (owner phone, api 34)", conclusion="failure"),
              run(2, DEV, "Device QA (owner phone, api 34)", conclusion="cancelled"),
              run(3, DEV, "Device QA (Android emulator)"),
              run(4, DEV, "Device QA (owner phone, api 34)", sha="e" * 40)]
        self.assertEqual([r["id"] for r in qd.already_ran(rs, "a" * 40, key)], [1])
        self.assertEqual(qd.already_ran(rs[1:], "a" * 40, key), [])


if __name__ == "__main__":
    unittest.main()
