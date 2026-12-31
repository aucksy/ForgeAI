"""R-1402, part ufeedreal: apps/mobile/qa/feed_server.py works only on the phone test's own small server. No network."""
import contextlib
import io
import re
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "apps/mobile/qa"))
sys.path.insert(0, str(ROOT / "scripts/ci"))
import feed_server as F  # noqa: E402
import life_server as L  # noqa: E402

QA = ROOT / "apps/mobile/qa"


class Refuses(unittest.TestCase):
    def test_the_app_as_committed_is_refused_before_any_call(self):
        with mock.patch.object(L, "sql") as sql, mock.patch.object(F.xj, "rpc") as rpc, mock.patch.object(F.xj, "load") as load:
            for args in (["ready"], ["people", "Priya Sharma", "9876500102"], ["mine", "off"], ["post", "waits"], ["time"],
                         ["mate", "Priya S.", "nobody"], ["numbers", "1"], ["likes", "1"], ["reports", "1"], ["blocks", "0"]):
                with contextlib.redirect_stdout(io.StringIO()) as said:
                    self.assertEqual(F.main(args), 1, args)
                self.assertIn("REFUSED", said.getvalue())
        for call in (sql, rpc, load):
            call.assert_not_called()

    def test_only_numbers_of_the_robots_list_and_known_words(self):
        with mock.patch.object(L, "on_own_server", return_value=True), mock.patch.object(F.xj, "rpc") as rpc, mock.patch.object(L, "sql") as sql:
            for args in (["people", "Priya Sharma", "9876543210"], ["mine", "maybe"], ["post", ""], ["likes", "x"], ["mate", "Priya S."]):
                with contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(F.main(args), 2, args)
        rpc.assert_not_called()
        sql.assert_not_called()
        for _mid, _who, number, _posts in F.MATES:
            self.assertTrue(L.ROBOT.fullmatch(number), number)


class Words(unittest.TestCase):
    def test_the_flow_reads_the_numbers_of_the_gym_mates(self):
        flow = (QA / "uat-gym-feed-a.yaml").read_text(encoding="utf-8")
        rows = sorted(((sum(p[3] for p in posts), len(posts), who) for _m, who, _n, posts in F.MATES), reverse=True)
        for place, (kg, _w, who) in enumerate(rows[:3], 1):
            first, last = who.split()
            self.assertIn(f"^{place}{ {1: 'st', 2: 'nd', 3: 'rd'}[place]}, {first} {last[0]}[.], {F.kg_words(kg)} kg$", flow)
        self.assertIn("^6th, You, 1 workout$", flow)
        self.assertEqual(len(F.MATES), 5)
        self.assertIn("^5 people at ", flow)

    def test_what_a_gym_mate_sees(self):
        me = [7, "Priya S.", None, 1]
        self.assertEqual(F.seen_by_asha({"people": [], "posts": []}, "Priya S."), "nobody")
        self.assertEqual(F.seen_by_asha({"people": [me], "posts": [{"p": 7}, {"p": 8}]}, "Priya S."), "photo, 1 posts")
        self.assertEqual(F.seen_by_asha({"people": [[7, "Priya S.", None, None]], "posts": []}, "Priya S."), "no photo, 0 posts")

    def test_the_next_time_comes_now_and_not_before_the_numbers_of_the_phone(self):
        # TF-663: 0239 takes the newest numbers of a member. "A minute ago" was older than what the phone had just sent.
        self.assertIn("set show_at = now()\n", F.TIME)
        self.assertNotIn("interval", F.TIME)
        with mock.patch.object(L, "on_own_server", return_value=True), mock.patch.object(F.xj, "load", return_value={}), \
                mock.patch.object(F, "ask", return_value="1") as ask, contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(F.main(["time"]), 0)
        self.assertEqual(ask.call_args.args[1], F.TIME)

    def test_slow_down_keeps_the_number_that_was_seen(self):
        feed, page = {"people": [[7, "Priya S.", None, 1]]}, {"sum": "0,0,0;2026-12-28;0,0,0,0"}
        slow = RuntimeError('member_feed_person answered 400: {"message":"SLOW_DOWN"}')
        with mock.patch.object(F, "key_of", return_value="k"):
            with mock.patch.object(F.xj, "rpc", side_effect=[feed, page, feed, slow, {"people": []}, RuntimeError("BAD_KEY")]):
                before = {}
                self.assertEqual([F.workouts_seen("Priya S.", before) for _ in range(3)], ["0", "0", "nobody"])
                with self.assertRaises(RuntimeError):
                    F.workouts_seen("Priya S.", before)

    def test_a_post_as_the_app_sends_it(self):
        p = F.item("asha", 1, F.MATES[0][3][1], "2027-01-01")
        self.assertEqual((p["op"], p["id"], p["day"], p["kg"]), ("put", "asha-1", "2026-12-30", 5100))
        for line in p["ex"].split("\n"):
            self.assertRegex(line, r"^[^\t]+\t[a-z_]+\tw\t[0-9ux.,]+$")

    def test_the_numbers_of_a_profile_have_the_form_that_the_server_and_the_app_take(self):
        import datetime
        form = r"^[0-9]{1,6},[0-9]{1,4},[0-9]{1,6};[0-9]{4}-[0-9]{2}-[0-9]{2}(;[0-9]{1,3},[0-9]{1,5},[0-9]{1,7},[0-9]{1,6}){12}$"  # 0239, _feed_sum
        for today in ("2026-12-31", "2027-01-01", "2027-01-04", "2027-01-10"):
            for _mid, who, _number, posts in F.MATES:
                text = F.numbers(posts, today)
                self.assertRegex(text, form, who)
                head, first, *weeks = text.split(";")
                self.assertEqual(datetime.date.fromisoformat(first).weekday(), 0)
                n = [int(w.split(",")[0]) for w in weeks]
                self.assertEqual(sum(n[-4:]), len(posts), (who, today))
                self.assertEqual(int(head.split(",")[0]), sum(n) + 40)
        self.assertEqual(F.numbers(F.MATES[1][3], "2026-12-31").split(";")[-1], "2,116,9200,45")

    def test_the_papers_and_the_kg(self):
        self.assertRegex(F.terms(), r"^\d{4}-\d{2}-\d{2}$")
        self.assertEqual([F.kg_words("100.0"), F.kg_words("12150")], ["100", "12,150"])

    def test_every_stage_that_the_part_runs_is_in_a_flow_and_the_other_way_round(self):
        part = (QA / "run-device-qa.sh").read_text(encoding="utf-8").split("part_ufeedreal() {", 1)[1].split("\n}\n", 1)[0]
        for letter in "ab":
            flow = (QA / f"uat-gym-feed-{letter}.yaml").read_text(encoding="utf-8")
            self.assertEqual(set(re.findall(rf"feed_{letter} (\w+)", part)), set(re.findall(r"STAGE == '(\w+)'", flow)), letter)


if __name__ == "__main__":
    unittest.main()
