"""R-1167: the checks of scripts/ci/watch_pictures.py find a wrong Apple Watch picture and leave a good one alone.

    python3 -m unittest discover -s scripts/ci -p 'test_watch_pictures.py'
"""
import importlib.util
import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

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
        lines = (fact("name", [12, 54, 184, 38], "a b", lines=["a", "b"]), fact("set", [20, 94, 80, 18], "Set 1 of 3"),
                 fact("kind", [104, 94, 60, 18], "Warm-up"), fact("third", [15, 114, 178, 17], "Previous workout"))
        self.assertEqual(wp.calm(page(*lines, fact("doneBox", [12, 190, 184, 46]), fact("x", [12, 145, 20, 20], "x"))),
                         ["4 lines of words on one heap, at most 3"])
        short = (fact("name", [12, 54, 184, 19], "a"), fact("more", [12, 75, 184, 17], "b"), *lines[1:])
        self.assertEqual(wp.calm(page(*short, fact("doneBox", [12, 190, 184, 46]), fact("x", [12, 145, 20, 20], "x"))),
                         ["4 lines of words on one heap, at most 3"], "only a name of two lines may do it")
        near = page(fact("6Box", [12, 100, 43, 46]), fact("7Box", [59, 100, 43, 46]), fact("8Box", [12, 152, 43, 46]))
        self.assertEqual(wp.calm(near), ["6Box and 7Box: 4.0 points between two buttons, at least 5.5"])

    def test_the_long_name_with_a_warm_up_may_have_four_lines_and_no_fifth(self):
        """The one page with four lines on a heap (24 Dec 2026, 18:05): name in two lines, "New exercise · Warm-up", previous."""
        lines = (fact("name", [12, 40, 184, 38], "a b", lines=["a", "b"]), fact("newExercise", [20, 80, 80, 17], "New exercise"),
                 fact("kind", [104, 80, 60, 17], "Warm-up"), fact("third", [15, 99, 178, 17], "Previous workout"))
        rest = (fact("weightBox", [12, 131, 111, 46]), fact("doneBox", [16, 192, 176, 42]))
        self.assertEqual(wp.calm(page(*lines, *rest)), [])
        self.assertIn("5 lines of words on one heap, at most 4", wp.calm(page(*lines, fact("more", [15, 117, 178, 12], "x"), *rest)))

    def test_words_too_small_and_next_too_near_the_buttons(self):
        """Run 51566415937, 40 mm: "Previous workout" at 10.5 points, and "Next: ..." 3.6 over the two buttons."""
        self.assertEqual(wp.small(page(NAME, dict(fact("previous", [8, 170, 146, 13], "Previous workout"), size=10.5))),
                         ["previous: 10.5 points, at least 12"])
        line, plus = fact("next", [12, 120, 138, 19], "Next: 142.5 lb × 12 ›"), fact("plusBox", [85, 142.6, 63, 38])
        self.assertEqual(wp.small(page(line, plus)), ["next stands 3.6 points over plusBox, at least 7.5"])
        self.assertEqual(wp.small(page(line, dict(plus, frame=[85, 147, 63, 38]))), [], "8 points are enough")
        self.assertEqual(wp.small(page(line, fact("minusBox", [11, 80, 40, 40]))), [], "a button over it is another matter")

    def test_each_name_stands_one_time_and_the_picture_app_knows_the_same_names(self):
        self.assertEqual((len(wp.NAMES), len(set(wp.NAMES)), wp.NAMES[:2]), (68, 68, ("W01-next-set", "W13-rest")))
        samples = Path(__file__).resolve().parents[2] / "apps/mobile/targets/watch-pictures/Samples.swift"
        known = set(re.findall(r'"([WD][0-9]{2}-[a-z-]+)"', samples.read_text(encoding="utf-8")))
        self.assertEqual(known, set(wp.NAMES))
        self.assertTrue(set(wp.NO_HEART) <= {n.split("-")[0] for n in wp.NAMES})

    def test_a_run_can_take_only_the_named_pictures_and_watches(self):
        names, watches = wp.chosen("W13, W01,W45", "40mm,46mm")
        self.assertEqual(names, ("W01-next-set", "W13-rest", "W45-rest-over-new-exercise"))
        self.assertEqual([s for s, _ in watches], ["46mm", "40mm"])
        self.assertEqual(wp.chosen("", ""), (wp.NAMES, wp.SIZES), "nothing named = all")
        with self.assertRaises(SystemExit):
            wp.chosen("Z99", "")

    def test_the_run_in_the_cloud_takes_every_name(self):
        """The old list had no W24, and nobody saw it (R-1273)."""
        text = (Path(__file__).resolve().parents[2] / ".github/workflows/apple-watch.yml").read_text(encoding="utf-8")
        lists = re.findall(r"(?m)^ +ONLY: (\S+)$", text)
        self.assertEqual(len(lists), 1)
        self.assertEqual(set(wp.NAMES) - set(wp.chosen(lists[0], "")[0]), set())

    def test_the_picture_app_gives_the_page_the_gym_of_its_name(self):
        folder = Path(__file__).resolve().parents[2] / "apps/mobile/targets/watch-pictures"
        self.assertIn(".environment(\\.gymColour, Samples.gym(name))", (folder / "PicturesApp.swift").read_text(encoding="utf-8"))
        samples = (folder / "Samples.swift").read_text(encoding="utf-8")
        for part, colour in (("gym-dark-blue", "#0A1F44"), ("gym-green", "#1DB954"), ("gym-black", "#000000")):
            self.assertIn(f'if name.contains("{part}") {{ return GymColour(hex: "{colour}") }}', samples)
            self.assertTrue([n for n in wp.NAMES if part in n], part)

    def test_only_a_whole_line_with_the_exact_name_counts(self):
        with tempfile.TemporaryDirectory() as d:
            log = Path(d) / "pictures.log"
            self.assertIsNone(wp.facts_of(log, "W01-next-set"))
            log.write_text("READY W01-next-set-b {}\nREADY W01-next-set " + json.dumps(page(NAME)), encoding="utf-8")
            self.assertIsNone(wp.facts_of(log, "W01-next-set"), "the line has no end yet")
            log.write_text("READY W01-next-set " + json.dumps(page(NAME)) + "\nUNKNOWN W99\n", encoding="utf-8")
            self.assertEqual(wp.facts_of(log, "W01-next-set")["T"], 44.0)
            self.assertEqual(wp.facts_of(log, "W99"), "unknown")


class SwiftFiles(unittest.TestCase):
    """R-1273: the pictures take the gym's colour from the picture app, so they stay green when the real watch app never
    hands one over. These two read the files of the real app."""
    WATCH = Path(__file__).resolve().parents[2] / "apps/mobile/targets/watch"
    PAGES = ("SetPage", "EffortPage", "RestPage", "RestOverPage", "MessagePage", "QuestionPage", "NewsPage")

    def read(self, name):
        return (self.WATCH / name).read_text(encoding="utf-8")

    def test_the_watch_app_hands_the_gym_colour_to_every_page(self):
        self.assertIn(".environment(\\.gymColour, model.gym())", self.read("WatchRoot.swift"))
        for page_ in self.PAGES:
            text = self.read(f"Screens/{page_}.swift")
            self.assertIn("@Environment(\\.gymColour) private var gym", text, page_)
            self.assertIn("Paint(dim: dim, gym: gym)", text, page_)
        for file in sorted((self.WATCH / "Screens").glob("*.swift")):
            self.assertNotIn("Paint(dim: dim)", file.read_text(encoding="utf-8"), file.name)

    def test_the_watch_app_says_the_words_to_a_screen_reader(self):
        drew = self.read("WatchModel.swift").split("func drew(at date: Date) {")[1].split("\n  }\n")[0]
        self.assertIn("takeSpoken()", drew)
        self.assertIn("AccessibilityNotification.Announcement(", drew)

    def test_new_pages_know_that_the_arm_is_down(self):
        model = self.read("WatchModel.swift")
        self.assertIn("isAsleep: isArmDown", model)
        for name, value in (("left", "true"), ("woke", "false")):
            body = model.split(f"func {name}() {{")[1].split("\n  }\n")[0]
            self.assertEqual(body.strip().split("\n")[0], f"isArmDown = {value}", name)


@unittest.skipUnless(PILLOW, "needs Pillow")
class Pixels(unittest.TestCase):
    def draw(self, *boxes):
        from PIL import Image, ImageDraw
        img = Image.new("RGB", (416, 496))
        for x, y, w, h in boxes:
            ImageDraw.Draw(img).rectangle([x * 2, y * 2, (x + w) * 2 - 1, (y + h) * 2 - 1], fill=(255, 255, 255))
        return img

    def test_our_orange_on_a_page_with_a_gym_is_found(self):
        """R-1273: a page that forgot the colour of the gym. Both oranges, the bright one and the dim one."""
        from PIL import Image, ImageDraw

        def finds(name, colour):
            img = Image.new("RGB", (416, 496))
            ImageDraw.Draw(img).rectangle([100, 100, 119, 119], fill=colour)
            return wp.check(name, page(), img, None)[0].get("gym", [])
        for orange in ((0xF2, 0x6B, 0x2A), (0xB9, 0x59, 0x2C), (0xF2 - 23, 0x6B + 23, 0x2A)):
            self.assertEqual(finds("W72-gym-dark-blue-set", orange), ["400 pixels in our orange, on a page with the colour of a gym"])
        self.assertEqual(finds("W01-next-set", (0xF2, 0x6B, 0x2A)), [], "no gym: our orange is right")
        self.assertEqual(finds("W72-gym-dark-blue-set", (0x34, 0x73, 0xE1)), [])
        self.assertEqual(finds("W72-gym-dark-blue-set", (0xF2 - 24, 0x6B, 0x2A)), [], "24 away is another colour")

    def test_an_empty_place_is_found(self):
        facts = page(NAME)
        self.assertEqual(wp.no_ink(self.draw(), facts), ["name"])
        self.assertEqual(wp.no_ink(self.draw((60, 55, 40, 10)), facts), [])

    def test_a_list_may_go_on_under_the_glass(self):
        """W34, run 51688612333: "3 sets not saved" is longer than the glass, so its OK button stood under it: no picture."""
        under = fact("ok", [80, 260, 40, 20], "OK")
        row = fact("set1", [50, 50, 100, 20], "Bench Press, set 2: 62.5 kg × 8")
        self.assertEqual(wp.no_ink(self.draw((60, 55, 40, 10)), page(row, under)), [], "a page with a list scrolls")
        self.assertEqual(wp.no_ink(self.draw((60, 55, 40, 10)), page(NAME, under)), ["ok"], "another page never does")
        self.assertEqual(wp.no_ink(self.draw(), page(row, under)), ["set1"], "a line on the glass must be drawn")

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
        self.assertIn("7.0 points over the boxes, and 5.0 between two lines over the boxes", crammed[0])
        self.assertEqual(wp.balance(self.draw(), self.set_page(47.5, heart=None)), ["no heart rate at the top left"])
        self.assertEqual(wp.balance(self.draw(), self.set_page(47.5, heart=None), heart=False), [], "this sample has none")

    def test_the_gap_over_the_boxes_counts_against_two_neighbour_lines(self):
        """MAIN, 24 Dec 2026, 18:05: with "New exercise · Warm-up" between them the name and the previous numbers are far apart,
        but no two neighbour lines are."""
        def head(gap):
            tops = [47.5, 47.5 + 22.8 + gap, 47.5 + 22.8 + 16.8 + 2 * gap]
            box = tops[2] + 16.8 + 16
            return page(fact("name", [46.5, tops[0], 115, 22.8], "Squat"), fact("newExercise", [23, tops[1], 90, 16.8], "New exercise"),
                        fact("kind", [122, tops[1], 63, 16.8], "Warm-up"), fact("third", [15, tops[2], 178, 16.8], "Previous"),
                        fact("weightBox", [27.2, box, 75.8, 50]), fact("repsBox", [105, box, 75.8, 50]),
                        fact("doneBox", [16, box + 66, 176, 228.5 - box - 66 + 3]), fact("heart", [39, 19, 28, 15], "132"))
        self.assertEqual([len(wp.rows_over(self.draw(), head(g), head(g)["facts"][4])) for g in (2, 8)], [3, 3])
        self.assertEqual(wp.balance(self.draw(), head(2)), [])
        self.assertEqual([x for x in wp.balance(self.draw(), head(11)) if "between two lines" in x],
                         ["16.0 points over the boxes, and 11.0 between two lines over the boxes: at least 1.5 times as much",
                          "16.0 points over Done, and 11.0 between two lines over the boxes: at least 1.5 times as much"])

    def test_a_line_of_rest_over_that_stands_only_at_one_side_is_found(self):
        words = fact("restOver", [49, 112, 110, 30], "Rest over")
        both, one = self.draw((3.5, 120, 2, 100), (202.5, 120, 2, 100)), self.draw((202.5, 60, 2, 160))
        self.assertEqual([x for x in wp.balance(both, page(words)) if "line at the left" in x], [])
        self.assertEqual(len([x for x in wp.balance(one, page(words)) if "line at the left" in x]), 1)

    def test_rest_over_stands_in_the_middle_of_the_whole_glass(self):
        """The critic of run 51590994971: the top left is empty, so the eye measures from the edge of the screen."""
        both = self.draw((3.5, 120, 2, 100), (202.5, 120, 2, 100))
        self.assertEqual(wp.balance(both, page(fact("restOver", [49, 79, 110, 120], "Rest over"))),
                         ["79.0 points free over the page and 49.0 under it, at most 4 apart"])
        self.assertEqual(wp.balance(both, page(fact("restOver", [49, 64, 110, 120], "Rest over"))), [])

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

    def test_each_page_of_a_set_is_measured_for_balance(self):
        self.assertIn(wp.BALANCE, wp.check("W01-next-set", self.set_page(55), self.draw(), None)[0])
        # A message, run 51590994971: 49 points over the words and 28 under "OK" on the 46 mm watch.
        def message(top):
            return page(fact("title", [50, top, 108, 23], "Not saved"), fact("okBox", [54, top + 108, 100, 40]))
        self.assertEqual(wp.balance(self.draw(), message(72)), ["40.5 points free over the page and 28.0 under it, at most 4 apart"])
        self.assertEqual(wp.balance(self.draw(), message(66)), [])
        self.assertEqual(wp.balance(self.draw(), page(*message(72)["facts"], fact("set1", [20, 100, 160, 16], "Squat"))), [], "it scrolls")
        bare = self.set_page(47.5, heart=None)
        self.assertIn(wp.BALANCE, wp.check("W01-next-set", bare, self.draw(), None)[0])
        self.assertNotIn(wp.BALANCE, wp.check("W61-first-time", bare, self.draw(), None)[0], "no heart rate on purpose")

    def test_a_minute_that_passes_between_the_two_pictures_is_taken_again(self):
        from PIL import Image
        old, new = Image.new("RGB", (20, 20), (9, 9, 9)), Image.new("RGB", (20, 20), (200, 200, 200))
        # Two equal pictures, then the clock goes on: the round picture shows another minute than the square one.
        seen = iter([old, old, new, new, new, new, new])
        with tempfile.TemporaryDirectory() as d, mock.patch.multiple(
                wp, log_file=lambda _: Path(d) / "log", sim=lambda *a, **k: None, facts_of=lambda *_: {"facts": []},
                no_ink=lambda *_: [], shot=lambda *_: next(seen), time=mock.Mock(time=lambda: 0, sleep=lambda _: None)):
            _, square, rounded = wp.picture("watch", "W15", Path(d))
        self.assertEqual((square.getpixel((0, 0)), rounded.getpixel((0, 0))), ((200, 200, 200), (200, 200, 200)))

    def test_the_round_corner_is_measured(self):
        square, rounded = self.draw((0, 0, 10, 10)), self.draw((5, 5, 5, 5))
        finds, _, lost = wp.check("W01-next-set", page(), square, rounded)
        self.assertEqual((lost, list(finds)), (300, [wp.CORNER]))
        self.assertEqual(wp.check(wp.FULL_PAGE, page(), square, rounded)[0], {}, "the orange page is not a find")
        self.assertEqual(wp.check("W45-rest-over-new-exercise", page(), square, rounded)[0], {}, "nor is the other one")


@unittest.skipUnless(PILLOW, "needs Pillow")
class Same(unittest.TestCase):
    """R-1273: the command `same` finds each old page that is not as it was."""
    NAMES = ("W01-next-set", "W13-rest", "W29-phone-app-too-old", "W70-rest-open-phone")
    OLD = NAMES[:3]

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        names = mock.patch.object(wp, "NAMES", self.NAMES)
        names.start()
        self.addCleanup(names.stop)

    def folder(self, name, pictures, dots=None, texts_=None):
        """A folder as `run` writes it, 40 mm. `dots`: a white pixel in this picture. T = 10 points = 20 pixels."""
        from PIL import Image
        out, done = self.root / name, {}
        out.mkdir()
        for one in pictures:
            img = Image.new("RGB", (40, 60))
            if one in (dots or {}):
                img.putpixel(dots[one], (255, 255, 255))
            img.save(out / f"40mm-{one}.png")
            text = (texts_ or {}).get(one, "Bench Press")
            done[one] = {"finds": {}, "clock": {}, "facts": {"T": 10.0, "width": 20.0, "height": 30.0,
                                                             "facts": [fact("name", [1, 12, 10, 4], text)]}}
        (out / "facts.json").write_text(json.dumps({"40mm": done}), encoding="utf-8")
        return out

    NEW_W29 = {"W29-phone-app-too-old": "Update the app on your phone"}

    def same(self, *new, old=None):
        import contextlib
        import io
        said = io.StringIO()
        argv = ["watch_pictures.py", "same", "--old", str(old or self.folder("old", self.OLD)), "--new", *map(str, new),
                "--changed", "W29", "--added", "W70", "--sizes", "40mm"]
        with mock.patch("sys.argv", argv), contextlib.redirect_stdout(said):
            code = wp.main()
        return code, said.getvalue().splitlines()

    def test_the_wanted_run(self):
        self.assertEqual(self.same(self.folder("new", self.NAMES, texts_=self.NEW_W29)), (0, []))

    def test_only_the_clock_of_apple_is_another_one(self):
        self.assertEqual(self.same(self.folder("new", self.NAMES, {"W01-next-set": (30, 19)}, self.NEW_W29)), (0, []))

    def test_one_pixel_under_the_clock(self):
        self.assertEqual(self.same(self.folder("new", self.NAMES, {"W01-next-set": (30, 20)}, self.NEW_W29)),
                         (1, ["40mm W01-next-set: the picture differs under the clock"]))

    def test_one_fact(self):
        self.assertEqual(self.same(self.folder("new", self.NAMES, texts_={**self.NEW_W29, "W13-rest": "Squat"})),
                         (1, ["40mm W13-rest: the facts differ"]))

    def test_a_name_that_is_missing(self):
        good = self.folder("new", self.NAMES, texts_=self.NEW_W29)
        self.assertEqual(self.same(good, old=self.folder("less", ("W13-rest", "W29-phone-app-too-old"))),
                         (1, ["40mm W01-next-set: missing in the old run"]))
        self.assertEqual(self.same(self.folder("no-13", [n for n in self.NAMES if n != "W13-rest"], texts_=self.NEW_W29)),
                         (1, ["40mm W13-rest: missing in the new run"]))
        self.assertEqual(self.same(self.folder("no-70", self.OLD, texts_=self.NEW_W29), old=self.root / "old"),
                         (1, ["40mm W70-rest-open-phone: missing in the new run"]))
        self.assertEqual(self.same(self.folder("no-29", ("W01-next-set", "W13-rest", "W70-rest-open-phone")), old=self.root / "old"),
                         (1, ["40mm W29-phone-app-too-old: missing in the new run"]))

    def test_a_picture_that_had_to_change_and_did_not(self):
        self.assertEqual(self.same(self.folder("new", self.NAMES)),
                         (1, ["40mm W29-phone-app-too-old: it had to change, and it is the same"]))

    def test_the_second_new_folder_gives_what_it_has(self):
        first = self.folder("first", self.OLD, {"W01-next-set": (30, 40)}, self.NEW_W29)
        second = self.folder("second", ("W01-next-set", "W70-rest-open-phone"))
        self.assertEqual(self.same(first, second), (0, []))

    def test_a_name_or_a_watch_that_does_not_exist_stops_it(self):
        for changed, sizes in (("W99", "40mm"), ("W29", "41mm")):
            with self.assertRaises(SystemExit):
                wp.same(self.root, [self.root], changed, "W70", sizes)


if __name__ == "__main__":
    unittest.main()
