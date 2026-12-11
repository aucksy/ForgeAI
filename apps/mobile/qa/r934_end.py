#!/usr/bin/env python3
"""R-934 (6 Dec 2026): on a long page scrolled to its end, the last row ends above the phone's bottom bar.

Usage: r934_end.py <tree file (.xml from uiautomator or .json from maestro hierarchy)> <dumpsys window file> <label>
Passes (exit 0) when the lowest node whose text or spoken label contains <label> ends at or above the top of the
navigation bar. The bar's top comes from `adb shell dumpsys window` (the navigationBars inset source frame). If the bar
cannot be found the check FAILS (it never passes blind). Prints one line either way. Standard library only.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qa_nodes import attrs_of, is_system_ui  # noqa: E402  (R-994, TF-001: Android's own bars are never the app)


def nodes(path):
    """(label, (left, top, right, bottom)) for every node, from either tree format."""
    out = []
    raw = open(path, encoding='utf-8').read()
    if path.endswith('.xml'):
        for m in re.finditer(r'<node [^>]*>', raw):
            n = m.group(0)
            if is_system_ui(attrs_of(n)):
                continue
            lab = ' | '.join(re.findall(r'(?:text|content-desc)="([^"]*)"', n))
            b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
            if b:
                out.append((lab, tuple(int(x) for x in b.groups())))
        return out

    def walk(n):
        a = n.get('attributes', {})
        if is_system_ui(a):
            return  # and its branch: the bar's icons carry no id of their own
        lab = ' | '.join(str(a.get(k, '')) for k in ('text', 'accessibilityText'))
        b = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', str(a.get('bounds', '')))
        if b:
            out.append((lab, tuple(int(x) for x in b.groups())))
        for c in n.get('children', []):
            walk(c)

    walk(json.loads(raw))
    return out


def bar_top(dumpsys):
    """The navigation bar's top edge (px) from `dumpsys window`, or None. Android 11-13 say ITYPE_NAVIGATION_BAR,
    Android 14+ say type=navigationBars; the frame is [left,top][right,bottom]. A bar of zero height counts as none."""
    tops = []
    for m in re.finditer(r'(?:ITYPE_NAVIGATION_BAR|type=navigationBars)[^\n]*?frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\]', dumpsys):
        left, top, right, bottom = (int(x) for x in m.groups())
        if bottom > top and right > left:
            tops.append(top)
    return min(tops) if tops else None


def main():
    tree, dump, label = sys.argv[1], sys.argv[2], sys.argv[3]
    top = bar_top(open(dump, encoding='utf-8', errors='replace').read())
    if top is None:
        print(f'R934 END FAILED: no navigation bar frame in {dump}')
        return 1
    hits = [b for lab, b in nodes(tree) if label in lab]
    if not hits:
        print(f'R934 END FAILED: "{label}" is not on screen')
        return 1
    bottom = max(b[3] for b in hits)
    if bottom > top:
        print(f'R934 END FAILED: "{label}" ends at {bottom} px, under the bottom bar (its top {top} px)')
        return 1
    print(f'R934 END OK: "{label}" ends at {bottom} px, {top - bottom} px above the bottom bar (its top {top} px)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
