#!/usr/bin/env python3
"""R-698 G5 (6 Dec 2026, feel review finding 2): at the largest text the coach note in the Push-Up target box pushed
the set row below the bottom bar, so a member between sets had to scroll to reach the reps box.

Usage: r698_row.py <tree file (.xml from uiautomator or .json from maestro hierarchy)> <exercise name>
Passes (exit 0) when the row's reps box "<exercise> set 1 reps" is on screen and its top sits above the top of the
"Log a set to finish" bar. Prints one line either way. Standard library only.
"""
import json
import re
import sys


def nodes(path):
    """(label, (left, top, right, bottom)) for every node, from either tree format."""
    out = []
    raw = open(path, encoding='utf-8').read()
    if path.endswith('.xml'):
        for m in re.finditer(r'<node [^>]*>', raw):
            n = m.group(0)
            lab = ' | '.join(re.findall(r'(?:text|content-desc)="([^"]*)"', n))
            b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
            if b:
                out.append((lab, tuple(int(x) for x in b.groups())))
        return out

    def walk(n):
        a = n.get('attributes', {})
        lab = ' | '.join(str(a.get(k, '')) for k in ('text', 'accessibilityText'))
        b = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', str(a.get('bounds', '')))
        if b:
            out.append((lab, tuple(int(x) for x in b.groups())))
        for c in n.get('children', []):
            walk(c)

    walk(json.loads(raw))
    return out


def main():
    path, name = sys.argv[1], sys.argv[2]
    ns = nodes(path)
    row = [b for lab, b in ns if re.search(rf'(^|\| ){re.escape(name)} set 1 reps( \||$)', lab)]
    bar = [b for lab, b in ns if 'Log a set to finish' in lab or 'Finish workout' in lab]
    if not bar:
        print(f'R698 ROW FAILED: no bottom bar found in {path}')
        return 1
    bar_top = min(b[1] for b in bar)
    if not row:
        print(f'R698 ROW FAILED: "{name} set 1 reps" is not on screen (pushed below the bar at top {bar_top})')
        return 1
    top, bottom = row[0][1], row[0][3]
    if top >= bar_top:
        print(f'R698 ROW FAILED: the set row starts at {top}, under the bar top {bar_top}')
        return 1
    whole = 'whole row visible' if bottom <= bar_top else f'row cut by the bar ({bottom - bar_top} px under it)'
    print(f'R698 ROW OK: the set row starts at {top}, above the bar top {bar_top}; {whole}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
