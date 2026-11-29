"""Part U690 helper (R-690, F284): do the KG and REPS boxes keep their size after the phone turns?

  python3 r690_boxes.py <density> <before tree> <after tree> [<after tree> ...]

<density> is the phone's dpi (adb shell wm density). Each tree is a uiautomator XML dump or a `maestro hierarchy`
JSON (read by feel_facts.read). Prints every set box's width x height in dp per tree. Exit 1 when a tree is
missing, a box of the before tree is missing from a later tree, its width or height moved by more than 2 dp, or
its width is under 44 dp (the least a number box gets, setRowLayout INPUT_MIN). The owner's thin boxes were about
30 dp (R-642 note). Pass every tree, the ones taken DURING the turns too: on the broken build the boxes changed
only while the screen was landscape-shaped (54 -> 59 dp, 30 Nov screen-critic), so a check of the 'after'
trees alone passed on the broken build.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feel_facts  # noqa: E402

BOX = re.compile(r"(?i) (set|warm-up) \d+ (weight, kilograms|weight, pounds|reps)$")
MIN_DP = 44
MOVE_DP = 2


def boxes(path):
    """{label: (width, height) in px} for every KG / REPS box in the tree (the first one per label)."""
    out = {}
    for v in feel_facts.read(path):
        if BOX.search(v["label"]):
            x1, y1, x2, y2 = v["box"]
            out.setdefault(v["label"], (x2 - x1, y2 - y1))
    return out


def main(argv):
    if len(argv) < 4:
        print(__doc__)
        return 2
    dpi = float(argv[1])
    dp = lambda px: px * 160.0 / dpi  # noqa: E731
    paths = argv[2:]
    if not paths[0] or not os.path.isfile(paths[0]):
        print("FAIL: no before tree (%r)" % paths[0])
        return 1
    base = boxes(paths[0])
    if not base:
        print("FAIL: no KG / REPS box in the before tree %s" % paths[0])
        return 1
    bad = []
    for i, p in enumerate(paths):
        if not p or not os.path.isfile(p):
            bad.append("tree %d of %d is missing (%r): the screen was not read" % (i + 1, len(paths), p))
            continue
        name = os.path.basename(p).split(".tree")[0]
        cur = boxes(p)
        print("%s: %s" % (name, "; ".join("%s %.0fx%.0f dp" % (k, dp(w), dp(h)) for k, (w, h) in sorted(cur.items()))
                          or "no box"))
        for k, (w0, h0) in sorted(base.items()):
            if k not in cur:
                bad.append("%s: %s is not on the screen" % (name, k))
                continue
            w, h = cur[k]
            if abs(dp(w) - dp(w0)) > MOVE_DP:
                bad.append("%s: %s width went from %.0f dp to %.0f dp" % (name, k, dp(w0), dp(w)))
            if abs(dp(h) - dp(h0)) > MOVE_DP:
                bad.append("%s: %s height went from %.0f dp to %.0f dp" % (name, k, dp(h0), dp(h)))
            if dp(w) < MIN_DP:
                bad.append("%s: %s is %.0f dp wide, under %d dp" % (name, k, dp(w), MIN_DP))
    for b in bad:
        print("FAIL: " + b)
    print("U690 boxes: %s" % ("FAIL (%d)" % len(bad) if bad else "PASS (%d boxes, %d pictures)" % (len(base), len(paths))))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
