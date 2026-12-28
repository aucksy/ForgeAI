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

    def add(self, key="deadlift", n=1, body=b"film", probe=GOOD, history=(), corner=255, woman=False):
        def still(_film, path):
            with open(path, "wb") as f:
                f.write(b"still")
        return C.add(self.root, self.put("in/film.mp4", body), key, n, probe=lambda _p: probe, still_maker=still,
                     history=lambda _r: list(history), corner=lambda _p: corner, woman=woman)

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


class Woman(Folder):
    """The film of the woman is a row of its own, `<key>__w` (design decision 15)."""

    def test_her_film_gets_its_own_row_with_its_own_number(self):
        self.add(n=7)
        self.assertEqual(self.add(woman=True, body=b"her"), a_list(2, deadlift=row(7), deadlift__w=row(1, b"her")))
        self.assertIn("deadlift__w.v1.mp4", os.listdir(self.path(C.READY_DIR)))

    def test_no_film_of_the_woman_without_one_of_the_man(self):
        with self.assertRaisesRegex(C.Refused, "deadlift__w: the man's film is missing"):
            self.add(woman=True)
        self.assertEqual(C.list_problems(a_list(1, deadlift__w=row(1)), {"deadlift"}),
                         ["deadlift__w: the man's film is missing"])

    def test_a_key_typed_with_the_ending_is_not_an_exercise(self):
        self.add()
        with self.assertRaisesRegex(C.Refused, "not in the exercise library"):
            self.add("deadlift__w")

    def test_an_unknown_exercise_of_the_woman_is_refused(self):
        self.assertEqual(C.list_problems(a_list(1, nothing__w=row(1)), {"deadlift"}),
                         ["nothing__w: not in the exercise library"])

    def test_the_ending_is_the_one_of_the_app_and_no_exercise_has_it(self):
        with open(os.path.join(ROOT, "apps/mobile/src/tracker/clips/clipList.ts"), encoding="utf-8") as f:
            self.assertIn(f"export const WOMAN = '{C.WOMAN}';", f.read())
        self.assertEqual([k for k in C.read_library(ROOT) if k.endswith(C.WOMAN)], [])

    def test_the_command(self):
        with contextlib.redirect_stdout(io.StringIO()) as said:
            self.assertEqual(C.main(["x", "add", "no.mp4", "nothing", "1", "--woman"], self.root), 1)
            self.assertEqual(C.main(["x", "add", "no.mp4", "deadlift", "1", "--man"], self.root), 2)
        self.assertIn("nothing: not in the exercise library", said.getvalue())


class AddSet(Folder):
    """Many films in one step, from the hand-over list of the film chat (R-1348)."""

    def films(self, **keys):
        """keys: exercise -> (man's film, woman's film), as bytes."""
        out = {}
        for key, bodies in keys.items():
            out[key] = {}
            for who, body in zip(("man", "woman"), bodies):
                still = b"still of " + body
                self.put(f"films/{key}.{who}.mp4", body)
                self.put(f"films/{key}.{who}.webp", still)
                out[key][who] = {"film": f"{key}.{who}.mp4", "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest(),
                                 "still": f"{key}.{who}.webp", "still_bytes": len(still),
                                 "still_sha256": hashlib.sha256(still).hexdigest()}
        return {"films": out}

    def add_set(self, given, history=(), probe=GOOD, corner=255):
        self.put("films-final.json", json.dumps(given).encode())
        return C.add_set(self.root, self.path("films-final.json"), self.path("films"), probe=lambda _p: probe,
                         history=lambda _r: list(history), corner=lambda _p: corner)

    def test_the_man_and_the_woman_of_each_exercise_come_in_with_one_new_rev(self):
        data, added = self.add_set(self.films(deadlift=(b"he", b"she"), lateral_raise=(b"him", b"her")))
        self.assertEqual(added, ["deadlift.v1", "deadlift__w.v1", "lateral_raise.v1", "lateral_raise__w.v1"])
        self.assertEqual(data["rev"], 1)
        self.assertEqual(data["clips"]["deadlift__w"], row(1, b"she", b"still of she"))
        self.assertEqual(C.read_list(self.root), data)
        with open(self.path(C.READY_DIR, "deadlift__w.v1.still.webp"), "rb") as f:
            self.assertEqual(f.read(), b"still of she")

    def test_a_film_that_changed_gets_a_higher_number_and_the_others_stay(self):
        self.save_list(a_list(5, deadlift=row(7)))
        first, _ = self.add_set(self.films(deadlift=(b"he", b"she")))
        self.assertEqual((first["clips"]["deadlift"]["n"], first["clips"]["deadlift__w"]["n"]), (8, 1))
        second, added = self.add_set(self.films(deadlift=(b"he", b"she again")), history=[first])
        self.assertEqual(added, ["deadlift__w.v2"])
        self.assertEqual((second["rev"], second["clips"]["deadlift"]["n"]), (7, 8))

    def test_nothing_new_writes_nothing(self):
        given = self.films(deadlift=(b"he", b"she"))
        first, _ = self.add_set(given)
        self.assertEqual(self.add_set(given, history=[first]), (first, []))

    def test_a_key_that_was_taken_away_comes_back_with_a_higher_number(self):
        data, _ = self.add_set(self.films(deadlift=(b"he", b"she")), history=[a_list(3, deadlift=row(4))])
        self.assertEqual((data["rev"], data["clips"]["deadlift"]["n"]), (4, 5))

    def test_one_bad_film_stops_all_and_each_reason_is_named(self):
        given = self.films(deadlift=(b"he", b"she"), lateral_raise=(b"him", b"her"))
        given["films"]["deadlift"]["woman"]["sha256"] = "0" * 64
        os.remove(self.path("films", "lateral_raise.man.mp4"))
        given["films"]["nothing"] = given["films"]["deadlift"]
        with self.assertRaises(C.Refused) as e:
            self.add_set(given)
        for reason in ("deadlift.woman.mp4: other content than the list says", "lateral_raise.man.mp4: missing",
                       "nothing: not in the exercise library"):
            self.assertIn(reason, str(e.exception))
        self.assertFalse(os.path.exists(self.path(C.LIST_PATH)))
        self.assertFalse(os.path.exists(self.path(C.READY_DIR)))

    def test_the_rules_for_a_film_hold_here_too(self):
        with self.assertRaisesRegex(C.Refused, "deadlift.man.mp4: it is 720 px wide"):
            self.add_set(self.films(deadlift=(b"he", b"she")), probe=film(width=720))
        with self.assertRaisesRegex(C.Refused, "deadlift.man.mp4: its corners are not white"):
            self.add_set(self.films(deadlift=(b"he", b"she")), corner=100)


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
            self.assertEqual(f.read(), HEADERS)

    def test_every_older_number_stays_not_only_the_newest_one(self):
        self.save_list(a_list(3, deadlift=row(3, b"three")))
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
        import hashlib
        return {"name": name, "size": len(body), "digest": "sha256:" + hashlib.sha256(body).hexdigest()}

    def test_the_first_upload_makes_the_new_release_and_never_overwrites(self):
        self.assertEqual(self.upload(None), ["deadlift.v1.mp4", "deadlift.v1.still.webp"])
        self.assertEqual([c[1] for c in self.calls], ["view", "create", "upload"])
        for c in self.calls:
            self.assertEqual(c[2], "exercise-films")
            self.assertNotIn("--clobber", c)
        self.assertIn("--latest=false", self.calls[1])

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
        self.assertEqual(C.list_problems(data, C.read_library(ROOT)), [])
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
