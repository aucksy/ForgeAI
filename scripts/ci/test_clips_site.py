#!/usr/bin/env python3
"""R-1348 (F598): the exercise clips site (scripts/clips_site.py). Seconds, no network, ffmpeg only for the tests on
real films (skipped without it: the cloud has none, `add` runs on the laptop).

Run: python3 -m unittest discover -s scripts/ci -p 'test_clips_site.py'
"""
import contextlib
import copy
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import types
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import clips_site as C  # noqa: E402

LIBRARY = ('export const CATALOG = [\n'
           '  {"key": "deadlift", "name": "Deadlift"},\n'
           '  {"key": "lateral_raise", "name": "Lateral Raise"},\n'
           '];\n')
# What ffprobe says of a real ready film (deadlift.v1.mp4), the fields that count.
GOOD = {"streams": [{"codec_type": "video", "codec_name": "h264", "pix_fmt": "yuv420p", "width": 960, "height": 960}]}


# By hand, not from the script: the list must never get the one-year rule.
HEADERS = """/*
  X-Content-Type-Options: nosniff
/*.mp4
  Cache-Control: public, max-age=31536000, immutable
/*.still.webp
  Cache-Control: public, max-age=31536000, immutable
/list-1.json
  Cache-Control: public, max-age=3600
"""


def film(**change):
    probe = copy.deepcopy(GOOD)
    probe["streams"][0].update(change)
    return probe


def row(n, body=b"film", picture=b"still"):
    return {"n": n, "mp4": len(body), "still": len(picture), "sha": C.short_sha(body), "stillSha": C.short_sha(picture)}


def a_list(rev, **clips):
    return {"v": 1, "rev": rev, "clips": clips}


def reviewed(key, n, body=b"film", verdict="OK"):
    return {"key": key, "n": n, "sha256": hashlib.sha256(body).hexdigest(), "verdict": verdict}


def setUpModule():
    """The tests count rev from 1. FirstRev looks at the real start, 1000."""
    first = mock.patch.object(C, "FIRST_REV", 1)
    first.start()
    unittest.addModuleCleanup(first.stop)


class Folder(unittest.TestCase):
    """A small copy of the repo's folders in a temporary place."""

    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="clips-site-")
        self.addCleanup(shutil.rmtree, self.root, True)
        C._write(self.root, C.LIBRARY_PATH, LIBRARY)
        self.reviews = []
        self.save_reviews()

    def save_reviews(self):
        C._write(self.root, C.REVIEWED_PATH, json.dumps(self.reviews))

    def say_ok(self, key, n, body):
        """What a reader writes after the film; the newest word on a number counts."""
        self.reviews = [r for r in self.reviews if (r["key"], r["n"]) != (key, n)] + [reviewed(key, n, body)]
        self.save_reviews()

    def path(self, *parts):
        return os.path.join(self.root, *parts)

    def put(self, path, body):
        os.makedirs(os.path.dirname(self.path(path)), exist_ok=True)
        with open(self.path(path), "wb") as f:
            f.write(body)
        return self.path(path)

    def save_list(self, data):
        C._write(self.root, C.LIST_PATH, C.list_text(data))

    def add(self, key="deadlift", n=1, body=b"film", probe=GOOD, history=(), corner=255, ok=True, **more):
        if ok:
            self.say_ok(key, n, body)

        def still(_film, path):
            with open(path, "wb") as f:
                f.write(b"still")
        return C.add(self.root, self.put("in/film.mp4", body), key, n, probe=lambda _p: probe, still_maker=still,
                     history=lambda _r: list(history), corner=lambda _p: corner, **more)

    def build(self, release, history=()):
        def fetch(names, folder):
            for name in names:
                if name in release:
                    with open(os.path.join(folder, name), "wb") as f:
                        f.write(release[name])
        return C.build(self.root, fetch=fetch, history=lambda _r: list(history))


class Add(Folder):
    def test_a_good_film_gets_its_row_and_rev_goes_up_by_one(self):
        self.assertEqual(self.add(), a_list(1, deadlift=row(1)))
        self.assertEqual(self.add("lateral_raise", 7)["rev"], 2)
        self.assertEqual(C.read_list(self.root), a_list(2, deadlift=row(1), lateral_raise=row(7)))
        self.assertEqual(sorted(os.listdir(self.path(C.READY_DIR))),
                         ["deadlift.v1.mp4", "deadlift.v1.still.webp",
                          "lateral_raise.v7.mp4", "lateral_raise.v7.still.webp"])

    def test_each_bad_film_is_refused_and_nothing_is_written(self):
        sound = copy.deepcopy(GOOD)
        sound["streams"].append({"codec_type": "audio", "codec_name": "aac"})
        cases = {
            "not H.264": dict(probe=film(codec_name="hevc")),
            "not yuv420p": dict(probe=film(pix_fmt="yuv444p")),
            "720 px wide, not 960": dict(probe=film(width=720)),
            "720 px high, not 960": dict(probe=film(height=720)),
            "sound track": dict(probe=sound),
            "more than 1.5 MB": dict(body=b"x" * 1_600_000),
            "0 video tracks": dict(probe={"streams": []}),
            "its corners are not white \\(darkest point 7 of 255\\)": dict(corner=7),   # the 23 films of 25 Dec 2026
            "darkest point 239 of 255": dict(corner=239),
        }
        for reason, case in cases.items():
            with self.subTest(reason), self.assertRaisesRegex(C.Refused, reason):
                self.add(**case)
        self.assertFalse(os.path.exists(self.path(C.LIST_PATH)))
        self.assertFalse(os.path.exists(self.path(C.READY_DIR)))

    def test_the_soft_white_of_a_pressed_film_is_allowed(self):
        self.assertEqual(self.add(corner=240)["rev"], 1)

    @unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
    def test_the_darkest_corner_is_read_from_every_frame(self):
        # A white film whose bottom right corner turns dark in the last of its 3 frames.
        film_path = self.path("dark-at-the-end.mp4")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=white:s=960x960:r=30:d=0.1", "-vf",
                        "drawbox=x=940:y=940:w=20:h=20:color=black:t=fill:enable='eq(n,2)'", "-pix_fmt", "yuv420p",
                        film_path], check=True)
        self.assertLess(C.darkest_corner(film_path), 60)
        white = self.path("white.mp4")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=white:s=960x960:r=30:d=0.1",
                        "-pix_fmt", "yuv420p", white], check=True)
        self.assertGreaterEqual(C.darkest_corner(white), 250)

    def make_film(self, name, picture, *more):
        path = self.path(name)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", picture, *more, "-pix_fmt", "yuv420p",
                        "-movflags", "+faststart", path], check=True)
        return path

    @unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
    def test_a_film_that_was_cut_off_is_refused(self):
        whole = self.make_film("whole.mp4", "testsrc2=s=960x960:r=30:d=1", "-vf", "drawbox=color=white:t=30")
        self.assertGreaterEqual(C.darkest_corner(whole), C.CORNER_WHITE)
        with open(whole, "rb") as f:
            body = f.read()
        for part in (0.5, 0.9, 0.99):
            cut = self.put(f"cut-{part}.mp4", body[:int(len(body) * part)])
            with self.subTest(part), self.assertRaisesRegex(C.Refused, "cannot be read"):
                C.add(self.root, cut, "deadlift", 1, history=lambda _r: [])
        self.assertFalse(os.path.exists(self.path(C.LIST_PATH)))

    @unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
    def test_a_real_film_is_read_and_its_still_is_the_first_frame(self):
        # Red in the first frame, blue after it.
        path = self.make_film("red-then-blue.mp4", "color=red:s=960x960:r=30:d=0.2", "-vf",
                              "drawbox=color=blue:t=fill:enable='gte(n,1)'")
        self.assertEqual(C.film_problems(C.probe_film(path), os.path.getsize(path)), [])
        still = self.path("a.still.webp")
        C.make_still(path, still)
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", still, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                             check=True, capture_output=True).stdout
        self.assertEqual(len(raw), 960 * 960 * 3)
        middle = (480 * 960 + 480) * 3
        red, green, blue = raw[middle:middle + 3]
        self.assertTrue(red > 200 and green < 60 and blue < 60, (red, green, blue))
        with self.assertRaisesRegex(C.Refused, "no still picture"):
            C.make_still(self.put("no-film.mp4", b"no film"), self.path("b.still.webp"))

    def test_a_film_of_1_4_mb_and_exactly_1_5_mb_are_allowed(self):
        for n, size in ((1, 1_400_000), (2, 1_572_864)):
            self.assertEqual(self.add(n=n, body=b"x" * size)["clips"]["deadlift"]["mp4"], size)

    def test_a_key_that_is_not_in_the_library_is_refused(self):
        with self.assertRaisesRegex(C.Refused, "deadlfit: not in the exercise library"):
            self.add("deadlfit")

    def test_the_same_or_a_lower_number_is_refused(self):
        self.add(n=2)
        for n in (2, 1):
            with self.assertRaisesRegex(C.Refused, "needs a higher one"):
                self.add(n=n, body=b"other")
        self.assertEqual(C.read_list(self.root), a_list(1, deadlift=row(2)))

    def test_a_clip_that_was_taken_away_cannot_come_back_with_an_old_number(self):
        self.save_list(a_list(2))
        with self.assertRaisesRegex(C.Refused, "number 1 is lower than the earlier number 3"):
            self.add(n=1, history=[a_list(1, deadlift=row(3))])
        self.assertEqual(C.read_list(self.root), a_list(2))


class Reviews(Folder):
    """No film goes on the list before a reader who did not draw it says OK (his words, 27 Dec 2026)."""

    def test_a_film_without_its_own_ok_is_refused_and_nothing_is_written(self):
        cases = (
            ("nobody has reviewed it", []),
            ("nobody has reviewed it", [reviewed("deadlift", 2)]),
            ("its review says FIX, not OK", [reviewed("deadlift", 1, verdict="FIX")]),
            ("its review says DANGER, not OK", [reviewed("deadlift", 1, verdict="DANGER")]),
            ("it changed after its review", [reviewed("deadlift", 1, b"filM")]),
        )
        for reason, self.reviews in cases:
            self.save_reviews()
            with self.subTest(reason), self.assertRaisesRegex(C.Refused, reason):
                self.add(ok=False)
        self.assertFalse(os.path.exists(self.path(C.LIST_PATH)))
        self.assertFalse(os.path.exists(self.path(C.READY_DIR)))

    def test_two_rows_for_one_number_are_refused(self):
        self.reviews = [reviewed("deadlift", 1, verdict="FIX"), reviewed("deadlift", 1)]
        self.save_reviews()
        with self.assertRaisesRegex(C.Refused, "deadlift number 1 has two rows"):
            self.add(ok=False)

    def test_build_and_upload_ask_for_the_ok_again(self):
        self.add()
        self.reviews = [reviewed("deadlift", 1, verdict="FIX")]
        self.save_reviews()
        with self.assertRaisesRegex(C.Refused, "says FIX"):
            self.build({"deadlift.v1.mp4": b"film", "deadlift.v1.still.webp": b"still"})
        with self.assertRaisesRegex(C.Refused, "says FIX"):
            C.upload(self.root, gh=lambda *_a: self.fail("GitHub was called"), history=lambda _r: [])


class StopOld(Folder):
    """A wrong film stops at once; a film that was only made nicer plays until the new one is there."""

    def test_a_wrong_older_film_is_not_on_the_site_any_more(self):
        old = self.add()
        new = self.add(n=2, body=b"two", stop_old=True)
        self.assertEqual(new["clips"]["deadlift"], {**row(2, b"two"), "from": 2})
        self.build({"deadlift.v2.mp4": b"two", "deadlift.v2.still.webp": b"still"}, [old])
        self.assertEqual(sorted(os.listdir(self.path(C.PUBLIC_DIR))),
                         ["_headers", "deadlift.v2.mp4", "deadlift.v2.still.webp", "list-1.json"])

    def test_the_rule_can_come_later_for_the_number_on_the_list(self):
        old = self.add()
        now = self.add(n=2, body=b"two", history=[old])
        new = C.stop_old(self.root, "deadlift", history=lambda _r: [now, old])
        self.assertEqual((new["rev"], new["clips"]["deadlift"]["from"]), (3, 2))
        self.assertIn("deadlift.v1.mp4", C.wanted_files(now, [old]))
        self.assertNotIn("deadlift.v1.mp4", C.wanted_files(new, [now, old]))
        with self.assertRaisesRegex(C.Refused, "squat: not on the list"):
            C.stop_old(self.root, "squat", history=lambda _r: [])

    def test_the_next_number_keeps_the_rule_and_it_never_goes_down(self):
        self.add(n=2, stop_old=True)
        self.assertEqual(self.add(n=3, body=b"three")["clips"]["deadlift"]["from"], 2)
        for now in (row(3, b"three"), {**row(3, b"three"), "from": 1}):
            self.assertIn("a wrong film would play again",
                          C.history_problems(a_list(9, deadlift=now), [a_list(8, deadlift={**row(2), "from": 2})])[0])

    def test_a_clip_that_was_taken_away_does_not_come_back_with_an_older_list(self):
        before, without = a_list(1, deadlift=row(1), lateral_raise=row(7)), a_list(2, lateral_raise=row(7))
        back = a_list(3, deadlift=row(1), lateral_raise=row(7))
        self.assertIn("deadlift: it was taken away after number 1", C.history_problems(back, [without, before])[0])
        # A laptop with a cut history wrote no `from`: the cloud, with all of it, refuses.
        self.assertIn("taken away", C.history_problems(a_list(3, deadlift=row(2, b"two")), [without, before])[0])
        good = a_list(3, deadlift={**row(2, b"two"), "from": 2})
        self.assertEqual(C.history_problems(good, [good, without, before]), [])
        later = a_list(4, deadlift={**row(3, b"three"), "from": 2})
        self.assertEqual(C.history_problems(later, [good, without, before]), [])

    def test_an_older_film_whose_ok_was_taken_back_stops_the_build_until_it_is_stopped(self):
        old = self.add()
        now = self.add(n=2, body=b"two", history=[old])
        self.reviews[0]["verdict"] = "DANGER"
        self.save_reviews()
        release = {"deadlift.v2.mp4": b"two", "deadlift.v2.still.webp": b"still",
                   "deadlift.v1.mp4": b"film", "deadlift.v1.still.webp": b"still"}
        with self.assertRaisesRegex(C.Refused, "deadlift.v1.mp4: its review says DANGER.*`stop-old deadlift`"):
            self.build(release, [now, old])
        C.stop_old(self.root, "deadlift", history=lambda _r: [now, old])
        self.build(release, [now, old])
        self.assertNotIn("deadlift.v1.mp4", os.listdir(self.path(C.PUBLIC_DIR)))

    def test_stop_old_keeps_to_the_history(self):
        self.add()
        with self.assertRaisesRegex(C.Refused, "rev must go up"):
            C.stop_old(self.root, "deadlift", history=lambda _r: [a_list(7, deadlift=row(1))])
        self.assertNotIn("from", C.read_list(self.root)["clips"]["deadlift"])

    def test_a_refused_add_leaves_the_files_that_wait_for_upload(self):
        self.add()
        self.add(n=2, body=b"two")
        for n in (1, 2):
            with self.assertRaisesRegex(C.Refused, "needs a higher one"):
                self.add(n=n, body=b"film" if n == 1 else b"two")
        self.assertEqual(len(os.listdir(self.path(C.READY_DIR))), 4)

    def test_a_clip_that_comes_back_never_brings_its_older_films(self):
        self.save_list(a_list(2))
        new = self.add(n=2, body=b"two", history=[a_list(2), a_list(1, deadlift=row(1))])
        self.assertEqual(new["clips"]["deadlift"]["from"], 2)


class Fill(Folder):
    def fill(self, films, ok=True):
        folder = self.path("films")
        shutil.rmtree(folder, True)
        os.makedirs(folder)
        for name, body in films.items():
            self.put("films/" + name, body)
            m = C.FILM_FILE.fullmatch(name)
            if ok and m:
                self.say_ok(m.group(1), int(m.group(2)), body)

        def still(_film, path):
            with open(path, "wb") as f:
                f.write(b"still")
        return C.fill(self.root, folder, probe=lambda _p: GOOD, still_maker=still, history=lambda _r: [],
                      corner=lambda _p: 255)

    def test_all_films_come_in_with_one_rev(self):
        new = self.fill({"deadlift.v2.mp4": b"two", "lateral_raise.v7.mp4": b"seven"})
        self.assertEqual(new, a_list(1, deadlift=row(2, b"two"), lateral_raise=row(7, b"seven")))
        self.assertEqual(C.read_list(self.root), new)
        self.assertEqual(len(os.listdir(self.path(C.READY_DIR))), 4)

    def test_one_bad_film_and_nothing_is_written(self):
        self.say_ok("deadlift", 2, b"two")
        with self.assertRaisesRegex(C.Refused, "lateral_raise.v7.mp4: nobody has reviewed it"):
            self.fill({"deadlift.v2.mp4": b"two", "lateral_raise.v7.mp4": b"seven"}, ok=False)
        self.assertFalse(os.path.exists(self.path(C.LIST_PATH)))
        self.assertEqual(os.listdir(self.path(C.READY_DIR)), [])

    def test_names_that_do_not_fit(self):
        for films, reason in (({"deadlift.mp4": b"film"}, "its name is not"), ({"note.txt": b"a"}, "no film in"),
                              ({"deadlift.v1.mp4": b"film", "deadlift.v2.mp4": b"two"}, "more than one film")):
            with self.subTest(reason), self.assertRaisesRegex(C.Refused, reason):
                self.fill(films)


class FirstRev(Folder):
    def test_the_list_starts_at_1000(self):
        with mock.patch.object(C, "FIRST_REV", 1000):
            self.assertEqual(self.add()["rev"], 1000)
            self.assertEqual(self.add("lateral_raise", 7)["rev"], 1001)
            self.assertIn("rev is 38", C.list_problems(a_list(38, deadlift=row(1)), {"deadlift"})[0])

    def test_the_real_start(self):
        with open(C.__file__, encoding="utf-8") as f:
            self.assertRegex(f.read(), r"(?m)^FIRST_REV = 1000\b")


class ListRules(unittest.TestCase):
    KEYS = {"deadlift", "lateral_raise"}

    def test_a_good_list(self):
        self.assertEqual(C.list_problems(a_list(1, deadlift=row(1)), self.KEYS), [])

    def test_bad_lists(self):
        def bad(**change):
            return a_list(1, deadlift={**row(1), **change})
        for data in (bad(n=0), bad(n=True), bad(n="1"), bad(mp4=0), bad(still=1.5), bad(sha="abc"), bad(stillSha=None),
                     bad(mp4=1_572_865), bad(**{"from": 0}), bad(**{"from": 2}), bad(**{"from": "1"}), bad(extra=1), a_list(1, squat=row(1)), a_list(0), a_list(1, deadlift=3),
                     {**a_list(1), "v": 2}, {"v": 1, "rev": 1}, []):
            with self.subTest(data=data):
                self.assertTrue(C.list_problems(data, self.KEYS))

    def test_rev_must_go_up(self):
        old = a_list(5, deadlift=row(1))
        for rev in (5, 4):
            self.assertIn("rev must go up", C.history_problems(a_list(rev, deadlift=row(2)), [old])[0])
        self.assertEqual(C.history_problems(a_list(6, deadlift=row(2)), [old]), [])
        self.assertEqual(C.history_problems(copy.deepcopy(old), [old]), [])

    def test_a_number_never_goes_down_and_never_changes_its_content(self):
        old = a_list(1, deadlift=row(3))
        self.assertIn("lower than the earlier number 3", C.history_problems(a_list(2, deadlift=row(2)), [old])[0])
        self.assertIn("needs a new number", C.history_problems(a_list(2, deadlift=row(3, b"new")), [old])[0])


class Build(Folder):
    NOW = {"deadlift.v2.mp4": b"new", "deadlift.v2.still.webp": b"still"}
    OLD = {"deadlift.v1.mp4": b"film", "deadlift.v1.still.webp": b"still"}

    def setUp(self):
        super().setUp()
        self.save_list(a_list(3, deadlift=row(2, b"new")))
        self.say_ok("deadlift", 2, b"new")
        self.say_ok("deadlift", 1, b"film")
        self.history = [a_list(2, deadlift=row(1), lateral_raise=row(7)), a_list(1, lateral_raise=row(7))]

    def test_the_older_number_of_a_listed_key_is_in_the_build_and_a_taken_away_clip_is_not(self):
        self.build({**self.NOW, **self.OLD}, self.history)
        self.assertEqual(sorted(os.listdir(self.path(C.PUBLIC_DIR))),
                         sorted(["_headers", "list-1.json", *self.NOW, *self.OLD]))
        with open(self.path(C.PUBLIC_DIR, "list-1.json"), "rb") as f:
            self.assertEqual(json.loads(f.read()), C.read_list(self.root))
        with open(self.path(C.PUBLIC_DIR, "_headers"), encoding="utf-8") as f:
            self.assertEqual(f.read(), HEADERS)

    def test_every_older_number_stays_not_only_the_newest_one(self):
        self.save_list(a_list(3, deadlift=row(3, b"three")))
        self.say_ok("deadlift", 3, b"three")
        self.say_ok("deadlift", 2, b"two")
        release = {C.film_name("deadlift", n): b for n, b in ((1, b"film"), (2, b"two"), (3, b"three"))}
        release.update({C.still_name("deadlift", n): b"still" for n in (1, 2, 3)})
        self.build(release, [a_list(2, deadlift=row(2, b"two")), a_list(1, deadlift=row(1))])
        self.assertEqual(sorted(os.listdir(self.path(C.PUBLIC_DIR))), sorted(["_headers", "list-1.json", *release]))

    def test_the_rules_against_the_earlier_lists_hold_in_the_build_too(self):
        self.history = [a_list(3, deadlift=row(1))]
        self.refused({**self.NOW, **self.OLD}, "rev must go up")
        self.history = [a_list(2, deadlift=row(5))]
        self.refused({**self.NOW, **self.OLD}, "lower than the earlier number 5")

    def refused(self, release, reason):
        with self.assertRaisesRegex(C.Refused, reason):
            self.build(release, self.history)
        self.assertFalse(os.path.exists(self.path(C.PUBLIC_DIR)), "a half folder is left")

    def test_a_missing_file_is_refused(self):
        self.refused({**self.NOW, "deadlift.v1.mp4": b"film"}, "deadlift.v1.still.webp: missing")

    def test_a_wrong_sha_is_refused(self):
        self.refused({**self.NOW, **self.OLD, "deadlift.v2.mp4": b"neW"}, "deadlift.v2.mp4: other content")

    def test_a_wrong_size_is_refused(self):
        self.refused({**self.NOW, **self.OLD, "deadlift.v1.mp4": b"fil"}, "3 bytes, the list says 4")

    def test_a_file_of_an_earlier_build_is_not_kept(self):
        self.put(C.PUBLIC_DIR + "/lateral_raise.v7.mp4", b"film")
        self.build({**self.NOW, **self.OLD}, self.history)
        self.assertNotIn("lateral_raise.v7.mp4", os.listdir(self.path(C.PUBLIC_DIR)))


class WithGit(Folder):
    def git(self, *args, day=None):
        env = {**os.environ, **({"GIT_COMMITTER_DATE": day + "T12:00:00Z"} if day else {})}
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", *args],
                       cwd=self.root, check=True, capture_output=True, env=env)

    def commit_list(self, data):
        self.save_list(data)
        self.git("add", C.LIST_PATH)
        self.git("commit", "-q", "-m", "list")


class History(WithGit):
    def test_a_copy_that_is_cut_before_the_first_list_has_the_whole_history_of_the_list(self):
        self.git("init", "-q")
        for day in ("2026-12-01", "2026-12-02"):
            self.git("commit", "-q", "--allow-empty", "-m", "old", day=day)
        lists = [a_list(1, deadlift=row(1)), a_list(2, deadlift=row(2))]
        for one in lists:
            self.commit_list(one)
        cut = self.path("cut")
        self.git("clone", "-q", "--depth", "3", "file://" + self.root.replace("\\", "/"), cut)
        self.assertEqual(C.earlier_lists(cut), lists[::-1])

    def test_every_earlier_list_comes_from_git_and_a_shallow_copy_is_refused(self):
        self.git("init", "-q")
        lists = [a_list(1, deadlift=row(1)), a_list(2, deadlift=row(2)), a_list(3)]
        for one in lists:
            self.commit_list(one)
        self.assertEqual(C.earlier_lists(self.root), lists[::-1])
        shallow = self.path("shallow")
        self.git("clone", "-q", "--depth", "1", "file://" + self.root.replace("\\", "/"), shallow)
        with self.assertRaisesRegex(C.Refused, "git fetch --unshallow"):
            C.earlier_lists(shallow)
        self.assertEqual(C.earlier_lists(shallow, whole=False), lists[-1:])  # `add` on the laptop


class Merged(WithGit):
    def test_a_list_that_was_changed_only_in_a_merge_is_found_one_time(self):
        self.git("init", "-q", "-b", "main")
        self.commit_list(a_list(1, deadlift=row(1)))
        self.git("checkout", "-q", "-b", "side")
        self.commit_list(a_list(2, deadlift=row(2)))
        self.git("checkout", "-q", "main")
        self.commit_list(a_list(3, deadlift=row(3)))
        self.git("merge", "-q", "--no-commit", "-s", "ours", "side")
        self.commit_list(a_list(4, deadlift=row(4)))
        self.commit_list(a_list(5, deadlift=row(5)))
        self.assertEqual(sorted(one["rev"] for one in C.earlier_lists(self.root)), [1, 2, 3, 4, 5])


class Drafts(WithGit):
    def test_a_draft_in_git_with_files_that_never_went_up_does_not_stop_the_build(self):
        self.git("init", "-q")
        self.commit_list(a_list(38, deadlift=row(1, b"draft"), lateral_raise=row(3, b"draft")))
        now = a_list(1000, deadlift=row(1), lateral_raise=row(2))
        self.commit_list(now)
        self.say_ok("deadlift", 1, b"film")
        self.say_ok("lateral_raise", 2, b"film")

        def fetch(names, _folder):
            for name in names:
                self.put(f"{C.PUBLIC_DIR}/{name}", b"still" if name.endswith("webp") else b"film")
        with mock.patch.object(C, "FIRST_REV", 1000):
            self.assertEqual(C.earlier_lists(self.root), [now])
            self.assertEqual(len(C.build(self.root, fetch=fetch)), 4)


class Upload(Folder):
    def setUp(self):
        super().setUp()
        self.add()
        self.calls = []

    def upload(self, assets, history=()):
        return C.upload(self.root, gh=self.gh(assets), history=lambda _r: list(history))

    def gh(self, assets, error=None):
        def run(*args):
            self.calls.append(args)
            if error:
                return types.SimpleNamespace(returncode=1, stdout="", stderr=error)
            if args[1] == "view" and assets is None:
                return types.SimpleNamespace(returncode=1, stdout="", stderr="release not found")
            return types.SimpleNamespace(returncode=0, stdout=json.dumps({"assets": assets or []}), stderr="")
        return run

    def asset(self, name, body):
        return {"name": name, "size": len(body), "digest": "sha256:" + hashlib.sha256(body).hexdigest()}

    def test_the_first_upload_makes_the_new_release_and_never_overwrites(self):
        self.assertEqual(self.upload(None), ["deadlift.v1.mp4", "deadlift.v1.still.webp"])
        self.assertEqual([c[1] for c in self.calls], ["view", "create", "upload"])
        for c in self.calls:
            self.assertEqual(c[2], "exercise-films")
            self.assertNotIn("--clobber", c)
        self.assertIn("--latest=false", self.calls[1])

    def test_more_than_950_files_stop_before_anything_goes_up(self):
        there = [self.asset(f"x{i}.v1.mp4", b"film") for i in range(949)]
        with self.assertRaisesRegex(C.Refused, "would hold 951 files, more than 950"):
            self.upload(there)
        self.assertEqual([c[1] for c in self.calls], ["view"])
        self.assertEqual(len(self.upload(there[:948])), 2)

    def many(self, count):
        keys = [f"move_{i}" for i in range(count)]
        C._write(self.root, C.LIBRARY_PATH, "".join(f'  {{"key": "{k}", "name": "x"}},\n' for k in keys))
        self.save_list(a_list(9, **{k: row(1) for k in keys}))
        self.reviews = [reviewed(k, 1) for k in keys]
        self.save_reviews()
        for k in keys:
            self.put(f"{C.READY_DIR}/{k}.v1.mp4", b"film")
            self.put(f"{C.READY_DIR}/{k}.v1.still.webp", b"still")
        return [name for k in keys for name in (f"{k}.v1.mp4", f"{k}.v1.still.webp")]

    def test_more_than_one_load_goes_up_and_comes_back_whole(self):
        names = self.many(30)
        self.assertEqual(sorted(self.upload(None)), sorted(names))
        sent = [os.path.basename(f) for c in self.calls if c[1] == "upload" for f in c[3:]]
        self.assertEqual(sorted(sent), sorted(names))
        asked = []
        C.fetch_from_release(names, "x", gh=lambda *a: asked.append(a) or types.SimpleNamespace(returncode=0))
        self.assertEqual(sorted(n for a in asked for n in a if n.startswith("move_")), sorted(names))

    def test_an_upload_that_stopped_is_red(self):
        def gh(*args):
            ok = args[1] != "upload"
            return types.SimpleNamespace(returncode=0 if ok else 1, stdout='{"assets": []}', stderr="HTTP 502")
        with self.assertRaisesRegex(C.Refused, "the upload stopped .*502"):
            C.upload(self.root, gh=gh, history=lambda _r: [])

    def test_only_what_is_not_there_goes_up(self):
        there = [self.asset("deadlift.v1.mp4", b"film")]
        self.assertEqual(self.upload(there), ["deadlift.v1.still.webp"])

    def test_the_same_name_with_other_content_is_refused(self):
        with self.assertRaisesRegex(C.Refused, "another file with this name"):
            self.upload([self.asset("deadlift.v1.mp4", b"filM")])
        self.assertEqual([c[1] for c in self.calls], ["view"])

    def test_an_error_of_github_is_not_a_missing_release(self):
        for error in ("HTTP 502: Bad Gateway", "HTTP 401: Bad credentials", "could not resolve to a Repository: not found"):
            with self.subTest(error), self.assertRaisesRegex(C.Refused, "cannot be read"):
                C.upload(self.root, gh=self.gh([], error), history=lambda _r: [])
        self.assertEqual({c[1] for c in self.calls}, {"view"})

    def test_a_ready_file_that_is_not_the_one_of_the_list_never_goes_up(self):
        self.put(C.READY_DIR + "/deadlift.v1.mp4", b"filM")
        with self.assertRaisesRegex(C.Refused, "deadlift.v1.mp4: other content"):
            self.upload([])
        self.assertEqual([c[1] for c in self.calls], ["view"])

    def test_an_older_number_that_never_went_up_goes_up_too(self):
        self.add(n=2, body=b"two")
        self.assertEqual(self.upload([], [a_list(1, deadlift=row(1))]),
                         ["deadlift.v1.mp4", "deadlift.v1.still.webp", "deadlift.v2.mp4", "deadlift.v2.still.webp"])

    def test_an_older_number_that_is_nowhere_stops_the_upload(self):
        self.save_list(a_list(2, deadlift=row(1), lateral_raise=row(8)))
        self.add("lateral_raise", 9, b"nine")
        self.say_ok("lateral_raise", 8, b"film")
        with self.assertRaisesRegex(C.Refused, "lateral_raise.v8.mp4: not on the release and not in deploy/clips/ready"):
            self.upload([], [a_list(2, deadlift=row(1), lateral_raise=row(8))])
        self.assertEqual([c[1] for c in self.calls], ["view"])

    def test_the_rules_against_the_earlier_lists_hold_before_a_name_is_used_up(self):
        with self.assertRaisesRegex(C.Refused, "needs a new number"):
            self.upload([], [a_list(1, deadlift=row(1, b"other"))])
        self.assertEqual([c for c in self.calls if c[1] != "view"], [])

    def test_an_empty_file_of_a_broken_upload_is_named_and_never_deleted(self):
        for change in ({"state": "starter"}, {"size": 0, "state": "uploaded"}):
            broken = {**self.asset("deadlift.v1.mp4", b"film"), **change}
            with self.subTest(change), self.assertRaisesRegex(
                    C.Refused, "deadlift.v1.mp4: .*empty.*broken upload.*deleted by hand"):
                self.upload([broken])
        self.assertEqual({c[1] for c in self.calls}, {"view"})


class Verify(WithGit):
    FILES = {"deadlift.v1.mp4": b"film", "deadlift.v2.mp4": b"new",
             "deadlift.v1.still.webp": b"still", "deadlift.v2.still.webp": b"still"}

    def setUp(self):
        super().setUp()
        self.git("init", "-q")
        self.say_ok("deadlift", 2, b"new")
        self.say_ok("deadlift", 1, b"film")
        self.commit_list(a_list(1, deadlift=row(1)))
        self.commit_list(a_list(2, deadlift=row(2, b"new")))
        for name, body in self.FILES.items():
            self.put(f"{C.PUBLIC_DIR}/{name}", body)
        self.put(C.PUBLIC_DIR + "/_headers", HEADERS.encode())
        self.put(C.PUBLIC_DIR + "/list-1.json", C.list_text(a_list(2, deadlift=row(2, b"new"))).encode())

    def test_the_folder_of_build_is_good(self):
        self.assertEqual(len(C.verify(self.root)), 4)
        shutil.rmtree(self.path(C.PUBLIC_DIR))
        C.build(self.root, fetch=lambda names, folder: [self.put(f"{C.PUBLIC_DIR}/{n}", self.FILES[n]) for n in names])
        self.assertEqual(len(C.verify(self.root)), 4)

    def refused(self, reason):
        with self.assertRaisesRegex(C.Refused, reason):
            C.verify(self.root)

    def test_a_missing_file(self):
        for name in ("deadlift.v1.mp4", "deadlift.v2.still.webp", "_headers", "list-1.json"):
            with self.subTest(name):
                kept = self.path(C.PUBLIC_DIR, name)
                os.rename(kept, self.path("aside"))
                self.refused(name + ": missing")
                os.rename(self.path("aside"), kept)

    def test_no_folder_at_all(self):
        shutil.rmtree(self.path(C.PUBLIC_DIR))
        self.refused("list-1.json: missing")

    def test_other_content(self):
        self.put(C.PUBLIC_DIR + "/deadlift.v1.mp4", b"filM")
        self.refused("deadlift.v1.mp4: other content")

    def test_other_headers(self):
        self.put(C.PUBLIC_DIR + "/_headers", b"/*\n")
        self.refused("_headers: not the file that `build` writes")

    def test_a_file_too_many_also_in_a_folder(self):
        for name in ("squat.v1.mp4", "more/deadlift.v1.mp4"):
            with self.subTest(name):
                extra = self.put(f"{C.PUBLIC_DIR}/{name}", b"film")
                self.refused(name + ": too much")
                os.remove(extra)

    def test_the_folder_of_an_older_list(self):
        self.commit_list(a_list(3))
        self.refused("list-1.json: not the list of this commit")

    def test_a_film_without_its_ok_does_not_go_live(self):
        self.reviews[0]["verdict"] = "FIX"
        self.save_reviews()
        self.refused("says FIX")

    def test_an_older_copy_of_main_does_not_go_live(self):
        far = tempfile.mkdtemp(prefix="clips-far-")
        self.addCleanup(shutil.rmtree, far, True)
        self.git("clone", "-q", "--bare", ".", far)
        self.git("remote", "add", "origin", far)
        self.git("push", "-q", "origin", "HEAD:refs/heads/main")
        self.assertEqual(len(C.verify(self.root)), 4)
        self.commit_list(a_list(3, deadlift={**row(2, b"new"), "from": 2}))
        self.git("push", "-q", "origin", "HEAD:refs/heads/main")
        self.git("checkout", "-q", "HEAD~1")
        self.refused("main has another list")
        self.git("remote", "set-url", "origin", far + "-gone")
        self.refused("the newest main cannot be read")

    def test_a_changed_list_that_is_not_committed_does_not_count(self):
        self.save_list(a_list(3))
        self.assertEqual(len(C.verify(self.root)), 4)


class Workflow(unittest.TestCase):
    def test_the_folder_is_built_from_main_only(self):
        with open(os.path.join(ROOT, ".github", "workflows", "clips-site.yml"), encoding="utf-8") as f:
            text = f.read()
        self.assertIn("  build:\n    if: github.ref == 'refs/heads/main'\n", text)


class AppCopy(Folder):
    def test_check_finds_a_missing_and_a_different_app_list(self):
        self.save_list(a_list(1, deadlift=row(1)))
        self.assertIn("is missing", C.check(self.root)[0])
        C.write_app(self.root)
        self.assertEqual(C.check(self.root), [])
        self.save_list(a_list(2, deadlift=row(2)))
        self.assertIn("differ", C.check(self.root)[0])

    def test_a_refusal_is_a_red_exit(self):
        self.save_list(a_list(1, squat=row(1)))
        with contextlib.redirect_stdout(io.StringIO()) as said:
            self.assertEqual(C.main(["clips_site.py", "check"], self.root), 1)
            self.assertEqual(C.main(["clips_site.py"], self.root), 2)
        self.assertIn("squat: not in the exercise library", said.getvalue())


class Committed(unittest.TestCase):
    def test_the_list_in_the_repo_is_good(self):
        data = C.read_list(ROOT)
        with mock.patch.object(C, "FIRST_REV", 1000):
            self.assertEqual(C.list_problems(data, C.read_library(ROOT)), [])
        self.assertEqual(C.unreviewed(data, [], C.load_reviewed(ROOT)), [])
        self.assertTrue(data["clips"])
        self.assertEqual(C._read(ROOT, C.LIST_PATH), C.list_text(data), "the site serves this form: write it with add")
        # v6 was the old look, on phones of today: the new one starts at 7 (design decision 4)
        self.assertGreaterEqual(data["clips"].get("lateral_raise", {"n": 7})["n"], 7)

    def test_the_app_has_the_same_list(self):
        if not os.path.isfile(os.path.join(ROOT, C.APP_LIST_PATH)):
            self.skipTest("the app gets its list with part 2 of R-1295")
        self.assertEqual(C.check(ROOT), [])

    def test_the_site_has_no_program_and_the_films_stay_out_of_git(self):
        with open(os.path.join(ROOT, "deploy", "clips", "wrangler.jsonc"), encoding="utf-8") as f:
            cfg = json.loads("\n".join(ln for ln in f if not ln.strip().startswith("//")))
        self.assertNotIn("main", cfg)
        self.assertEqual(cfg["build"], {"command": "python ../../scripts/clips_site.py verify && "
                                                   "python ../../scripts/ci/deploy_gate.py clips"})
        self.assertEqual(cfg["assets"], {"directory": "./public"})
        self.assertEqual(cfg["routes"], [{"pattern": "clips.mettleup.fit", "custom_domain": True}])
        self.assertIs(cfg["workers_dev"], False)
        self.assertIs(cfg["preview_urls"], False)
        with open(os.path.join(ROOT, ".gitignore"), encoding="utf-8") as f:
            ignored = f.read().split()
        self.assertIn(C.PUBLIC_DIR + "/", ignored)
        self.assertIn(C.READY_DIR + "/", ignored)


if __name__ == "__main__":
    unittest.main()
