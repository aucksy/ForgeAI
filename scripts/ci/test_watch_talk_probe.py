"""The answers of watch_talk_probe.py (question P3): from two logs to YES, PARTLY, NO or NOT KNOWN."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import watch_talk_probe as probe  # noqa: E402

STATE = "1.0 state active=True reachable=True companion=True\n"


class Answers(unittest.TestCase):
    def test_both_ways_on_the_sure_road_is_yes(self):
        self.assertEqual(probe.answer(STATE + "2.0 heard sure from=watch 3\n", STATE + "2.0 heard stored from=phone 1\n"), "YES")

    def test_one_way_only_is_partly(self):
        self.assertEqual(probe.answer(STATE, STATE + "2.0 heard sure from=phone 3\n"), "PARTLY")
        self.assertEqual(probe.answer(STATE + "2.0 heard fast from=watch 3\n", STATE + "2.0 heard fast from=phone 3\n"), "PARTLY")

    def test_only_sending_is_no(self):
        sent = STATE + "2.0 sent sure 3\n3.0 error fast 7007\n"
        self.assertEqual(probe.answer(sent, sent), "NO")

    def test_an_app_that_never_ran_is_not_a_no(self):
        self.assertEqual(probe.answer("", STATE), "NOT KNOWN")
        self.assertEqual(probe.answer(STATE, "1.0 start supported=True\n"), "NOT KNOWN")

    def test_its_own_message_does_not_count(self):
        self.assertEqual(probe.crossed("2.0 heard sure from=watch 3\n", "phone"), [])

    def test_the_lines_say_what_was_not_asked(self):
        said = probe.lines({"unsigned": "YES", "wakes": "NO"})
        self.assertIn("PROBE P3, app without a signature (as ours is built): YES", said)
        self.assertIn("PROBE P3, app with the signature of this Mac: not asked", said)

    def test_the_words_of_the_log_stand_in_the_app(self):
        app = (Path(__file__).resolve().parent / "watch-talk-probe" / "Talk.swift").read_text(encoding="utf-8")
        for words in ('write("start supported', 'write("state active', 'write("heard \\(road) from=', 'heard("sure"', 'heard("fast"',
                      'heard("list"', 'heard("stored"', 'write("reply fast', '"talk.log"'):
            self.assertIn(words, app)


if __name__ == "__main__":
    unittest.main()
