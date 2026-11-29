"""R-667 (family D-01): a release is Live only when Google Play really serves it.

Self-tests for scripts/ci/store_truth.py and the tracker's mark_shipped. Standard library only, seconds.
  python3 -m unittest discover -s scripts/ci -p 'test_store_truth.py'
Every fixture here is synthetic: no real Play page text, no names, no addresses.
"""
import datetime as dt
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "scripts"))

NOW = dt.datetime(2026, 11, 29, 12, 0, tzinfo=dt.timezone.utc)


def st():
    import store_truth  # noqa: E402 (imported inside each test so a missing module fails only that test)
    return store_truth


def iso(days_ago=0, hours_ago=0):
    return (NOW - dt.timedelta(days=days_ago, hours=hours_ago)).strftime("%Y-%m-%dT%H:%M:%SZ")


def rel(code, status="completed", notes="• A real line.", fraction=None):
    r = {"name": "x", "versionCodes": [str(code)], "status": status,
         "releaseNotes": [{"language": "en-US", "text": notes}]}
    if fraction is not None:
        r["userFraction"] = fraction
    return r


def truth(live="0.80.0", days_ago=0, wear_production=None, waiting=None):
    return {"schema": 1, "read_at": iso(days_ago), "phone_live": live, "phone_production_waiting": waiting,
            "wear_production": wear_production, "public_page": {"version": live, "reason": None}}


PAGE_141 = 'x"]],"Some words"]],1],"141":[[["0.80.0"]],[[[36]],[[[24,"7.0"]]]]],"145":[null'
PAGE_FALLBACK = 'abc,[[["0.79.2"]],[[[35]],[[[24,"7.0"]]]]],def'
PAGE_VARIES = '<div>Version</div><div>Varies with device</div>'

BACKLOG = """# Project Tracker

## Feature backlog

### Member app
| Feature | Status | Details | How it will work |
|---|---|---|---|
| F1 Phone number backup | Next release | Built 25 Nov. | |
| F2 Old thing | Live | Released in v0.81.0. Built 26 Nov. | |
| F3 Hand row | Live | Released in v0.62.0 (testers, 31 Oct check). | |
| F4 Owner moved | Live | Built 20 Nov, you moved it. | |
| F5 Watch rest card | Next release | Built 25 Nov. | |
| F6 Released fine | Live | Released in v0.79.0. Built 15 Nov. | |

### Admin app (gym owner and staff)
| Feature | Status | Details | How it will work |
|---|---|---|---|
| F7 Panel report | Next release | Built 25 Nov. | |

---

## Something else
| F9 Not a backlog row | Next release | x | |
"""


def status_of(text, fid):
    for line in text.splitlines():
        if line.startswith("| " + fid + " "):
            return [c.strip() for c in line.split("|")[1:-1]]
    raise AssertionError(fid + " not found")


class PageParse(unittest.TestCase):
    def test_141_form(self):
        self.assertEqual(st().page_version(PAGE_141), "0.80.0")

    def test_fallback_form(self):
        self.assertEqual(st().page_version(PAGE_FALLBACK), "0.79.2")

    def test_varies_or_nothing_is_unknown(self):
        self.assertIsNone(st().page_version(PAGE_VARIES))
        self.assertIsNone(st().page_version(""))

    def test_two_different_fallback_versions_is_unknown(self):
        self.assertIsNone(st().page_version(PAGE_FALLBACK + ' [[["0.80.0"]],[[[36]]'))


class Versions(unittest.TestCase):
    def test_codes(self):
        self.assertEqual(st().version_for_code(80000), "0.80.0")
        self.assertEqual(st().version_for_code(1000080000), "0.80.0")
        self.assertEqual(st().version_for_code(1002003), "1.2.3")

    def test_numeric_compare(self):
        self.assertGreater(st().vtuple("0.100.0"), st().vtuple("0.81.0"))
        self.assertGreater(st().vtuple("v1.0.0"), st().vtuple("0.999.999"))


class LiveVersion(unittest.TestCase):
    def test_waiting_for_publish_is_not_live(self):
        tracks = [{"track": "production", "releases": [rel(81000)]}]
        s = st().build_state("0.80.0", tracks, iso())
        self.assertEqual(s["phone_live"], "0.80.0")
        self.assertEqual(s["phone_production_waiting"], "0.81.0")

    def test_staged_rollout_is_not_live(self):
        tracks = [{"track": "production", "releases": [rel(80000), rel(81000, "inProgress", fraction=0.2)]}]
        s = st().build_state("0.81.0", tracks, iso())
        self.assertEqual(s["phone_live"], "0.80.0")

    def test_both_agree(self):
        tracks = [{"track": "production", "releases": [rel(81000)]}, {"track": "alpha", "releases": [rel(82000)]}]
        s = st().build_state("0.81.0", tracks, iso())
        self.assertEqual(s["phone_live"], "0.81.0")
        self.assertIsNone(s["phone_production_waiting"])
        self.assertIsNone(s["wear_production"])

    def test_api_missing_or_page_unknown_is_unknown(self):
        self.assertIsNone(st().build_state("0.80.0", None, iso())["phone_live"])
        self.assertIsNone(st().build_state(None, [{"track": "production", "releases": [rel(80000)]}], iso())["phone_live"])

    def test_wear_production(self):
        tracks = [{"track": "production", "releases": [rel(80000)]},
                  {"track": "wear:production", "releases": [rel(1000079000)]}]
        self.assertEqual(st().build_state("0.80.0", tracks, iso())["wear_production"], "0.79.0")

    def test_state_holds_no_release_note_text(self):
        tracks = [{"track": "production", "releases": [rel(80000, notes="• Secret words here.")]}]
        self.assertNotIn("Secret words", repr(st().build_state("0.80.0", tracks, iso())))


class Freshness(unittest.TestCase):
    def test_fresh(self):
        self.assertTrue(st().is_fresh(truth(days_ago=6), NOW))

    def test_not_fresh(self):
        self.assertFalse(st().is_fresh(None, NOW))
        self.assertFalse(st().is_fresh(truth(days_ago=8), NOW))
        self.assertFalse(st().is_fresh(truth(live=None), NOW))

    def test_newer_copy_wins(self):
        old, new = truth("0.81.0", days_ago=2), truth("0.80.0", days_ago=0)
        self.assertIs(st().pick_newer(old, new), new)
        self.assertIs(st().pick_newer(new, old), new)
        self.assertIs(st().pick_newer(None, old), old)

    def test_commit_on_change_or_heartbeat(self):
        prev = truth(days_ago=1)
        same = dict(prev, read_at=iso())
        self.assertFalse(st().should_commit(prev, same, NOW))
        self.assertTrue(st().should_commit(prev, dict(same, phone_live="0.81.0"), NOW))
        self.assertTrue(st().should_commit(truth(days_ago=3), same, NOW))
        self.assertTrue(st().should_commit(None, same, NOW))


class Verify(unittest.TestCase):
    LISTED = [
        {"track": "internal", "releases": [rel(81000)]},
        {"track": "alpha", "releases": [rel(81000)]},
        {"track": "beta", "releases": [rel(82000)]},  # a newer build already there = reached
        {"track": "wear:internal", "releases": [rel(1000081000, notes="Small fixes and improvements.")]},
        {"track": "wear:alpha", "releases": [rel(1000080000)]},
        {"track": "wear:beta", "releases": []},
    ]

    def test_rows_and_review_wording(self):
        rows, missing, review = st().verify_rows(
            "0.81.0", ["internal", "alpha", "beta"], ["wear:internal", "wear:closed", "wear:beta"], self.LISTED)
        by = {(r["form"], r["track"]): r for r in rows}
        self.assertEqual(by[("phone", "alpha")]["state"], "holds")
        self.assertEqual(by[("phone", "beta")]["state"], "newer")
        self.assertTrue(by[("watch", "wear:internal")]["stand_in_notes"])
        self.assertEqual(by[("watch", "wear:alpha")]["state"], "missing")  # wear:closed resolved to wear:alpha
        self.assertEqual(sorted(missing), ["wear:alpha", "wear:beta"])
        self.assertTrue(review)  # phone + wear:internal hold it, watch closed/open do not

    def test_phone_missing_is_not_review(self):
        listed = [{"track": "internal", "releases": [rel(81000)]}, {"track": "alpha", "releases": [rel(80000)]}]
        rows, missing, review = st().verify_rows("0.81.0", ["internal", "alpha"], [], listed)
        self.assertEqual(missing, ["alpha"])
        self.assertFalse(review)

    def test_track_play_does_not_list_is_not_review(self):
        listed = [t for t in self.LISTED if t["track"] != "wear:alpha"]
        rows, missing, review = st().verify_rows(
            "0.81.0", ["internal", "alpha", "beta"], ["wear:internal", "wear:closed", "wear:beta"], listed)
        self.assertIn("wear:closed", missing)
        self.assertFalse(review)

    def test_draft_is_not_reached(self):
        listed = [{"track": "internal", "releases": [rel(81000, "draft")]}]
        rows, missing, review = st().verify_rows("0.81.0", ["internal"], [], listed)
        self.assertEqual(missing, ["internal"])

    def test_all_reached(self):
        listed = [{"track": "internal", "releases": [rel(81000)]}]
        rows, missing, review = st().verify_rows("0.81.0", ["internal"], [], listed)
        self.assertEqual((missing, review), ([], False))


class MarkShipped(unittest.TestCase):
    def run_it(self, t, tag="v0.81.0"):
        return st().apply_live_truth(BACKLOG, t, lambda fid: tag, NOW)

    def test_tag_above_live_stays_next_release(self):
        text, rep = self.run_it(truth("0.80.0"))
        self.assertEqual(status_of(text, "F1")[1], "Next release")

    def test_tag_at_live_flips(self):
        text, rep = self.run_it(truth("0.81.0"))
        self.assertEqual(status_of(text, "F1")[1:3], ["Live", "Released in v0.81.0. Built 25 Nov."])
        self.assertIn("F1", " ".join(rep["flipped"]))

    def test_stale_or_missing_moves_nothing(self):
        for t in (None, truth("0.81.0", days_ago=8), truth(None)):
            text, rep = self.run_it(t)
            self.assertEqual(text, BACKLOG)
            self.assertIn("nothing moved", rep["line"])

    def test_auto_row_above_live_flips_back(self):
        text, rep = self.run_it(truth("0.80.0"))
        self.assertEqual(status_of(text, "F2")[1:3], ["Next release", "Built 26 Nov."])
        self.assertIn("F2", " ".join(rep["back"]))

    def test_hand_rows_and_owner_moves_untouched(self):
        text, rep = self.run_it(truth("0.50.0"))
        self.assertEqual(status_of(text, "F3")[1], "Live")
        self.assertEqual(status_of(text, "F4")[1], "Live")

    def test_released_row_at_or_below_live_untouched(self):
        text, rep = self.run_it(truth("0.80.0"))
        self.assertEqual(status_of(text, "F6")[1], "Live")

    def test_admin_and_watch_rows_held(self):
        text, rep = self.run_it(truth("0.81.0"))
        self.assertEqual(status_of(text, "F7")[1], "Next release")
        self.assertEqual(status_of(text, "F5")[1], "Next release")
        held = " ".join(rep["held"])
        self.assertIn("F7", held)
        self.assertIn("F5", held)
        # The API's Wear production "completed" cannot prove the watch is live (managed publishing): still held.
        text2, _ = self.run_it(truth("0.81.0", wear_production="0.81.0"))
        self.assertEqual(status_of(text2, "F5")[1], "Next release")

    def test_odd_tag_moves_nothing(self):
        text, rep = self.run_it(truth("0.81.0"), tag="v0.81.0-rc1")
        self.assertEqual(text, BACKLOG)

    def test_rows_outside_the_backlog_untouched(self):
        text, rep = self.run_it(truth("0.81.0"))
        self.assertEqual(status_of(text, "F9")[1], "Next release")

    def test_no_tag_no_flip(self):
        text, rep = st().apply_live_truth(BACKLOG, truth("0.81.0"), lambda fid: None, NOW)
        self.assertEqual(status_of(text, "F1")[1], "Next release")

    def test_tracker_mark_shipped_uses_the_truth(self):
        import owner_inbox_page as page
        text, n = page.mark_shipped(BACKLOG, truth=truth("0.80.0"), tag_for=lambda fid: "v0.81.0", now=NOW)
        self.assertEqual(status_of(text, "F1")[1], "Next release")
        text, n = page.mark_shipped(BACKLOG, truth=truth("0.81.0"), tag_for=lambda fid: "v0.81.0", now=NOW)
        self.assertEqual(status_of(text, "F1")[1], "Live")


class Claims(unittest.TestCase):
    def test_live_above_store_fails(self):
        problems, notice = st().check_claims(BACKLOG, truth("0.80.0"), NOW)
        self.assertEqual(len(problems), 1)
        self.assertIn("F2", problems[0])

    def test_missing_or_stale_is_a_notice(self):
        for t in (None, truth("0.50.0", days_ago=9)):
            problems, notice = st().check_claims(BACKLOG, t, NOW)
            self.assertEqual(problems, [])
            self.assertTrue(notice)

    def test_claim_without_v_is_checked(self):
        text = BACKLOG.replace("| Live | Released in v0.79.0.", "| Live | Released in 0.81.0.")
        self.assertNotEqual(text, BACKLOG)
        problems, _ = st().check_claims(text, truth("0.80.0"), NOW)
        self.assertEqual(len(problems), 2)

    @unittest.skipIf(os.environ.get("STORE_TRUTH_SELF_TESTS_ONLY") == "1",
                     "store-truth.yml: a wrong inbox row must not stop the read that would clear it")
    def test_real_inbox_against_real_truth(self):
        s = st()
        with open(os.path.join(ROOT, "docs", "OWNER-INBOX.md"), encoding="utf-8") as f:
            text = f.read()
        t = s.load_truth_file(os.path.join(ROOT, "docs", "release", "store-truth.json"))
        problems, notice = s.check_claims(text, t, dt.datetime.now(dt.timezone.utc))
        self.assertEqual(problems, [])


if __name__ == "__main__":
    unittest.main()
