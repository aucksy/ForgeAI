"""R-1438 (F687), part u1438real: apps/mobile/qa/fee_server.py works only on the phone test's own small server. No network."""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "apps/mobile/qa"))
sys.path.insert(0, str(ROOT / "scripts/ci"))
import fee_server as F  # noqa: E402
import life_server as L  # noqa: E402

TAG = "gym-notice-11111111-2222-4333-8444-555555551500"
LINE = "Your gym fee is due"


def dump(text):
    """One notification as `dumpsys notification --noredact` writes it."""
    return (f"  NotificationRecord(0x0a: pkg=com.mettleup.app user=UserHandle{{0}} id=0 tag={TAG} importance=4 "
            f"key=0|com.mettleup.app|0|{TAG}|10150: Notification(channel=gym-messages flags=0x10))\n"
            f"      extras={{\n          android.title=String (QA Test Gym)\n          android.text=String ({text})\n      }}\n")


class Refuses(unittest.TestCase):
    def test_the_app_as_committed_is_refused_before_any_call(self):
        with mock.patch.object(L, "sql") as sql, mock.patch.object(F.xj, "rpc") as rpc, mock.patch.object(F.xj, "load") as load:
            for args in (["ready"], ["desk", "Priya Sharma", "9876500102", "1500"], ["send", "x.sh"], ["locked", "x.txt"], ["off", "x.txt"]):
                with contextlib.redirect_stdout(io.StringIO()) as said:
                    self.assertEqual(F.main(args), 1, args)
                self.assertIn("REFUSED", said.getvalue())
        for call in (sql, rpc, load):
            call.assert_not_called()

    def test_only_numbers_of_the_robots_list_and_whole_rupees(self):
        with mock.patch.object(L, "on_own_server", return_value=True), mock.patch.object(F.xj, "rpc") as rpc:
            for args in (["desk", "Priya Sharma", "9876543210", "1500"], ["desk", "Priya Sharma", "9876500102"],
                         ["desk", "Priya Sharma", "9876500102", "x"], ["send"], ["locked"]):
                with contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(F.main(args), 2, args)
        rpc.assert_not_called()


class Words(unittest.TestCase):
    def test_the_plan_is_not_paid_and_its_price_is_in_paise(self):
        member, plan = F.with_dues(F.offer.person_records("g", "m", "Priya Sharma", "9876500102", "2026-12-31", 1), 1500)
        self.assertEqual(member["d"]["id"], plan["d"]["memberId"])
        self.assertEqual(plan["d"]["priceP"], 150000)

    def test_an_amount_is_found_in_each_form(self):
        for text in ("₹1,500 is due", "pay 1500 now", "1,500", "Rs 1500", "₹2"):
            self.assertTrue(F.amounts(text, 1500), text)
        self.assertEqual(F.amounts("Your gym fee is due. Open the message to see the details.", 1500), [])

    def test_the_part_and_the_flows_use_the_same_person_and_amount(self):
        part = (ROOT / "apps/mobile/qa/run-device-qa.sh").read_text(encoding="utf-8").split("part_u1438real() {", 1)[1].split("\n}\n", 1)[0]
        self.assertIn('desk "Priya Sharma" 9876500102 1500', part)
        self.assertIn('PHONE: "9876500102"', (ROOT / "apps/mobile/qa/u1422-offer.yaml").read_text(encoding="utf-8"))
        self.assertIn("Priya.*₹1,500 of your fees is due", (ROOT / "apps/mobile/qa/u1438-fee.yaml").read_text(encoding="utf-8"))


class OnThePhone(unittest.TestCase):
    def test_every_value_of_the_push_reaches_the_phone_as_one_word(self):
        line = F.phone_line({"title": "Tom's Gym", "message": LINE, "tag": TAG, "body": json.dumps({"push": "message"})})
        self.assertIn("--es title 'Tom'\\''s Gym'", line)
        self.assertIn("""--es body '{"push": "message"}'""", line)
        self.assertEqual(line.count("\n"), 1)

    def locked(self, text, what="locked"):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(L, "on_own_server", return_value=True), \
                mock.patch.object(F.xj, "load", return_value={"tag": TAG, "line": LINE, "rupees": 1500}):
            p = Path(d) / "notif.txt"
            p.write_text(text, encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as said:
                return F.main([what, str(p)]), said.getvalue()

    def test_the_title_and_no_amount_is_right_also_when_an_id_ends_in_the_same_digits(self):
        self.assertEqual(self.locked(dump(LINE))[0], 0)

    def test_an_amount_another_text_or_no_pop_up_is_red(self):
        for text in (dump(f"{LINE}: ₹1,500"), dump("Hi Priya, 1500 is due"), dump("QA gym news"), ""):
            code, said = self.locked(text)
            self.assertEqual(code, 1, text)
            self.assertIn("CHECK FAILED", said)

    def test_pop_ups_off_wants_a_list_that_was_read_and_holds_no_pop_up_of_the_message(self):
        self.assertEqual(self.locked("Current Notification Manager state:\n", "off")[0], 0)
        for text in ("Current Notification Manager state:\n" + dump(LINE), ""):
            self.assertEqual(self.locked(text, "off")[0], 1, text)


if __name__ == "__main__":
    unittest.main()
