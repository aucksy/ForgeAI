#!/usr/bin/env python3
"""R-1287 (plan smooth-loading, design 7.3): films the cases of part uload on the cloud phone, then counts them.

  uload_film.py film --dir D --setting A --case c3 --films 5 [--first 1] [--seconds 8]
  uload_film.py numbers --dir D --key before     the number that a tick on set 1 would save, read from the workout page
  uload_film.py count --dir D                    after all filming: steady.py for each film, then one table

`film` never stops the part: a film that cannot be made leaves a row "case not filmed: why" in D/missing.txt and the next
one goes on. `count` ends with 1 when a film is missing. The act is done here, 1 second after screenrecord starts:
Maestro needs about 15 seconds for its own start. The place of a tap is read from the screen, by its id or its words.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PKG = "com.mettleup.app"
HERE = os.path.dirname(os.path.abspath(__file__))
SPLASH = "1B1F26,F6F4F0"  # the two colours behind the logo at the start (dark, light)
ACTION, CHECK_IN = "id:up-next-card-action", "text:^Check in$"
TAB = {"workout": "low:^Workout$", "gym": "low:^Gym$", "profile": "low:^Profile$"}
# path = the taps (or a link) that bring the phone to the place before the act, each time from a new start of the app.
CASES = {
    "c1": dict(act="launch", button=ACTION),
    "c2": dict(act="launch", button=ACTION),
    "c3": dict(act=TAB["gym"], button=CHECK_IN),
    "c4": dict(act=TAB["profile"]),
    "c5": dict(path=[TAB["profile"], "scroll:id:progress-row-Charts"], act="id:progress-row-Charts"),
    "c6": dict(path=[TAB["gym"]], act=TAB["workout"], button=ACTION),
    "c7": dict(path=["link:mettleup://exercises", "scroll:text:.*Bench Press.*"], act="text:.*Bench Press.*"),
    "c8": dict(path=[ACTION, "scroll:id:finish-workout"], act="id:finish-workout"),
    "c9": dict(path=["scroll:id:body-part-start-empty"], act="id:body-part-start-empty"),
    "c10a": dict(act="launch", button=ACTION),
    "c10b": dict(act=TAB["gym"], button=CHECK_IN),
    "c11a": dict(act="launch", button=ACTION),
    "c11b": dict(act=TAB["gym"], button=CHECK_IN),
    "c12": dict(act="launch", button="id:body-part-start-empty"),
    "c13": dict(path=["scroll:" + ACTION], act=ACTION, seconds=14),  # to the clock of the workout page, on a slow phone too
    "c14a": dict(act="launch", button=ACTION),
    "c14b": dict(act="launch", then="resume"),
    "c14c": dict(act=TAB["gym"], button=CHECK_IN),
    "c15": dict(act="launch"),
}


class NotFilmed(Exception):
    pass


def adb(*a, binary=False, timeout=60):
    try:
        r = subprocess.run(["adb", *a], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise NotFilmed("adb %s did not answer in %d s" % (" ".join(a[:4]), timeout))
    return r.stdout if binary else r.stdout.decode("utf-8", "replace").replace("\r", "")


def say(words):
    print(words, flush=True)


# ------------------------------------------------------------------ what is on the screen
def box(bounds):
    m = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", bounds or "")
    return tuple(int(v) for v in m.groups()) if m else None


def nodes_of_xml(xml):
    out = []
    for n in ET.fromstring(xml[xml.index("<"):xml.rindex(">") + 1]).iter("node"):
        b = box(n.get("bounds"))
        if b and b[2] > b[0] and b[3] > b[1]:
            out.append(dict(id=(n.get("resource-id") or "").split(":id/")[-1], text=n.get("text") or "",
                            desc=n.get("content-desc") or "", hint=n.get("hint") or "", box=b))
    return out


def nodes_of_json(raw):
    out = []

    def walk(n):
        a = n.get("attributes") or {}
        b = box(a.get("bounds"))
        if b and b[2] > b[0] and b[3] > b[1]:
            out.append(dict(id=(a.get("resource-id") or "").split(":id/")[-1], text=a.get("text") or "",
                            desc=a.get("accessibilityText") or "", hint=a.get("hintText") or "", box=b))
        for c in n.get("children") or []:
            walk(c)

    walk(json.loads(raw[raw.index("{"):raw.rindex("}") + 1]))
    return out


def tree():
    """The screen as a list of parts. Android's own reader first; a page with a running clock can refuse it ("could not
    get idle state"), then Maestro's reader, whose driver is stopped again so the two never hold the screen together."""
    for _ in range(2):
        adb("shell", "rm -f /sdcard/uload.xml")
        adb("shell", "uiautomator dump /sdcard/uload.xml", timeout=40)
        xml = adb("exec-out", "cat /sdcard/uload.xml")
        if "<hierarchy" in xml:
            try:
                return nodes_of_xml(xml)
            except (ET.ParseError, ValueError):
                pass
    try:
        r = subprocess.run(["maestro", "hierarchy"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=90)
        got = nodes_of_json(r.stdout.decode("utf-8", "replace"))
    except (OSError, ValueError, subprocess.TimeoutExpired) as e:
        raise NotFilmed("the screen could not be read (%s)" % type(e).__name__)
    finally:
        for p in ("dev.mobile.maestro", "dev.mobile.maestro.test"):
            adb("shell", "am force-stop " + p)
    return got


def pick(nodes, what):
    """The part named by "id:<id>", "text:<pattern>" (whole words, the first one) or "low:<pattern>" (the lowest: a tab)."""
    kind, _, name = what.partition(":")
    if kind == "id":
        hits = [n for n in nodes if n["id"] == name]
    else:
        rx = re.compile(name)
        hits = [n for n in nodes if rx.fullmatch(n["text"]) or rx.fullmatch(n["desc"])]
    if not hits:
        return None
    return max(hits, key=lambda n: n["box"][1]) if kind == "low" else hits[0]


def bars(dump, height):
    """Pixels of the status bar and of the phone's own bar, from `dumpsys window`."""
    top = re.findall(r"type=statusBars frame=\[0,0\]\[\d+,(\d+)\]", dump)
    low = [int(y) for y in re.findall(r"type=navigationBars frame=\[0,(\d+)\]\[\d+,%d\]" % height, dump)]
    low = [y for y in low if y > height * 0.8]
    return (int(top[0]) if top else None), (height - max(low) if low else 0)


def on_page(b, top, low):
    return b[1] >= top and b[3] <= low


def screen():
    size = re.findall(r"(\d+)x(\d+)", adb("shell", "wm size"))
    dens = re.findall(r"(\d+)", adb("shell", "wm density"))
    if not size or not dens:
        raise NotFilmed("the size of the screen could not be read")
    w, h = (int(v) for v in size[-1])
    d = int(dens[-1])
    top, low = bars(adb("shell", "dumpsys window"), h)
    return dict(w=w, h=h, density=d, top=24 * d // 160 if top is None else top, low=low)


# ------------------------------------------------------------------ acts
def launch():
    adb("shell", "monkey -p %s -c android.intent.category.LAUNCHER 1" % PKG)


def tap(b):
    adb("shell", "input tap %d %d" % ((b[0] + b[2]) // 2, (b[1] + b[3]) // 2))


def wait_for(what, seconds=40):
    end = time.time() + seconds
    while True:
        n = pick(tree(), what)
        if n:
            return n
        if time.time() > end:
            raise NotFilmed("'%s' did not come on the screen in %d s" % (what, seconds))
        time.sleep(1)


SWIPES = 40  # a whole workout of the owner's phone is longer than 20 swipes of a third of the screen


def scroll_to(what, scr):
    x, up, down = scr["w"] // 2, int(scr["h"] * 0.4), int(scr["h"] * 0.7)
    for _ in range(SWIPES):
        n = pick(tree(), what)
        if n and on_page(n["box"], scr["top"], scr["h"] * 0.86):
            return
        adb("shell", "input swipe %d %d %d %d 600" % (x, down, x, up))
        time.sleep(1.5)
    raise NotFilmed("'%s' was not found after %d swipes" % (what, SWIPES))


def go(path, scr):
    """A new start of the app, then each step of the path; the page then stands for 3 seconds."""
    launch()
    wait_for(TAB["workout"], 60)
    time.sleep(4)
    for step in path:
        if step.startswith("link:"):
            adb("shell", "am start -W -a android.intent.action.VIEW -d '%s' %s" % (step[5:], PKG))
        elif step.startswith("scroll:"):
            scroll_to(step[7:], scr)
        else:
            tap(wait_for(step)["box"])
        time.sleep(3)


# ------------------------------------------------------------------ the tap on Resume as soon as it shows (c14b)
def find_cut(page, cut, x, y):
    """Where the cut-out `cut` stands in `page` (both numpy, grey) in its own columns: the top edge, or None."""
    import numpy as np
    h, w = cut.shape
    small = cut[::6, ::6].astype(np.int32)
    best = None
    for top in range(0, page.shape[0] - h, 3):
        d = float(np.abs(page[top:top + h:6, x:x + w:6].astype(np.int32) - small).mean())
        if d < 10 and (best is None or (d, abs(top - y)) < best[:2]):
            best = (d, abs(top - y), top)
    return None if best is None else best[2]


def grey_screen():
    """A raw picture of the screen: much faster than a PNG."""
    import numpy as np
    raw = adb("exec-out", "screencap", binary=True, timeout=15)
    w, h = (int.from_bytes(raw[i:i + 4], "little") for i in (0, 4))
    n = w * h * 4
    if not n or len(raw) < n:
        raise NotFilmed("the picture of the screen could not be read")
    a = np.frombuffer(raw[len(raw) - n:], np.uint8).reshape(h, w, 4)[:, :, :3]
    return a.mean(axis=2).astype(np.uint8)


def tap_resume(d, setting, seconds):
    import numpy as np
    from PIL import Image
    place = os.path.join(d, "button-%s-c2.json" % setting)
    if not os.path.isfile(place):
        raise NotFilmed("no picture of Resume from case c2 to look for")
    b = json.load(open(place, encoding="utf-8"))
    cut = np.asarray(Image.open(os.path.join(d, "button-%s-c2.png" % setting)).convert("L"))
    t0 = time.time()
    while time.time() - t0 < seconds:
        top = find_cut(grey_screen(), cut, b[0], b[1])
        if top is not None:
            tap((b[0], top, b[2], top + b[3] - b[1]))
            return int((time.time() - t0) * 1000)
    raise NotFilmed("Resume did not show in %d s, so it was not tapped" % seconds)


def set_one(nodes):
    """(the number a tick on set 1 saves, the number of the previous time) from the workout page; None = not shown."""
    fields = [n for n in nodes if re.match(r"set-(?!tick)\w+-.+", n["id"])]
    if not fields:
        return None, None
    f = min(fields, key=lambda n: (n["box"][1], n["box"][0]))
    m = re.search(r"A tick saves ([\d.]+)", " ".join((f["desc"], f["hint"], f["text"])))
    num = m.group(1) if m else (f["text"] if re.fullmatch(r"[\d.]+", f["text"]) else None)
    mid = (f["box"][1] + f["box"][3]) / 2
    prev = None
    for n in nodes:
        m = re.match(r"^(\d+(?:\.\d+)?)\s*(?:kg|lb)?\s*[×x]\s*\d+", n["text"])
        if m and n["box"][1] <= mid <= n["box"][3]:
            prev = m.group(1)
            break
    return num, prev


# ------------------------------------------------------------------ films
def film(o, n, scr):
    c = CASES[o.case]
    name = "%s-%s" % (o.setting, o.case)
    base = os.path.join(o.dir, "%s-%d" % (name, n))
    seconds = max(o.seconds, c.get("seconds", 0))
    adb("shell", "am force-stop " + PKG)
    adb("shell", "input keyevent KEYCODE_HOME")
    time.sleep(2)
    spot = None
    if c["act"] != "launch":
        go(c.get("path", []), scr)
        spot = wait_for(c["act"])["box"]
        time.sleep(1.5)
    adb("shell", "rm -f /sdcard/uload.mp4")
    rec = subprocess.Popen(["adb", "shell", "screenrecord --time-limit %d --bit-rate 12000000 /sdcard/uload.mp4" % seconds],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(20):
            if adb("shell", "pidof screenrecord").strip():
                break
            time.sleep(0.1)
        time.sleep(1)
        launch() if spot is None else tap(spot)
        if c.get("then") == "resume":
            say("[uload] %s film %d: Resume tapped %d ms after the start of the app" % (name, n, tap_resume(o.dir, o.setting, seconds - 3)))
        rec.wait(timeout=seconds + 20)
    except subprocess.TimeoutExpired:
        raise NotFilmed("screenrecord did not end")
    finally:
        if rec.poll() is None:
            adb("shell", "pkill -2 screenrecord")
            time.sleep(2)
            rec.kill()
    adb("pull", "/sdcard/uload.mp4", base + ".mp4")
    if not os.path.isfile(base + ".mp4") or os.path.getsize(base + ".mp4") < 2000:
        raise NotFilmed("the film did not come from the phone")
    # The still page after the film: its picture, and the place of the button that is followed.
    png = adb("exec-out", "screencap -p", binary=True)
    with open(base + "-end.png", "wb") as f:
        f.write(png)
    row = dict(name=name, film=os.path.basename(base) + ".mp4", density=scr["density"], top=scr["top"] * 160 / scr["density"],
               bottom=scr["low"] * 160 / scr["density"], cold=c["act"] == "launch", button=None)
    nodes = tree()
    if c.get("button"):
        b = pick(nodes, c["button"])
        if b and on_page(b["box"], scr["top"], scr["h"] - scr["low"]):
            from PIL import Image
            Image.open(base + "-end.png").convert("RGB").crop(b["box"]).save(base + "-button.png")
            row["button"] = os.path.basename(base) + "-button.png"
            if o.case == "c2":
                Image.open(base + "-button.png").save(os.path.join(o.dir, "button-%s-c2.png" % o.setting))
                json.dump(b["box"], open(os.path.join(o.dir, "button-%s-c2.json" % o.setting), "w", encoding="utf-8"))
        else:
            say("[uload] %s film %d: the button (%s) is not whole on the last picture, so it is not followed" % (name, n, c["button"]))
    if c.get("then") == "resume":
        now, _ = set_one(nodes)
        try:
            before = json.load(open(os.path.join(o.dir, "set1-before.json"), encoding="utf-8"))["saves"]
        except (OSError, ValueError, KeyError):
            before = None
        same = "same" if now is not None and now == before else "NOT THE SAME"  # a line in the log, never red before the repair
        say("[uload] %s film %d: set 1 saves %s after Resume, %s before the app was closed: %s" % (name, n, now, before, same))
    with open(os.path.join(o.dir, "films.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")


def missing(d, name, why):
    line = "%s case not filmed: %s" % (name, why)
    say("[uload] " + line)
    with open(os.path.join(d, "missing.txt"), "a", encoding="utf-8") as f:
        f.write(line + "\n")


def cmd_film(o):
    made = 0
    for n in range(o.first, o.first + o.films):
        try:
            film(o, n, screen())
            made += 1
        except Exception as e:  # one film that fails never stops the others; `count` ends red
            missing(o.dir, "%s-%s film %d" % (o.setting, o.case, n), str(e) if isinstance(e, NotFilmed) else "%s: %s" % (type(e).__name__, e))
    say("[uload] %s-%s: %d of %d films" % (o.setting, o.case, made, o.films))
    return 0


def cmd_numbers(o):
    try:
        saves, prev = set_one(tree())
    except NotFilmed as e:
        saves, prev = None, None
        say("[uload] " + str(e))
    say("[uload] set 1 (%s): a tick saves %s, the previous time was %s" % (o.key, saves, prev))
    if saves is None or prev is None or float(saves) == float(prev):
        missing(o.dir, "seed", "the suggested weight of set 1 (%s) must be shown and differ from the previous one (%s)" % (saves, prev))
    json.dump(dict(saves=saves, prev=prev), open(os.path.join(o.dir, "set1-%s.json" % o.key), "w", encoding="utf-8"))
    return 0


def cmd_count(o):
    rows, path = os.path.join(o.dir, "rows.jsonl"), os.path.join(o.dir, "films.jsonl")
    films = [json.loads(line) for line in open(path, encoding="utf-8")] if os.path.isfile(path) else []
    steady = [sys.executable, os.path.join(HERE, "steady.py")]
    for f in films:
        cmd = steady + [os.path.join(o.dir, f["film"]), "--name", f["name"], "--density", str(f["density"]),
                        "--top", "%.2f" % f["top"], "--bottom", "%.2f" % f["bottom"], "--out", rows]
        if f["cold"]:
            cmd += ["--splash", SPLASH]
        if f["button"]:
            cmd += ["--button", os.path.join(o.dir, f["button"])]
        r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        said = r.stdout.decode("utf-8", "replace").strip()
        say(said)
        if r.returncode:
            missing(o.dir, f["film"], said.splitlines()[-1] if said else "steady.py ended with %d" % r.returncode)
    if os.path.isfile(rows):
        t = subprocess.run(steady + ["--table", rows], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        said = t.stdout.decode("utf-8", "replace")
        say(said)
        with open(os.path.join(o.dir, "table.txt"), "w", encoding="utf-8") as f:
            f.write(said)
    lost = os.path.join(o.dir, "missing.txt")
    n = len(open(lost, encoding="utf-8").read().splitlines()) if os.path.isfile(lost) else 0
    say("[uload] %d films, %d rows missing" % (len(films), n))
    return 1 if n or not films else 0


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("do", choices=["film", "numbers", "count"])
    a.add_argument("--dir", required=True)
    a.add_argument("--setting", default="A")
    a.add_argument("--case", choices=sorted(CASES))
    a.add_argument("--films", type=int, default=3)
    a.add_argument("--first", type=int, default=1)
    a.add_argument("--seconds", type=int, default=8)
    a.add_argument("--key", default="before")
    o = a.parse_args()
    os.makedirs(o.dir, exist_ok=True)
    if o.do == "film" and not o.case:
        a.error("film needs --case")
    return {"film": cmd_film, "numbers": cmd_numbers, "count": cmd_count}[o.do](o)


if __name__ == "__main__":
    sys.exit(main())
