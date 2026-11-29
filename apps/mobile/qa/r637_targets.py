"""Part U637 helper (R-637 round 3, C5): are the card's name link, "Superset A" chip and rest button real 48 dp
tap targets on the phone?

  python3 r637_targets.py <density> <tree>

<density> is the phone's dpi (adb shell wm density). <tree> is a uiautomator XML dump or a `maestro hierarchy`
JSON (read by feel_facts.read), taken on a live workout with a superset on screen. Every view whose spoken label
is one of these three is measured, in dp:

  - the name link: "<exercise>. Open its history and how-to" (the name and the body-part tag under it);
  - the chip: "Edit superset";
  - the rest button: "Rest timer 2:00. Change", "Rest timer off. Change", "Rest timer after each round 0:30. Change".

Each must be at least 48 dp tall and 48 dp wide (MIN_DP, less 1 dp for the px rounding). Round 2 drew them 22 to
32 dp tall and added a hitSlop; on Android a touch outside the parent's box never reaches the child, so the slop
did nothing past the row. Exit 1 when the density was not read, the tree is missing, any of the three kinds is
not in the tree, or any one of them is too small. A view cut by the screen's edge is skipped (the flow centres the
card first), but at least one whole view of each kind must be measured.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feel_facts  # noqa: E402

MIN_DP = 48
ROUND_DP = 1
KINDS = [
    ("name link", re.compile(r"\. Open its history and how-to$")),
    ("superset chip", re.compile(r"^Edit superset$")),
    ("rest button", re.compile(r"^Rest timer .*\. Change$")),
]


def density(arg):
    try:
        d = float(arg)
    except (TypeError, ValueError):
        return None
    return d if d > 0 else None


def screen(views):
    """The screen's box: the widest view's right and the tallest view's bottom."""
    return max(v["box"][2] for v in views), max(v["box"][3] for v in views)


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    dpi = density(argv[1])
    if dpi is None:
        print("FAIL: the phone's screen density was not read (%r), so nothing can be measured in dp" % argv[1])
        print("U637 targets: FAIL (1)")
        return 1
    dp = lambda px: px * 160.0 / dpi  # noqa: E731
    path = argv[2]
    views = feel_facts.read(path) if path and os.path.isfile(path) else []
    if not views:
        print("FAIL: no readable screen tree (%r)" % path)
        print("U637 targets: FAIL (1)")
        return 1
    right, bottom = screen(views)
    fails = []
    for kind, rx in KINDS:
        found = [v for v in views if rx.search(v["label"])]
        whole = [v for v in found if v["box"][1] > 0 and v["box"][3] < bottom and v["box"][0] >= 0 and v["box"][2] <= right]
        if not whole:
            fails.append("%s: not on the screen whole (%d seen)" % (kind, len(found)))
            continue
        for v in whole:
            x1, y1, x2, y2 = v["box"]
            w, h = dp(x2 - x1), dp(y2 - y1)
            ok = w >= MIN_DP - ROUND_DP and h >= MIN_DP - ROUND_DP
            print("%s %-14s %5.1f x %5.1f dp  %s" % ("ok  " if ok else "FAIL", kind, w, h, v["label"][:60]))
            if not ok:
                fails.append("%s %r is %.1f x %.1f dp (needs %d x %d)" % (kind, v["label"][:60], w, h, MIN_DP, MIN_DP))
    for f in fails:
        print("FAIL: " + f)
    print("U637 targets: %s" % ("ok" if not fails else "FAIL (%d)" % len(fails)))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
