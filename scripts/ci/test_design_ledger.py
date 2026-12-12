#!/usr/bin/env python3
"""Self-tests for the R-1021 design ledger check (design_ledger.py). No git, no network: made-up ledgers and cards,
plus one read of the real docs/designs/APPROVED-SCREENS.json.

Run: python3 -m unittest discover -s scripts/ci -p 'test_design_ledger.py'   (ci.yml runs it)
"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import design_ledger as dl  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = {"p": {"what": "Member prototype", "link": "x", "version": "1", "approved": "his yes"}}
NN = {"quote": "not this version", "date": "12 Dec 2026", "why": "he said so"}


def led(*rows, left_out=()):
    return {"sources": SRC, "screens": list(rows), "left_out": list(left_out)}


def row(rid="M1", ships="app", status="missing", **kw):
    r = {"id": rid, "prototype": "p", "screen": "Sign in to join", "ships": ships, "status": status, "cards": []}
    r.update(kw)
    return r


def card(cid, status="active", tag="shared"):
    return {"id": cid, "status": status, "iphone": {"tag": tag}}


def gaps_none(_c):
    return []


def gaps_g6(_c):
    return ["G6_proven"]


def judge(ledger, cards=None, target="android", built=None, gaps=gaps_none, **kw):
    return dl.release_problems(ledger, cards or {}, target, built if built is not None else set(cards or {}),
                               gaps, **kw)


class Shape(unittest.TestCase):
    def test_row_with_no_card_is_fine_on_push(self):
        self.assertEqual(dl.shape_problems(led(row())), [])

    def test_bad_rows(self):
        bad = [row(rid="M1"), row(rid="M1"), row(rid="M2", ships="web"), row(rid="M3", status="done"),
               row(rid="M4", cards=["ON-A"]), row(rid="M5", not_now={"quote": "x"}),
               row(rid="M6", prototype="nope"), row(rid="M7", already_built="a.ts", status="built-different")]
        probs = dl.shape_problems(led(*bad))
        for needle in ("M1 is listed twice", "M2 ships", "M3 status", "M4 cards", "M5 not_now", "M6 names prototype",
                       "M7 uses already_built"):
            self.assertTrue(any(needle in p for p in probs), needle)

    def test_parse_missing_and_broken(self):
        self.assertIn("missing", dl.parse(None)[1][0])
        self.assertIn("not valid JSON", dl.parse("{")[1][0])
        self.assertTrue(dl.parse('{"screens": 3}')[1])

    def test_real_ledger_is_well_formed(self):
        with open(os.path.join(ROOT, dl.LEDGER_FILE), encoding="utf-8") as f:
            ledger, probs = dl.parse(f.read())
        self.assertEqual(probs, [])
        self.assertEqual(dl.shape_problems(ledger), [])
        self.assertGreaterEqual(len(ledger["screens"]), 60)


class Release(unittest.TestCase):
    def test_no_card_no_not_now_blocks_and_names_the_screen(self):
        p, _n = judge(led(row()))
        self.assertEqual(len(p), 1)
        self.assertIn("M1 'Sign in to join' (Member prototype) has no card and no 'not now'", p[0])

    def test_not_now_passes_and_is_listed(self):
        p, n = judge(led(row(not_now=NN)))
        self.assertEqual(p, [])
        self.assertIn("not this version", n[0])

    def test_not_now_for_another_version_does_not_count(self):
        r = row(not_now=dict(NN, **{"for": "0.84.0"}))
        self.assertEqual(judge(led(r), version="0.84.0")[0], [])
        self.assertEqual(len(judge(led(r), version="0.85.0")[0]), 1)
        self.assertEqual(judge(led(row(ships="deploy/panel", not_now=dict(NN, **{"for": "deploy/panel"}))),
                               target="deploy/panel")[0], [])

    def test_done_card_with_code_passes(self):
        self.assertEqual(judge(led(row(cards=["R-1"])), {"R-1": card("R-1", "done")})[0], [])

    def test_open_card_with_every_gate_before_store_done_passes(self):
        self.assertEqual(judge(led(row(cards=["R-1"])), {"R-1": card("R-1", "waiting")})[0], [])

    def test_open_card_with_open_gate_blocks(self):
        p, _ = judge(led(row(cards=["R-1"])), {"R-1": card("R-1")}, gaps=gaps_g6)
        self.assertIn("R-1 is active, G6_proven not done", p[0])

    def test_card_finished_after_the_release_but_no_code_in_it_blocks(self):
        p, _ = judge(led(row(cards=["R-1"])), {"R-1": card("R-1", "done")}, built=set())
        self.assertIn("R-1 has no code in this release", p[0])

    def test_unknown_history_blocks(self):
        p, _ = dl.release_problems(led(row(cards=["R-1"])), {"R-1": card("R-1", "done")}, "android", None, gaps_none)
        self.assertIn("could not be read", p[0])

    def test_missing_or_skipped_card_blocks(self):
        p, _ = judge(led(row(cards=["R-9"])), {})
        self.assertIn("R-9 has no card file", p[0])
        p, _ = judge(led(row(cards=["R-1"])), {"R-1": card("R-1", "skipped")})
        self.assertIn("R-1 is skipped", p[0])

    def test_every_card_of_a_row_must_be_built(self):
        cards = {"R-1": card("R-1", "done"), "R-2": card("R-2")}
        p, _ = judge(led(row(cards=["R-1", "R-2"])), cards, gaps=lambda c: ["G4_build"] if c["id"] == "R-2" else [])
        self.assertEqual(len(p), 1)
        self.assertIn("R-2", p[0])
        self.assertNotIn("R-1 ", p[0])

    def test_switched_off_card_passes_but_says_not_live(self):
        p, n = judge(led(row(cards=["R-1"])), {"R-1": card("R-1")}, gaps=gaps_g6, dark_ok={"R-1"})
        self.assertEqual(p, [])
        self.assertIn("NOT live", n[0])

    def test_already_built_file_must_be_in_the_release(self):
        r = row(status="built-same", already_built="apps/mobile/a.tsx", cards=[])
        self.assertEqual(judge(led(r), paths={"apps/mobile/a.tsx"})[0], [])
        self.assertIn("is not in this release", judge(led(r), paths=set())[0][0])

    def test_already_built_on_a_different_screen_does_not_count(self):
        r = row(status="built-different", already_built="apps/mobile/a.tsx", cards=[])
        self.assertEqual(len(judge(led(r), paths={"apps/mobile/a.tsx"})[0]), 1)

    def test_targets_judge_only_their_rows(self):
        rows = led(row("A"), row("B", ships="android"), row("C", ships="iphone"), row("D", ships="deploy/panel"))
        ids = {t: sorted(p.split(" ")[4] for p in judge(rows, target=t)[0])
               for t in ("android", "ios", "deploy/panel", "deploy/hq")}
        self.assertEqual(ids, {"android": ["A", "B"], "ios": ["A", "C"], "deploy/panel": ["D"], "deploy/hq": []})

    def test_android_only_card_does_not_carry_a_both_phones_row_on_iphone(self):
        cards = {"R-1": card("R-1", "done", tag="none")}
        self.assertEqual(judge(led(row(cards=["R-1"])), cards, target="android")[0], [])
        self.assertIn("iPhone tag none", judge(led(row(cards=["R-1"])), cards, target="ios")[0][0])

    def test_card_with_no_iphone_tag_counts_as_android_only(self):
        cards = {"R-1": {"id": "R-1", "status": "done"}}
        self.assertIn("iPhone tag none", judge(led(row(cards=["R-1"])), cards, target="ios")[0][0])
        self.assertIn("iPhone tag none", judge(led(row(ships="iphone", cards=["R-1"])), cards, target="ios")[0][0])

    def test_iphone_only_card_does_not_carry_an_android_row(self):
        cards = {"R-1": card("R-1", "done", tag="iphone-only")}
        self.assertIn("iphone-only", judge(led(row(cards=["R-1"])), cards, target="android")[0][0])
        self.assertEqual(judge(led(row(cards=["R-1"])), cards, target="ios")[0], [])

    def test_wrong_field_types_are_reported_not_crashed(self):
        probs = dl.shape_problems(led(row(already_built=["a"]), row("M2", ships=["app"]), row("M3", prototype=[1])))
        self.assertEqual(sum("must be text" in p for p in probs), 3)
        self.assertTrue(dl.shape_problems({"sources": SRC, "screens": [], "left_out": 3}))
        self.assertEqual(judge(led(row(already_built=["a"]), row("M2", ships=["app"])))[0], [])

    def test_a_row_moved_off_this_target_since_the_last_release_blocks(self):
        p, _ = judge(led(row("M1", ships="iphone")), old_ids={"M1": "app"})
        self.assertIn("M1 shipped in app at the last release", p[0])
        self.assertEqual(judge(led(row("M1", ships="iphone", not_now=NN)), old_ids={"M1": "app"})[0], [])
        self.assertEqual(judge(led(row("M1", ships="android", not_now=NN)), old_ids={"M1": "app"})[0], [])

    def test_a_row_dropped_since_the_last_release_blocks(self):
        p, _ = judge(led(row("M1", not_now=NN)), old_ids=["M1", "M2"])
        self.assertIn("M2 was in the ledger at the last release", p[0])
        self.assertEqual(judge(led(row("M1", not_now=NN), left_out=[{"id": "M2", "why": "his words"}]),
                               old_ids=["M1", "M2"])[0], [])


if __name__ == "__main__":
    unittest.main()


class R1021Hold(unittest.TestCase):
    """Lead hold (12 Dec 2026): this check must not land while the onboarding
    cards it would refuse are still being built, or it blocks the panel deploy
    that ships approved work. Delete this class when the lead says so."""

    def test_hold_until_onboarding_cards_land(self):
        import os
        if os.environ.get("CI"):
            self.fail("R-1021 hold: lands only after the onboarding cards; delete R1021Hold to release")
