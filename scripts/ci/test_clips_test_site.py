"""R-1295: the made-up clips site of the phone tests (clips_test_site.py)."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clips_test_site as t  # noqa: E402


def read(path):
    with open(os.path.join(t.ROOT, path), encoding="utf-8") as f:
        return f.read()


class ClipsTestSite(unittest.TestCase):
    def test_the_site_fits_the_list_of_the_app(self):
        own = json.loads(read(t.LIST))
        files = t.site(own, b"film", b"still", b"her film", b"her still")
        made = json.loads(files["list-1.json"])
        self.assertGreater(made["rev"], own["rev"])
        self.assertIn(t.NEW, made["clips"])
        self.assertNotIn(t.GONE, made["clips"])
        for key, row in made["clips"].items():
            self.assertEqual(len(files[f"{key}.v{row['n']}.mp4"]), row["mp4"])
            self.assertEqual(len(files[f"{key}.v{row['n']}.still.webp"]), row["still"])
        self.assertNotEqual(files[f"{t.BROKEN}.v{t.NUMBER}.mp4"], b"film")
        self.assertEqual([k for k in made["clips"] if k.endswith("__w")], [t.TWO + "__w"])
        self.assertEqual(files[f"{t.TWO}__w.v{t.NUMBER}.mp4"], b"her film")
        self.assertEqual(files[f"{t.TWO}.v{t.NUMBER}.mp4"], b"film")

    def test_an_exercise_that_moved_is_said(self):
        with self.assertRaises(ValueError):
            t.site({"clips": {t.NEW: {}, t.GONE: {}, t.BROKEN: {}, t.TWO: {}}}, b"f", b"s", b"f", b"s")
        with self.assertRaises(ValueError):
            t.site({"clips": {t.BROKEN: {}, t.TWO: {}}}, b"f", b"s", b"f", b"s")

    def test_only_the_test_machine_gets_http(self):
        real = read(t.MANIFEST)
        self.assertEqual(t.allowed(real).count('android:networkSecurityConfig="@xml/qa_net"'), 1)
        self.assertNotIn("usesCleartextTraffic", t.allowed(real))
        self.assertEqual(t.NET.count("<domain "), 1)
        self.assertNotIn("base-config", t.NET)
        own_server = real.replace("<application ", '<application android:usesCleartextTraffic="true" ', 1)
        self.assertEqual(t.allowed(own_server), own_server)
        with self.assertRaises(ValueError):
            t.allowed("<manifest/>")

    def test_the_addresses_are_the_ones_of_the_app(self):
        app = read("apps/mobile/src/tracker/clips/clipSiteStandIn.ts")
        self.assertIn(f"http://10.0.2.2:{t.PORT}/", app)
        self.assertIn(f"http://localhost:{t.PORT}/", app)

    def test_calls_are_counted(self):
        log = "GET /list-1.json?t=1 200\nGET /lateral_raise.v901.mp4?t=2 200\nGET /lateral_raise.v7.mp4?t=1 404\n"
        self.assertEqual(t.calls(log, r"\.mp4\?t=\d+ 200$"), 1)
        self.assertEqual(t.calls("", "x"), 0)


if __name__ == "__main__":
    unittest.main()
