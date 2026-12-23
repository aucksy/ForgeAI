"""R-1099 faster-release-check D13: the owner's list of what is not working, and his go line (not_working.py)."""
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
        self.assertNotIn("Nothing is known to be broken", got["text"])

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


class Go(unittest.TestCase):
    def test_his_go(self):
        self.assertTrue(n.has_go('v0.87.0\n\nGo with known problems: "yes go" (24 Dec 2026, 10:15 IST)\n'))
        self.assertTrue(n.has_go('Go with known problems: "Go" (2026-12-24 10:15)'))

    def test_no_go(self):
        for msg in ("", None, 'Go with known problems: "" (24 Dec 2026, 10:15 IST)',
                    'Go with known problems: "<his words>" (24 Dec 2026, 10:15 IST)',
                    'Go with known problems: "..." (24 Dec 2026, 10:15 IST)', 'Go with known problems: "yes go"',
                    'Go with known problems: "yes go" (<date time>)', 'Go with known problems: "yes go" (24 Dec 2026)',
                    'He did not say Go with known problems: "yes" (24 Dec 2026, 10:15 IST)'):
            self.assertFalse(n.has_go(msg), msg)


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
