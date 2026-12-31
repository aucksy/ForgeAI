"""R-1422, part u1422real: apps/mobile/qa/offer_server.py works only on the phone test's own small server. No network."""
import contextlib
import datetime
import io
import json
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "apps/mobile/qa"))
sys.path.insert(0, str(ROOT / "scripts/ci"))
import life_server as L  # noqa: E402
import offer_server as F  # noqa: E402


class Refuses(unittest.TestCase):
    def test_the_app_as_committed_is_refused_before_any_call(self):
        with mock.patch.object(L, "sql") as sql, mock.patch.object(F.xj, "rpc") as rpc, mock.patch.object(F.xj, "load") as load:
            for args in (["ready"], ["desk", "Priya Sharma", "9876500102"], ["offer", "20", "60", "10"], ["visit"], ["yesterday"], ["verify", "9876500102"], ["count", "20", "1"]):
                with contextlib.redirect_stdout(io.StringIO()) as said:
                    self.assertEqual(F.main(args), 1, args)
                self.assertIn("REFUSED", said.getvalue())
        for call in (sql, rpc, load):
            call.assert_not_called()

    def test_only_numbers_of_the_robots_list_and_whole_numbers(self):
        with mock.patch.object(L, "on_own_server", return_value=True), mock.patch.object(F.xj, "rpc") as rpc:
            for args in (["desk", "Priya Sharma", "9876543210"], ["verify", "9876543210"], ["yesterday", "1"], ["offer", "20", "60"], ["offer", "20", "x", "10"], ["count", "1"]):
                with contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(F.main(args), 2, args)
        rpc.assert_not_called()


class Words(unittest.TestCase):
    def test_the_last_day_as_the_app_writes_it(self):
        self.assertEqual(F.until_words(datetime.date(2026, 12, 31), 60), "28 Feb 2027")
        self.assertEqual(F.until_words(datetime.date(2027, 1, 2), 90), "1 Apr")

    def test_the_part_and_the_flow_use_one_number(self):
        part = (ROOT / "apps/mobile/qa/run-device-qa.sh").read_text(encoding="utf-8").split("part_u1422real() {", 1)[1].split("\n}\n", 1)[0]
        flow = (ROOT / "apps/mobile/qa/u1422-offer.yaml").read_text(encoding="utf-8")
        self.assertIn('desk "Priya Sharma" 9876500102', part)
        self.assertIn("verify 9876500102", part)
        self.assertIn('PHONE: "9876500102"', flow)
        for offer in ("offer 20 60 10", "offer 60 90 30"):
            self.assertIn(offer, part)

    def test_the_records_are_one_person_with_a_running_plan(self):
        member, plan = F.person_records("g", "m", "Priya Sharma", "9876500102", "2026-12-31", 1)
        self.assertEqual(member["d"]["phone"], "+919876500102")
        self.assertEqual((plan["d"]["memberId"], plan["d"]["startsOn"], plan["d"]["endsOn"]), ("m", "2026-12-31", "2027-01-29"))


if __name__ == "__main__":
    unittest.main()
