"""R-1167: the checks of scripts/ci/watch_pictures.py find a wrong Apple Watch picture and leave a good one alone.

    python3 -m unittest discover -s scripts/ci -p 'test_watch_pictures.py'
"""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

import watch_pictures as wp

PILLOW = importlib.util.find_spec("PIL") is not None


def fact(tag, frame, text="", inside="", cut=False, room=200.0, lines=None):
    return {"tag": tag, "text": text, "lines": lines or ([text] if text else []), "size": 17.0, "room": room if text else 0, "width": frame[2] if text else 0,
            "cut": cut, "frame": frame, "inside": inside}


def page(*facts):
    return {"T": 44.0, "width": 208.0, "height": 248.0, "facts": list(facts)}


NAME = fact("name", [50, 50, 100, 20], "Bench Press")
BOX = fact("repsBox", [110, 140, 70, 50])
REPS = fact("reps", [130, 150, 30, 30], "15", inside="repsBox")


class Facts(unittest.TestCase):
    def test_a_good_page_has_no_finds(self):
        good = page(NAME, BOX, REPS)
        self.assertEqual((wp.cut(good), wp.clash(good), wp.edge(good)), ([], [], []))

    def test_a_cut_text_is_found(self):
        self.assertEqual(len(wp.cut(page(fact("name", [5, 50, 190, 20], "Long", cut=True)))), 1)
        self.assertEqual(len(wp.cut(page(fact("name", [5, 50, 190, 20], "Long", room=150.0)))), 1)

    def test_two_texts_over_each_other_are_found_but_not_a_number_in_its_box(self):
        self.assertEqual(len(wp.clash(page(NAME, fact("set", [60, 65, 80, 20], "Set 2 of 4")))), 1)
        self.assertEqual(wp.clash(page(NAME, fact("set", [60, 69.5, 80, 20], "Set 2 of 4"))), [], "half a point is allowed")
        self.assertEqual(len(wp.clash(page(BOX, fact("reps", [130, 150, 30, 30], "15")))), 1, "it does not say that it stands in the box")

    def test_a_text_at_the_edge_is_found(self):
        self.assertEqual(len(wp.edge(page(fact("name", [1, 50, 100, 20], "x")))), 1)
        self.assertEqual(len(wp.edge(page(fact("done", [80, 200, 47, 47.5])))), 1)

    def test_one_word_alone_on_the_last_line_is_found(self):
        def found(*lines):
            return len(wp.alone(page(fact("text1", [10, 50, 150, 36], " ".join(lines), lines=list(lines)))))
        self.assertEqual(found("Keep logging on your", "phone."), 1)
        self.assertEqual(found("Keep logging", "on your phone."), 0)
        self.assertEqual(found("Keep logging on your phone."), 0, "one line")
        self.assertEqual(found("Check", "strap"), 0, "fewer than 4 words")
        self.assertEqual(found("Incline Dumbbell", "Press"), 0, "fewer than 4 words")
        self.assertEqual(wp.alone(page(BOX)), [], "a box has no words")

    def test_a_page_with_its_words_on_one_heap_is_found(self):
        """The first next-set page (run 51500423088), which he called "way too crammed up", and the calm one."""
        def boxes(at, name, done):
            return (fact("weightBox", [12, at, 89, 62]), fact("weight", [30, at + 6, 50, 36], "20", inside="weightBox"),
                    dict(fact("unit", [45, at + 42, 20, 14], "kg", inside="weightBox"), size=13.0),
                    fact("doneBox", [12, done, 184, 46]), name)
        old = page(*boxes(120, fact("name", [46, 55, 115, 23], "Bench Press"), 196),
                   fact("set", [73, 80, 62, 17], "Set 2 of 4"), fact("third", [15, 99, 178, 17], "Previous workout 20 kg × 15"))
        self.assertEqual(wp.calm(old), ["4 lines of words with 1 clear space(s) between them, at least 2"])
        new = page(*boxes(110, fact("name", [46, 50, 115, 23], "Bench Press"), 190),
                   fact("third", [15, 75, 178, 17], "Previous workout 20 kg × 15"))
        self.assertEqual(wp.calm(new), [])
        self.assertEqual(wp.calm(page(NAME, fact("text", [20, 73, 160, 40], "a b", lines=["a", "b"]),
                                      *(fact(str(i), [20, 121 + 26 * i, 160, 18], "x") for i in range(3)))),
                         ["6 lines of words, at most 5"])

    def test_four_lines_on_one_heap_and_two_buttons_too_near(self):
        """Run 51534128512: the long name with "New exercise" and the previous numbers, and the eight effort buttons 3
        apart. The first check let both pass; two critics did not."""
        lines = (fact("name", [12, 54, 184, 38], "a b", lines=["a", "b"]), fact("new", [20, 94, 80, 18], "New exercise"),
                 fact("kind", [104, 94, 60, 18], "Warm-up"), fact("third", [15, 114, 178, 17], "Previous workout"))
        self.assertEqual(wp.calm(page(*lines, fact("doneBox", [12, 190, 184, 46]), fact("x", [12, 145, 20, 20], "x"))),
                         ["4 lines of words on one heap, at most 3"])
        near = page(fact("6Box", [12, 100, 43, 46]), fact("7Box", [59, 100, 43, 46]), fact("8Box", [12, 152, 43, 46]))
        self.assertEqual(wp.calm(near), ["6Box and 7Box: 4.0 points between two buttons, at least 5.5"])

    def test_words_too_small_and_next_too_near_the_buttons(self):
        """Run 51566415937, 40 mm: "Previous workout" at 10.5 points, and "Next: ..." 3.6 over the two buttons."""
        self.assertEqual(wp.small(page(NAME, dict(fact("previous", [8, 170, 146, 13], "Previous workout"), size=10.5))),
                         ["previous: 10.5 points, at least 12"])
        line, plus = fact("next", [12, 120, 138, 19], "Next: 142.5 lb × 12 ›"), fact("plusBox", [85, 142.6, 63, 38])
        self.assertEqual(wp.small(page(line, plus)), ["next stands 3.6 points over plusBox, at least 7.5"])
        self.assertEqual(wp.small(page(line, dict(plus, frame=[85, 147, 63, 38]))), [], "8 points are enough")
        self.assertEqual(wp.small(page(line, fact("minusBox", [11, 80, 40, 40]))), [], "a button over it is another matter")

    def test_58_names_each_one_time_his_two_first_and_the_looks_of_24_dec_last(self):
        self.assertEqual((len(wp.NAMES), len(set(wp.NAMES)), wp.NAMES[:2]), (58, 58, ("W13-rest-a", "W14-rest-b")))
        self.assertEqual(wp.NAMES[-3:], ("W58-rest-b-all-sets-done-more", "W59-effort-b-wide-numbers", "D47-new-exercise-b"))

    def test_a_run_can_take_only_the_named_pictures_and_watches(self):
        names, watches = wp.chosen("W01, W13,W46", "40mm,46mm")
        self.assertEqual(names, ("W13-rest-a", "W01-next-set", "W46-rest-b-second-page"))
        self.assertEqual([s for s, _ in watches], ["46mm", "40mm"])
        self.assertEqual(wp.chosen("", ""), (wp.NAMES, wp.SIZES), "nothing named = all")
        with self.assertRaises(SystemExit):
            wp.chosen("Z99", "")

    def test_only_a_whole_line_with_the_exact_name_counts(self):
        with tempfile.TemporaryDirectory() as d:
            log = Path(d) / "pictures.log"
            self.assertIsNone(wp.facts_of(log, "W01-next-set"))
            log.write_text("READY W01-next-set-b {}\nREADY W01-next-set " + json.dumps(page(NAME)), encoding="utf-8")
            self.assertIsNone(wp.facts_of(log, "W01-next-set"), "the line has no end yet")
            log.write_text("READY W01-next-set " + json.dumps(page(NAME)) + "\nUNKNOWN W99\n", encoding="utf-8")
            self.assertEqual(wp.facts_of(log, "W01-next-set")["T"], 44.0)
            self.assertEqual(wp.facts_of(log, "W99"), "unknown")


@unittest.skipUnless(PILLOW, "needs Pillow")
class Pixels(unittest.TestCase):
    def draw(self, *boxes):
        from PIL import Image, ImageDraw
        img = Image.new("RGB", (416, 496))
        for x, y, w, h in boxes:
            ImageDraw.Draw(img).rectangle([x * 2, y * 2, (x + w) * 2 - 1, (y + h) * 2 - 1], fill=(255, 255, 255))
        return img

    def test_an_empty_place_is_found(self):
        facts = page(NAME)
        self.assertEqual(wp.no_ink(self.draw(), facts), ["name"])
        self.assertEqual(wp.no_ink(self.draw((60, 55, 40, 10)), facts), [])

    def test_apples_clock_is_measured_and_a_text_on_it_is_found(self):
        time_ = (150, 16, 40, 12)
        finds, seen = wp.clock(self.draw(time_, (60, 55, 40, 10)), page(NAME))
        self.assertEqual((finds, seen["clock"], seen["middle"]), ([], [150.0, 16.0, 40.0, 12.0], 22.0))
        near = page(fact("heart", [120, 14, 45, 16], "132"))
        self.assertEqual(len(wp.clock(self.draw(time_), near)[0]), 1)

    def test_words_that_the_widest_time_would_nearly_touch_are_found(self):
        time_ = (150, 16, 40, 12)          # "20:48" would begin at 143.2
        self.assertEqual(wp.clock(self.draw(time_), page(fact("heart", [40, 14, 98, 16], "Check strap")))[0],
                         ["heart ends 5.2 points before the widest time of Apple's clock, at least 8"])
        self.assertEqual(wp.clock(self.draw(time_), page(fact("heart", [40, 14, 95, 16], "Check strap")))[0], [])

    def set_page(self, top, box=50.0, number=32.0, gap=23.0, heart=(39, 19, 28, 15)):
        """The next-set page on the 46 mm watch: name, 5, previous numbers, `gap`, boxes, `gap`, Done."""
        third = top + 22.8 + 5
        boxes = third + 16.8 + gap
        done = boxes + box + gap
        weight = dict(fact("weight", [40, boxes + 9, 40, number], "20", inside="weightBox"), size=number)
        return page(fact("name", [46.5, top, 115, 22.8], "Bench Press"), fact("third", [15, third, 178, 16.8], "Previous"),
                    fact("weightBox", [27.2, boxes, 75.8, box]), weight, fact("repsBox", [105, boxes, 75.8, box]),
                    fact("doneBox", [16, done, 176, 44]), *([fact("heart", list(heart), "132")] if heart else []))

    def test_a_page_with_equal_air_and_quiet_boxes_passes(self):
        self.assertEqual(wp.balance(self.draw(), self.set_page(47.5)), [])

    def test_what_he_refused_in_the_next_set_page_is_found(self):
        """24 Dec 2026, version B, run 51576118822: "it's just too much in the face", "a lot of space above and not down"."""
        self.assertEqual(wp.balance(self.draw(), self.set_page(55)),
                         ["23.5 points free over the page and 8.4 under it, at most 4 apart"])
        self.assertEqual(wp.balance(self.draw(), self.set_page(39.5, box=66.0, number=36.0)),
                         ["weightBox is 66.0 high, at most 50.0 (the first page)", "repsBox is 66.0 high, at most 50.0 (the first page)",
                          "the number weight is 36.0, at most 32.0 (the first page)"])
        crammed = wp.balance(self.draw(), self.set_page(63.5, gap=7.0))
        self.assertEqual(len(crammed), 2, crammed)
        self.assertIn("7.0 points over the boxes, and 5.0 between the name", crammed[0])
        self.assertEqual(wp.balance(self.draw(), self.set_page(47.5, heart=None)), ["no heart rate at the top left"])

    def test_a_pill_near_the_rest_line_is_found_also_in_the_corner(self):
        """"The +15 and -15 pills are touching the outer line": 4 points at the side in the first page, 4.7 in the corner in B."""
        def far(tag, *frame):
            return round(wp.to_ring(page(), fact(tag, list(frame))), 1)
        self.assertEqual((far("minusBox", 11, 83, 40, 40), far("minusBox", 20, 186, 80, 44)), (4.0, 4.7))
        self.assertGreater(far("minusBox", 34, 150, 60, 36), 12)
        rest = page(fact("countdown", [53, 80, 102, 46], "1:23"), fact("minusBox", [11, 160, 40, 40]),
                    fact("plusBox", [157, 160, 40, 40]), fact("heart", [39, 19, 28, 15], "132"))
        self.assertEqual([x for x in wp.balance(self.draw(), rest) if "rest line" in x],
                         ["minusBox stands 4.0 points from the rest line, at least 6", "plusBox stands 4.0 points from the rest line, at least 6"])

    def test_only_the_letters_count_not_the_empty_height_of_their_line(self):
        name = fact("name", [50, 50, 100, 20], "Bench Press")
        self.assertEqual(wp.ink(self.draw((60, 54, 40, 10)), page(name), name), (54.0, 64.0))
        self.assertEqual(wp.ink(self.draw(), page(name), name), (50, 70), "nothing drawn: the check `ink` says it")

    def test_only_the_pages_of_round_3_are_measured_for_balance(self):
        bad = self.set_page(55)
        self.assertNotIn(wp.BALANCE, wp.check("W01-next-set", bad, self.draw(), None)[0])
        before, wp.ROUND_3 = wp.ROUND_3, ("W01",)
        try:
            self.assertIn(wp.BALANCE, wp.check("W01-next-set", bad, self.draw(), None)[0])
        finally:
            wp.ROUND_3 = before

    def test_the_round_corner_is_measured(self):
        square, rounded = self.draw((0, 0, 10, 10)), self.draw((5, 5, 5, 5))
        finds, _, lost = wp.check("W01-next-set", page(), square, rounded)
        self.assertEqual((lost, list(finds)), (300, [wp.CORNER]))
        self.assertEqual(wp.check(wp.FULL_PAGE, page(), square, rounded)[0], {}, "the orange page is not a find")
        self.assertEqual(wp.check("W45-rest-over-new-exercise", page(), square, rounded)[0], {}, "nor is the other one")


if __name__ == "__main__":
    unittest.main()
