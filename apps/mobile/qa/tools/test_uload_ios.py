"""R-1287 (0.5): uload_ios.py without a phone: the films by a stand-in, the counting with real small films. Seconds, no network."""
import json
import os
import subprocess
import sys
import tempfile
import types
import unittest

import imageio_ffmpeg
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import uload_ios as I  # noqa: E402

W, H = 660, 1434  # half of the screen of a big iPhone, as if simctl filmed smaller


def page(shift=0):
    a = np.full((H, W, 3), 30, np.uint8)
    rnd = np.random.RandomState(3)
    for k in range(6):
        y = 200 + 150 * k + (shift if k >= 2 else 0)
        a[y:y + 60, 60:600] = np.kron(rnd.randint(0, 255, (3, 27, 1), np.uint8), np.ones((20, 20, 3), np.uint8))
    return a


def make_film(path, moved=60):
    """1.5 s an empty page, 0.5 s the page, then its lower part moves down by `moved` pixels."""
    empty = np.full((H, W, 3), 30, np.uint8)
    frames = [empty] * 45 + [page()] * 15 + [page(moved)] * 45
    p = subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H),
                          "-r", "30", "-i", "-", "-pix_fmt", "yuv420p", "-crf", "12", path], stdin=subprocess.PIPE)
    p.communicate(b"".join(f.tobytes() for f in frames))


class FakePhone:
    def __init__(self, broken=()):
        self.did, self.broken = [], broken

    def _(self, what):
        self.did.append(what)
        if what in self.broken:
            raise I.U.NotFilmed(what + " is broken")

    def record(self, path):
        self._("record")
        with open(path, "wb") as f:
            f.write(b"x" * 3000)
        return "rec"

    def end(self, rec):
        self._("end")

    def new_clock(self):
        self._("clock")

    def picture(self, path):
        self._("picture")
        Image.new("RGB", (8, 8)).save(path)

    def close_app(self):
        self._("close")

    def open_app(self):
        self._("open")


class Films(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.d = t.name

    def o(self, **k):
        return types.SimpleNamespace(dir=self.d, udid="u", **k)

    def read(self, name):
        with open(os.path.join(self.d, name), encoding="utf-8") as f:
            return f.read()

    def test_a_cold_start_opens_the_app_only_after_the_still_picture(self):
        p = FakePhone()
        slept = []
        self.assertEqual(I.cmd_cold(self.o(case="i1"), p, slept.append), 0)
        self.assertEqual(p.did, ["close", "record", "clock", "open", "end", "picture"] * 3)
        self.assertEqual(slept[:3], [3, 1.5, 12])
        self.assertIn('"cold": true', self.read("i1-3.json"))

    def test_a_start_that_fails_ends_its_recording_and_leaves_a_reason(self):
        p = FakePhone(broken=("open",))
        I.cmd_cold(self.o(case="i4"), p, lambda s: None)
        self.assertEqual(p.did.count("record"), p.did.count("end"))
        self.assertFalse(os.path.isfile(os.path.join(self.d, "i4-1.json")))
        self.assertIn("open is broken", self.read("i4-1.lost.txt"))

    def test_the_answers_to_the_flow(self):
        desk = I.Desk(I.Film(self.d, FakePhone(), lambda s: None))
        self.assertEqual(desk.answer("/start?case=i2&film=1"), (200, "ok"))
        self.assertEqual(desk.answer("/stop"), (200, "ok"))
        self.assertEqual(desk.answer("/stop"), (200, "failed: no film was started"))
        self.assertFalse(os.path.isfile(os.path.join(self.d, "i2-1.lost.txt")))  # the film before is whole
        self.assertEqual(desk.answer("/start?case=zz&film=1")[0], 400)
        self.assertEqual(desk.answer("/start?case=i2&film=../1")[0], 400)
        self.assertEqual(desk.answer("/other")[0], 404)

    def test_a_long_wait_answers_busy_and_then_ok(self):
        gate = I.threading.Event()
        desk = I.Desk(I.Film(self.d, FakePhone(), lambda s: gate.wait(20)))
        self.assertEqual(desk.answer("/start?case=i3&film=2", patience=0.05), (200, "busy"))
        self.assertEqual(desk.answer("/wait", patience=0.05), (200, "busy"))
        gate.set()
        self.assertEqual(desk.answer("/wait", patience=10), (200, "ok"))

    def test_a_film_made_again_forgets_why_the_first_one_failed(self):
        I.lost(self.d, "i2", 1, I.U.NotFilmed("no"))
        f = I.Film(self.d, FakePhone(), lambda s: None)
        f.start("i2", 1)
        f.stop()
        self.assertFalse(os.path.isfile(os.path.join(self.d, "i2-1.lost.txt")))
        self.assertTrue(os.path.isfile(os.path.join(self.d, "i2-1.json")))

    def test_the_place_of_the_button_in_points_and_in_pixels(self):
        def nodes(k):
            return [dict(id="", text="", desc="", hint="", box=(0, 0, 440 * k, 956 * k)),
                    dict(id="up-next-card-action", text="", desc="Start", hint="", box=(20 * k, 300 * k, 420 * k, 350 * k)),
                    dict(id="low", text="", desc="", hint="", box=(20 * k, 900 * k, 420 * k, 950 * k))]
        for k in (1, 3):
            self.assertEqual(I.button_box(nodes(k), "id:up-next-card-action", 1320, 2868), (60, 900, 1260, 1050))
            self.assertIsNone(I.button_box(nodes(k), "id:low", 1320, 2868))  # under the bar of the phone
            self.assertIsNone(I.button_box(nodes(k), "id:gone", 1320, 2868))

    def test_three_films_are_counted_and_a_missing_case_is_named(self):
        # The film is half as wide as the picture of the screen: 60 pixels of it are 40 dp.
        make_film(os.path.join(self.d, "i1-1.mp4"))
        with open(os.path.join(self.d, "i1-1.mp4"), "rb") as f:
            data = f.read()
        end = Image.fromarray(page(60)).resize((2 * W, 2 * H), Image.NEAREST)
        for n in (1, 2, 3):
            b = os.path.join(self.d, "i1-%d" % n)
            with open(b + ".mp4", "wb") as f:
                f.write(data)
            end.save(b + "-end.png")
            end.crop((120, 2 * 560, 1200, 2 * 620)).save(b + "-button.png")
            with open(b + ".json", "w", encoding="utf-8") as f:
                json.dump(dict(name="i1", film="i1-%d.mp4" % n, cold=False), f)
        self.assertEqual(I.cmd_count(self.o()), 1)
        rows = [json.loads(x) for x in self.read("rows.jsonl").splitlines()]
        self.assertEqual(len(rows), 3)
        for r in rows:
            self.assertAlmostEqual(r["total_dp"], 40, delta=2)
            self.assertAlmostEqual(r["button_dp"], 40, delta=2)
        miss = self.read("missing.txt")
        self.assertNotIn("i1 case", miss)
        self.assertIn("i6 case not filmed: 0 of 3 films", miss)
        self.assertEqual(len(miss.splitlines()), 5)
        self.assertIn("| i1 | 3 |", self.read("table.txt"))

    def test_the_six_cases_of_the_plan_and_the_words_of_the_flow(self):
        self.assertEqual(sorted(I.CASES), ["i1", "i2", "i3", "i4", "i5", "i6"])


if __name__ == "__main__":
    unittest.main()
