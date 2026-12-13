"""Part U705 helper (R-705, approval item 19g): is anything on the workout screen cut or squashed in a narrow window?

  python3 r705_narrow.py <density> <tree> [<tree> ...]
  python3 r705_narrow.py --box-in-view <density> <tree>   exit 0 when a KG / REPS box is in the window
  python3 r705_narrow.py --list-swipe <density> <tree>    prints "x1 y1 x2 y2": a swipe up inside the list
  python3 r705_narrow.py --list-swipe-back <density> <tree>   the same swipe the other way (back up to the sets)
  python3 r705_narrow.py --keep-going-in-view <density> <tree>   exit 0 and print "x y" (its middle) when the
                                                                 sheet's Keep going button is whole

<density> is the phone's dpi (adb shell wm density). Each tree is a uiautomator XML dump or a `maestro hierarchy`
JSON. The app's window is the tree's first FrameLayout (forced sideways it is a 252 dp letterbox in the middle of
the screen). Prints the window and every finding per tree. Exit 1 when:
  - the density or a tree is unread, or a tree holds no app view;
  - a labelled view narrower than most of the window touches its left or right edge, or a header button is under
    40 dp wide (the chat button was cut to 27 of 42 dp; Android reports it at its visible size);
  - a KG / REPS box is under 40 dp wide (they were 10 dp, "100" drawn as stacked digits);
  - the Finish button is over 60 dp high (one line is 54 dp; wrapped onto two lines it was 75 dp);
  - the total line shows while the clock still has its "WORKOUT DURATION" caption (19c);
  - a workout tree (its file name holds "workout") shows no KG / REPS box or no Finish / Save button in the
    window: the checks above would pass with nothing measured;
  - a picker tree (its file name holds "picker") has its list under 120 dp tall (the page title broke one piece
    per line and the filters stayed pinned: the list got a sliver), or its "Pick exercises to add" button
    reaches the window's bottom 8 dp (it sat under the system bar);
  - a Finish sheet tree (its file name holds "finish") has its Finish or Keep going button in the window's
    bottom 8 dp, or shows no whole Keep going button (44 dp tall or more, not the x) in the window: forced
    sideways at text 2.0, Keep going ran under the system bar. Part u705 scrolls the sheet to it first.
Views wholly outside the window (a scrolled-away carousel item) are not counted as cut.
"""
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qa_nodes import is_system_ui  # noqa: E402  (R-994, TF-001: Android's own bars are never the app)

BOX = re.compile(r"(?i) ((?:set|warm-up) \d+) ((?:weight|assistance|added weight), (?:kilograms|pounds)|reps)$")
FINISH = re.compile(r"^(Finish workout|Save workout|Save changes|Tick a set to finish)$")
# The total line speaks as "This workout so far: 2,100 kg lifted, 4 sets" (LiveTotal liveTotalA11y).
TOTAL = re.compile(r"^This workout so far: ")
MIN_BOX_DP = 40
FINISH_MAX_DP = 60
ROW = re.compile(r"^(Select|Unselect|Swap to) \S")
PICK = re.compile(r"^(Pick exercises to add|Add \d+)$")
BOTTOM_GAP_DP = 8
PICKER_LIST_DP = 120
SHEET_BOTTOM = re.compile(FINISH.pattern[:-2] + "|Keep going)$")


def bounds(s):
    m = re.findall(r"-?\d+", s or "")
    return tuple(int(v) for v in m[:4]) if len(m) >= 4 else None


def read(path):
    """[(class, text, desc, box, resource id, inside a sideways scroller)] in tree order; [] = unreadable."""
    try:
        raw = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return []
    out = []
    if "<hierarchy" in raw:
        try:
            root = ET.fromstring(raw[raw.find("<"):])
        except ET.ParseError:
            return []
        stack = [(root, False)]
        while stack:
            n, hs = stack.pop()
            if n.tag == "node" and is_system_ui(n.attrib):
                continue
            if n.tag == "node":
                cls = n.get("class") or ""
                out.append((cls, n.get("text") or "", n.get("content-desc") or "", bounds(n.get("bounds")),
                            n.get("resource-id") or "", hs))
                hs = hs or cls.endswith("HorizontalScrollView")
            stack.extend((c, hs) for c in reversed(list(n)))
    else:
        start = raw.find("{")
        try:
            tree = json.loads(raw[start:]) if start != -1 else None
        except ValueError:
            tree = None
        stack = [(tree, False)] if tree else []
        while stack:
            n, hs = stack.pop()
            a = n.get("attributes") or {}
            if is_system_ui(a):
                continue  # and its branch: the bar's icons carry no id of their own
            cls = a.get("class") or ""
            out.append((cls, a.get("text") or "", a.get("accessibilityText") or a.get("content-desc") or "",
                        bounds(a.get("bounds")), a.get("resource-id") or "", hs))
            hs = hs or cls.endswith("HorizontalScrollView")
            stack.extend((c, hs) for c in reversed(n.get("children") or []))
    return [v for v in out if v[3] and v[3][2] > v[3][0] and v[3][3] > v[3][1]]


def check(path, dpi, need_rows=False, picker=False, sheet=False):
    dp = lambda px: round(px * 160.0 / dpi)  # noqa: E731
    views = read(path)
    if not views:
        return ["FAIL %s: the tree was not read" % path], ""
    # The app's window: its content view (forced sideways, a letterbox in the middle of the screen).
    win = next((v[3] for v in views if v[4] == "android:id/content"), None)
    if not win:
        frames = [v[3] for v in views if v[0].endswith("FrameLayout")]
        win = max(frames, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]), default=None)
    if not win:
        return ["FAIL %s: no app window in the tree" % path], ""
    wx1, wy1, wx2, wy2 = win
    head = "%s: window %d x %d dp at x=%d" % (path.rsplit("/", 1)[-1], dp(wx2 - wx1), dp(wy2 - wy1), dp(wx1))
    bad = []
    labels = []
    seen_box = seen_finish = seen_row = seen_keep = False
    for cls, text, desc, (x1, y1, x2, y2), _rid, in_hscroll in views:
        label = (desc or text).strip().replace("\n", " ")
        if not label:
            continue
        labels.append(label)
        labels.append(text.strip())
        # R-922 (phone run 47616316001): the status bar's clock (com.android.systemui:id/clock at x=0) is not the
        # app's; the phone's own bars are never measured.
        if is_system_ui({"resource-id": _rid}):
            continue
        if y2 <= wy1 or y1 >= wy2 or x2 <= wx1 or x1 >= wx2:
            continue  # wholly outside the window: not drawn
        # Android reports a view clipped by the window at its visible size: the chat button read 27 dp wide with
        # its right edge ON the window's edge. The screen keeps 20 dp sides, so nothing narrower than most of the
        # window touches an edge unless it is cut (a sideways scroller's chips may: they scroll).
        touches = x1 <= wx1 + 1 or x2 >= wx2 - 1
        if not in_hscroll and touches and (x2 - x1) < 0.85 * (wx2 - wx1):
            bad.append("FAIL cut at the edge: %r is %d dp wide and touches the window's %s edge"
                       % (label[:60], dp(x2 - x1), "left" if x1 <= wx1 + 1 else "right"))
        if cls.endswith("Button") and re.match(r"^(Minimise workout|Send feedback|Go back)", label) and dp(x2 - x1) < 40:
            bad.append("FAIL cut button: %r is %d dp wide (42 dp)" % (label[:60], dp(x2 - x1)))
        if BOX.search(label) and dp(x2 - x1) < MIN_BOX_DP:
            bad.append("FAIL squashed box: %r is %d dp wide (least %d)" % (label[:60], dp(x2 - x1), MIN_BOX_DP))
        if FINISH.match(label) and dp(y2 - y1) > FINISH_MAX_DP:
            bad.append("FAIL wrapped button: %r is %d dp high (one line is 54)" % (label, dp(y2 - y1)))
        # Android reports a row cut by the list at its visible size: a 23 dp sliver is not a row the member can read.
        if ROW.match(label) and y1 >= wy1 and y2 <= wy2 and dp(y2 - y1) >= 40:
            seen_row = True
        # The sheet's see-through backdrop (a tap outside closes it) speaks "Keep going" too: it fills the window.
        backdrop = (y2 - y1) >= 0.85 * (wy2 - wy1)
        if ((picker and PICK.match(label)) or (sheet and SHEET_BOTTOM.match(label))) and not backdrop \
                and dp(wy2 - y2) < BOTTOM_GAP_DP:
            bad.append("FAIL under the system bar: %r ends %d dp above the window's bottom (least %d)"
                       % (label, dp(wy2 - y2), BOTTOM_GAP_DP))
        if picker and (PICK.match(label) or ROW.match(label)):
            head += "\n  %s: %d x %d dp, %d dp above the bottom" % (label[:50], dp(x2 - x1), dp(y2 - y1), dp(wy2 - y2))
        # The Keep going button itself: not the backdrop, not the 48 dp x (both speak "Keep going" too). Android
        # reports a button cut by the scrolling part at its visible size, so a whole one is 44 dp tall or more.
        if sheet and label == "Keep going" and cls.endswith("Button") and not backdrop and dp(x2 - x1) > 80:
            whole = y1 >= wy1 and dp(y2 - y1) >= 44 and dp(wy2 - y2) >= BOTTOM_GAP_DP
            seen_keep = seen_keep or whole
            head += "\n  Keep going: %d x %d dp, %d dp above the bottom" % (dp(x2 - x1), dp(y2 - y1), dp(wy2 - y2))
        seen_box = seen_box or bool(BOX.search(label))
        seen_finish = seen_finish or bool(FINISH.match(label))
        if FINISH.match(label) or BOX.search(label):
            head += "\n  %s: %d x %d dp%s" % (label[:50], dp(x2 - x1), dp(y2 - y1), (" reads %r" % text) if text and text != label else "")
    if any(TOTAL.search(l) for l in labels) and any(l == "WORKOUT DURATION" for l in labels):
        bad.append("FAIL 19c: the total line shows and the clock still has its WORKOUT DURATION caption")
    if need_rows and not seen_box:
        bad.append("FAIL nothing measured: no KG / REPS box in the window")
    # R-1047 (approved card layout, 13 Dec 2026): Finish / Save sits at the end of the list, so a workout tree may
    # not show it; it is measured whenever it is on screen (the wrapped-button check above).
    if sheet and not seen_keep:
        bad.append("FAIL Keep going: no whole Keep going button in the window, clear of its bottom %d dp" % BOTTOM_GAP_DP)
    if picker:
        box = largest_list(path)
        tall = dp(box[3] - box[1]) if box else 0
        head += "\n  the list: %d dp tall%s" % (tall, ", a whole row shows" if seen_row else "")
        if tall < PICKER_LIST_DP:
            bad.append("FAIL no room: the picker's list is %d dp tall (least %d)" % (tall, PICKER_LIST_DP))
    return bad, head


def largest_list(path):
    """The box of the largest view that scrolls up and down (a full-screen ScrollView that does not scroll is
    skipped); None when there is none."""
    try:
        raw = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return None
    lists = []
    if "<hierarchy" in raw:
        try:
            nodes = ET.fromstring(raw[raw.find("<"):]).iter("node")
        except ET.ParseError:
            return None
        attrs = [n.attrib for n in nodes]
    else:
        try:
            stack = [json.loads(raw[raw.find("{"):])]
        except ValueError:
            return None
        attrs = []
        while stack:
            n = stack.pop()
            attrs.append(n.get("attributes") or {})
            stack.extend(n.get("children") or [])
    for a in attrs:
        cls, b = a.get("class") or "", bounds(a.get("bounds"))
        if a.get("scrollable") == "true" and b and not cls.endswith("HorizontalScrollView") and b[3] - b[1] > 40:
            lists.append(b)
    return max(lists, key=lambda b: (b[2] - b[0]) * (b[3] - b[1])) if lists else None


def list_swipe(path):
    """'x y_from x y_to': drag the workout list up by most of its height."""
    box = largest_list(path)
    if not box:
        return None
    x1, y1, x2, y2 = box
    x, h = (x1 + x2) // 2, y2 - y1
    return "%d %d %d %d" % (x, y2 - h * 15 // 100, x, y1 + h * 15 // 100)


def list_swipe_back(path):
    """'x y_from x y_to': drag the workout list DOWN (back towards the sets above), as a member does after coming
    back from the picker with the list left at its end (TF-030, phone run 47690488006: no set row in view)."""
    sw = list_swipe(path)
    if not sw:
        return None
    x, ya, _, yb = sw.split()
    return "%s %s %s %s" % (x, yb, x, ya)


def main(argv):
    if len(argv) == 4 and argv[1] in ("--box-in-view", "--list-swipe", "--list-swipe-back", "--keep-going-in-view"):
        if argv[1] in ("--list-swipe", "--list-swipe-back"):
            sw = (list_swipe if argv[1] == "--list-swipe" else list_swipe_back)(argv[3])
            if sw:
                print(sw)
            return 0 if sw else 1
        try:
            dpi = float(argv[2])
        except ValueError:
            dpi = 0
        if argv[1] == "--keep-going-in-view":
            bad, _ = check(argv[3], dpi or 420, sheet=True)
            if any("Keep going" in b for b in bad):
                return 1
            # Where to tap it: the middle of the whole Keep going button (the check above found one).
            views = read(argv[3])
            for cls, _t, desc, (x1, y1, x2, y2), _r, _h in views:
                w_dp, h_dp = (x2 - x1) * 160 / (dpi or 420), (y2 - y1) * 160 / (dpi or 420)
                # Not the x (48 dp wide), not the full-window backdrop.
                if (desc or _t).strip() == "Keep going" and cls.endswith("Button") and w_dp > 80 and h_dp < 100:
                    print("%d %d" % ((x1 + x2) // 2, (y1 + y2) // 2))
                    break
            return 0
        bad, _ = check(argv[3], dpi or 420, need_rows=True)
        return 1 if any("no KG / REPS box" in b for b in bad) else 0
    if len(argv) < 3:
        print(__doc__)
        return 2
    try:
        dpi = float(argv[1])
    except ValueError:
        dpi = 0
    if dpi <= 0:
        print("FAIL: the phone's screen density was not read (%r)" % argv[1])
        print("U705 narrow: FAIL (1)")
        return 1
    fails = 0
    for path in argv[2:]:
        if not path:
            print("FAIL: a tree is missing")
            fails += 1
            continue
        name = path.rsplit("/", 1)[-1]
        bad, head = check(path, dpi, need_rows="workout" in name, picker="picker" in name, sheet="finish" in name)
        if head:
            print(head)
        for b in bad:
            print("  " + b)
        fails += len(bad)
    print("U705 narrow: %s (%d)" % ("PASS" if fails == 0 else "FAIL", fails))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
