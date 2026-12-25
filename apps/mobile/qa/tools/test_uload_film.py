"""R-1287 (0.3): the parts of uload_film.py that need no phone. Seconds, no network."""
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import uload_film as U  # noqa: E402

XML = """<?xml version='1.0'?><hierarchy>
<node resource-id="" text="Workout" content-desc="" bounds="[0,100][300,160]"/>
<node resource-id="com.mettleup.app:id/up-next-card-action" text="" content-desc="Start" bounds="[60,600][1020,740]"/>
<node resource-id="" text="Workout" content-desc="" bounds="[0,2200][300,2260]"/>
<node resource-id="set-tick-Bench Press-set 1" text="" content-desc="" bounds="[900,900][1020,1000]"/>
<node resource-id="set-weight-Bench Press-set 1" text="" content-desc="Bench Press set 1 kg, Empty. A tick saves 92.5" bounds="[400,900][600,1000]"/>
<node resource-id="" text="90 kg × 8" content-desc="" bounds="[200,920][390,980]"/>
<node resource-id="set-weight-Bench Press-set 2" text="80" content-desc="" bounds="[400,1050][600,1150]"/>
<node resource-id="gone" text="" content-desc="" bounds="[0,0][0,0]"/>
</hierarchy>"""


class Film(unittest.TestCase):
    def setUp(self):
        self.nodes = U.nodes_of_xml("UI dumped\n" + XML)

    def test_a_tab_is_the_lowest_of_its_word(self):
        self.assertEqual(U.pick(self.nodes, U.TAB["workout"])["box"][1], 2200)

    def test_a_part_is_found_by_its_id_and_a_part_without_size_is_not(self):
        self.assertEqual(U.pick(self.nodes, U.ACTION)["box"], (60, 600, 1020, 740))
        self.assertIsNone(U.pick(self.nodes, "id:gone"))

    def test_the_numbers_of_set_one(self):
        self.assertEqual(U.set_one(self.nodes), ("92.5", "90"))
        self.assertEqual(U.set_one([]), (None, None))

    def test_the_bars_of_the_phone(self):
        dump = "type=statusBars frame=[0,0][1080,128] x type=navigationBars frame=[0,2337][1080,2400]"
        self.assertEqual(U.bars(dump, 2400), (128, 63))
        self.assertEqual(U.bars("", 2400), (None, 0))

    def test_a_button_is_found_where_it_moved_to_and_not_when_it_is_away(self):
        rnd = np.random.RandomState(1)
        cut = rnd.randint(0, 255, (120, 600), np.uint8)
        page = np.zeros((2000, 1080), np.uint8)
        self.assertIsNone(U.find_cut(page, cut, 60, 600))
        page[900:1020, 60:660] = cut
        self.assertEqual(U.find_cut(page, cut, 60, 600), 900)

    def test_each_case_of_the_plan_is_there(self):
        self.assertEqual({int("".join(ch for ch in c if ch.isdigit())) for c in U.CASES}, set(range(1, 16)))


if __name__ == "__main__":
    unittest.main()
