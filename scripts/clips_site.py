#!/usr/bin/env python3
"""R-1348 (F598): the exercise clips site, clips.mettleup.fit. Files only, no program.

The list of clips is deploy/clips/list-1.json (in git). The films and still pictures are NOT in git: they are on the
GitHub release "exercise-films". Plan: openspec/changes/clips-from-our-own-site.

  add <file.mp4> <key> <n>   laptop: checks the film, makes its still picture, writes the row, rev + 1. Copies wait in
                             deploy/clips/ready/ (not in git) for `upload`.
  add <file> <key> <n> --stop-old   the same, and no older number of this clip may play any more (the old film was wrong).
  stop-old <key>             the same rule for the number that is on the list now.
  fill <folder>              `add` for each <key>.v<N>.mp4 of the folder, with one new rev. One bad film: nothing is written.
  upload                     laptop: puts each file that `build` will ask for and the release does not have yet on the
                             release. A file that is there is never replaced: a name never changes its content.
  build                      GitHub Actions (clips-site.yml): makes deploy/clips/public/ from the release: each clip of
                             the list and each older number of a key that is still listed. Refuses a missing or
                             different file.
  verify                     before each deploy (wrangler.jsonc runs it): deploy/clips/public/ is exactly what `build`
                             makes from the list of this commit, nothing missing and nothing more.
  app                        writes the app's own copy, apps/mobile/src/tracker/clips/clipList.generated.ts.
  check                      the list is good, and the app's copy is the same list.

Only a film with an OK in deploy/clips/reviewed.json (key, number, sha256) goes on the list: a reader who did not draw it
looked at the movement. Rows are only added there.

The older numbers come from the git history of the list, so nobody keeps a second list by hand. `upload`,
`build` and `verify` need the whole history of the list; `add` looks at what is there, and they check the rules again.

Self-test: python3 -m unittest discover -s scripts/ci -p 'test_clips_site.py'
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST_PATH = "deploy/clips/list-1.json"
REVIEWED_PATH = "deploy/clips/reviewed.json"
READY_DIR = "deploy/clips/ready"
PUBLIC_DIR = "deploy/clips/public"
APP_LIST_PATH = "apps/mobile/src/tracker/clips/clipList.generated.ts"
LIBRARY_PATH = "apps/mobile/src/tracker/catalog/catalogData.ts"
REPO = "aucksy/ForgeAI"
RELEASE = "exercise-films"  # never "exercise-clips": old app versions still load their two clips from that one

LIST_BORN = "--since=2026-12-24T00:00:00Z"  # no list is older; without it git walks every commit (minutes on a slow disk)
LIST_VERSION = 1
FIRST_REV = 1000        # lists under it are drafts of December 2026: no phone ever saw them, their films never went up
FILM_WIDTH = 960
FILM_MAX_BYTES = 1_572_864  # 1.5 MB; the biggest film is the Turkish get-up, 1.32 MB for 19 seconds
RELEASE_MAX_FILES = 950  # GitHub takes at most 1,000 in one release
CORNER_PX = 24          # the four corner pieces that are read, in every frame
CORNER_WHITE = 240      # the film stands on a white card in the app; a pressed film's white is 248 to 255
# And, when an older film was wrong, "from": the lowest number that may still play.
ROW_FIELDS = {"n", "mp4", "still", "sha", "stillSha"}
FILM_FILE = re.compile(r"([a-z0-9_]+)\.v([1-9][0-9]*)\.mp4")
SHORT_SHA = re.compile(r"[0-9a-f]{16}")

HEADERS = """/*
  X-Content-Type-Options: nosniff
/*.mp4
  Cache-Control: public, max-age=31536000, immutable
/*.still.webp
  Cache-Control: public, max-age=31536000, immutable
/list-1.json
  Cache-Control: public, max-age=3600
"""


class Refused(Exception):
    """A plain reason why the step stops. Nothing was written."""


# ---------- pure rules ----------

def film_name(key: str, n: int) -> str:
    return f"{key}.v{n}.mp4"


def still_name(key: str, n: int) -> str:
    return f"{key}.v{n}.still.webp"


def short_sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:16]


def library_keys(source: str) -> set[str]:
    """The exercise keys of catalogData.ts (one entry per line)."""
    return set(re.findall(r'^\s*\{"key": "([a-z0-9_]+)"', source, re.M))


def _whole(x, least: int = 1) -> bool:
    return isinstance(x, int) and not isinstance(x, bool) and x >= least


def film_problems(probe: dict, size: int) -> list[str]:
    """probe: the JSON of `ffprobe -show_streams`. Design decision 14."""
    streams = probe.get("streams") or []
    films = [s for s in streams if s.get("codec_type") == "video"]
    out = []
    if len(films) != 1:
        out.append(f"it has {len(films)} video tracks, not 1")
    for s in films[:1]:
        if s.get("codec_name") != "h264":
            out.append(f"it is {s.get('codec_name')}, not H.264")
        if s.get("pix_fmt") != "yuv420p":
            out.append(f"its colours are {s.get('pix_fmt')}, not yuv420p")
        if s.get("width") != FILM_WIDTH:
            out.append(f"it is {s.get('width')} px wide, not {FILM_WIDTH}")
        if s.get("height") != FILM_WIDTH:
            out.append(f"it is {s.get('height')} px high, not {FILM_WIDTH}")
    if any(s.get("codec_type") == "audio" for s in streams):
        out.append("it has a sound track")
    if size > FILM_MAX_BYTES:
        out.append(f"it is {size} bytes, more than 1.5 MB ({FILM_MAX_BYTES})")
    if size < 1:
        out.append("it is empty")
    return out


def list_problems(data, keys: set[str]) -> list[str]:
    if not isinstance(data, dict) or not isinstance(data.get("clips"), dict):
        return ["the list has no clips"]
    out = []
    if data.get("v") != LIST_VERSION or isinstance(data.get("v"), bool):
        out.append(f"v is {data.get('v')!r}, not {LIST_VERSION}")
    if not _whole(data.get("rev"), FIRST_REV):
        out.append(f"rev is {data.get('rev')!r}, not a whole number of {FIRST_REV} or more")
    for key, row in data["clips"].items():
        if key not in keys:
            out.append(f"{key}: not in the exercise library")
        if not isinstance(row, dict) or set(row) - {"from"} != ROW_FIELDS:
            out.append(f"{key}: its row must hold exactly {', '.join(sorted(ROW_FIELDS))}")
            continue
        for field in ("n", "mp4", "still"):
            if not _whole(row[field]):
                out.append(f"{key}: {field} is {row[field]!r}, not a whole number of 1 or more")
        if "from" in row and not (_whole(row["from"]) and _whole(row["n"]) and row["from"] <= row["n"]):
            out.append(f"{key}: from is {row['from']!r}, not a whole number from 1 to its number")
        if _whole(row["mp4"]) and row["mp4"] > FILM_MAX_BYTES:
            out.append(f"{key}: the film is over 1.5 MB")
        for field in ("sha", "stillSha"):
            if not isinstance(row[field], str) or not SHORT_SHA.fullmatch(row[field]):
                out.append(f"{key}: {field} is not 16 letters of a sha256")
    return out


def history_problems(data: dict, earlier: list[dict]) -> list[str]:
    """The list against EVERY earlier one, so a key that was taken away cannot come back with an old number."""
    out = []
    for old in earlier:
        if old == data:
            continue
        if data["rev"] <= old["rev"]:
            out.append(f"rev is {data['rev']}, but an earlier, different list has rev {old['rev']}: rev must go up")
        for key, row in data["clips"].items():
            was = old["clips"].get(key)
            if not was:
                continue
            if row.get("from", 1) < was.get("from", 1):
                out.append(f"{key}: from was {was['from']} and is {row.get('from', 1)}: a wrong film would play again")
            if _files_of(was) == _files_of(row):
                continue
            if row["n"] < was["n"]:
                out.append(f"{key}: number {row['n']} is lower than the earlier number {was['n']}")
            elif row["n"] == was["n"]:
                out.append(f"{key}: number {row['n']} had other files before; a changed clip needs a new number")
    for key, row in data["clips"].items():  # a clip that was taken away was wrong: none of its old films comes back
        had = [old for old in earlier if old != data and key in old["clips"]]
        if not had:
            continue
        newest = max(old["rev"] for old in had)
        top = max(old["clips"][key]["n"] for old in had)
        if any(old != data and old["rev"] > newest for old in earlier) and row.get("from", 1) <= top:
            out.append(f"{key}: it was taken away after number {top}; it comes back only with a higher number and `from` "
                       f"above {top} (`add` a new film)")
    return sorted(set(out))


def _files_of(row: dict) -> dict:
    return {k: v for k, v in row.items() if k != "from"}


def read_reviewed(rows) -> dict[tuple[str, int], dict]:
    """(key, number) -> its row."""
    out: dict[tuple[str, int], dict] = {}
    for row in rows:
        if (row["key"], row["n"]) in out:
            raise Refused(f"{REVIEWED_PATH}: {row['key']} number {row['n']} has two rows")
        out[row["key"], row["n"]] = row
    return out


def review_problems(reviewed: dict, key: str, n: int, sha: str) -> list[str]:
    """sha: the whole sha256 of the film, or its first 16 letters as the list has it."""
    row = reviewed.get((key, n))
    if not row:
        return [f"{film_name(key, n)}: nobody has reviewed it (no row in {REVIEWED_PATH})"]
    if row["verdict"] != "OK":
        return [f"{film_name(key, n)}: its review says {row['verdict']}, not OK"]
    if len(sha) < 16 or not row["sha256"].startswith(sha):
        return [f"{film_name(key, n)}: it changed after its review (another sha256)"]
    return []


def unreviewed(data: dict, earlier: list[dict], reviewed: dict) -> list[str]:
    """Each film that goes on the site needs its OK: the numbers of the list, and the older ones that still may play."""
    out = [p for key, row in data["clips"].items() for p in review_problems(reviewed, key, row["n"], row["sha"])]
    for old in earlier:
        for key, row in old["clips"].items():
            now = data["clips"].get(key)
            if now and now.get("from", 1) <= row["n"] < now["n"]:
                out += [f"{p}. It is an older film: `stop-old {key}` takes it off the site"
                        for p in review_problems(reviewed, key, row["n"], row["sha"])]
    return sorted(set(out))


def wanted_files(data: dict, earlier: list[dict]) -> dict[str, tuple[int, str]]:
    """name -> (bytes, short sha): each clip of the list, and each older number of a key that is still listed,
    down to its `from`."""
    out: dict[str, tuple[int, str]] = {}
    for one in [data, *earlier]:
        for key, row in one["clips"].items():
            if key not in data["clips"] or row["n"] < data["clips"][key].get("from", 1):
                continue
            out.setdefault(film_name(key, row["n"]), (row["mp4"], row["sha"]))
            out.setdefault(still_name(key, row["n"]), (row["still"], row["stillSha"]))
    return out


def list_text(data: dict) -> str:
    """One clip on one line, keys in order: a change shows as one line in git."""
    rows = ",\n".join(f"    {json.dumps(k)}: {json.dumps(v)}" for k, v in sorted(data["clips"].items()))
    clips = "{\n" + rows + "\n  }" if rows else "{}"
    return f'{{\n  "v": {json.dumps(data["v"])},\n  "rev": {json.dumps(data["rev"])},\n  "clips": {clips}\n}}\n'


def app_text(data: dict) -> str:
    return ("/**\n"
            " * GENERATED by `python scripts/clips_site.py app` from deploy/clips/list-1.json. Do not edit by hand.\n"
            " * The app's own copy of the clip list: the start, and the reserve when the site cannot be read.\n"
            " */\n"
            f"export const OWN_CLIP_LIST = {list_text(data).rstrip()} as const;\n")


# ---------- files, git and tools ----------

def _read(root: str, path: str) -> str:
    with open(os.path.join(root, path), encoding="utf-8") as f:
        return f.read()


def _write(root: str, path: str, text: str) -> None:
    full = os.path.join(root, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def read_list(root: str) -> dict:
    try:
        return json.loads(_read(root, LIST_PATH))
    except ValueError as e:
        raise Refused(f"{LIST_PATH} is not valid JSON: {e}") from e


def load_reviewed(root: str) -> dict[tuple[str, int], dict]:
    return read_reviewed(json.loads(_read(root, REVIEWED_PATH)))


def read_library(root: str) -> set[str]:
    keys = library_keys(_read(root, LIBRARY_PATH))
    if not keys:
        raise Refused(f"no exercise found in {LIBRARY_PATH}: did its format change?")
    return keys


def earlier_lists(root: str, whole: bool = True) -> list[dict]:
    """Every list that git has for this commit, newest first, without the drafts under FIRST_REV. whole: refuse a copy whose history is cut
    after the first list was made (a copy that is cut before that day has every list)."""
    def git(*args: str) -> str:
        r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8")
        if r.returncode:
            raise Refused(f"git {args[0]} failed: {r.stderr.strip()}")
        return r.stdout

    if whole and git("rev-parse", "--is-shallow-repository").strip() != "false":
        with open(os.path.join(root, git("rev-parse", "--git-path", "shallow").strip()), encoding="utf-8") as f:
            cuts = set(f.read().split())
        if cuts & set(git("log", LIST_BORN, "--format=%H").split()):
            raise Refused("this copy of the code has not the whole history of the list, so older clips cannot be found. "
                          "Get it with `git fetch --deepen=500 origin main` (again, until this step goes on) or, all of "
                          "it, `git fetch --unshallow origin`; in GitHub Actions: fetch-depth: 0")
    out = []
    # -m: also a list that was changed only in a merge; git then names that commit one time for each parent.
    shas = git("log", "--full-history", "-m", LIST_BORN, "--diff-filter=AM", "--format=%H", "--", LIST_PATH).split()
    for sha in dict.fromkeys(shas):
        out.append(json.loads(git("show", f"{sha}:{LIST_PATH}")))
    return [one for one in out if one["rev"] >= FIRST_REV]


def probe_film(path: str) -> dict:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-of", "json", path],
                       capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        raise Refused(f"the film cannot be read: {r.stderr.strip()}")
    return json.loads(r.stdout)


def darkest_corner(path: str) -> int:
    """The darkest point (0 to 255) in the four corners, over every frame of the film."""
    c, e = CORNER_PX, FILM_WIDTH - CORNER_PX
    crops = "".join(f"[{i}]crop={c}:{c}:{x}:{y}[p{i}];" for i, (x, y) in enumerate(((0, 0), (e, 0), (0, e), (e, e))))
    r = subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", path, "-filter_complex",
                        "[0:v]format=rgb24,split=4[0][1][2][3];" + crops + "[p0][p1][p2][p3]hstack=4",
                        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True)
    if r.returncode or r.stderr.strip() or not r.stdout:  # ffmpeg answers 0 for a film that was cut off
        raise Refused(f"the film cannot be read to its end: {r.stderr.decode('utf-8', 'replace').strip()}")
    return min(r.stdout)


def make_still(film: str, still: str) -> None:
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", film, "-frames:v", "1", "-c:v", "libwebp",
                        "-quality", "80", still], capture_output=True, text=True, encoding="utf-8")
    if r.returncode or not os.path.isfile(still) or not os.path.getsize(still):
        raise Refused(f"no still picture could be made: {r.stderr.strip()}")


def _refuse_if(problems: list[str], what: str) -> None:
    if problems:
        raise Refused(what + "\n  " + "\n  ".join(problems))


# ---------- the steps ----------

def _take(root: str, film: str, key: str, n: int, keys: set[str], before: dict | None, came_back: bool, reviewed: dict,
          probe, still_maker, corner) -> dict:
    """Checks one film and puts its two files in READY_DIR. Gives its row."""
    if key not in keys:
        raise Refused(f"{key}: not in the exercise library")
    if not _whole(n):
        raise Refused(f"the number is {n!r}, not a whole number of 1 or more")
    with open(film, "rb") as f:
        body = f.read()
    refused = f"{os.path.basename(film)} is refused:"
    _refuse_if(film_problems(probe(film), len(body)), refused)
    dark = corner(film)
    _refuse_if([f"its corners are not white (darkest point {dark} of 255); the app's card is white"]
               if dark < CORNER_WHITE else [], refused)
    if before and n <= before["n"]:
        raise Refused(f"{key}: the list has number {before['n']}; a new clip needs a higher one")
    _refuse_if(review_problems(reviewed, key, n, hashlib.sha256(body).hexdigest()), refused)
    ready = os.path.join(root, READY_DIR)
    os.makedirs(ready, exist_ok=True)
    still = os.path.join(ready, still_name(key, n))
    still_maker(film, still)
    with open(still, "rb") as f:
        picture = f.read()
    shutil.copyfile(film, os.path.join(ready, film_name(key, n)))
    row = {"n": n, "mp4": len(body), "still": len(picture), "sha": short_sha(body), "stillSha": short_sha(picture)}
    if came_back:  # it was taken away before: its older films must not play again
        row["from"] = n
    elif before and "from" in before:
        row["from"] = before["from"]
    return row


def _drop_ready(root: str, films: list[tuple[str, int]]) -> None:
    for key, n in films:
        for name in (film_name(key, n), still_name(key, n)):
            path = os.path.join(root, READY_DIR, name)
            if os.path.isfile(path):
                os.remove(path)


def _add_all(root: str, films: list[tuple[str, str, int]], stop_old: bool, probe, still_maker, history, corner) -> dict:
    """films: (file, key, number). One new rev for all of them; one refusal = nothing is written."""
    keys, reviewed = read_library(root), load_reviewed(root)
    data = read_list(root) if os.path.isfile(os.path.join(root, LIST_PATH)) else {"v": 1, "rev": 0, "clips": {}}
    earlier = history(root)
    gone = {key for one in earlier for key in one["clips"]} - set(data["clips"])

    def one(job: tuple[str, str, int]):
        film, key, n = job
        try:
            row = _take(root, film, key, n, keys, data["clips"].get(key), key in gone, reviewed, probe, still_maker, corner)
            return key, ({**row, "from": n} if stop_old else row), None
        except Refused as e:
            return key, None, str(e)

    with ThreadPoolExecutor(4) as pool:
        taken = list(pool.map(one, films))
    new = {"v": data["v"], "rev": max(data["rev"] + 1, FIRST_REV),
           "clips": {**data["clips"], **{key: row for key, row, _ in taken if row}}}
    problems = [why for _, _, why in taken if why] or list_problems(new, keys) or history_problems(new, earlier)
    if problems:
        # Only what this run wrote: files of an earlier `add` may still wait for `upload`.
        _drop_ready(root, [(key, row["n"]) for key, row, _ in taken if row])
        raise Refused("nothing is written:\n  " + "\n  ".join(problems))
    _write(root, LIST_PATH, list_text(new))
    return new


def _laptop_history(root: str) -> list[dict]:
    return earlier_lists(root, whole=False)


def add(root: str, film: str, key: str, n: int, stop_old: bool = False, probe=probe_film, still_maker=make_still,
        history=_laptop_history, corner=darkest_corner) -> dict:
    return _add_all(root, [(film, key, n)], stop_old, probe, still_maker, history, corner)


def fill(root: str, folder: str, probe=probe_film, still_maker=make_still, history=_laptop_history,
         corner=darkest_corner) -> dict:
    films, problems = [], []
    for name in sorted(os.listdir(folder)):
        m = FILM_FILE.fullmatch(name)
        if m:
            films.append((os.path.join(folder, name), m.group(1), int(m.group(2))))
        elif name.endswith(".mp4"):
            problems.append(f"{name}: its name is not <key>.v<number>.mp4")
    keys = [key for _, key, _ in films]
    problems += [f"{key}: the folder has more than one film of it" for key in sorted({k for k in keys if keys.count(k) > 1})]
    if not films:
        problems.append(f"no film in {folder}")
    _refuse_if(problems, "nothing is written:")
    return _add_all(root, films, False, probe, still_maker, history, corner)


def stop_old(root: str, key: str, history=_laptop_history) -> dict:
    """The number on the list stays; no older number of this clip may play any more."""
    data = read_list(root)
    if key not in data["clips"]:
        raise Refused(f"{key}: not on the list")
    row = data["clips"][key]
    new = {**data, "rev": data["rev"] + 1, "clips": {**data["clips"], key: {**row, "from": row["n"]}}}
    _refuse_if(list_problems(new, read_library(root)) or history_problems(new, history(root)), "the new list is refused:")
    _write(root, LIST_PATH, list_text(new))
    return new


def _gh(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["gh", *args, "-R", REPO], capture_output=True, text=True, encoding="utf-8")


def upload(root: str, gh=_gh, history=earlier_lists) -> list[str]:
    """The names it uploaded."""
    data = read_list(root)
    _refuse_if(list_problems(data, read_library(root)), "the list is refused:")
    earlier = history(root)
    _refuse_if(history_problems(data, earlier) or unreviewed(data, earlier, load_reviewed(root)), "the list is refused:")
    seen = gh("release", "view", RELEASE, "--json", "assets")
    if seen.returncode and "release not found" not in seen.stderr:
        raise Refused(f"the release {RELEASE} cannot be read: {seen.stderr.strip()}")
    there = {} if seen.returncode else {a["name"]: a for a in json.loads(seen.stdout)["assets"]}
    todo, problems = [], []
    for name, (size, sha) in sorted(wanted_files(data, earlier).items()):
        if name in there:
            digest = there[name].get("digest") or ""
            if there[name].get("state") == "starter" or not there[name]["size"]:
                problems.append(f"{name}: the file on the release is empty, from a broken upload; it may be deleted by "
                                "hand, then run `upload` again")
            elif there[name]["size"] != size or (digest and not digest.startswith("sha256:" + sha)):
                problems.append(f"{name}: the release has another file with this name; give the clip a new number")
            continue
        path = os.path.join(root, READY_DIR, name)
        if os.path.isfile(path):
            problems += file_problems(path, name, size, sha)
        else:
            problems.append(f"{name}: not on the release and not in {READY_DIR}")
        todo.append(path)
    if len(there) + len(todo) > RELEASE_MAX_FILES:
        problems.append(f"the release would hold {len(there) + len(todo)} files, more than {RELEASE_MAX_FILES}: GitHub takes "
                        "at most 1,000, so the next films need a second release")
    _refuse_if(problems, "nothing is uploaded:")
    if not todo:
        return []
    if seen.returncode:
        made = gh("release", "create", RELEASE, "--latest=false", "--title", "Exercise films",
                  "--notes", "Films and still pictures of clips.mettleup.fit. Written by scripts/clips_site.py. "
                             "Never replace or delete a file: phones with an older list still ask for it.")
        if made.returncode:
            raise Refused(f"the release {RELEASE} cannot be made: {made.stderr.strip()}")
    for i in range(0, len(todo), 20):  # no --clobber: a file that is there is never replaced
        sent = gh("release", "upload", RELEASE, *todo[i:i + 20])
        if sent.returncode:
            raise Refused(f"the upload stopped (run it again, it goes on): {sent.stderr.strip()}")
    return [os.path.basename(p) for p in todo]


def fetch_from_release(names: list[str], folder: str, gh=_gh) -> None:
    """A file that did not come is found by the check after it; the reason of gh is printed here."""
    for i in range(0, len(names), 50):
        patterns = [x for name in names[i:i + 50] for x in ("--pattern", name)]
        got = gh("release", "download", RELEASE, "--dir", folder, *patterns)
        if got.returncode:
            print(f"gh release download: {got.stderr.strip()}")


def file_problems(path: str, name: str, size: int, sha: str) -> list[str]:
    if not os.path.isfile(path):
        return [f"{name}: missing"]
    with open(path, "rb") as f:
        body = f.read()
    if len(body) != size:
        return [f"{name}: {len(body)} bytes, the list says {size}"]
    if short_sha(body) != sha:
        return [f"{name}: other content than the list says (sha {short_sha(body)}, not {sha})"]
    return []


def build(root: str, fetch=fetch_from_release, history=earlier_lists) -> dict[str, tuple[int, str]]:
    data = read_list(root)
    _refuse_if(list_problems(data, read_library(root)), "the list is refused:")
    earlier = history(root)
    _refuse_if(history_problems(data, earlier) or unreviewed(data, earlier, load_reviewed(root)), "the list is refused:")
    files = wanted_files(data, earlier)
    public = os.path.join(root, PUBLIC_DIR)
    shutil.rmtree(public, ignore_errors=True)
    os.makedirs(public)
    fetch(sorted(files), public)
    problems = [p for name, (size, sha) in sorted(files.items())
                for p in file_problems(os.path.join(public, name), name, size, sha)]
    if problems:
        shutil.rmtree(public, ignore_errors=True)  # a half folder must never be deployed
    _refuse_if(problems, "the site is not built:")
    _write(root, PUBLIC_DIR + "/list-1.json", list_text(data))
    _write(root, PUBLIC_DIR + "/_headers", HEADERS)
    return files


def newest_problems(root: str) -> list[str]:
    """An older copy of main with its own older folder must not go live: it would bring back a film that was stopped."""
    def git(*args: str) -> subprocess.CompletedProcess:
        return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8")

    if "origin" not in git("remote").stdout.split():
        return []  # only a copy of a test has no origin; the deploy gate refuses it
    got = git("fetch", "-q", "origin", "main")
    if got.returncode:
        return [f"the newest main cannot be read: {got.stderr.strip()}"]
    if git("show", f"FETCH_HEAD:{LIST_PATH}").stdout != git("show", f"HEAD:{LIST_PATH}").stdout:
        return ["main has another list than this commit: take the newest main and its own build"]
    return []


def verify(root: str, history=earlier_lists) -> dict[str, tuple[int, str]]:
    """Reads the list of the commit, not the file on the disk: the commit is what the deploy gate judges."""
    r = subprocess.run(["git", "show", f"HEAD:{LIST_PATH}"], cwd=root, capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        raise Refused(f"this commit has no {LIST_PATH}: {r.stderr.strip()}")
    data = json.loads(r.stdout)
    earlier = history(root)
    _refuse_if(list_problems(data, read_library(root)) or history_problems(data, earlier)
               or unreviewed(data, earlier, load_reviewed(root)) or newest_problems(root), "the list is refused:")
    files = wanted_files(data, earlier)
    public = os.path.join(root, PUBLIC_DIR)
    problems = []
    for name, text, what in (("list-1.json", list_text(data), "the list of this commit"),
                             ("_headers", HEADERS, "the file that `build` writes")):
        if not os.path.isfile(os.path.join(public, name)):
            problems.append(f"{name}: missing")
            continue
        with open(os.path.join(public, name), "rb") as f:
            if f.read() != text.encode():
                problems.append(f"{name}: not {what}")
    for name, (size, sha) in sorted(files.items()):
        problems += file_problems(os.path.join(public, name), name, size, sha)
    for folder, _, names in os.walk(public):
        for name in names:
            path = os.path.relpath(os.path.join(folder, name), public).replace(os.sep, "/")
            if path not in files and path not in ("list-1.json", "_headers"):
                problems.append(f"{path}: too much")
    _refuse_if(problems, f"{PUBLIC_DIR} is not the site of this commit (README.md: Publish):")
    return files


def write_app(root: str) -> None:
    data = read_list(root)
    _refuse_if(list_problems(data, read_library(root)), "the list is refused:")
    _write(root, APP_LIST_PATH, app_text(data))


def check(root: str) -> list[str]:
    data = read_list(root)
    problems = list_problems(data, read_library(root))
    if problems:
        return problems
    if not os.path.isfile(os.path.join(root, APP_LIST_PATH)):
        return [f"{APP_LIST_PATH} is missing: run `python scripts/clips_site.py app`"]
    if _read(root, APP_LIST_PATH) != app_text(data):
        return ["the app's list and the site's list differ: run `python scripts/clips_site.py app`"]
    return []


def main(argv: list[str], root: str = ROOT) -> int:
    step, rest = (argv[1] if len(argv) > 1 else ""), argv[2:]
    try:
        if step == "add" and len(rest) == 3 and rest[2].isdigit():
            new = add(root, rest[0], rest[1], int(rest[2]))
            print(f"added {film_name(rest[1], int(rest[2]))}: {len(new['clips'])} clips, rev {new['rev']}")
        elif step == "add" and len(rest) == 4 and rest[2].isdigit() and rest[3] == "--stop-old":
            new = add(root, rest[0], rest[1], int(rest[2]), stop_old=True)
            print(f"added {film_name(rest[1], int(rest[2]))}, and its older films stop: rev {new['rev']}")
        elif step == "stop-old" and len(rest) == 1:
            new = stop_old(root, rest[0])
            print(f"the older films of {rest[0]} stop: rev {new['rev']}")
        elif step == "fill" and len(rest) == 1:
            new = fill(root, rest[0])
            print(f"filled: {len(new['clips'])} clips, rev {new['rev']}")
        elif step == "upload" and not rest:
            names = upload(root)
            print(f"uploaded {len(names)} files to {RELEASE}")
        elif step == "build" and not rest:
            files = build(root)
            print(f"built {PUBLIC_DIR}: {len(files)} files, {sum(s for s, _ in files.values()) / 1e6:.1f} MB")
        elif step == "verify" and not rest:
            print(f"{PUBLIC_DIR} is the site of this commit: {len(verify(root))} files")
        elif step == "app" and not rest:
            write_app(root)
            print(f"wrote {APP_LIST_PATH}")
        elif step == "check" and not rest:
            _refuse_if(check(root), "check:")
            print("the two lists agree")
        else:
            print("usage: clips_site.py add <file.mp4> <key> <n> [--stop-old] | stop-old <key> | fill <folder> | upload | build | verify | app | check")
            return 2
    except Refused as e:
        print(f"FAIL: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
