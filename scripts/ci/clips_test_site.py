#!/usr/bin/env python3
"""R-1295: a small made-up clips site on the machine of a phone test, so the test needs no live site and no real film.

  allow             the test build may use plain http to the emulator's and the simulator's own machine, nothing else
                    (qa-device.yml, before the build). A build that allows http already (own_server.py) stays as it is.
  serve <folder>    makes the site in <folder> and answers on port 8791 until it is stopped. Each call is one line in
                    <folder>/../clips-site.log ("GET /lateral_raise.v901.mp4?t=... 200").
  calls <log> <re>  prints how many calls match.

The site is made from the app's list (deploy/clips/list-1.json) and one made-up film (apps/mobile/qa/clips-site):
  - each exercise of the list has the number 901 and the made-up film;
  - NEW is not in the app's own list: it shows only when the phone has read the list of the site;
  - GONE is in the app's own list and not here: the drawings show;
  - BROKEN has a film that no phone can play: the still picture stays;
  - TWO has a second film, of the woman ("Body figure" Female): the same film with a blue square, not a red one.

Self-test: python3 -m unittest discover -s scripts/ci -p 'test_clips_test_site.py'
"""
from __future__ import annotations

import functools
import http.server
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LIST = "deploy/clips/list-1.json"
FILMS = "apps/mobile/qa/clips-site"
RES = "apps/mobile/android/app/src/main/res/xml"
MANIFEST = "apps/mobile/android/app/src/main/AndroidManifest.xml"
PORT = 8791
NUMBER = 901
REV = 1_000_000
NEW, GONE, BROKEN, TWO = "stomach_vacuum", "dumbbell_front_raise", "hammer_curl", "lateral_raise"

NET = """<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">10.0.2.2</domain>
  </domain-config>
</network-security-config>
"""


def allowed(manifest: str) -> str:
    """PURE. The manifest of the test build. It throws when the file does not look as it did."""
    if "usesCleartextTraffic" in manifest:
        return manifest
    if manifest.count("<application ") != 1 or "networkSecurityConfig" in manifest:
        raise ValueError("AndroidManifest.xml changed: look at how the test build allows http")
    return manifest.replace("<application ", '<application android:networkSecurityConfig="@xml/qa_net" ', 1)


def site(app_list: dict, film: bytes, still: bytes, her_film: bytes, her_still: bytes) -> dict[str, bytes]:
    """PURE. Each file of the made-up site."""
    for key, there in ((NEW, False), (GONE, True), (BROKEN, True), (TWO, True)):
        if (key in app_list["clips"]) != there:
            raise ValueError(f"{key} is {'not ' if there else ''}in {LIST} now: take another exercise for this test")
    out: dict[str, bytes] = {}
    clips = {}
    # Only TWO has a woman, also when the app's own list has more of them by then.
    men = {k for k in app_list["clips"] if not k.endswith("__w")}
    for key in sorted((men - {GONE}) | {NEW, TWO + "__w"}):
        her = key == TWO + "__w"
        data = b"this is no film" * 40 if key == BROKEN else her_film if her else film
        picture = her_still if her else still
        out[f"{key}.v{NUMBER}.mp4"] = data
        out[f"{key}.v{NUMBER}.still.webp"] = picture
        clips[key] = {"n": NUMBER, "mp4": len(data), "still": len(picture)}
    out["list-1.json"] = json.dumps({"v": 1, "rev": REV, "clips": clips}).encode()
    return out


class Answer(http.server.SimpleHTTPRequestHandler):
    log_path = ""

    def log_request(self, code="-", size="-"):
        code = getattr(code, "value", code)
        with open(self.log_path, "a", encoding="utf-8") as f:
            f.write(f"{self.command} {self.path} {code}\n")

    def log_message(self, format, *args):  # noqa: A002 (the name in the base class)
        pass


def calls(text: str, pattern: str) -> int:
    """PURE."""
    return sum(1 for line in text.splitlines() if re.search(pattern, line))


def _bytes(path: str) -> bytes:
    with open(path, "rb") as f:
        return f.read()


def main(argv: list[str]) -> int:
    what = argv[0] if argv else ""
    if what == "allow":
        path = os.path.join(ROOT, MANIFEST)
        old = _bytes(path).decode("utf-8")
        new = allowed(old)
        if new != old:
            os.makedirs(os.path.join(ROOT, RES), exist_ok=True)
            with open(os.path.join(ROOT, RES, "qa_net.xml"), "w", encoding="utf-8", newline="\n") as f:
                f.write(NET)
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(new)
        print("http to the test machine: allowed")
        return 0
    if what == "calls" and len(argv) == 3:
        print(calls(_bytes(argv[1]).decode("utf-8") if os.path.exists(argv[1]) else "", argv[2]))
        return 0
    if what == "serve" and len(argv) == 2:
        folder = os.path.abspath(argv[1])
        os.makedirs(folder, exist_ok=True)
        films = os.path.join(ROOT, FILMS)
        with open(os.path.join(ROOT, LIST), encoding="utf-8") as f:
            files = site(json.load(f), *(_bytes(os.path.join(films, name)) for name in
                                          ("film.mp4", "still.webp", "film-woman.mp4", "still-woman.webp")))
        for name, data in files.items():
            with open(os.path.join(folder, name), "wb") as f:
                f.write(data)
        Answer.log_path = os.path.join(os.path.dirname(folder), "clips-site.log")
        http.server.ThreadingHTTPServer(("", PORT), functools.partial(Answer, directory=folder)).serve_forever()
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
