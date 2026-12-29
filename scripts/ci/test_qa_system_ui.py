"""R-994 (checker-reads-system-ui, TF-001): no phone screen check measures Android's own bars.

Every apps/mobile/qa/*.py that reads a view tree must skip system-UI views through qa_nodes.is_system_ui, or be in
ALLOW with the reason it cannot be fooled by them. The parsers themselves are run on a tree that holds the status
bar's clock (the TF-001 view) and must not return it.

R-1098 (TF-195, TF-198, TF-200): the same for iPhone tests. Apple's home screen, its dock and its banners are not ours:
Maestro does not hold a banner in its screen tree, a banner is gone after a few seconds, and the dock has Apple apps
with the same names as our pages ("Messages"). class AppleScreens reads every iPhone flow.
"""
import os
import re
import sys
import tempfile
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
QA = os.path.join(ROOT, "apps", "mobile", "qa")
sys.path.insert(0, QA)

import qa_nodes  # noqa: E402

READS_TREE = re.compile(r"""\.iter\(["']node["']\)|<node |\.get\(["']attributes["']""")
# file -> why it cannot be fooled by Android's bars (at least a few words)
ALLOW = {
    "qa_nodes.py": "the helper itself",
}

CLOCK_XML = (
    '<?xml version="1.0" encoding="UTF-8"?><hierarchy rotation="0">'
    '<node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.android.systemui" '
    'content-desc="" clickable="false" bounds="[0,0][1080,150]">'
    '<node index="0" text="6:39 AM" resource-id="com.android.systemui:id/clock" class="android.widget.TextView" '
    'package="com.android.systemui" content-desc="6:39 AM" clickable="false" bounds="[0,20][140,130]"/></node>'
    '<node index="1" text="Start routine Push A" resource-id="" class="android.widget.TextView" '
    'package="com.mettleup.app" content-desc="Start routine Push A" clickable="true" bounds="[40,400][1040,520]"/>'
    "</hierarchy>"
)
CLOCK_JSON = (
    '{"attributes": {}, "children": ['
    '{"attributes": {"resource-id": "com.android.systemui:id/status_bar", "bounds": "[0,0][1080,150]"}, "children": ['
    '{"attributes": {"text": "6:39 AM", "accessibilityText": "6:39 AM", "bounds": "[0,20][140,130]"}, "children": []}]},'
    '{"attributes": {"text": "Start routine Push A", "accessibilityText": "Start routine Push A", '
    '"bounds": "[40,400][1040,520]", "clickable": "true"}, "children": []}]}'
)


def _tmp(text, suffix):
    fd, p = tempfile.mkstemp(suffix=suffix)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    return p


class SystemUi(unittest.TestCase):
    def test_the_helper(self):
        self.assertTrue(qa_nodes.is_system_ui({"package": "com.android.systemui"}))
        self.assertTrue(qa_nodes.is_system_ui({"resource-id": "com.android.systemui:id/clock"}))
        self.assertTrue(qa_nodes.is_system_ui({"resource-id": "android:id/navigationBarBackground"}))
        self.assertFalse(qa_nodes.is_system_ui({"package": "com.mettleup.app", "resource-id": "android:id/content"}))
        self.assertFalse(qa_nodes.is_system_ui({}))
        self.assertEqual(qa_nodes.attrs_of('<node text="a" resource-id="b:id/c" package="p">')["resource-id"], "b:id/c")

    def test_every_tree_reader_skips_the_bars(self):
        missing = []
        for name in sorted(os.listdir(QA)):
            if not name.endswith(".py"):
                continue
            with open(os.path.join(QA, name), encoding="utf-8", errors="replace") as f:
                text = f.read()
            if READS_TREE.search(text) and "is_system_ui" not in text:
                if len(ALLOW.get(name, "").split()) < 2:
                    missing.append(name)
        self.assertEqual(missing, [], "these phone checks read a view tree but never skip Android's own bars "
                                      "(TF-001): use qa_nodes.is_system_ui, or add the file to ALLOW with why")

    def _labels(self, rows):
        return " ".join(str(r) for r in rows)

    def test_the_parsers_drop_the_clock(self):
        import drag_check
        import feel_facts
        import r698_row
        import r705_narrow
        import r728_map
        import r934_end

        for text, suffix in ((CLOCK_XML, ".xml"), (CLOCK_JSON, ".json")):
            p = _tmp(text, suffix)
            try:
                for name, rows in (("feel_facts", feel_facts.read(p)), ("drag_check", drag_check.nodes(p)),
                                   ("r698_row", r698_row.nodes(p)), ("r705_narrow", r705_narrow.read(p)),
                                   ("r728_map", r728_map.texts(p)), ("r934_end", r934_end.nodes(p))):
                    got = self._labels(rows)
                    self.assertNotIn("6:39", got, f"{name} ({suffix}) still returns the status bar's clock")
                    self.assertIn("Push A", got, f"{name} ({suffix}) lost the app's own view")
            finally:
                os.remove(p)


# ---- iPhone flows (R-1098: TF-195, TF-198, TF-200) ----
APPLE_APPS = ("Messages", "Phone", "Safari", "Music", "Photos", "Settings", "Mail", "Calendar", "Maps", "Notes",
              "Reminders", "Camera", "Clock", "News", "Health", "Wallet", "App Store", "Files", "Contacts", "Fitness",
              "Watch", "Weather", "Home", "Tips", "Find My", "Shortcuts", "Books", "Podcasts")
# flow -> why it may look at Apple's screen (at least a few words)
APPLE_ALLOW = {
    "ios-rest-alert.yaml": "the older rest alert test reads its banner as one line; a NEW test must not copy this",
}
AWAY = re.compile(r"pressKey:\s*[\"']?home\b", re.I)
OURS = re.compile(r"\b(launchApp|openLink)\b")
LOOK = re.compile(r"\b(visible|notVisible|assertVisible|assertNotVisible|tapOn|text):\s*[\"']?([^\"'#]+)")
TOP_TAP = re.compile(r"point:\s*[\"']?\d+%\s*,\s*(\d|1[0-2])%")
TOP_SWIPE = re.compile(r"start:\s*[\"']?\d+%\s*,\s*[0-3]%")


def apple_finds(text):
    """PURE. What is wrong in one iPhone flow: (line number, plain words). `__never__` is only a pause, never a look."""
    finds, away, opened, looked = [], False, False, False
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.split(" #")[0].rstrip()
        if line.lstrip().startswith("#"):
            continue
        if TOP_TAP.search(line):
            finds.append((n, "a tap at the top edge: Apple's banner is gone after a few seconds (TF-200)"))
        if TOP_SWIPE.search(line):
            finds.append((n, "a swipe from the top edge does not open Apple's notification list (TF-195)"))
        if AWAY.search(line):
            away = True
            continue
        if OURS.search(line):
            away, opened = False, True
            continue
        m = LOOK.search(line)
        if not m or "__never__" in line:
            continue
        what = m.group(2).strip().strip("^$")
        if away:
            finds.append((n, "a look while Apple's home screen is open: its banners are not in the screen tree (TF-195)"))
        elif what in APPLE_APPS and not opened and not looked:
            finds.append((n, f"the first look is for {what!r}: Apple has an app with this name in the dock (TF-198)"))
        looked = looked or m.group(1) in ("visible", "assertVisible", "text") and what not in APPLE_APPS
    return finds


def iphone_flows():
    out = [os.path.join(QA, f) for f in sorted(os.listdir(QA)) if f.startswith("ios") and f.endswith(".yaml")]
    for folder, _, files in os.walk(os.path.join(ROOT, ".maestro", "ios")):
        out += [os.path.join(folder, f) for f in sorted(files) if f.endswith(".yaml")]
    return out


class AppleScreens(unittest.TestCase):
    def words(self, text):
        return " | ".join(w for _, w in apple_finds(text))

    def test_tf195_the_swipe_and_the_wait_for_the_banner(self):
        self.assertIn("swipe from the top", self.words('- swipe:\n    start: "50%, 1%"\n    end: "50%, 70%"\n'))
        self.assertIn("not in the screen tree", self.words(
            '- launchApp\n- pressKey: Home\n- extendedWaitUntil:\n    visible: ".*QA Push Gym.*"\n    timeout: 30000\n'))

    def test_tf198_the_dock_has_an_app_with_our_word(self):
        old = ('- repeat:\n    while:\n      notVisible: "^Messages$"\n    times: 20\n'
               '- extendedWaitUntil:\n    visible: "^Messages$"\n- assertVisible: "^From QA Push Gym$"\n')
        self.assertIn("in the dock", self.words(old))
        # the repaired flow: first a line that only our page has, then the title
        self.assertEqual(apple_finds('- extendedWaitUntil:\n    visible: "^From QA Push Gym$"\n'
                                     '- assertVisible: "^Messages$"\n'), [])
        # our app is open: the word is ours
        self.assertEqual(apple_finds('- launchApp\n- assertVisible: "^Settings$"\n'), [])

    def test_tf200_the_tap_on_the_place_of_the_banner(self):
        self.assertIn("a tap at the top edge", self.words('- tapOn:\n    point: "50%, 8%"\n'))
        self.assertEqual(apple_finds('- tapOn:\n    point: "50%, 80%"\n'), [])

    def test_a_pause_on_the_home_screen_is_no_look(self):
        self.assertEqual(apple_finds('- pressKey: Home\n- extendedWaitUntil:\n    visible: "^__never__$"\n'
                                     '    optional: true\n- launchApp:\n    stopApp: false\n'), [])

    def test_every_iphone_flow(self):
        flows = iphone_flows()
        self.assertGreater(len(flows), 50, "the iPhone flows were not found")
        bad = []
        for p in flows:
            with open(p, encoding="utf-8") as f:
                finds = apple_finds(f.read())
            if os.path.basename(p) not in APPLE_ALLOW:
                bad += [f"{os.path.relpath(p, ROOT)}:{n}: {w}" for n, w in finds]
        self.assertEqual(bad, [], "\n" + "\n".join(bad))
        for name, why in APPLE_ALLOW.items():
            self.assertTrue(any(os.path.basename(p) == name for p in flows), f"{name} is gone: take it out of APPLE_ALLOW")
            self.assertGreater(len(why.split()), 5)


if __name__ == "__main__":
    unittest.main()
