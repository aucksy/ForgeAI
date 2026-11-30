"""Part u725 helper (R-725, F283 + A-64, 30 Nov 2026): read the live workout's exercise name rows from a screen
tree (uiautomator XML or `maestro hierarchy` JSON, via drag_check.py) for the long-list drag checks.

  python3 r725_drag.py last  <tree>                -> "name|x y": the lowest name row a finger can hold
  python3 r725_drag.py first <tree>                -> "name|x y": the highest one
  python3 r725_drag.py mid   <tree> <screen_h> [f] -> "name|x y": the one nearest f of the way down (default 0.5)
  python3 r725_drag.py above <tree> <name>         -> "name|x y": the row just above <name> (while it is held)
  python3 r725_drag.py order <tree> [<tree> ...]   -> every name, top to bottom, "|"-joined: the trees are read
                                                      in scroll order (top of the list first), each name once
  python3 r725_drag.py full  <tree>                -> "full" when the cards show their sets again, else "folded"

Each prints "missing" when there is nothing to give. Coordinates are screen pixels (adb input).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from drag_check import exercises, nodes  # noqa: E402


def centre(box):
    x1, y1, x2, y2 = box
    return (x1 + x2) // 2, (y1 + y2) // 2


def say(row):
    if not row:
        print("missing")
        return
    n, box = row
    x, y = centre(box)
    print(f"{n}|{x} {y}")


def main():
    cmd = sys.argv[1]
    if cmd == "order":
        seen = []
        for path in sys.argv[2:]:
            for n, _ in exercises(path, visible=True):
                if n not in seen:
                    seen.append(n)
        print("|".join(seen) if seen else "missing")
        return
    if cmd == "full":
        # A full card shows its set boxes ("<name> set 1 weight, kilograms"); a folded one only its name row.
        sets = [d for d, _ in nodes(sys.argv[2]) if " set 1 " in d and ("weight" in d or "reps" in d)]
        print("full" if sets else "folded")
        return
    ex = exercises(sys.argv[2], visible=True)
    if not ex:
        print("missing")
        return
    if cmd == "last":
        say(ex[-1])
    elif cmd == "first":
        say(ex[0])
    elif cmd == "mid":
        h = int(sys.argv[3])
        f = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
        say(min(ex, key=lambda r: abs(centre(r[1])[1] - h * f)))
    elif cmd == "above":
        names = [n for n, _ in ex]
        i = names.index(sys.argv[3]) if sys.argv[3] in names else -1
        say(ex[i - 1] if i > 0 else None)
    else:
        raise SystemExit(f"unknown command {cmd}")


if __name__ == "__main__":
    main()
