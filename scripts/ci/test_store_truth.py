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
# The page's version slot since 10 Dec 2026 (shape only, no page text): Play shows no single version.
PAGE_NO_VERSION = 'x"]],"Some words"]],1],"141":[[null,[]],[[[35]],[null,[]]]],"145":[null'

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
        # store-truth-api (R-1074): with no page version and no earlier page read, nothing is proven (class ApiOnly)
        self.assertIsNone(st().build_state("0.80.0", None, iso())["phone_live"])
        self.assertIsNone(st().build_state(None, [{"track": "production", "releases": [rel(80000)]}], iso())["phone_live"])
        self.assertIsNone(st().build_state(None, None, iso())["phone_live"])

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


PROVEN_10_DEC = {"schema": 1, "read_at": "2026-12-10T03:17:00Z", "phone_live": "0.81.0",
                 "public_page": {"version": "0.81.0", "reason": None}}


def api_truth(proven, completed, **kw):
    """An api-only read: phone_live is the last page-proven version, Play's production in its own field."""
    t = truth(proven, **kw)
    t.update({"phone_live_source": "api only", "phone_live_proven_at": "2026-12-10T03:17:00Z",
              "phone_production_completed": completed, "public_page": {"version": None, "reason": "x"}})
    return t


def prod(*rels):
    return [{"track": "production", "releases": list(rels)}]


class ApiOnly(unittest.TestCase):
    """store-truth-api (R-1074, F406, 17 Dec 2026): the public page shows no single version, so a read is "api only":
    phone_live stays the last version a page read proved, and Play's production release is written beside it."""

    def test_the_real_no_version_page_shape_gives_no_version(self):
        self.assertIsNone(st().page_version(PAGE_NO_VERSION))

    def test_no_page_version_keeps_the_proven_version_and_writes_the_api_one(self):
        s = st().build_state(None, prod(rel(85000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual((s["phone_live"], s["phone_live_source"]), ("0.81.0", "api only"))
        self.assertEqual(s["phone_live_proven_at"], "2026-12-10T03:17:00Z")
        self.assertEqual(s["phone_production_completed"], "0.85.0")
        self.assertEqual(s["phone_production_waiting"], "0.85.0")
        self.assertEqual(s["public_page"], {"version": None, "reason": st().WHY_PAGE})

    def test_an_api_only_read_carries_its_proof_date_forward(self):
        first = st().build_state(None, prod(rel(85000)), iso(hours_ago=6), prev=PROVEN_10_DEC)
        s = st().build_state(None, prod(rel(85000)), iso(), prev=first)
        self.assertEqual((s["phone_live"], s["phone_live_proven_at"]), ("0.81.0", "2026-12-10T03:17:00Z"))

    def test_a_carried_version_never_goes_above_play_production(self):
        s = st().build_state(None, prod(rel(80000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual(s["phone_live"], "0.80.0")

    def test_with_no_earlier_page_read_the_phone_version_stays_unknown(self):
        s = st().build_state(None, prod(rel(85000)), iso())
        self.assertIsNone(s["phone_live"])
        self.assertEqual((s["phone_live_source"], s["phone_production_completed"]), ("api only", "0.85.0"))
        self.assertFalse(st().is_fresh(s, NOW))

    def test_a_page_that_could_not_be_fetched_says_so(self):
        s = st().build_state(None, prod(rel(85000)), iso(), page_reason=st().WHY_PAGE_FETCH, prev=PROVEN_10_DEC)
        self.assertEqual(s["public_page"]["reason"], st().WHY_PAGE_FETCH)
        self.assertEqual(s["phone_live"], "0.81.0")

    def test_page_and_api_keep_the_lower_and_say_both(self):
        s = st().build_state("0.84.0", prod(rel(85000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual((s["phone_live"], s["phone_live_source"]), ("0.84.0", "public page and API"))
        self.assertEqual((s["phone_live_proven_at"], s["phone_production_completed"]), (iso(), "0.85.0"))
        self.assertEqual(s["phone_production_waiting"], "0.85.0")

    def test_api_only_counts_only_completed_releases(self):
        s = st().build_state(None, prod(rel(84000), rel(85000, "inProgress", fraction=0.2)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual(s["phone_production_completed"], "0.84.0")
        self.assertEqual(s["phone_production_waiting"], "0.85.0")
        self.assertEqual(s["phone_production_rollout"], 0.2)

    def test_no_completed_production_release_stays_unknown(self):
        s = st().build_state(None, [{"track": "internal", "releases": [rel(85000)]}], iso(), prev=PROVEN_10_DEC)
        self.assertIsNone(s["phone_live"])
        self.assertIsNone(s["phone_production_completed"])

    def test_page_reads_hours_apart_do_not_commit_again(self):
        a = st().build_state("0.80.0", prod(rel(81000)), iso(hours_ago=6))
        b = st().build_state("0.80.0", prod(rel(81000)), iso())
        self.assertFalse(st().should_commit(a, b, NOW))

    def test_the_run_summary_never_says_members_get_an_api_only_version(self):
        lines = "\n".join(st().state_lines(st().build_state(None, prod(rel(85000)), iso(), prev=PROVEN_10_DEC)))
        self.assertIn("api only", lines)
        self.assertIn("last version proven on members: **0.81.0**", lines)
        self.assertIn("Play holds 0.85.0 on production; the public page shows no single version", lines)
        self.assertNotIn("what every member gets", lines)
        self.assertNotIn("None", lines)

    def test_the_run_summary_with_nothing_proven_says_so(self):
        lines = "\n".join(st().state_lines(st().build_state(None, prod(rel(85000)), iso())))
        self.assertIn("no version proven yet", lines)
        self.assertNotIn("None", lines)

    def test_the_commit_line(self):
        api = st().build_state(None, prod(rel(85000)), iso(), prev=PROVEN_10_DEC)
        self.assertEqual(st().commit_line(api),
                         "R-667: store read: Play production holds phone 0.85.0 (api only; proven on members: 0.81.0)")
        self.assertEqual(st().commit_line(st().build_state("0.80.0", prod(rel(81000)), iso())),
                         "R-667: store read: Google Play serves phone 0.80.0")


class ApiOnlyTracker(unittest.TestCase):
    """An api-only read moves rows to Live only up to the page-proven version; newer phone rows wait for a hand move
    written "Published in vX (...)", which check_claims holds to Play's production."""

    def run_it(self, t, tag="v0.81.0"):
        return st().apply_live_truth(BACKLOG, t, lambda fid: tag, NOW)

    def test_rows_at_or_below_the_proven_version_still_flip(self):
        text, rep = self.run_it(api_truth("0.81.0", "0.85.0"))
        self.assertEqual(status_of(text, "F1")[1], "Live")
        self.assertIn("api only", rep["line"])
        self.assertIn("0.85.0", rep["line"])

    def test_rows_above_the_proven_version_wait_for_a_hand_move(self):
        text, rep = self.run_it(api_truth("0.80.0", "0.85.0"))
        self.assertEqual(status_of(text, "F1")[1], "Next release")
        self.assertEqual(rep["flipped"], [])
        f1 = [h for h in rep["held"] if h.startswith("F1 ")]
        self.assertEqual(len(f1), 1, rep["held"])
        self.assertIn("by hand", f1[0])
        self.assertIn("Published in v0.81.0 (Play Console Publishing overview, D Mon YYYY).", f1[0])

    def test_rows_above_play_production_are_held_with_plain_words(self):
        text, rep = self.run_it(api_truth("0.80.0", "0.80.0"))
        self.assertTrue(any(h.startswith("F1 ") and "production holds 0.80.0" in h for h in rep["held"]), rep["held"])

    def test_wrong_auto_rows_still_move_back(self):
        text, rep = self.run_it(api_truth("0.80.0", "0.85.0"))
        self.assertEqual(status_of(text, "F2")[1:3], ["Next release", "Built 26 Nov."])
        self.assertTrue(any("api only" in b for b in rep["back"]), rep["back"])

    def test_watch_and_admin_rows_are_held_as_before(self):
        text, rep = self.run_it(api_truth("0.81.0", "0.85.0"))
        self.assertTrue(any(h.startswith("F5 ") and "by hand" in h for h in rep["held"]), rep["held"])
        self.assertTrue(any("admin panel" in h for h in rep["held"]), rep["held"])

    def test_a_hand_move_above_play_production_is_a_claim_problem(self):
        text = BACKLOG.replace("| F6 Released fine |",
                               "| F8 Hand moved | Live | Published in v0.86.0 (Play Console Publishing overview, "
                               "17 Dec 2026). | |\n| F9 Hand ok | Live | Published in v0.85.0 (Play Console Publishing "
                               "overview, 17 Dec 2026). | |\n| F6 Released fine |")
        problems, notice = st().check_claims(text, api_truth("0.81.0", "0.85.0"), NOW)
        self.assertIsNone(notice)
        self.assertEqual(len(problems), 1, problems)
        self.assertIn("F8", problems[0])
        self.assertIn("0.85.0", problems[0])

    def test_a_released_claim_above_the_proven_version_says_how_to_move_it_by_hand(self):
        problems, notice = st().check_claims(BACKLOG, api_truth("0.80.0", "0.85.0"), NOW)
        self.assertEqual(len(problems), 1)
        self.assertIn("F2", problems[0])
        self.assertIn("api only", problems[0])
        self.assertIn("Published in v0.81.0", problems[0])

    def test_a_page_read_still_flips_rows_to_live(self):
        text, rep = self.run_it(truth("0.81.0"))
        self.assertEqual(status_of(text, "F1")[1], "Live")


class ReadRun(unittest.TestCase):
    """store-truth-api (R-1074): the scheduled read goes red only when Play's API cannot be read."""

    def read(self, html, tracks, prev=None):
        import contextlib
        import io
        import json
        import tempfile
        from unittest import mock
        m = st()

        def fake_tracks():
            if isinstance(tracks, Exception):
                raise tracks
            return tracks
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "truth.json")
            if prev:
                with open(out, "w", encoding="utf-8") as f:
                    json.dump(prev, f)
            env = {"GITHUB_STEP_SUMMARY": os.path.join(d, "summary.md"), "GITHUB_OUTPUT": os.path.join(d, "out.txt")}
            buf = io.StringIO()
            with mock.patch.object(m, "fetch_page", lambda: html), mock.patch.object(m, "read_tracks", fake_tracks), \
                    mock.patch.dict(os.environ, env), contextlib.redirect_stdout(buf):
                rc = m.main(["--read", "--out", out])
            written = m.load_truth_file(out)
        return rc, (None if prev and written == prev else written), buf.getvalue()

    def test_no_version_page_and_a_readable_api_write_an_api_only_read(self):
        rc, t, log = self.read(PAGE_NO_VERSION, prod(rel(85000)), PROVEN_10_DEC)
        self.assertEqual(rc, 0)
        self.assertEqual((t["phone_live"], t["phone_live_source"]), ("0.81.0", "api only"))
        self.assertEqual(t["phone_production_completed"], "0.85.0")
        self.assertIn("::warning title=Store read: api only::", log)
        self.assertNotIn("::error", log)

    def test_a_page_not_fetched_after_a_page_read_keeps_the_proven_version(self):
        rc, t, log = self.read(None, prod(rel(85000)), PROVEN_10_DEC)
        self.assertEqual(rc, 0)
        self.assertEqual(t["public_page"]["reason"], st().WHY_PAGE_FETCH)
        self.assertEqual(t["phone_live"], "0.81.0")

    def test_an_api_that_cannot_be_read_is_red_and_writes_nothing(self):
        rc, t, log = self.read(PAGE_NO_VERSION, RuntimeError("no Play key"), PROVEN_10_DEC)
        self.assertEqual(rc, 1)
        self.assertIsNone(t)
        self.assertIn(st().WHY_API, log)

    def test_no_completed_production_release_is_red_and_writes_nothing(self):
        rc, t, log = self.read(PAGE_141, [{"track": "internal", "releases": [rel(85000)]}])
        self.assertEqual(rc, 1)
        self.assertIsNone(t)
        self.assertIn(st().WHY_NO_PROD, log)

    def test_a_page_with_a_version_keeps_the_page_rule(self):
        rc, t, log = self.read(PAGE_141, prod(rel(81000)))
        self.assertEqual(rc, 0)
        self.assertEqual((t["phone_live"], t["phone_live_source"]), ("0.80.0", "public page and API"))
        self.assertNotIn("::warning", log)


if __name__ == "__main__":
    unittest.main()
