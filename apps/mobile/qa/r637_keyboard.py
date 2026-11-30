"""Part U637 helper (R-637 round 4, item 19d): with the keyboard up at the largest text, is the rest picker's custom
entry button ("Use 2:45") whole on the screen, with no scrolling?

  python3 r637_keyboard.py <density> <tree> <ime>

<density> is the phone's dpi (adb shell wm density). <tree> is a uiautomator XML dump or a `maestro hierarchy` JSON
(read by feel_facts.read), taken the moment the custom entry opens, keyboard up, nothing typed yet (where the old
sheet cut the button). <ime> holds the output of `dumpsys input_method` and `dumpsys window InputMethod` read at
the same moment.

Passes when all hold:
  - the keyboard was up (an "...InputShown=true" line); a tree read with the keyboard down proves nothing;
  - the "Minutes" box is on screen (the entry is open);
  - the "Use this rest" button is at least 48 dp tall and wide (less 1 dp for px rounding). The tree clips a view
    to what its scrolling parent shows, so a button the sheet's edge cuts reads short (round 4 before: 24 dp);
  - when the keyboard's top could be read (the InputMethod window's touchable region, else its content insets;
    never its frame, which is the whole screen), the button ends above it.
Exit 1 otherwise.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feel_facts  # noqa: E402

MIN_DP = 48
ROUND_DP = 1
USE = re.compile(r"^Use this rest$")
MINUTES = re.compile(r"^Minutes$")
SHOWN = re.compile(r"(?:mInputShown|mIsInputViewShown|InputShown)=(true|false)", re.I)
INPUT_SHOWN = re.compile(r"\bmInputShown=(true|false)", re.I)
IME_WINDOW = re.compile(r"Window\{[^}]*InputMethod\}")
# The keyboard window's frame is the whole screen on Android 14 (frame=[0,128][1080,2400]), so it never gives the
# keyboard's top. Its touchable region and its content insets do.
TOUCHABLE = re.compile(r"touchable region=SkRegion\(\((\d+),(\d+),(\d+),(\d+)\)")
INSETS = re.compile(r"mGivenContentInsets=\[\d+,(\d+)\]")


def keyboard(path):
    """(up, top): up is True, False or None (not read); top is the keyboard's top in px, or None."""
    try:
        raw = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return None, None
    # Review (G5): the input manager's own mInputShown says it; other "...Shown" lines (a stale client) only count
    # when that line is missing.
    first = INPUT_SHOWN.search(raw)
    if first:
        up = first.group(1).lower() == "true"
    else:
        states = [m.group(1).lower() == "true" for m in SHOWN.finditer(raw)]
        up = True if any(states) else (False if states else None)
    # The keyboard's top, read only inside the keyboard's own window block (Window{... InputMethod}): the top of its
    # touchable region, else its content insets. Never a frame (full screen), never another window's lines.
    top = None
    for w in IME_WINDOW.finditer(raw):
        end = raw.find("Window{", w.end())
        block = raw[w.end():end if end >= 0 else len(raw)]
        m = TOUCHABLE.search(block)
        if m and int(m.group(2)) > 0 and int(m.group(4)) > int(m.group(2)):
            top = int(m.group(2))
        else:
            m = INSETS.search(block)
            if m and int(m.group(1)) > 0:
                top = int(m.group(1))
        if top is not None:
            break
    return up, top


def main(argv):
    if len(argv) != 4:
        print(__doc__)
        return 2
    try:
        dpi = float(argv[1])
    except ValueError:
        dpi = 0
    fails = []
    if dpi <= 0:
        fails.append("the phone's screen density was not read (%r)" % argv[1])
    views = feel_facts.read(argv[2]) if os.path.isfile(argv[2]) else []
    if not views:
        fails.append("no readable screen tree (%r)" % argv[2])
    up, top = keyboard(argv[3])
    if up is None:
        fails.append("the keyboard's state was not read (%r)" % argv[3])
    elif not up:
        fails.append("the keyboard was not up when the tree was read, so this proves nothing")
    if not fails:
        dp = lambda px: px * 160.0 / dpi  # noqa: E731
        if not [v for v in views if MINUTES.search(v["label"])]:
            fails.append("the custom entry is not open (no Minutes box)")
        use = [v for v in views if USE.search(v["label"])]
        if not use:
            fails.append("no 'Use this rest' button on the screen")
        for v in use:
            x1, y1, x2, y2 = v["box"]
            w, h = dp(x2 - x1), dp(y2 - y1)
            ok = w >= MIN_DP - ROUND_DP and h >= MIN_DP - ROUND_DP and y1 > 0
            print("%s Use button %5.1f x %5.1f dp at y %d-%d" % ("ok  " if ok else "FAIL", w, h, y1, y2))
            if not ok:
                fails.append("the Use button is %.1f x %.1f dp on screen (needs %d x %d, whole)" % (w, h, MIN_DP, MIN_DP))
            if top is not None:
                print("     keyboard top at y %d" % top)
                if y2 > top:
                    fails.append("the Use button ends at y %d, under the keyboard's top (y %d)" % (y2, top))
            else:
                print("     keyboard top not read; checked against the sheet's edge only")
    for f in fails:
        print("FAIL: " + f)
    print("U637 keyboard: %s" % ("ok" if not fails else "FAIL (%d)" % len(fails)))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
