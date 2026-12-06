"""R-924: the iPhone release check (ios_gate.py). Pure parts only; seconds."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import ios_gate as G  # noqa: E402


def card(cid, tag="check", real=None, status="active", touches=("screen",)):
    return {"id": cid, "status": status, "lane": "light", "touches": list(touches),
            "iphone": {"tag": tag, "real_iphone": list(real or [])}, "gates": {}}


class RealIphoneItems(unittest.TestCase):
    def test_open_items_are_named_with_their_card(self):
        cards = {"R-1": card("R-1", real=["the WhatsApp hand-off on a real iPhone"])}
        self.assertEqual(G.real_iphone_open(cards, {"R-1"}), ["R-1: the WhatsApp hand-off on a real iPhone"])

    def test_none_and_done_items_are_not_open(self):
        cards = {"R-1": card("R-1", real=["none: no iPhone-only behaviour", "Done: iPhone 15, iOS 26.1, 6 Dec 2026"])}
        self.assertEqual(G.real_iphone_open(cards, {"R-1"}), [])

    def test_cards_without_code_in_the_release_are_left_out(self):
        cards = {"R-1": card("R-1", real=["camera"]), "R-2": card("R-2", real=["sound"])}
        self.assertEqual(G.real_iphone_open(cards, {"R-2"}), ["R-2: sound"])

    def test_unreadable_release_range_lists_every_open_card(self):
        cards = {"R-1": card("R-1", real=["camera"]), "R-2": card("R-2", real=["sound"], status="done")}
        self.assertEqual(G.real_iphone_open(cards, None), ["R-1: camera"])

    def test_proven_dark_and_skipped_cards_ship_nothing(self):
        c = card("R-1", real=["camera"])
        c["dark"] = True
        s = card("R-2", real=["sound"], status="skipped")
        self.assertEqual(G.real_iphone_open({"R-1": c, "R-2": s}, {"R-1", "R-2"}, dark_ok={"R-1"}), [])

    def test_unproven_dark_card_is_listed(self):
        """R-931: the dark mark alone (no proven switch) no longer hides a card's open real-iPhone item."""
        c = card("R-1", real=["camera"])
        c["dark"] = True
        self.assertEqual(G.real_iphone_open({"R-1": c}, {"R-1"}), ["R-1: camera"])


class StringItem(unittest.TestCase):
    def test_a_single_string_is_one_item_not_letters(self):
        c = card("R-1")
        c["iphone"]["real_iphone"] = "the camera on a real iPhone"
        self.assertEqual(G.real_iphone_open({"R-1": c}, {"R-1"}), ["R-1: the camera on a real iPhone"])


class Report(unittest.TestCase):
    def test_standing_items_are_always_named_and_never_block(self):
        lines, rc = G.report(card_rc=0, card_lines=["No Gaps card check: 0 problem(s)."], real=[])
        text = "\n".join(lines)
        for word in ("iPad", "oldest iOS", "dark"):
            self.assertIn(word, text)
        self.assertEqual(rc, 0)

    def test_missing_iphone_proof_refuses(self):
        lines, rc = G.report(card_rc=1, card_lines=["- R-9: G6_proven.iphone_flows not done with evidence"], real=[])
        self.assertEqual(rc, 1)
        self.assertIn("REFUSED", lines[0])

    def test_open_real_iphone_items_are_listed_but_do_not_block(self):
        lines, rc = G.report(card_rc=0, card_lines=[], real=["R-1: camera"])
        self.assertEqual(rc, 0)
        self.assertIn("- R-1: camera", lines)
        self.assertTrue(any("not yet proven on a real iphone" in x.lower() for x in lines))


if __name__ == "__main__":
    unittest.main()
