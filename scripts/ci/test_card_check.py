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


class FeelFindingsLock(unittest.TestCase):
    """R-1006 (owner, 12 Dec 2026): a G5 feel-review finding on a screen the card touches is fixed inside the card,
    never 'a next card'. Only a neighbour screen's finding may go to the backlog, with its backlog row id."""

    def g5card(self, findings, cid="R-1006", screens=("Workout",), neighbours=("Workout summary",), g5_done=True,
               touches=("screen",)):
        c = card(cid=cid, lane="light", done=("G5_review",) if g5_done else (), touches=list(touches),
                 screens=list(screens), neighbour_screens=list(neighbours))
        c["gates"]["G5_review"]["feel_findings"] = findings
        return c

    def lock(self, c):
        return [p for p in cc.card_problems(c) if "G5" in p]

    def test_fixed_finding_on_touched_screen_passes(self):
        f = [{"screen": "Workout", "what": "headline reads as a step back", "status": "fixed",
              "fix": "headline shows the new weight, commit 7526eb3d3"}]
        self.assertEqual(self.lock(self.g5card(f)), [])

    def test_backlog_on_touched_screen_is_refused(self):
        # The R-952 escape: the weight box headline, on the changed workout screen, filed as a next card.
        f = [{"screen": "Workout", "what": "Previous 840 kg / Target 675 kg reads as a step back", "status": "backlog",
              "backlog_row": "F376"}]
        out = self.lock(self.g5card(f))
        self.assertTrue(any("touches" in p and "Workout" in p for p in out), out)

    def test_screen_name_match_ignores_case_and_spaces(self):
        f = [{"screen": "  workout ", "what": "x", "status": "backlog", "backlog_row": "F376"}]
        self.assertTrue(self.lock(self.g5card(f)))

    def test_backlog_on_neighbour_screen_needs_a_row_id(self):
        ok = [{"screen": "Workout summary", "what": "x", "status": "backlog", "backlog_row": "F377"}]
        self.assertEqual(self.lock(self.g5card(ok)), [])
        bad = [{"screen": "Workout summary", "what": "x", "status": "backlog", "backlog_row": "next card"}]
        self.assertTrue(self.lock(self.g5card(bad)))

    def test_open_or_deferred_status_is_refused(self):
        for st in ("open", "next card", "follow-up", "later", "", None):
            f = [{"screen": "Workout", "what": "x", "status": st}]
            self.assertTrue(self.lock(self.g5card(f)), st)

    def test_fixed_that_says_next_card_is_refused(self):
        for words in ("a next card puts the weight in the headline", "follow-up card", "will fix later",
                      "moved to backlog", ""):
            f = [{"screen": "Workout", "what": "x", "status": "fixed", "fix": words}]
            self.assertTrue(self.lock(self.g5card(f)), words)

    def test_not_a_problem_needs_a_reason_without_deferral(self):
        ok = [{"screen": "Workout", "what": "x", "status": "not_a_problem", "why": "the reviewer misread the label"}]
        self.assertEqual(self.lock(self.g5card(ok)), [])
        bad = [{"screen": "Workout", "what": "x", "status": "not_a_problem", "why": "fine for now, next card"}]
        self.assertTrue(self.lock(self.g5card(bad)))

    def test_finding_screen_must_be_listed(self):
        # A new name for the changed screen must not dodge the lock.
        f = [{"screen": "Weight box", "what": "x", "status": "backlog", "backlog_row": "F376"}]
        out = self.lock(self.g5card(f))
        self.assertTrue(any("not in" in p for p in out), out)

    def test_screen_cannot_be_both_touched_and_neighbour(self):
        c = self.g5card([], neighbours=("Workout",))
        self.assertTrue(self.lock(c))

    def test_screen_change_needs_screens_and_findings_list(self):
        c = self.g5card([], screens=())
        self.assertTrue(any("screens" in p for p in self.lock(c)))
        c = self.g5card([])
        del c["gates"]["G5_review"]["feel_findings"]
        self.assertTrue(any("feel_findings" in p for p in self.lock(c)))

    def test_no_screen_card_needs_nothing(self):
        c = self.g5card([], screens=(), neighbours=(), touches=())
        del c["gates"]["G5_review"]["feel_findings"]
        self.assertEqual(self.lock(c), [])

    def test_only_when_g5_done_or_card_done(self):
        f = [{"screen": "Workout", "what": "x", "status": "open"}]
        self.assertEqual(self.lock(self.g5card(f, g5_done=False)), [])

    def test_old_cards_keep_working(self):
        # R-952 and every card numbered before the lock keep their free-text G5 evidence.
        f = [{"screen": "Workout", "what": "x", "status": "backlog", "backlog_row": "F376"}]
        self.assertEqual(self.lock(self.g5card(f, cid="R-952")), [])
        self.assertEqual(cc.G5_LOCK_START, 1004)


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

    def test_one_carded_id_in_the_subject_is_enough(self):
        """12a input a: a subject that also names an old row id passes when one of its ids has a card."""
        out = cc.commits_needing_cards([("a" * 40, "R-1099 R-874: x", ["apps/mobile/x.ts"])],
                                       {"R-1099": card("R-1099")})
        self.assertEqual(out, [])

    def test_no_carded_id_names_every_id(self):
        out = cc.commits_needing_cards([("a" * 40, "R-2001 R-2002: x", ["apps/mobile/x.ts"])], {})
        self.assertEqual(len(out), 2)
        self.assertIn("R-2001", out[0])
        self.assertIn("R-2002", out[1])


class Release(unittest.TestCase):
    def test_open_card_blocks_release_unless_proven_dark(self):
        """R-931: dark counts only when the release proved its switch (dark_ok); the mark alone no longer does."""
        cards = {"R-630": card(), "R-631": card("R-631", status="waiting"),
                 "R-632": card("R-632", dark=True), "R-633": card("R-633", status="done")}
        out = cc.release_problems(cards, dark_ok={"R-632"})
        self.assertEqual([p.split(":")[0] for p in out], ["R-630", "R-631"])
        out = cc.release_problems(cards)
        self.assertEqual([p.split(":")[0] for p in out], ["R-630", "R-631", "R-632"])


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

    def test_a_card_disowns_a_commit_that_named_it_wrongly_only_when_another_card_claims_it(self):
        # R-958: 5b6be5407 named R-808 in its subject but was R-946's code (R-946 claims it). R-808 disowns it, so
        # the code is judged under R-946 and not under R-808; files_by_card agrees (a switch proof reads the same).
        commits = [("abc1234ff", "R-808: answers", ["apps/dashboard/src/x.ts"])]
        cards = {"R-808": card("R-808", disowned_commits=["abc1234"]), "R-946": card("R-946", commits=["abc1234"])}
        self.assertEqual(cc.release_code_ids(commits, cards), {"R-946"})
        self.assertEqual(set(cc.files_by_card(commits, cards)), {"R-946"})
        self.assertEqual(cc.commits_needing_cards(commits, cards), [])

    def test_a_disowned_commit_nobody_claims_stays_with_the_card_it_names(self):
        commits = [("abc1234ff", "R-808: answers", ["apps/dashboard/src/x.ts"])]
        alone = {"R-808": card("R-808", disowned_commits=["abc1234"])}
        self.assertEqual(cc.release_code_ids(commits, alone), {"R-808"})
        # Claiming the commit yourself while disowning it does not count either.
        both = {"R-808": card("R-808", disowned_commits=["abc1234"], commits=["abc1234"])}
        self.assertEqual(cc.release_code_ids(commits, both), {"R-808"})

    def test_a_disowned_commit_never_moves_to_a_finished_card(self):
        # R-958 review B1: a done (or skipped) card is not judged again, so moving code there would hide it.
        commits = [("abc1234ff", "R-808: answers", ["apps/dashboard/src/x.ts"])]
        for st in ("done", "skipped"):
            cards = {"R-808": card("R-808", disowned_commits=["abc1234"]),
                     "R-700": card("R-700", status=st, commits=["abc1234"])}
            self.assertEqual(cc.release_code_ids(commits, cards), {"R-808", "R-700"})
            self.assertEqual(cc.disown_notes(commits, cards), [])
        cards = {"R-808": card("R-808", disowned_commits=["abc1234"]), "R-946": card("R-946", status="waiting", commits=["abc1234"])}
        self.assertEqual(cc.disown_notes(commits, cards), ["R-808 disowns abc1234ff; judged under R-946"])

    def test_disowned_commits_must_be_sha_prefixes(self):
        self.assertTrue(any("disowned_commits" in p for p in cc.card_problems(card(disowned_commits=["HEAD"]))))
        self.assertEqual(cc.card_problems(card(disowned_commits=["abc1234"])), [])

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


FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "r931")


def fixture(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as f:
        return f.read()


def reader(files):
    """read_file(path) for switch proofs: a dict of path -> text; None for any other path."""
    return lambda p: files.get(p)


R899_SWITCH = "packages/theme/src/memberPlan.ts"
R899_READER = "apps/mobile/src/plan/locked.ts"
R899_PROOF = {"at": f"{R899_SWITCH}:46", "off": "IPHONE_PAYMENTS_LIVE = false", "platform": "ios"}
READER_TEXT = "import { IPHONE_PAYMENTS_LIVE } from 'theme';\nexport const open = !IPHONE_PAYMENTS_LIVE;\n"


class SwitchProof(unittest.TestCase):
    """R-931 (owner 6 Dec 2026: "fix this for good without compromising on accuracy of releases"): a card counts as
    switched off only when its switch_proof line really holds the off value in the release commit."""

    def files(self, switch_text=None):
        return {R899_SWITCH: switch_text if switch_text is not None else fixture("memberPlan.main.ts"),
                R899_READER: READER_TEXT}

    def gaps(self, proof, files=None, touched=(R899_READER,), platform="ios"):
        c = card("R-899", dark=True, switch_proof=proof)
        return cc.switch_proof_gaps(c, reader(files if files is not None else self.files()), list(touched), platform)

    def test_r899_real_switch_is_off(self):
        """R-899's real case: memberPlan.ts line 46 at main says IPHONE_PAYMENTS_LIVE = false."""
        self.assertEqual(self.gaps(R899_PROOF), [])

    def test_r899_switch_turned_on_is_judged(self):
        on = fixture("memberPlan.main.ts").replace("IPHONE_PAYMENTS_LIVE = false;", "IPHONE_PAYMENTS_LIVE = true;")
        self.assertTrue(self.gaps(R899_PROOF, self.files(on)))

    def test_wrong_line_is_judged_and_names_where_it_moved(self):
        g = self.gaps({"at": f"{R899_SWITCH}:45", "off": "IPHONE_PAYMENTS_LIVE = false", "platform": "ios"})
        self.assertTrue(g)
        self.assertIn("46", " ".join(g))

    def test_no_proof_is_judged(self):
        self.assertTrue(cc.switch_proof_gaps(card("R-1", dark=True), reader(self.files()), [R899_READER]))

    def test_malformed_proofs_are_judged(self):
        ok = {"off": "IPHONE_PAYMENTS_LIVE = false", "platform": "ios"}
        for bad in ({**ok, "at": R899_SWITCH},                                        # no line
                    {**ok, "at": f"{R899_SWITCH}:46", "off": "false"},                # bare value
                    {**ok, "at": f"{R899_SWITCH}:46", "off": "IPHONE_PAYMENTS_LIVE = true"},  # not an off value
                    {**ok, "at": "packages/nope.ts:1", "off": "X = false"},           # no such file
                    {**ok, "at": f"{R899_SWITCH}:9999"},
                    {"at": f"{R899_SWITCH}:46", "off": "IPHONE_PAYMENTS_LIVE = false"},  # no platform
                    {**ok, "at": f"{R899_SWITCH}:46", "platform": "both"},            # not one platform
                    "packages/theme/src/memberPlan.ts:46"):
            self.assertTrue(self.gaps(bad), bad)

    def test_a_commented_line_is_not_a_switch(self):
        commented = fixture("memberPlan.main.ts").replace("export const IPHONE_PAYMENTS_LIVE = false;",
                                                          "// export const IPHONE_PAYMENTS_LIVE = false;")
        self.assertTrue(self.gaps(R899_PROOF, self.files(commented)))

    def test_the_whole_line_must_match_not_a_part(self):
        for line in ("export const NOT_IPHONE_PAYMENTS_LIVE = false;",
                     "export const IPHONE_PAYMENTS_LIVE = false || remoteFlag;"):
            t = fixture("memberPlan.main.ts").replace("export const IPHONE_PAYMENTS_LIVE = false;", line)
            self.assertTrue(self.gaps(R899_PROOF, self.files(t)), line)

    def test_a_switch_in_a_test_file_is_refused(self):
        files = {"apps/mobile/test/x.test.ts": "export const IPHONE_PAYMENTS_LIVE = false;\n", R899_READER: READER_TEXT}
        self.assertTrue(self.gaps({"at": "apps/mobile/test/x.test.ts:1", "off": "IPHONE_PAYMENTS_LIVE = false",
                                   "platform": "ios"}, files))

    def test_a_switch_no_changed_file_reads_is_refused(self):
        """An unrelated off line: none of the files the card's commits changed reads that name."""
        self.assertTrue(self.gaps(R899_PROOF, touched=()))
        files = self.files()
        files["apps/mobile/src/other.ts"] = "// IPHONE_PAYMENTS_LIVE is mentioned only in a comment\n"
        self.assertTrue(self.gaps(R899_PROOF, files, touched=("apps/mobile/src/other.ts",)))

    def test_a_list_of_switches_must_all_hold(self):
        files = self.files()
        files["apps/mobile/src/b.ts"] = "const OTHER_LIVE = true;\nif (OTHER_LIVE) go();\n"
        both = [R899_PROOF, {"at": "apps/mobile/src/b.ts:1", "off": "OTHER_LIVE = false", "platform": "ios"}]
        self.assertTrue(self.gaps(both, files, touched=(R899_READER, "apps/mobile/src/b.ts")))

    def test_push_check_refuses_dark_without_a_well_formed_proof(self):
        self.assertTrue(any("switch_proof" in p for p in cc.card_problems(card(dark=True))))
        self.assertTrue(any("switch_proof" in p for p in cc.card_problems(card(dark=True, switch_proof={"at": "x"}))))
        self.assertEqual(cc.card_problems(card(dark=True, switch_proof=R899_PROOF)), [])


class SwitchProofPerPlatform(unittest.TestCase):
    """R-931 (b), main chat 6 Dec 2026: one mark must not hide a card from the iPhone and Android releases at once.
    Each proof names its platform; a release counts only its own platform's proofs."""

    def files(self):
        return {R899_SWITCH: fixture("memberPlan.main.ts"), R899_READER: READER_TEXT}

    def test_r899_iphone_switch_hides_it_from_the_iphone_release_only(self):
        c = card("R-899", dark=True, switch_proof=R899_PROOF)
        self.assertEqual(cc.switch_proof_gaps(c, reader(self.files()), [R899_READER], "ios"), [])
        for platform in ("android", "web"):
            g = cc.switch_proof_gaps(c, reader(self.files()), [R899_READER], platform)
            self.assertTrue(g and platform in g[0], (platform, g))

    def test_a_proof_per_platform_hides_it_from_both(self):
        c = card("R-899", dark=True, switch_proof=[R899_PROOF, {**R899_PROOF, "platform": "android"}])
        for platform in ("ios", "android"):
            self.assertEqual(cc.switch_proof_gaps(c, reader(self.files()), [R899_READER], platform), [])

    def test_only_this_platforms_proofs_must_hold(self):
        broken = {"at": "apps/mobile/src/b.ts:1", "off": "OTHER_LIVE = false", "platform": "android"}
        c = card("R-899", dark=True, switch_proof=[R899_PROOF, broken])
        files = {**self.files(), "apps/mobile/src/b.ts": "const OTHER_LIVE = true;\nif (OTHER_LIVE) go();\n"}
        self.assertEqual(cc.switch_proof_gaps(c, reader(files), [R899_READER, "apps/mobile/src/b.ts"], "ios"), [])
        self.assertTrue(cc.switch_proof_gaps(c, reader(files), [R899_READER, "apps/mobile/src/b.ts"], "android"))


def repo_like():
    """A small repo: the phone app uses @x/theme; the panel Worker serves apps/dashboard and imports packages/util
    by a relative path; hq imports the panel's folder."""
    files = {
        "package.json": '{"workspaces": ["apps/*", "packages/*"]}',
        "apps/mobile/package.json": '{"name": "app", "dependencies": {"@x/theme": "*", "react": "1"}}',
        "apps/dashboard/package.json": '{"name": "dash", "dependencies": {"@x/ui": "*"}}',
        "apps/hq/package.json": '{"name": "hq"}',
        "packages/theme/package.json": '{"name": "@x/theme", "dependencies": {"@x/core": "*"}}',
        "packages/core/package.json": '{"name": "@x/core"}',
        "packages/ui/package.json": '{"name": "@x/ui"}',
        "packages/util/package.json": '{"name": "@x/util"}',
        "packages/unused/package.json": '{"name": "@x/unused"}',
        "deploy/panel/wrangler.jsonc": '{\n  // comment with "directory": "nope"\n  "main": "worker.js",\n'
                                       '  "assets": { "directory": "../../apps/dashboard/dist" }\n}',
        "deploy/panel/worker.js": "import { a } from '../../packages/util/src/a.js';\nimport x from './local.js';\n",
        "deploy/panel/worker.test.mjs": "import t from '../../packages/unused/t.js';\n",
        "deploy/hq/wrangler.jsonc": '{ "main": "worker.js" }',
        "deploy/hq/worker.js": "import { p } from '../panel/payCrypto.js';\n",
    }
    return files, set(files)


class ShipPrefixes(unittest.TestCase):
    """R-931 (a), main chat 6 Dec 2026: the phone release covers only cards whose commits change what the phone app
    ships, derived from workspace dependencies and imports; a Worker deploy covers what that Worker ships."""

    def test_phone_app_is_mobile_and_its_workspace_packages(self):
        files, paths = repo_like()
        self.assertEqual(cc.ship_prefixes("app", reader(files), paths),
                         ["apps/mobile/", "packages/core/", "packages/theme/"])

    def test_panel_is_its_folder_its_assets_app_and_their_imports(self):
        files, paths = repo_like()
        self.assertEqual(cc.ship_prefixes("deploy/panel", reader(files), paths),
                         ["apps/dashboard/", "deploy/panel/", "packages/ui/", "packages/util/"])

    def test_imports_are_followed_into_other_deploy_folders(self):
        files, paths = repo_like()
        self.assertEqual(cc.ship_prefixes("deploy/hq", reader(files), paths),
                         ["deploy/hq/", "deploy/panel/", "packages/util/"])  # panel's code, not its assets

    def test_unknown_target_is_none(self):
        files, paths = repo_like()
        self.assertIsNone(cc.ship_prefixes("deploy/nope", reader(files), paths))

    def test_real_repo_phone_app_and_panel(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        r = lambda p: open(os.path.join(root, p), encoding="utf-8").read() if os.path.isfile(os.path.join(root, p)) else None  # noqa: E731
        paths = set()
        for top in ("apps", "packages", "deploy"):
            for d, _s, fs in os.walk(os.path.join(root, top)):
                if "node_modules" in d:
                    continue
                paths |= {os.path.relpath(os.path.join(d, f), root).replace(os.sep, "/") for f in fs}
        app = cc.ship_prefixes("app", r, paths)
        self.assertIn("apps/mobile/", app)
        self.assertIn("packages/theme/", app)
        self.assertNotIn("apps/dashboard/", app)
        self.assertIn("apps/dashboard/", cc.ship_prefixes("deploy/panel", r, paths))

    def test_dashboard_only_card_is_not_in_the_phone_release(self):
        commits = [("a1", "R-915: panel button", ["apps/dashboard/src/x.tsx", "deploy/panel/y.js"]),
                   ("a2", "R-899: shared plan words", ["packages/theme/src/memberPlan.ts"]),
                   ("a3", "R-917: join screen", ["apps/mobile/src/a.tsx"]),
                   ("a4", "R-900: migration", ["supabase/migrations/1.sql"])]
        app = ["apps/mobile/", "packages/theme/"]
        self.assertEqual(cc.release_code_ids(commits, prefixes=app), {"R-899", "R-917"})
        panel = ["apps/dashboard/", "deploy/panel/", "packages/theme/"]
        self.assertEqual(cc.release_code_ids(commits, prefixes=panel), {"R-899", "R-915"})
        self.assertEqual(cc.release_code_ids(commits), {"R-899", "R-900", "R-915", "R-917"})  # unknown = old rule


class WhatsNewNames(unittest.TestCase):
    """R-931: a card whose feature this version's What's new announces is in the release and never dark."""

    def test_real_082_draft_names_r917_and_r910(self):
        named, unnamed = cc.whats_new_named(fixture("whatsNew.main.ts"), "v0.81.0")
        self.assertIn("R-917", named)
        self.assertIn("R-910", named)            # written 'R-910b'
        self.assertNotIn("R-922", named)         # only in the entry's header comment, above no line
        self.assertNotIn("R-703", named)
        self.assertNotIn("R-660", named)         # 0.81.0's comment: dropped, and 0.81.0 is released
        self.assertEqual(len(unnamed), 3)        # profile photo, Welcome back, suggested weight: no id above them
        self.assertTrue(any("profile photo" in u for u in unnamed))

    def test_released_entries_are_not_this_version(self):
        named, unnamed = cc.whats_new_named(fixture("whatsNew.main.ts"), "v0.82.0")
        self.assertEqual((named, unnamed), (set(), []))

    def test_head_tag_caps_the_range(self):
        named, _ = cc.whats_new_named(fixture("whatsNew.main.ts"), "v0.80.0", head_version="0.81.0")
        self.assertNotIn("R-917", named)

    def test_no_base_tag_or_unparsable_file_gives_none(self):
        self.assertIsNone(cc.whats_new_named(fixture("whatsNew.main.ts"), None))
        self.assertIsNone(cc.whats_new_named("export const X = 1;", "v0.81.0"))
        self.assertIsNone(cc.whats_new_named(None, "v0.81.0"))

    def test_each_line_needs_its_own_id_above_it(self):
        src = ("export const WHATS_NEW_LOG = [\n  {\n    // R-950: header\n    version: '9.1.0',\n    lines: [\n"
               "      // R-951: first\n      { text: 'One.' },\n      { text: \"Two, it's here.\" },\n"
               "      /* R-952 */ { text: 'Three.', deviceFix: { proof: 'R-953 x' } },\n    ],\n  },\n];\n")
        named, unnamed = cc.whats_new_named(src, "v9.0.0")
        self.assertEqual(named, {"R-951", "R-952"})
        self.assertEqual(unnamed, ["9.1.0 line 2: Two, it's here."])


def scope(cards, code_ids, named, dark_ok=()):
    return {"code_ids": None if code_ids is None else set(code_ids) | set(named or ()), "named": named,
            "dark_ok": set(dark_ok), "unnamed": []}


class ReleaseTrustsNoClaim(unittest.TestCase):
    """R-931: release_problems / release_notes skip a dark card only when its switch is proven and What's new does
    not announce it; a skipped card What's new announces is a problem."""

    def test_r917_real_case_is_judged_in_full(self):
        r917 = json.loads(fixture("R-917.main.json"))
        self.assertTrue(r917.get("dark"))
        self.assertTrue(cc.switch_proof_gaps(r917, reader({}), []))   # no proof at all
        named, _ = cc.whats_new_named(fixture("whatsNew.main.ts"), "v0.81.0")
        out = cc.release_problems({"R-917": r917}, code_ids={"R-917"} | named, dark_ok=set())
        self.assertTrue(out and out[0].startswith("R-917: code is in this release"), out)

    def test_proven_dark_card_is_skipped_unless_named(self):
        cards = {"R-899": card("R-899", dark=True, switch_proof=R899_PROOF)}
        self.assertEqual(cc.release_problems(cards, code_ids={"R-899"}, dark_ok={"R-899"}), [])
        self.assertEqual(len(cc.release_problems(cards, code_ids={"R-899"}, dark_ok=set())), 1)

    def test_named_card_is_never_dark(self):
        s = cc.decide_dark({"R-899": card("R-899", dark=True, switch_proof=R899_PROOF)}, {"R-899": []}, {"R-899"})
        self.assertEqual(s[0], set())
        self.assertIn("What's new", " ".join(s[1]))

    def test_unknown_whats_new_means_no_dark(self):
        s = cc.decide_dark({"R-899": card("R-899", dark=True, switch_proof=R899_PROOF)}, {"R-899": []}, None)
        self.assertEqual(s[0], set())

    def test_skipped_card_named_in_whats_new_blocks(self):
        cards = {"R-805": card("R-805", status="skipped", skipped_by="his words, 3 Dec 2026")}
        out = cc.release_problems(cards, code_ids={"R-805"}, named={"R-805"})
        self.assertEqual(len(out), 1)
        self.assertIn("What's new", out[0])

    def test_unreadable_range_blocks_unproven_dark(self):
        cards = {"R-632": card("R-632", dark=True)}
        self.assertEqual(len(cc.release_problems(cards, code_ids=None)), 1)
        self.assertEqual(cc.release_problems(cards, code_ids=None, dark_ok={"R-632"}), [])

    def test_notes_do_not_hide_an_unproven_dark_card(self):
        cards = {"R-700": card("R-700", dark=True, done=BEFORE_G7)}
        self.assertIn("R-700", "\n".join(cc.release_notes(cards, code_ids={"R-700"})))

    def test_unnamed_whats_new_line_is_a_release_problem(self):
        out = cc.whats_new_problems(["0.82.0 line 2: Your profile photo now comes back."])
        self.assertTrue(out and "card id" in out[0])


class TermsGoLiveInOrder(unittest.TestCase):
    """R-1242 (audit find FN-B-time-panel-auth-data-04): the panel's terms date must be in the live database first."""
    LIST = "create or replace function public._terms_versions() returns text[] as $$ select array[%s] $$;"
    OLD, NEW = "supabase/migrations/0067_a.sql", "supabase/migrations/0157_b.sql"

    def run_it(self, live, day="2026-12-12", drop=()):
        files = {cc.TERMS_FILE: f"export const TERMS_VERSION = '{day}';", self.OLD: self.LIST % "'2026-11-10'",
                 self.NEW: self.LIST % "'2026-11-10', '2026-12-12'", "supabase/migrations/0158_c.sql": "select 1;"}
        for d in drop:
            del files[d]
        return cc.terms_problems(files.get, set(files), live)

    def test_live_first_is_fine(self):
        self.assertEqual(self.run_it('{"live_up_to": "0090", "migrations": {"0157": "proof"}}'), [])
        self.assertEqual(self.run_it('{"live_up_to": "0157"}'), [])

    def test_not_live_yet_stops_the_deploy(self):
        for live in ('{"live_up_to": "0090", "migrations": {"0158": "x"}}', '{"live_up_to": "0157", "not_live_known": {"0157": "x"}}'):
            out = self.run_it(live)
            self.assertEqual(len(out), 1)
            self.assertIn("0157", out[0])

    def test_a_date_without_a_database_change_stops_the_deploy(self):
        self.assertIn("2027-01-05", self.run_it('{"live_up_to": "0157"}', day="2027-01-05")[0])
        self.assertIn("no database change", self.run_it('{"live_up_to": "0157"}', drop=(self.OLD, self.NEW))[0])

    def test_nothing_to_read_stops_the_deploy(self):
        for live in (None, "", "no json", "[]"):
            self.assertEqual(len(self.run_it(live)), 1)
        self.assertIn("cannot be read", self.run_it('{"live_up_to": "0157"}', drop=(cc.TERMS_FILE,))[0])

    def test_the_real_files_of_today(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

        def read(path):
            try:
                with open(os.path.join(root, path), encoding="utf-8") as f:
                    return f.read()
            except OSError:
                return None
        paths = {"supabase/migrations/" + f for f in os.listdir(os.path.join(root, "supabase", "migrations"))}
        # The code may land before its database change is live, but only when that change waits by name in live-db.json.
        # The deploy gate still says no until the change is written as live.
        out = cc.terms_problems(read, paths, read(cc.LIVE_DB_FILE))
        waits = json.loads(read(cc.LIVE_DB_FILE)).get("not_live_known") or {}
        self.assertTrue(out == [] or (len(out) == 1 and any(f"database change {n} " in out[0] for n in waits)), out)


if __name__ == "__main__":
    unittest.main()
