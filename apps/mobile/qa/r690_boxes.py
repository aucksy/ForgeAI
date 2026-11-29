"""Part U690 helper (R-690, F284): do the KG and REPS boxes keep their size after the phone turns?

  python3 r690_boxes.py <density> <before tree> <after tree> [<after tree> ...]

<density> is the phone's dpi (adb shell wm density). Each tree is a uiautomator XML dump or a `maestro hierarchy`
JSON (read by feel_facts.read). Prints every set box's width x height in dp per tree. Exit 1 when a tree is
missing, a box of the before tree is missing from a later tree, its width or height moved by more than 2 dp, or
its width is under 44 dp (the least a number box gets, setRowLayout INPUT_MIN). The owner's thin boxes were about
30 dp (R-642 note). Pass every tree, the ones taken DURING the turns too: on the broken build the boxes changed
only while the screen was landscape-shaped (54 -> 59 dp, 30 Nov screen-critic), so a check of the 'after'
trees alone passed on the broken build.

R-690 G5 code review (30 Nov), four ways the first version could pass a broken build, now closed:
  - no density read: it used to fall back to 160 dpi, which turns a 30 dp box on a 420 dpi phone into ~79 'dp';
    now an unread density FAILS;
  - a box that is not in the before tree (say set 2 appears only after a turn) was never checked: now EVERY box
    in every tree must be at least 44 dp wide, and each set row of the before tree must have a KG and a REPS box;
  - only the first box per label was measured: now every box with the label is compared, in screen order;
  - 'assistance' and 'added weight' boxes (assisted and weighted moves, unitText.boxLabel) were not matched.
A tree that exists but holds no set box is one failure ('the screen was not read'), not one per box.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feel_facts  # noqa: E402

# "<exercise> set 2 weight, kilograms" / "... warm-up 1 assistance, pounds" / "... set 3 added weight, kilograms" /
# "... set 1 reps" (unitText.boxLabel). Group 1 = the row ("set 2"), group 2 = the box.
BOX = re.compile(
    r"(?i) ((?:set|warm-up) \d+) ((?:weight|assistance|added weight), (?:kilograms|pounds)|reps)$")
MIN_DP = 44
MOVE_DP = 2


def boxes(path):
    """{label: [(width, height) in px, ...]} for every KG / REPS box in the tree, in screen order."""
    out = {}
    for v in feel_facts.read(path):
        if BOX.search(v["label"]):
            x1, y1, x2, y2 = v["box"]
            out.setdefault(v["label"], []).append((x2 - x1, y2 - y1))
    return out


def rows_missing_a_box(base):
    """Set rows of the before tree that lack a KG box or a REPS box."""
    rows = {}
    for label in base:
        m = BOX.search(label)
        row, kind = m.group(1).lower(), m.group(2).lower()
        rows.setdefault(row, set()).add("reps" if kind == "reps" else "kg")
    return ["%s has no %s box" % (r, "REPS" if "reps" not in k else "KG")
            for r, k in sorted(rows.items()) if k != {"kg", "reps"}]


def density(arg):
    try:
        d = float(arg)
    except (TypeError, ValueError):
        return None
    return d if d > 0 else None


def main(argv):
    if len(argv) < 4:
        print(__doc__)
        return 2
    dpi = density(argv[1])
    if dpi is None:
        print("FAIL: the phone's screen density was not read (%r), so no box can be measured in dp" % argv[1])
        print("U690 boxes: FAIL (1)")
        return 1
    dp = lambda px: px * 160.0 / dpi  # noqa: E731
    paths = argv[2:]
    if not paths[0] or not os.path.isfile(paths[0]):
        print("FAIL: no before tree (%r)" % paths[0])
        return 1
    base = boxes(paths[0])
    if not base:
        print("FAIL: no KG / REPS box in the before tree %s" % paths[0])
        return 1
    bad = ["before tree: " + m for m in rows_missing_a_box(base)]
    for i, p in enumerate(paths):
        if not p or not os.path.isfile(p):
            bad.append("tree %d of %d is missing (%r): the screen was not read" % (i + 1, len(paths), p))
            continue
        name = os.path.basename(p).split(".tree")[0]
        cur = boxes(p)
        print("%s: %s" % (name, "; ".join(
            "%s %s" % (k, ", ".join("%.0fx%.0f dp" % (dp(w), dp(h)) for w, h in v)) for k, v in sorted(cur.items()))
            or "no box"))
        if not cur:
            bad.append("%s: no KG / REPS box on the screen (the screen was not read, or the set table is gone)" % name)
            continue
        for k, sizes in sorted(base.items()):
            if k not in cur:
                bad.append("%s: %s is not on the screen" % (name, k))
                continue
            if len(cur[k]) != len(sizes):
                bad.append("%s: %s shows %d boxes, the before tree %d (the set table was laid out again)"
                           % (name, k, len(cur[k]), len(sizes)))
            for n,((w0, h0), (w, h)) in enumerate(zip(sizes, cur[k])):
                which = k if len(sizes) == 1 else "%s (box %d)" % (k, n + 1)
                if abs(dp(w) - dp(w0)) > MOVE_DP:
                    bad.append("%s: %s width went from %.0f dp to %.0f dp" % (name, which, dp(w0), dp(w)))
                if abs(dp(h) - dp(h0)) > MOVE_DP:
                    bad.append("%s: %s height went from %.0f dp to %.0f dp" % (name, which, dp(h0), dp(h)))
        for k, sizes in sorted(cur.items()):
            for n, (w, _h) in enumerate(sizes):
                if dp(w) < MIN_DP:
                    which = k if len(sizes) == 1 else "%s (box %d)" % (k, n + 1)
                    bad.append("%s: %s is %.0f dp wide, under %d dp" % (name, which, dp(w), MIN_DP))
    for b in bad:
        print("FAIL: " + b)
    count = sum(len(v) for v in base.values())
    print("U690 boxes: %s" % ("FAIL (%d)" % len(bad) if bad else "PASS (%d boxes, %d pictures)" % (count, len(paths))))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
