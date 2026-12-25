#!/usr/bin/env python3
"""R-1287 (plan smooth-loading, design 7.4): films six moments on the cloud iPhone (trial ios-uload), then counts them.

  uload_ios.py serve --dir D --udid U [--port 8943]    films while ios-uload.yaml taps (js/uload-film.js asks for each film)
  uload_ios.py cold --dir D --udid U --case i1         three starts of the app, filmed without Maestro (i1, i4)
  uload_ios.py button --dir D --case i1 --tree T.json  the button that is followed, cut from the last picture of each film
  uload_ios.py count --dir D                           after all filming: steady.py for each film, then one table

simctl cannot tap, so for i2, i3, i5 and i6 Maestro taps between /start and /stop. A film that cannot be made never stops
the flow; `count` names each case with fewer than 3 counted films in D/missing.txt and then ends with 1.
"""
import argparse
import glob
import http.server
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import uload_film as U  # noqa: E402

FILMS = 3
SECONDS = 8                       # how long a film goes on after the act (a cold start: 12)
DENSITY, TOP, BOTTOM = 480, 59, 34  # a big iPhone draws 3 pixels for one point; the bars in points
CASES = {                         # cold = a start of the app, without Maestro; button = the one that is followed
    "i1": dict(cold=True, button="id:up-next-card-action"),
    "i2": dict(button="text:^Check in$"),
    "i3": dict(),
    "i4": dict(cold=True, button="id:up-next-card-action"),
    "i5": dict(),
    "i6": dict(),
}


class Phone:
    """The simulator, by simctl. A test puts another one in its place."""

    def __init__(self, udid):
        self.udid, self.minute = udid, 0

    def simctl(self, *a, timeout=60):
        try:
            r = subprocess.run(["xcrun", "simctl", *a], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout)
        except subprocess.TimeoutExpired:
            raise U.NotFilmed("simctl %s did not answer in %d s" % (" ".join(a[:1] + a[2:4]), timeout))
        return r.returncode, r.stdout.decode("utf-8", "replace")

    def record(self, path):
        """Starts a film and comes back when simctl says that it records."""
        log = path + ".log"
        with open(log, "wb") as f:
            rec = subprocess.Popen(["xcrun", "simctl", "io", self.udid, "recordVideo", "--codec=h264", "--force", path],
                                   stdout=f, stderr=subprocess.STDOUT)
        for _ in range(60):
            if "recording started" in read(log).lower():
                return rec
            if rec.poll() is not None:
                break
            time.sleep(0.5)
        self.end(rec)
        raise U.NotFilmed("simctl did not say 'Recording started' in 30 s")

    def end(self, rec):
        if rec.poll() is None:
            rec.send_signal(signal.SIGINT)
            try:
                rec.wait(timeout=30)
            except subprocess.TimeoutExpired:
                rec.kill()
                rec.wait()

    def new_clock(self):
        """simctl writes the first picture of a film only when the screen changes: another time in the status bar is such
        a change, and the status bar is cut off when the film is counted."""
        self.minute = (self.minute + 1) % 50
        self.simctl("status_bar", self.udid, "override", "--time", "9:%02d" % (self.minute + 10))

    def picture(self, path):
        code, said = self.simctl("io", self.udid, "screenshot", path)
        if code or not os.path.isfile(path):
            raise U.NotFilmed("no picture of the still page: " + said.strip()[-150:])

    def close_app(self):
        self.simctl("terminate", self.udid, U.PKG)

    def open_app(self):
        code, said = self.simctl("launch", self.udid, U.PKG)
        if code:
            raise U.NotFilmed("the app did not start: " + said.strip()[-150:])


def read(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def base(d, case, n):
    return os.path.join(d, "%s-%d" % (case, n))


def forget(d, case, n):
    """A film made again (the flow ran a second time) takes the place of the first one."""
    for path in glob.glob(glob.escape(base(d, case, n)) + "[.-]*"):
        os.remove(path)


class Film:
    """One film at a time: start, (somebody taps), stop."""

    def __init__(self, d, phone, sleep=time.sleep):
        self.d, self.phone, self.sleep, self.rec, self.now = d, phone, sleep, None, None

    def start(self, case, n):
        if self.rec:  # a flow that ended in the middle of a film
            self.phone.end(self.rec)
            self.rec = None
        self.now = None
        forget(self.d, case, n)
        self.rec = self.phone.record(base(self.d, case, n) + ".mp4")
        self.now = (case, n)
        self.phone.new_clock()
        self.sleep(1.5)

    def stop(self, seconds=SECONDS):
        if not self.now:
            raise U.NotFilmed("no film was started")
        (case, n), rec = self.now, self.rec
        self.now = self.rec = None
        self.sleep(seconds)
        self.phone.end(rec)
        b = base(self.d, case, n)
        if not os.path.isfile(b + ".mp4") or os.path.getsize(b + ".mp4") < 2000:
            raise U.NotFilmed("the film is empty")
        self.phone.picture(b + "-end.png")
        with open(b + ".json", "w", encoding="utf-8") as f:  # last: only a whole film has it
            json.dump(dict(name=case, film=os.path.basename(b) + ".mp4", cold=bool(CASES[case].get("cold"))), f)


def why(e):
    return str(e) if isinstance(e, U.NotFilmed) else "%s: %s" % (type(e).__name__, e)


def lost(d, case, n, e):
    U.say("[uload] %s film %s was not made: %s" % (case, n, why(e)))
    with open(base(d, case, n) + ".lost.txt", "w", encoding="utf-8") as f:
        f.write(why(e) + "\n")


# ------------------------------------------------------------------ the answers to the flow
class Desk:
    """Does one thing at a time beside the server, so that each answer comes within 4 seconds: "busy" (ask again with
    /wait), "ok" or "failed: why"."""

    def __init__(self, film):
        self.film, self.work, self.said, self.asked = film, None, "ok", ("?", 0)

    def do(self, what, case="", n=0):
        try:
            if what == "start":
                self.film.start(case, n)
            elif self.film.now:
                self.film.stop()
            else:  # its start failed: that reason stands
                self.said = "failed: no film was started"
                return
            self.said = "ok"
        except Exception as e:  # one film that fails never stops the flow
            lost(self.film.d, *self.asked, e)
            self.said = "failed: " + why(e)

    def answer(self, url, patience=4):
        u = urllib.parse.urlparse(url)
        q = dict(urllib.parse.parse_qsl(u.query))
        what = u.path.strip("/")
        if what not in ("start", "stop", "wait"):
            return 404, "start, stop or wait"
        if what != "wait":
            if self.work and self.work.is_alive():
                self.work.join(60)
                if self.work.is_alive():
                    return 409, "the thing before this one is not ready"
            if what == "start":
                if q.get("case") not in CASES or not re.fullmatch(r"[1-9]", q.get("film", "")):
                    return 400, "start needs a case of the list and a film from 1 to 9"
                self.asked = (q["case"], int(q["film"]))
            self.work = threading.Thread(target=self.do, args=(what, *self.asked), daemon=True)
            self.work.start()
        if self.work:
            self.work.join(patience)
            if self.work.is_alive():
                return 200, "busy"
        return 200, self.said


def cmd_serve(o):
    desk = Desk(Film(o.dir, Phone(o.udid)))

    class Ask(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            code, said = desk.answer(self.path)
            U.say("[uload] %s: %d %s" % (self.path, code, said))
            self.send_response(code)
            self.end_headers()
            self.wfile.write(said.encode("utf-8"))

        def log_message(self, *a):
            pass

    U.say("[uload] ready for films on port %d" % o.port)
    http.server.HTTPServer(("127.0.0.1", o.port), Ask).serve_forever()


def cmd_cold(o, phone=None, sleep=time.sleep):
    phone = phone or Phone(o.udid)
    film = Film(o.dir, phone, sleep)
    for n in range(1, FILMS + 1):
        try:
            phone.close_app()
            sleep(3)
            film.start(o.case, n)
            phone.open_app()
            film.stop(12)
        except Exception as e:  # one film that fails never stops the others
            lost(o.dir, o.case, n, e)
    if film.rec:
        phone.end(film.rec)
    return 0


# ------------------------------------------------------------------ the button and the numbers
def button_box(nodes, what, width, height):
    """The place of the button in the picture. Maestro gives points or pixels: the first part that starts at the corner
    is the app itself, as wide as the screen. None: the button is not whole on the page."""
    whole = next((n["box"] for n in nodes if n["box"][:2] == (0, 0)), None)
    b = U.pick(nodes, what)
    if not whole or not b:
        return None
    k = width / whole[2]
    got = tuple(round(v * k) for v in b["box"])
    return got if got[0] >= 0 and got[2] <= width and U.on_page(got, TOP * 3, height - BOTTOM * 3) else None


def cmd_button(o):
    from PIL import Image
    what = CASES[o.case].get("button")
    if not what:
        return 0
    try:
        nodes = U.nodes_of_json(read(o.tree))
    except (OSError, ValueError) as e:
        U.say("[uload] %s: the screen could not be read (%s), so the button is not followed" % (o.case, type(e).__name__))
        return 0
    for n in range(1, FILMS + 1):
        b = base(o.dir, o.case, n)
        if not os.path.isfile(b + ".json"):
            continue
        page = Image.open(b + "-end.png").convert("RGB")
        box = button_box(nodes, what, *page.size)
        if not box:
            U.say("[uload] %s film %d: the button (%s) is not whole on the last picture, so it is not followed" % (o.case, n, what))
            continue
        page.crop(box).save(b + "-button.png")
        U.say("[uload] %s film %d: the button is at %s of %s" % (o.case, n, box, page.size))
    return 0


def film_width(path):
    import imageio_ffmpeg
    frames = imageio_ffmpeg.read_frames(path)
    try:
        return next(frames)["source_size"][0]
    finally:
        frames.close()


def fit(b, wide):
    """The density of the film, and the button as wide as it is in the film: simctl can film smaller than the screen."""
    from PIL import Image
    with Image.open(b + "-end.png") as im:
        screen = im.size[0]
    cut = b + "-button.png"
    if not os.path.isfile(cut):
        return round(DENSITY * wide / screen), None
    if wide != screen:
        with Image.open(cut) as im:
            small = im.resize((max(1, round(im.width * wide / screen)), max(1, round(im.height * wide / screen))))
        cut = b + "-button-fit.png"
        small.save(cut)
    return round(DENSITY * wide / screen), cut


def cmd_count(o, width=film_width):
    rows, steady = os.path.join(o.dir, "rows.jsonl"), [sys.executable, os.path.join(HERE, "steady.py")]
    if os.path.isfile(rows):
        os.remove(rows)
    counted, reasons = {c: 0 for c in CASES}, {c: [] for c in CASES}
    for case in CASES:
        for n in range(1, FILMS + 1):
            b = base(o.dir, case, n)
            if not os.path.isfile(b + ".json"):
                said = b + ".lost.txt"
                reasons[case].append("film %d: %s" % (n, read(said).strip() if os.path.isfile(said) else "never started"))
                continue
            row = json.loads(read(b + ".json"))
            try:
                density, cut = fit(b, width(b + ".mp4"))
            except Exception as e:  # a film that cannot be opened is a missing film
                reasons[case].append("film %d: %s" % (n, why(e)))
                continue
            cmd = steady + [b + ".mp4", "--name", case, "--density", str(density), "--top", str(TOP), "--bottom", str(BOTTOM), "--out", rows]
            cmd += (["--splash", U.SPLASH] if row["cold"] else []) + (["--button", cut] if cut else [])
            r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
            said = r.stdout.decode("utf-8", "replace").strip()
            U.say(said)
            if r.returncode:
                reasons[case].append("film %d: %s" % (n, said.splitlines()[-1] if said else "steady.py ended with %d" % r.returncode))
            else:
                counted[case] += 1
    if os.path.isfile(rows):
        t = subprocess.run(steady + ["--table", rows], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        with open(os.path.join(o.dir, "table.txt"), "w", encoding="utf-8") as f:
            f.write(t.stdout.decode("utf-8", "replace"))
        U.say(t.stdout.decode("utf-8", "replace"))
    miss = ["%s case not filmed: %d of %d films (%s)" % (c, counted[c], FILMS, "; ".join(reasons[c])) for c in CASES if counted[c] < FILMS]
    with open(os.path.join(o.dir, "missing.txt"), "w", encoding="utf-8") as f:
        f.write("".join(m + "\n" for m in miss))
    for m in miss:
        U.say("[uload] " + m)
    U.say("[uload] %d films counted, %d cases missing" % (sum(counted.values()), len(miss)))
    return 1 if miss else 0


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("do", choices=["serve", "cold", "button", "count"])
    a.add_argument("--dir", required=True)
    a.add_argument("--udid")
    a.add_argument("--port", type=int, default=8943)
    a.add_argument("--case", choices=sorted(CASES))
    a.add_argument("--tree")
    o = a.parse_args()
    os.makedirs(o.dir, exist_ok=True)
    if o.do in ("serve", "cold") and not o.udid or o.do in ("cold", "button") and not o.case or o.do == "button" and not o.tree:
        a.error("serve needs --udid, cold --udid and --case, button --case and --tree")
    return {"serve": cmd_serve, "cold": cmd_cold, "button": cmd_button, "count": cmd_count}[o.do](o)


if __name__ == "__main__":
    sys.exit(main())
