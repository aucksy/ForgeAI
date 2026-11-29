"""Part U673 helper (R-673 G6 life events): does the finish screen's line stay right through life events?

  python3 r673_life.py <line> <not line> <first tree> [<tree> ...]

Each tree is a uiautomator XML dump or a `maestro hierarchy` JSON (read by feel_facts.read), taken on the finish
screen: before the life events, while the phone is turned (a tree whose file name holds "sideways"), right after
it comes back from Home, a few seconds later, right after the screen wakes, and so on.
For every tree: the smallest view whose words hold <line> must be there, and no view may hold <not line> (the
other line, which would mean the screen flashed or swapped its words). For every upright tree (not "sideways"),
the line's box must sit where it sat in the first tree, within 4 px (no jump). Prints one line per tree.
Exit 1 on any failure, or when a tree is missing or unreadable.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feel_facts  # noqa: E402

JUMP_PX = 4


def norm(s):
    return " ".join((s or "").split()).lower()


def find(views, words):
    """The smallest view whose text or description holds `words`, or None."""
    w = norm(words)
    hits = [v for v in views if w in norm(v["text"]) or w in norm(v["desc"])]
    if not hits:
        return None
    return min(hits, key=lambda v: (v["box"][2] - v["box"][0]) * (v["box"][3] - v["box"][1]))


def main(argv):
    if len(argv) < 4:
        print(__doc__)
        return 2
    line, notline, paths = argv[1], argv[2], argv[3:]
    fails = 0
    first = None
    for p in paths:
        name = os.path.basename(p or "(none)")
        views = feel_facts.read(p) if p and os.path.isfile(p) else []
        if not views:
            print("FAIL %s: no readable screen tree" % name)
            fails += 1
            continue
        hit = find(views, line)
        bad = find(views, notline)
        if bad is not None:
            print("FAIL %s: the other line is on screen: %r" % (name, bad["label"][:120]))
            fails += 1
        if hit is None:
            print("FAIL %s: %r is not on screen" % (name, line))
            fails += 1
            continue
        box = hit["box"]
        if "sideways" in name:
            print("ok   %s: %r at %s (turned: words only)" % (name, line, list(box)))
            continue
        if first is None:
            first = box
            print("ok   %s: %r at %s (the box every upright tree is held to)" % (name, line, list(box)))
            continue
        moved = max(abs(a - b) for a, b in zip(box, first))
        if moved > JUMP_PX:
            print("FAIL %s: %r moved from %s to %s (%d px)" % (name, line, list(first), list(box), moved))
            fails += 1
        else:
            print("ok   %s: %r at %s (moved %d px)" % (name, line, list(box), moved))
    print("U673 life events: %s (%d)" % ("PASS" if fails == 0 else "FAIL", fails))
    return 0 if fails == 0 else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
