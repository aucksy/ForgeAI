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
R-637 round 4 (30 Nov 2026): a view cut by the LIST's edge is skipped too. The workout list ends above the pinned
"Finish workout" bar, so the next card's chip and rest button were sliced to 3 dp there and read as too small
(Device QA 46340951449). Cut = its bottom touches the list's lower edge (the lowest bottom of any view above the
"Finish workout" bar), or it is under CUT_DP tall.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feel_facts  # noqa: E402

MIN_DP = 48
ROUND_DP = 1
# A real control is never this short; a sliver this tall is the part of a view a scrolling edge left on screen.
CUT_DP = 10
FINISH = re.compile(r"^Finish workout$")
REST_BAR = re.compile(r"^(15 seconds less|15 seconds more|Skip rest)$")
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


def list_bottom(views, bottom):
    """The workout list's lower edge: the lowest bottom of any view above the pinned "Finish workout" bar (its top).
    No bar on screen: the screen's bottom."""
    # R-1047 (approved card layout, 13 Dec 2026): Finish is at the end of the list now; the pinned bottom bar is the
    # rest timer's (its pills), when a rest runs.
    bars = [v["box"][1] for v in views if REST_BAR.search(v["label"])]
    if not bars:
        return bottom
    top = min(bars)
    above = [v["box"][3] for v in views if v["box"][3] <= top]
    return max(above) if above else top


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
    edge = list_bottom(views, bottom)
    fails = []
    for kind, rx in KINDS:
        found = [v for v in views if rx.search(v["label"])]
        whole = [v for v in found if v["box"][1] > 0 and v["box"][3] < bottom and v["box"][0] >= 0 and v["box"][2] <= right
                 and v["box"][3] < edge and dp(v["box"][3] - v["box"][1]) >= CUT_DP]
        for v in found:
            if v not in whole:
                print("cut  %-14s %5.1f dp tall at the edge, skipped  %s" % (kind, dp(v["box"][3] - v["box"][1]), v["label"][:60]))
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
