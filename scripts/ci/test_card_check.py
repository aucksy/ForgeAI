#!/usr/bin/env python3
"""Self-tests for the No Gaps card check (card_check.py). No git, no network: made-up cards and commits.

Run: python3 -m unittest discover -s scripts/ci -p 'test_card_check.py'   (ci.yml runs it)
"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import card_check as cc  # noqa: E402


def card(cid="R-630", lane="full", status="active", done=(), **kw):
    c = {"id": cid, "title": "t", "lane": lane, "family": "a cause", "approved_by": "his words, 27 Nov 2026",
         "status": status, "gates": {g: {"done": g in done, "evidence": "run 123" if g in done else ""}
                                     for g in cc.GATES}}
    c.update(kw)
    return c


class CardProblems(unittest.TestCase):
    def test_good_active_card(self):
        self.assertEqual(cc.card_problems(card()), [])

    def test_bad_id_lane_status_family(self):
        self.assertTrue(cc.card_problems(card(cid="x")))
        self.assertTrue(cc.card_problems(card(lane="huge")))
        self.assertTrue(cc.card_problems(card(status="maybe")))
        self.assertTrue(cc.card_problems(card(family=" ")))

    def test_missing_gate(self):
        c = card()
        del c["gates"]["G6_proven"]
        self.assertTrue(cc.card_problems(c))

    def test_full_needs_his_words(self):
        self.assertTrue(cc.card_problems(card(approved_by="")))
        self.assertEqual(cc.card_problems(card(lane="standard", approved_by="")), [])

    def test_done_needs_every_lane_gate(self):
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, "docs", "designs"))
        with open(os.path.join(d, "docs", "designs", "R-630.md"), "w") as f:
            f.write("x")
        self.assertEqual(cc.card_problems(card(status="done", done=cc.GATES), d), [])
        self.assertTrue(cc.card_problems(card(status="done", done=cc.GATES[:-1]), d))

    def test_standard_done_skips_goldfish(self):
        done = [g for g in cc.GATES if g != "G2_goldfish"]
        self.assertEqual(cc.card_problems(card(lane="standard", status="done", done=done)), [])

    def test_full_done_needs_design_note(self):
        d = tempfile.mkdtemp()
        out = cc.card_problems(card(status="done", done=cc.GATES), d)
        self.assertTrue(any("designs" in p for p in out))

    def test_code_reading_is_not_proof(self):
        c = card(lane="light", status="done", done=cc.LANE_DONE["light"])
        c["gates"]["G6_proven"]["evidence"] = "code-read: looks right"
        self.assertTrue(any("code reading" in p for p in cc.card_problems(c)))


class Commits(unittest.TestCase):
    def test_new_id_with_app_files_needs_card(self):
        out = cc.commits_needing_cards([("a" * 40, "R-631: fix dues", ["apps/mobile/x.ts"])], {})
        self.assertEqual(len(out), 1)

    def test_app_change_with_no_id_or_old_id_fails(self):
        commits = [("b" * 40, "R-629: old work", ["apps/mobile/x.ts"]),
                   ("e" * 40, "no id here", ["supabase/migrations/0101_x.sql"])]
        self.assertEqual(len(cc.commits_needing_cards(commits, {})), 2)

    def test_id_only_in_body_does_not_count(self):
        out = cc.commits_needing_cards([("f" * 40, "tidy" + chr(10) * 2 + "From R-630 on",["apps/mobile/x.ts"])],
                                       {"R-630": card()})
        self.assertEqual(len(out), 1)

    def test_docs_tooling_and_carded_pass(self):
        commits = [("c" * 40, "notes", ["docs/CLAUDE-NOTES.md", "README.md", "apps/mobile/NOTES.md"]),
                   ("a" * 40, "framework tooling", [".github/workflows/ci.yml", "scripts/ci/card_check.py"]),
                   ("d" * 40, "R-630: build", ["apps/mobile/x.ts"])]
        self.assertEqual(cc.commits_needing_cards(commits, {"R-630": card()}), [])


class Release(unittest.TestCase):
    def test_open_card_blocks_release_unless_dark(self):
        cards = {"R-630": card(), "R-631": card("R-631", status="waiting"),
                 "R-632": card("R-632", dark=True), "R-633": card("R-633", status="done")}
        out = cc.release_problems(cards)
        self.assertEqual([p.split(":")[0] for p in out], ["R-630", "R-631"])


BEFORE_G7 = [g for g in cc.GATES if g != "G7_delivered"]


class ReleaseOnlyJudgesWhatShips(unittest.TestCase):
    """R-863 (owner, 3 Dec 2026: "Fix the gate (A)"): a release blocks only cards with code in it that still
    owe a check before the store step. G7 (store delivery) can only happen after the release."""

    def test_card_in_release_waiting_only_for_the_store_passes(self):
        cards = {"R-700": card("R-700", done=BEFORE_G7)}
        self.assertEqual(cc.release_problems(cards, code_ids={"R-700"}), [])

    def test_standard_card_needs_no_goldfish(self):
        cards = {"R-701": card("R-701", lane="standard", done=[g for g in BEFORE_G7 if g != "G2_goldfish"])}
        self.assertEqual(cc.release_problems(cards, code_ids={"R-701"}), [])

    def test_card_in_release_with_an_open_check_blocks(self):
        cards = {"R-702": card("R-702", done=[g for g in BEFORE_G7 if g != "G5_review"])}
        out = cc.release_problems(cards, code_ids={"R-702"})
        self.assertEqual(len(out), 1)
        self.assertIn("G5_review", out[0])

    def test_open_cards_with_no_code_in_the_release_pass(self):
        cards = {"R-800": card("R-800", status="waiting"), "R-801": card("R-801")}
        self.assertEqual(cc.release_problems(cards, code_ids={"R-999"}), [])

    def test_waiting_card_with_code_is_judged_like_an_active_one(self):
        cards = {"R-802": card("R-802", status="waiting", done=["G0_family"]),
                 "R-809": card("R-809", status="waiting", done=BEFORE_G7)}
        out = cc.release_problems(cards, code_ids={"R-802", "R-809"})
        self.assertEqual([p.split(":")[0] for p in out], ["R-802"])

    def test_unknown_release_code_keeps_the_strict_rule(self):
        cards = {"R-803": card("R-803", done=BEFORE_G7), "R-804": card("R-804", status="waiting")}
        self.assertEqual(len(cc.release_problems(cards, code_ids=None)), 2)

    def test_release_code_ids_reads_subjects_of_app_commits_only(self):
        commits = [("a1", "R-700 build: thing\n\nalso R-900", ["apps/mobile/x.ts"]),
                   ("a2", "R-701: notes only", ["docs/x.md"]),
                   ("a3", "R-702 and R-703: two cards", ["supabase/m.sql"])]
        self.assertEqual(cc.release_code_ids(commits), {"R-700", "R-702", "R-703"})

    def test_skipped_card_with_code_needs_his_words(self):
        cards = {"R-805": card("R-805", status="skipped"),
                 "R-806": card("R-806", status="skipped", skipped_by="his words, 3 Dec 2026")}
        out = cc.release_problems(cards, code_ids={"R-805", "R-806"})
        self.assertEqual([p.split(":")[0] for p in out], ["R-805"])

    def test_done_flag_without_evidence_or_with_code_reading_blocks(self):
        empty = card("R-807", done=BEFORE_G7)
        empty["gates"]["G5_review"]["evidence"] = " "
        reading = card("R-808", done=BEFORE_G7)
        reading["gates"]["G6_proven"]["evidence"] = "read the code"
        out = cc.release_problems({"R-807": empty, "R-808": reading}, code_ids={"R-807", "R-808"})
        self.assertEqual([p.split(":")[0] for p in out], ["R-807", "R-808"])

    def test_unreadable_release_range_gives_none(self):
        self.assertIsNone(cc.release_commits("no-such-ref-r863", "HEAD"))

    def test_a_card_can_claim_a_commit_that_forgot_its_id(self):
        cards = {"R-700": card("R-700", commits=["abc1234"]), "R-701": card("R-701")}
        commits = [("abc1234ff", "tidy words", ["apps/mobile/x.ts"]), ("def5678aa", "more words", ["apps/mobile/y.ts"])]
        out = cc.commits_needing_cards(commits, cards)
        self.assertEqual(len(out), 1)
        self.assertIn("def5678a", out[0])
        self.assertEqual(cc.release_code_ids(commits, cards), {"R-700"})

    def test_two_cards_claiming_one_commit_both_ship(self):
        cards = {"R-700": card("R-700", commits=["abc1234"]), "R-701": card("R-701", commits=["abc1234"])}
        commits = [("abc1234ff", "tidy words", ["apps/mobile/x.ts"])]
        self.assertEqual(cc.release_code_ids(commits, cards), {"R-700", "R-701"})

    def test_notes_list_store_waits_and_cards_not_in_the_release(self):
        cards = {"R-700": card("R-700", done=BEFORE_G7), "R-800": card("R-800", status="waiting")}
        notes = "\n".join(cc.release_notes(cards, code_ids={"R-700"}))
        self.assertIn("R-700", notes)
        self.assertIn("R-800", notes)


class LoadCards(unittest.TestCase):
    def test_file_name_must_match_id_and_bad_json_is_reported(self):
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, "docs", "changes"))
        with open(os.path.join(d, "docs", "changes", "R-631.json"), "w") as f:
            json.dump(card("R-630"), f)
        with open(os.path.join(d, "docs", "changes", "R-632.json"), "w") as f:
            f.write("{bad")
        _, problems = cc.load_cards(d)
        self.assertTrue(any("must be 'R-631'" in p for p in problems))
        self.assertTrue(any("not valid JSON" in p for p in problems))


TEST_FAULT = [{"run": "47246558967", "flow": "xj-4-checkin-done", "fault": "test", "why": "old words"}]
GOOD_GATE = {"family_fix": "every journey flow re-read", "gate_file": "scripts/ci/card_check.py",
             "gate_proof": "test_card_check.TestFaultGate"}


class TestFaultGate(unittest.TestCase):
    """R-895 gate 3: a test fault reaches G6 done only with a test_fault_gate block."""
    ROOT = os.path.join(os.path.dirname(__file__), "..", "..")

    def g6(self, **kw):
        return card("R-900", lane="standard", done=("G0_family", "G6_proven"), run_faults=TEST_FAULT, **kw)

    def problems(self, c):
        return [p for p in cc.card_problems(c, self.ROOT) if "TEST fault" in p]

    def test_g6_done_with_test_fault_and_no_block_fails(self):
        self.assertTrue(self.problems(self.g6()))

    def test_complete_block_passes(self):
        self.assertEqual(self.problems(self.g6(test_fault_gate=GOOD_GATE)), [])

    def test_missing_gate_file_fails(self):
        self.assertTrue(self.problems(self.g6(test_fault_gate={**GOOD_GATE, "gate_file": "scripts/ci/nope.py"})))

    def test_empty_or_later_proof_fails(self):
        for proof in ("", "later", "pending: runs after the push", "will run on CI"):
            self.assertTrue(self.problems(self.g6(test_fault_gate={**GOOD_GATE, "gate_proof": proof})), proof)

    def test_empty_family_fix_fails(self):
        self.assertTrue(self.problems(self.g6(test_fault_gate={**GOOD_GATE, "family_fix": " "})))

    def test_open_g6_or_app_fault_is_not_judged(self):
        self.assertEqual(self.problems(card("R-900", run_faults=TEST_FAULT)), [])
        app = [{**TEST_FAULT[0], "fault": "app"}]
        self.assertEqual(self.problems(card("R-900", lane="standard", done=("G6_proven",), run_faults=app)), [])

    def test_status_done_is_judged_too(self):
        c = card("R-900", lane="standard", status="done", done=tuple(cc.GATES), run_faults=TEST_FAULT)
        self.assertTrue(self.problems(c))

    def test_release_names_open_cards_missing_the_block(self):
        c = card("R-900", lane="standard", run_faults=TEST_FAULT)
        out = cc.release_problems({"R-900": c}, {"R-900"}, self.ROOT)
        self.assertTrue(any("TEST fault" in p for p in out))
        c["test_fault_gate"] = GOOD_GATE
        out = cc.release_problems({"R-900": c}, {"R-900"}, self.ROOT)
        self.assertFalse(any("TEST fault" in p for p in out))

    def test_grandfathered_list_only_shrinks(self):
        # 4 Dec 2026: the cards whose G6 was done with a test fault before gate 3. Never add one; remove one when
        # its test_fault_gate is filled.
        allowed = {"R-782", "R-858", "R-862", "R-866", "R-874", "R-878"}
        self.assertTrue(cc.TEST_FAULT_GRANDFATHERED <= allowed)
        self.assertLessEqual(len(cc.TEST_FAULT_GRANDFATHERED), 6)
        self.assertEqual(self.problems(card("R-782", lane="standard", done=("G6_proven",), run_faults=TEST_FAULT)),
                         [])

    def test_every_real_card_passes_today(self):
        _cards, problems = cc.load_cards(self.ROOT)
        self.assertEqual([p for p in problems if "TEST fault" in p], [])


if __name__ == "__main__":
    unittest.main()
