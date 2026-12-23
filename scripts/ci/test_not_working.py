"""R-1099 faster-release-check D13: the owner's list of what is not working, and his go line (not_working.py)."""
import datetime as dt
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import not_working as n  # noqa: E402
import test_faults as tf  # noqa: E402

SHA, TODAY = "a" * 40, "2026-12-24"


def red(part, run=1, phone="default", platform="android"):
    return {"platform": platform, "phone": phone, "part": part, "run": run, "url": f"https://x/{run}"}


def row(verdict, part, run=1, **k):
    return {"id": "TF-900", "date": "2026-12-22", "verdict": verdict, "signature": f"part {part} red", "what": "w",
            "runs": [run], "fix": "1234567", **k}


CHART = row("APP_BUG", "U637", id="TF-901", fix="open:F9", serious=False, member_sees="The chart is empty.",
            phone="Android, every phone", reach="Every member who opens a chart.")


class Unproven(unittest.TestCase):
    """Review 23 Dec 2026, finding 6: what no test has ever proven is said, each time, until it is proven."""

    def test_each_name_of_not_proven_yet_is_an_item(self):
        with open(os.path.join(n.HERE, "must_pass.json"), encoding="utf-8") as f:
            names = json.load(f)["_not_proven_yet"]
        self.assertEqual(n.not_proven(), names)
        got = n.build(SHA, [], [], TODAY)
        self.assertEqual([i["id"] for i in got["items"]], [f"not proven: {k}" for k in names])
        for k, v in names.items():
            self.assertIn(k, n.UNPROVEN, "write its plain words")
            self.assertNotIn(k, got["text"])
        self.assertEqual("Nothing is known to be broken" in got["text"], not names)

    def test_a_new_name_without_plain_words_is_still_said(self):
        self.addCleanup(setattr, n, "not_proven", n.not_proven)
        n.not_proven = lambda: {"XJ9": {"heading": "money", "kind": "journeys", "why": "x"}}
        got = n.build(SHA, [], [], TODAY)
        self.assertEqual(len(got["items"]), 1)
        self.assertIn("No test has proven this yet: paying.", got["text"])


class List(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, n, "not_proven", n.not_proven)
        n.not_proven = dict

    def test_an_anr_of_the_cloud_phone_is_said(self):
        got = n.build(SHA, [red("anr")], [row("CLOUD", "x", what="SCAN FOUND anr: the cloud phone stood still")], TODAY)
        self.assertEqual(got["items"], [])
        self.assertIn("The app stopped responding in a test, because the cloud phone stood still. The release needs the "
                      "same tests green after that: https://x/1", got["text"])
        self.assertNotIn("1 cloud fault", got["text"])

    def test_nothing_is_wrong(self):
        self.assertEqual(n.build(SHA, [], [], TODAY), {"items": [], "text": n.NOTHING})

    def test_a_real_bug_says_all_five_things(self):
        got = n.build(SHA, [red("u637"), red("u637", phone="owner")], [CHART], TODAY)
        self.assertEqual(len(got["items"]), 1)  # the two reds are this bug, not two unknown causes
        for words in ("The chart is empty.", "Android, every phone", "Every member who opens a chart.",
                      "22 Dec 2026 (2 days)", "My pick: go. Nobody loses", "go or stop"):
            self.assertIn(words, got["text"])

    def test_a_known_open_bug_that_no_test_shows(self):
        r = {**CHART, "workflow": "none", "runs": []}
        self.assertEqual(n.build(SHA, [], [r], TODAY)["items"][0]["id"], "TF-901")

    def test_a_serious_bug_comes_first_and_says_stop(self):
        got = n.build(SHA, [], [CHART, {**CHART, "id": "TF-902", "serious": True, "member_sees": "Sets are lost."}], TODAY)
        self.assertEqual([i["pick"] for i in got["items"]], ["stop", "go"])
        self.assertIn("1. Sets are lost.", got["text"])

    def test_faulty_and_cloud_share_one_line_and_need_no_go(self):
        got = n.build(SHA, [red("u1"), red("u2"), red("u3")],
                      [row("WRONG_TEST", "U1"), row("CHECKER", "U2"), row("CLOUD", "U3")], TODAY)
        self.assertEqual(got["items"], [])
        self.assertEqual(got["text"], n.NOTHING + "\nNot a fault in the app: 2 faulty tests and 1 cloud fault.")

    def test_cause_not_known_with_no_row_and_with_an_unknown_row(self):
        got = n.build(SHA, [red("u888"), red("u889")], [row("UNKNOWN", "U889")], TODAY)
        self.assertEqual([i["pick"] for i in got["items"]], ["stop", "go"])
        self.assertEqual(got["text"].count("Cause not known."), 2)
        self.assertIn("https://x/1", got["text"])

    def test_one_phone_without_a_row_is_not_looked_into(self):
        got = n.build(SHA, [red("u889"), red("u889", run=2, phone="owner")], [row("UNKNOWN", "U889")], TODAY)
        self.assertEqual([i["pick"] for i in got["items"]], ["stop"])
        self.assertIn("set up like yours", got["items"][0]["phone"])

    def test_a_row_for_another_part_or_another_run_says_nothing(self):
        rows = [row("WRONG_TEST", "U1"), row("WRONG_TEST", "U2", run=9)]
        self.assertEqual(len(n.build(SHA, [red("u2"), red("u11")], rows, TODAY)["items"]), 2)
        self.assertEqual(n.rows_for(red("a"), [row("CLOUD", "x", what="a part of it")]), [])
        self.assertEqual(len(n.rows_for(red("a"), [row("CLOUD", "A")])), 1)

    def test_iphone_and_journey_names(self):
        i = red("ios-r899-plus", platform="iphone", phone="iphone")
        self.assertEqual(len(n.rows_for(i, [row("CLOUD", "x", signature="group plus plus-monthly in light mode")])), 1)
        i = red("ios-rest-alert", platform="iphone", phone="iphone")
        self.assertEqual(len(n.rows_for(i, [row("CLOUD", "x", signature="group launch ios-rest-alert-closed")])), 1)
        self.assertEqual(len(n.rows_for(red("journeys"), [row("CLOUD", "x", signature="XJ4b stopped")])), 1)

    def test_a_must_pass_red_with_no_known_cause_says_stop(self):
        got = n.build(SHA, [red("u1014")], [row("UNKNOWN", "U1014")], TODAY)
        self.assertEqual(got["items"][0]["pick"], "stop")
        self.assertIn("joining a gym", got["text"])

    def test_a_bug_without_plain_words_stops_the_list_with_its_id(self):
        with self.assertRaisesRegex(n.ListStopped, r"TF-901 \(reach\)"):
            n.build(SHA, [], [{**CHART, "reach": " "}], TODAY)

    def test_a_fixed_bug_is_not_an_item(self):
        import card_ready
        self.addCleanup(setattr, card_ready, "git_is_ancestor", card_ready.git_is_ancestor)
        old = {**CHART, **row("APP_BUG", "U1", date="2026-12-19")}
        card_ready.git_is_ancestor = lambda a, b: False
        got = n.build(SHA, [red("u1")], [old], TODAY)
        self.assertEqual([i["id"] for i in got["items"]], ["TF-900"], "TF-161: its fix is not in this version")
        self.assertIn("The fix is ready, but it is not in this version.", got["text"])
        card_ready.git_is_ancestor = lambda a, b: (a, b) == ("1234567", SHA)
        got = n.build(SHA, [red("u1")], [old], TODAY)
        self.assertEqual(got["items"], [])
        self.assertIn("Fixed in this version after the test ran: 1 app fault.", got["text"])


def ist(d, h, m=0):
    return dt.datetime(2026, 12, d, h, m, tzinfo=n.IST)


class Go(unittest.TestCase):
    """Review 23 Dec 2026, finding 4: his go is for one version and one list, in his words, said after the last release."""

    CODE = n.list_code([{"id": "TF-901"}, {"id": "u888"}]) if hasattr(n, "list_code") else ""

    def problem(self, msg, version="0.87.0", now=ist(24, 12)):
        return n.go_problem(msg, version, self.CODE, ist(22, 18, 50), now)

    def line(self, words="yes go", when="24 Dec 2026, 10:15 IST", version="0.87.0", code=None):
        return f'Go with known problems {version} [{code or self.CODE}]: "{words}" ({when})'

    def test_his_go(self):
        self.assertIsNone(self.problem("v0.87.0\n\n" + self.line() + "\n"))
        for when in ("2026-12-24 10:15", "24 December 2026, 10.15", "Dec 24, 2026 10:15 am", "24 Dec 2026 04:45 UTC",
                     "24 Dec 2026, 12:10 IST"):  # the last one: 10 minutes ahead of this clock
            self.assertIsNone(self.problem(self.line("Go, no problem, the chart can wait", when)), when)
        self.assertIsNone(self.problem(self.line(version="v0.87.0")))

    def test_the_list_gives_the_code(self):
        a, b, c = {"id": "TF-901", "sees": "x"}, {"id": "u888"}, {"id": "TF-902"}
        self.assertRegex(self.CODE, r"^[0-9a-f]{6}$")
        self.assertEqual(n.list_code([b, {**a, "sees": "other words", "since": "later"}]), self.CODE)
        self.assertNotEqual(n.list_code([a, b, c]), self.CODE, "a new problem")
        self.assertNotEqual(n.list_code([a]), self.CODE)

    def test_no_go(self):
        for msg in ("", None, 'Go with known problems: "yes go" (24 Dec 2026, 10:15 IST)', self.line(""),
                    self.line("<his words>"), self.line("..."), self.line().split(" (")[0], self.line(when="date time"),
                    self.line(when="24 Dec 2026"), self.line(when="31 Feb 2026, 10:15"), "He did not say " + self.line()):
            self.assertTrue(self.problem(msg), msg)

    def test_another_version_or_another_list(self):
        for msg in (self.line(version="0.86.0"), self.line(code="abcdef")):
            self.assertIn("another version or another list", self.problem(msg))
        self.assertIsNone(self.problem(self.line(code="abcdef") + "\n\n" + self.line()), "one line for each phone's list")

    def test_words_that_say_no(self):
        for words in ("not go, stop it", "Stop", "do not release", "don't go", "don\u2019t release this", "no", "Not yet",
                      "never", "wait for tomorrow"):
            self.assertIn("do not say go", self.problem(self.line(words)), words)
        self.assertTrue(self.problem(self.line() + "\n" + self.line("stop")), "a stop beside a go is a stop")

    def test_the_date(self):
        self.assertIn("before the last release", self.problem(self.line(when="22 Dec 2026, 18:49 IST")))
        self.assertIn("in the future", self.problem(self.line(when="24 Dec 2026, 12:11 IST")))
        self.assertIn("last release could not be read", n.go_problem(self.line(), "0.87.0", self.CODE, None, ist(24, 12)))

    def test_the_line_to_copy(self):
        for name, fake in (("last_release", lambda sha: ist(22, 18)), ("_now", lambda: ist(24, 12))):
            self.addCleanup(setattr, n, name, getattr(n, name))
            setattr(n, name, fake)
        items = [{"id": "TF-901"}, {"id": "u888"}]
        said = n.go_missing(SHA, "", "0.87.0", items)
        blank = f'Go with known problems 0.87.0 [{self.CODE}]: "<his words>" (date time)'
        self.assertTrue(said.startswith(blank), said)
        self.assertTrue(n.go_missing(SHA, blank, "0.87.0", items), "the blank line itself is no go")
        filled = blank.replace("<his words>", "go").replace("date time", "24 Dec 2026 10:15")
        self.assertIsNone(n.go_missing(SHA, filled, "0.87.0", items))

    def test_the_last_release_is_the_date_of_its_tag(self):
        import card_check
        self.addCleanup(setattr, card_check, "last_release_tag_before_head", card_check.last_release_tag_before_head)
        card_check.last_release_tag_before_head = lambda sha: None
        self.assertIsNone(n.last_release(SHA))
        card_check.last_release_tag_before_head = lambda sha: "v0.0.0-not-there"
        self.assertIsNone(n.last_release(SHA))


class Rounds(unittest.TestCase):
    def test_reds_of(self):
        jobs = [{"name": "device-qa (4-workout)", "conclusion": "failure", "log": "x [qa] PART UAT5 FAILED (a)"},
                {"name": "device-qa (3-x)", "conclusion": "failure", "log": "the scan found a crash"},
                {"name": "device-qa (2-y)", "conclusion": "success", "log": "[qa] PART U1 FAILED"},
                {"name": "report", "conclusion": "failure", "log": ""}]
        run = {"id": 7, "html_url": "u", "conclusion": "failure"}
        got = n.reds_of(run, "android", "owner", jobs, lambda j: j["log"])
        self.assertEqual([r["part"] for r in got], ["uat5", "group 3-x"])
        twice = "[qa] PART UATR1014D3 FAILED (x.yaml)\n[qa] PART U1014 FAILED TWICE (kept)\n[qa] NO RETRY U5: late"
        got = n.reds_of(run, "android", "owner", jobs[:1], lambda j: twice)
        self.assertEqual([r["part"] for r in got], ["u1014", "u5"])
        trial = {**run, "display_title": "iPhone trial only=ios-r950"}
        got = n.reds_of(trial, "iphone", "iphone", [{"name": "checks (join)", "conclusion": "failure"}], lambda j: "")
        self.assertEqual([r["part"] for r in got], ["ios-r950"])
        got = n.reds_of(run, "iphone", "iphone", [{"name": "checks (join)", "conclusion": "failure"}],
                        lambda j: "- FAILED: ios-r866 (step r866), log x")
        self.assertEqual([r["part"] for r in got], ["ios-r866"])
        self.assertEqual(n.reds_of(run, "android", "owner", [], None)[0]["part"], "whole round")
        self.assertEqual(n.reds_of(run, "android", "journeys", [], None)[0]["part"], "journeys")
        self.assertEqual(n.reds_of({**run, "conclusion": "success"}, "android", "journeys", [], None), [])


class TheLog(unittest.TestCase):
    def test_every_bug_of_today_has_plain_words_and_f472_is_there(self):
        with open(os.path.join(tf.ROOT, tf.LOG_PATH), encoding="utf-8") as f:
            rows = [json.loads(ln) for ln in f if ln.strip()]
        opened = [r for r in rows if tf.is_open(r)]
        self.assertEqual([r["id"] for r in opened if tf.row_problems(r)], [])
        f472 = next(r for r in rows if r.get("fix") == "open:F472" or r["id"] == "TF-245")
        self.assertEqual((f472["workflow"], f472["runs"]) if tf.is_open(f472) else ("none", []), ("none", []))


if __name__ == "__main__":
    unittest.main()
