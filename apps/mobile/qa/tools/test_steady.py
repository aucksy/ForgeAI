#!/usr/bin/env python3
"""R-1287: is the counting of steady.py right? Small made films, drawn here with Pillow, with known answers.

The four films of the plan (design 7.2): a page in one step; three late cards that push the button by 20 dp each;
the same three pushes with a pause under 100 ms; a page with only a turning spinner.
Then the parts of the film that need their own proof: the logo and a plain picture after it, a slow slide, a small
touch mark before the page comes in, a list of rows that all look alike, and a film in which nothing happens.

Run: python3 qa/tools/test_steady.py   (needs pillow, numpy, imageio-ffmpeg)
"""
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import imageio_ffmpeg  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

import steady  # noqa: E402

FPS = 50
S = 2  # pixels for one dp: 720 x 1600 is a page of 360 x 800 dp at density 320
W, H = 360, 800
BG, CARD, TEXT, BLUE = (16, 18, 22), (44, 48, 56), (235, 235, 235), (60, 130, 240)
SPLASH = (27, 31, 38)


def page():
    im = Image.new("RGB", (W * S, H * S), BG)
    return im, ImageDraw.Draw(im)


def box(d, x, y, w, h, fill):
    d.rectangle([x * S, y * S, (x + w) * S - 1, (y + h) * S - 1], fill=fill)


def words(d, x, y, seed, n=9, fill=TEXT):
    """A line of made words: bars of different widths, so that each line looks different."""
    for i in range(n):
        w = 5 + (seed * 7 + i * 13) % 17
        if x + w > W - 24:
            break
        box(d, x, y, w, 9, fill)
        x += w + 4


def button(d, y):
    box(d, 16, y, 328, 48, BLUE)
    words(d, 150, y + 19, 3, 4)


def app(cards=0, push=0, alike=False):
    """A page: title, button, six cards. `cards` late cards stand above the button and push all by 20 dp each."""
    im, d = page()
    words(d, 16, 40, 1, 5)
    down = cards * 20 + push
    for i in range(cards):
        box(d, 16, 80 + i * 20, 328, 16, CARD)
        words(d, 24, 84 + i * 20, 20 + i, 6)
    button(d, 90 + down)
    for i in range(6):
        y = 160 + down + i * 90
        box(d, 16, y, 328, 78, CARD)
        for line in range(3):
            words(d, 28, y + 12 + line * 20, 5 if alike else 31 + i * 3 + line)
    return im


def before():
    im, d = page()
    for i in range(12):
        words(d, 16, 60 + i * 60, 60 + i, 12, (150, 200, 150))
    return im


def spinner(turn):
    im = app()
    d = ImageDraw.Draw(im)
    d.pieslice([150 * S, 600 * S, 210 * S, 660 * S], turn, turn + 270, fill=BLUE)
    return im


def logo():
    im = Image.new("RGB", (W * S, H * S), SPLASH)
    d = ImageDraw.Draw(im)
    d.ellipse([110 * S, 330 * S, 250 * S, 470 * S], fill=(240, 102, 42))
    return im


def film(folder, name, scenes):
    """scenes = [(picture, ms)]: writes a film as the phone does (H.264)."""
    path = os.path.join(folder, name + ".mp4")
    p = subprocess.Popen(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{W * S}x{H * S}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20",
         "-pix_fmt", "yuv420p", path], stdin=subprocess.PIPE)
    for im, ms in scenes:
        raw = im.tobytes()
        for _ in range(max(1, round(ms * FPS / 1000))):
            p.stdin.write(raw)
    p.stdin.close()
    assert p.wait() == 0
    return path


class Steady(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.dir = cls.tmp.name
        cls.png = os.path.join(cls.dir, "button.png")
        d = app()
        d.crop((16 * S, 90 * S, 344 * S, 138 * S)).save(cls.png)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def read(self, name, scenes, **kw):
        path = film(self.dir, name, scenes)
        return steady.measure(path, name=name, density=320, top=24, bottom=0, **kw)

    def said(self, row, steps, total, moved):
        print(f"{row['name']}: {row['steps']} steps, {row['total_dp']} dp in total, button {row['button_dp']} dp")
        self.assertEqual((row["steps"], row["total_dp"], row["button_dp"]), (steps, total, moved))

    def test_1_one_step(self):
        r = self.read("one step", [(before(), 1000), (app(), 1500)], button=self.png)
        self.said(r, 0, 0, 0)
        self.assertLessEqual(abs(r["usable_ms"]), 40)

    def test_2_three_late_cards(self):
        r = self.read("three late cards", [(before(), 1000), (app(), 300), (app(1), 300), (app(2), 300), (app(3), 1000)],
                      button=self.png)
        self.said(r, 3, 60, 60)
        self.assertAlmostEqual(r["still_ms"], 900, delta=40)

    def test_3_three_cards_without_a_pause(self):
        r = self.read("three cards, no pause", [(before(), 1000), (app(), 300), (app(1), 60), (app(2), 60), (app(3), 1000)],
                      button=self.png)
        self.said(r, 1, 60, 60)

    def test_4_only_a_spinner(self):
        r = self.read("only a spinner", [(spinner(0), 1000)] + [(spinner(i * 24), 20) for i in range(60)], button=self.png)
        self.said(r, 0, 0, 0)
        self.assertEqual(len(r["left_out"]), 1, "the turning area is printed")

    def test_5_a_card_in_the_place_of_another(self):
        """27 Dec 2026: the last card became another card and nothing moved. The count said 0; the member saw it."""
        other = app()
        d = ImageDraw.Draw(other)
        box(d, 16, 610, 328, 78, (150, 90, 40))
        for line in range(3):
            words(d, 28, 622 + line * 20, 90 + line, fill=(20, 20, 20))
        r = self.read("another card", [(before(), 1000), (app(), 500), (other, 1000)], button=self.png)
        self.said(r, 1, 0, 0)
        self.assertGreater(r["swap_pct"], steady.SWAP)
        self.assertIn("LOOK AT THESE FILMS", steady.table([r]))
        still = self.read("nothing after it", [(before(), 1000), (app(), 1500)], button=self.png)
        self.assertEqual(still["swap_pct"], 0)
        self.assertNotIn("LOOK AT", steady.table([still]))

    # ------------------------------------------------------------ what the four films do not show
    def test_logo_then_plain_then_page(self):
        plain, _ = page()
        r = self.read("logo", [(before(), 1000), (logo(), 600), (plain, 100), (app(), 300), (app(1), 1000)],
                      button=self.png, splash="1B1F26")
        self.said(r, 1, 20, 20)
        self.assertEqual(r["plain_frames"], 5)
        self.assertAlmostEqual(r["usable_ms"], 700, delta=40)

    def test_logo_straight_to_the_page(self):
        r = self.read("logo to page", [(before(), 1000), (logo(), 600), (app(), 1300)], button=self.png, splash="1B1F26")
        self.said(r, 0, 0, 0)
        self.assertEqual(r["plain_frames"], 0)

    def test_a_slow_slide_is_one_step(self):
        slide = [(app(0, i * 4), 20) for i in range(1, 11)]
        r = self.read("slide", [(before(), 1000), (app(), 400)] + slide + [(app(0, 40), 800)], button=self.png)
        self.said(r, 1, 40, 40)

    def test_a_touch_mark_is_not_the_page(self):
        im = before()
        ImageDraw.Draw(im).ellipse([20 * S, 740 * S, 76 * S, 796 * S], fill=(70, 74, 80))
        r = self.read("touch mark", [(before(), 1000), (im, 300), (app(), 1200)], button=self.png)
        self.said(r, 0, 0, 0)

    def test_rows_that_look_alike(self):
        r = self.read("alike", [(before(), 1000), (app(alike=True), 400), (app(1, alike=True), 900)], button=self.png)
        self.said(r, 1, 20, 20)

    def test_a_fading_button_is_not_usable(self):
        half = Image.blend(before(), app(), 0.85)
        r = self.read("fade", [(before(), 1000), (half, 300), (app(), 900)], button=self.png)
        self.assertAlmostEqual(r["usable_ms"], 300, delta=40)

    def test_nothing_happens(self):
        r = self.read("nothing", [(before(), 1500)])
        self.assertIsNone(r["start_ms"])
        with self.assertRaises(steady.FilmError):
            self.read("no button", [(app(), 500), (before(), 800)], button=self.png)

    def test_table_and_words(self):
        row = dict(name="c1", total_dp=0, button_dp=0, usable_ms=400, steps=1, still_ms=500, plain_frames=0, left_out=[])
        rows = [dict(row, total_dp=t) for t in (90, 100, 110)]
        t = steady.table(rows)
        self.assertIn("| c1 | 3 | 100, 110 | - | 0 | 400, 400 | 1, 1 | 500 | 0 | 0 |", t)
        w = steady.compare(rows, [dict(r, total_dp=r["total_dp"] + 4) for r in rows], [dict(r, total_dp=0) for r in rows])
        self.assertIn("| c1 | total movement dp | 102 | 4 | 0 | better |", w)
        self.assertIn("| c1 | first usable picture ms | 400 | 0 | 400 | the same |", w)
        w = steady.compare(rows, rows, [dict(r, usable_ms=430) for r in rows])
        self.assertIn("| c1 | first usable picture ms | 400 | 0 | 430 | worse |", w)


if __name__ == "__main__":
    unittest.main(verbosity=1)
