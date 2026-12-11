"""R-994 (checker-reads-system-ui, TF-001): no phone screen check measures Android's own bars.

Every apps/mobile/qa/*.py that reads a view tree must skip system-UI views through qa_nodes.is_system_ui, or be in
ALLOW with the reason it cannot be fooled by them. The parsers themselves are run on a tree that holds the status
bar's clock (the TF-001 view) and must not return it.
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


if __name__ == "__main__":
    unittest.main()
