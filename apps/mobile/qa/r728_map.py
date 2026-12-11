"""Part u728 helper (R-728, D-77 + D-79, 30 Nov 2026): tap a muscle on the body drawing like a finger, and read
what the screen then says. The drawing's parts are not separate views (one accessible image), so the place is
worked out from the image's box and where the muscle sits in the drawing (src/tracker/catalog/bodyMapPaths.ts,
male figure, front view: the centre of the member's right front shoulder cap and biceps, as parts of the view).

  python3 r728_map.py tap  <tree> <label-start> <density-dpi> <muscle>  -> "x y" (screen pixels for adb input tap)
  python3 r728_map.py says <tree> <regex>                               -> the first text that matches, or "missing"

BodyMap.tsx: the image row holds the front and back figures side by side, centred, each height/2 wide and
`height` high (250 on Ready today and Progress), with a 16 dp gap; the front figure is on the left.
"""
import os
import re
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from drag_check import BOUNDS  # noqa: E402
from qa_nodes import is_system_ui  # noqa: E402  (R-994, TF-001: Android's own bars are never the app)

MAP_DP = 250
GAP_DP = 16
# (x, y) as parts of the front view's width and height (centre of the part's outline points).
SPOTS = {"front_shoulder": (0.339, 0.239), "biceps": (0.274, 0.318)}


def texts(path):
    """(text or content-desc, bounds) of every view in a uiautomator XML dump or a `maestro hierarchy` JSON tree."""
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            raw = f.read()
    except OSError:
        return []
    out = []
    if "<hierarchy" in raw:
        try:
            for n in ET.fromstring(raw[raw.find("<hierarchy"):]).iter("node"):
                if is_system_ui(n.attrib):
                    continue
                for k in ("text", "content-desc"):
                    if n.get(k):
                        out.append((n.get(k), n.get("bounds", "")))
        except ET.ParseError:
            return []
        return out
    start = raw.find("{")
    if start == -1:
        return []
    import json

    try:
        stack = [json.loads(raw[start:])]
    except ValueError:
        return []
    while stack:
        n = stack.pop()
        a = n.get("attributes") or {}
        if is_system_ui(a):
            continue  # and its branch: the bar's icons carry no id of their own
        for k in ("text", "accessibilityText", "content-desc"):
            if a.get(k):
                out.append((a[k], a.get("bounds") or ""))
        stack.extend(n.get("children") or [])
    return out


def main():
    cmd = sys.argv[1]
    if cmd == "says":
        rx = re.compile(sys.argv[3])
        hit = next((t for t, _ in texts(sys.argv[2]) if rx.fullmatch(t)), None)
        print(hit if hit else "missing")
        return
    if cmd == "tap":
        tree, label, dpi, muscle = sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5]
        box = next((BOUNDS.match(b) for t, b in texts(tree) if t.startswith(label) and BOUNDS.match(b)), None)
        if not box:
            print("missing")
            return
        x1, y1, x2, _ = (int(v) for v in box.groups())
        d = dpi / 160.0
        left = (x1 + x2) / 2 - (MAP_DP / 2 + GAP_DP / 2) * d
        rx, ry = SPOTS[muscle]
        print("%d %d" % (round(left + rx * (MAP_DP / 2) * d), round(y1 + ry * MAP_DP * d)))
        return
    print("unknown command")


if __name__ == "__main__":
    main()
