#!/usr/bin/env python3
"""R-1296 (F598): the exercise clips site (scripts/clips_site.py). Seconds, no network, no ffmpeg needed.

Run: python3 -m unittest discover -s scripts/ci -p 'test_clips_site.py'
"""
import contextlib
import copy
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import clips_site as C  # noqa: E402

LIBRARY = ('export const CATALOG = [\n'
           '  {"key": "deadlift", "name": "Deadlift"},\n'
           '  {"key": "lateral_raise", "name": "Lateral Raise"},\n'
           '];\n')
# What ffprobe says of a real ready film (deadlift.v1.mp4), the fields that count.
GOOD = {"streams": [{"codec_type": "video", "codec_name": "h264", "pix_fmt": "yuv420p", "width": 960, "height": 960}]}


def film(**change):
    probe = copy.deepcopy(GOOD)
    probe["streams"][0].update(change)
    return probe


def row(n, body=b"film", picture=b"still"):
    return {"n": n, "mp4": len(body), "still": len(picture), "sha": C.short_sha(body), "stillSha": C.short_sha(picture)}


def a_list(rev, **clips):
    return {"v": 1, "rev": rev, "clips": clips}


class Folder(unittest.TestCase):
    """A small copy of the repo's folders in a temporary place."""

    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="clips-site-")
        self.addCleanup(shutil.rmtree, self.root, True)
        C._write(self.root, C.LIBRARY_PATH, LIBRARY)

    def path(self, *parts):
        return os.path.join(self.root, *parts)

    def put(self, path, body):
        os.makedirs(os.path.dirname(self.path(path)), exist_ok=True)
        with open(self.path(path), "wb") as f:
            f.write(body)
        return self.path(path)

    def save_list(self, data):
        C._write(self.root, C.LIST_PATH, C.list_text(data))

    def add(self, key="deadlift", n=1, body=b"film", probe=GOOD, history=(), corner=255):
        def still(_film, path):
            with open(path, "wb") as f:
                f.write(b"still")
        return C.add(self.root, self.put("in/film.mp4", body), key, n, probe=lambda _p: probe, still_maker=still,
                     history=lambda _r: list(history), corner=lambda _p: corner)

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
            "not 960": dict(probe=film(width=720)),
            "sound track": dict(probe=sound),
            "more than 1 MB": dict(body=b"x" * (1024 * 1024 + 1)),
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

    def test_exactly_1_mb_is_allowed(self):
        self.assertEqual(self.add(body=b"x" * (1024 * 1024))["clips"]["deadlift"]["mp4"], 1024 * 1024)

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


class ListRules(unittest.TestCase):
    KEYS = {"deadlift", "lateral_raise"}

    def test_a_good_list(self):
        self.assertEqual(C.list_problems(a_list(1, deadlift=row(1)), self.KEYS), [])

    def test_bad_lists(self):
        def bad(**change):
            return a_list(1, deadlift={**row(1), **change})
        for data in (bad(n=0), bad(n=True), bad(n="1"), bad(mp4=0), bad(still=1.5), bad(sha="abc"), bad(stillSha=None),
                     bad(mp4=1024 * 1024 + 1), bad(extra=1), a_list(1, squat=row(1)), a_list(0), a_list(1, deadlift=3),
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
        self.history = [a_list(2, deadlift=row(1), lateral_raise=row(7)), a_list(1, lateral_raise=row(7))]

    def test_the_older_number_of_a_listed_key_is_in_the_build_and_a_taken_away_clip_is_not(self):
        self.build({**self.NOW, **self.OLD}, self.history)
        self.assertEqual(sorted(os.listdir(self.path(C.PUBLIC_DIR))),
                         sorted(["_headers", "list-1.json", *self.NOW, *self.OLD]))
        with open(self.path(C.PUBLIC_DIR, "list-1.json"), "rb") as f:
            self.assertEqual(json.loads(f.read()), C.read_list(self.root))
        with open(self.path(C.PUBLIC_DIR, "_headers"), encoding="utf-8") as f:
            self.assertEqual(f.read(), C.HEADERS)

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


class History(Folder):
    def git(self, *args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", *args],
                       cwd=self.root, check=True, capture_output=True)

    def test_every_earlier_list_comes_from_git_and_a_shallow_copy_is_refused(self):
        self.git("init", "-q")
        lists = [a_list(1, deadlift=row(1)), a_list(2, deadlift=row(2)), a_list(3)]
        for one in lists:
            self.save_list(one)
            self.git("add", C.LIST_PATH)
            self.git("commit", "-q", "-m", "list")
        self.assertEqual(C.earlier_lists(self.root), lists[::-1])
        shallow = self.path("shallow")
        self.git("clone", "-q", "--depth", "1", "file://" + self.root.replace("\\", "/"), shallow)
        with self.assertRaisesRegex(C.Refused, "no full history"):
            C.earlier_lists(shallow)
        self.assertEqual(C.earlier_lists(shallow, whole=False), lists[-1:])  # `add` on the laptop


class Upload(Folder):
    def setUp(self):
        super().setUp()
        self.add()
        self.calls = []

    def gh(self, assets):
        def run(*args):
            self.calls.append(args)
            if args[1] == "view" and assets is None:
                return types.SimpleNamespace(returncode=1, stdout="", stderr="release not found")
            return types.SimpleNamespace(returncode=0, stdout=json.dumps({"assets": assets or []}), stderr="")
        return run

    def asset(self, name, body):
        import hashlib
        return {"name": name, "size": len(body), "digest": "sha256:" + hashlib.sha256(body).hexdigest()}

    def test_the_first_upload_makes_the_new_release_and_never_overwrites(self):
        self.assertEqual(C.upload(self.root, gh=self.gh(None)), ["deadlift.v1.mp4", "deadlift.v1.still.webp"])
        self.assertEqual([c[1] for c in self.calls], ["view", "create", "upload"])
        for c in self.calls:
            self.assertEqual(c[2], "exercise-films")
            self.assertNotIn("--clobber", c)
        self.assertIn("--latest=false", self.calls[1])

    def test_only_what_is_not_there_goes_up(self):
        there = [self.asset("deadlift.v1.mp4", b"film")]
        self.assertEqual(C.upload(self.root, gh=self.gh(there)), ["deadlift.v1.still.webp"])

    def test_the_same_name_with_other_content_is_refused(self):
        with self.assertRaisesRegex(C.Refused, "another file with this name"):
            C.upload(self.root, gh=self.gh([self.asset("deadlift.v1.mp4", b"filM")]))
        self.assertEqual([c[1] for c in self.calls], ["view"])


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
        self.assertEqual(C.list_problems(data, C.read_library(ROOT)), [])
        self.assertTrue(data["clips"])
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
