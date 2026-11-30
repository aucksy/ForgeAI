"""Part U704 helper (R-704, approval item 16): checks read from the phone's screen trees.

  python3 r704_checks.py row <tree> [<tree> ...]        Light or dark: Automatic, Light and Dark on one row
  python3 r704_checks.py bubble <dpi> <tree> [...]      the whole round button shows, 16 dp in from the RIGHT edge
  python3 r704_checks.py clear <tree> <regex> [...]     the round button does not lie over the button(s) named <regex>
  python3 r704_checks.py nobar <tree> [<tree> ...]      no "Everything erased." bar (after its time, after a turn)

Each tree is a uiautomator XML dump or a `maestro hierarchy` JSON (read by feel_facts.read). Prints one line per
tree and exits 1 when any check fails or a tree cannot be read (a tree that holds nothing is a failure, never a pass).
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feel_facts  # noqa: E402

CHOICES = ("Automatic", "Light", "Dark")
BUBBLE = "Send feedback about this screen"
BAR = "Everything erased."
GAP_DP = 16
SLACK_DP = 2


def views(path):
    v = feel_facts.read(path) if path and os.path.isfile(path) else []
    return v


def screen_right(vs):
    return max(v["box"][2] for v in vs)


def check_row(path):
    vs = views(path)
    if not vs:
        return "FAIL %s: the screen was not read" % path
    tops = {}
    for word in CHOICES:
        hits = [v for v in vs if v["text"].strip() == word or v["label"].split(",")[0].strip() == word]
        if not hits:
            return "FAIL %s: no %r choice" % (path, word)
        tops[word] = (hits[0]["box"][1], hits[0]["box"][3])
    mids = [(a + b) / 2 for a, b in tops.values()]
    height = max(b - a for a, b in tops.values())
    if max(mids) - min(mids) > height / 2:
        return "FAIL %s: the three choices are not on one row %r" % (path, tops)
    return "ok %s: one row %r" % (path, tops)


def check_bubble(dpi, path):
    vs = views(path)
    if not vs:
        return "FAIL %s: the screen was not read" % path
    hits = [v for v in vs if v["label"].startswith(BUBBLE)]
    if not hits:
        return "FAIL %s: no round button" % path
    x1, y1, x2, y2 = hits[0]["box"]
    right = screen_right(vs)
    gap = (right - x2) * 160.0 / dpi
    if x1 < 0 or x2 > right:
        return "FAIL %s: the round button is cut at the edge (%d..%d of %d px)" % (path, x1, x2, right)
    # A fresh install starts on the right (the saved spot was reset once, feedback_button_spot_v2).
    if abs(gap - GAP_DP) > SLACK_DP:
        return "FAIL %s: the round button sits %.1f dp from the right edge, not %d" % (path, gap, GAP_DP)
    return "ok %s: whole round button, %.1f dp from the right edge" % (path, gap)


def check_clear(path, button):
    vs = views(path)
    if not vs:
        return "FAIL %s: the screen was not read" % path
    bubble = [v for v in vs if v["label"].startswith(BUBBLE)]
    targets = [v for v in vs if re.fullmatch(button, v["label"]) and not v["label"].startswith(BUBBLE)]
    if not bubble:
        return "FAIL %s: no round button" % path
    if not targets:
        return "FAIL %s: no %r button on the screen" % (path, button)
    a = bubble[0]["box"]
    for t in targets:
        b = t["box"]
        if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
            return "FAIL %s: the round button %r lies over %r %r" % (path, a, button, b)
    return "ok %s: the round button %r is clear of %r" % (path, a, button)


def has_bar(vs):
    return any(v["label"] == BAR or v["text"].strip() == BAR for v in vs)


def check_nobar(path):
    vs = views(path)
    if not vs:
        return "FAIL %s: the screen was not read" % path
    return ("FAIL %s: the bar is still there" % path) if has_bar(vs) else ("ok %s: no bar" % path)


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    kind, args = argv[1], argv[2:]
    if kind == "bubble":
        try:
            dpi = float(args[0])
        except ValueError:
            print("FAIL: the phone's screen density was not read (%r)" % args[0])
            return 1
        lines = [check_bubble(dpi, p) for p in args[1:]]
    elif kind == "clear":
        lines = [check_clear(args[0], b) for b in args[1:]] if len(args) > 1 else ["FAIL: no button named"]
    elif kind in ("row", "nobar"):
        fn = {"row": check_row, "nobar": check_nobar}[kind]
        lines = [fn(p) for p in args]
    else:
        print(__doc__)
        return 2
    for line in lines:
        print(line)
    bad = sum(1 for line in lines if line.startswith("FAIL"))
    print("U704 %s: %s" % (kind, "FAIL (%d)" % bad if bad else "ok"))
    return 1 if bad or not lines else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
