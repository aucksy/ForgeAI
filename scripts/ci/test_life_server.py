"""R-1405, part u1405real: apps/mobile/qa/life_server.py works only on the phone test's own small server. No network."""
import contextlib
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
import own_server as O  # noqa: E402


class Refuses(unittest.TestCase):
    def setUp(self):
        self.app = json.loads((ROOT / O.APP).read_text(encoding="utf-8"))

    def test_the_app_as_committed_is_refused_before_any_call(self):
        with mock.patch.object(L, "sql") as sql, mock.patch.object(L, "service") as service:
            for args in (["ready"], ["reset"], ["offer", "on"], ["sign-in", "9876500141", "QA"], ["gift", "9876500141", "count", "1"]):
                with contextlib.redirect_stdout(io.StringIO()) as said:
                    self.assertEqual(L.main(args), 1, args)
                self.assertIn("REFUSED", said.getvalue())
        sql.assert_not_called()
        service.assert_not_called()

    def test_only_the_small_server_is_accepted(self):
        self.assertFalse(L.on_own_server(self.app))
        self.assertTrue(L.on_own_server(O.pointed(self.app)))
        self.app["expo"]["extra"]["supabaseProxyUrl"] = "https://example.com"
        self.assertFalse(L.on_own_server(self.app))

    def test_the_part_uses_numbers_of_the_robots_list(self):
        sh = (ROOT / "apps/mobile/qa/run-device-qa.sh").read_text(encoding="utf-8")
        part = sh.split("part_u1405real() {", 1)[1].split("\n}\n", 1)[0]
        self.assertTrue(L.ROBOT.fullmatch("9876500141"))
        self.assertIn("one=9876500141 two=9876500142", part)
        self.assertNotIn("qa-plan", part)


if __name__ == "__main__":
    unittest.main()
