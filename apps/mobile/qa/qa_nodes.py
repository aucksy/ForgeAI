"""Android's own bars are never the app (R-994, fault family checker-reads-system-ui, TF-001).

TF-001 (phone run 47616316001): the narrow-window check measured the status bar's clock ('6:39 AM' at x=0) as app
text cut at the edge. Every screen check here that reads a view tree (a uiautomator XML dump or a `maestro hierarchy`
JSON) skips these views through is_system_ui(); scripts/ci/test_qa_system_ui.py fails a checker that reads a tree
without it.

uiautomator XML gives every node its package. Maestro's JSON gives none, so a node counts by its resource-id, and a
reader of that tree skips the whole branch under a system-UI node (its icons can carry no id of their own).
"""
import re

SYSTEM_UI_PACKAGES = ("com.android.systemui",)
SYSTEM_UI_IDS = ("com.android.systemui:", "android:id/statusBarBackground", "android:id/navigationBarBackground")
_ATTR = re.compile(r'([\w:.-]+)="([^"]*)"')


def is_system_ui(attrs):
    """True for a view of Android's own status bar, navigation bar or system UI. attrs: a node's attributes."""
    if not attrs:
        return False
    pkg = str(attrs.get("package") or "")
    rid = str(attrs.get("resource-id") or attrs.get("resourceId") or "")
    return pkg in SYSTEM_UI_PACKAGES or rid.startswith(SYSTEM_UI_IDS)


def attrs_of(tag):
    """The attributes of one '<node ...>' tag read with a regex (for the readers that do not parse XML)."""
    return dict(_ATTR.findall(tag))
