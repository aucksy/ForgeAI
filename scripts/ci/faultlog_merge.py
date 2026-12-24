#!/usr/bin/env python3
"""Git merge driver for docs/qa/test-faults.jsonl: merges ROW BY ROW (by "id"), not line by line.

Why (21 Dec 2026, 1b chat, about 1 hour of owner wait): the land robot's own "lock ids follow the rebase" commit
changed row TF-192 on land/r1082-panel while main's robot commits changed row TF-196 and appended TF-200/TF-201.
The rows were different, but they sat next to each other, so git's line merge called it a conflict and the robot
landed nothing. Two edits to different rows are never a real conflict.

Rules (O = common base, A = ours, B = theirs):
- a row the same on both sides, or changed on one side only -> that side's row;
- a row changed on both sides in different ways -> conflict (exit 1, the file keeps A);
- a row added on only one side -> kept; added on both sides with the same id but different text -> conflict
  (a real id clash: the chats must renumber);
- a row removed on one side and unchanged on the other -> removed; removed on one and changed on the other -> conflict.
Order: A's rows in A's order, then rows only B has, in B's order.

Used by: .gitattributes (merge=faultlog) + `git config merge.faultlog.driver` (land.yml sets it; a chat may set it
too). Where the driver is not configured, git ignores the attribute and merges lines as before.
Usage: faultlog_merge.py %O %A %B  (writes the result to %A; exit 0 clean, 1 conflict)."""
import json
import sys


def rows(text):
    """PURE. [(id, line)] for every non-blank line; a line that is not JSON or has no id is keyed by its text."""
    out = []
    for line in (text or "").splitlines():
        if not line.strip():
            continue
        try:
            key = json.loads(line).get("id") or line
        except (ValueError, AttributeError):
            key = line
        out.append((key, line))
    return out


def merge(base, ours, theirs):
    """PURE. (merged text, list of conflicting ids)."""
    o, a, b = dict(rows(base)), dict(rows(ours)), dict(rows(theirs))
    order = [k for k, _ in rows(ours)] + [k for k, _ in rows(theirs) if k not in a]
    seen, out, bad = set(), [], []
    for k in order:
        if k in seen:
            continue
        seen.add(k)
        ka, kb, ko = a.get(k), b.get(k), o.get(k)
        if ka == kb:
            pick = ka
        elif ka == ko:
            pick = kb
        elif kb == ko:
            pick = ka
        else:
            bad.append(k)
            pick = ka if ka is not None else kb
        if pick is not None:
            out.append(pick)
    return ("\n".join(out) + "\n") if out else "", bad


def main(argv):
    if len(argv) != 4:
        print(__doc__)
        return 2
    read = lambda p: open(p, encoding="utf-8").read()
    text, bad = merge(read(argv[1]), read(argv[2]), read(argv[3]))
    if bad:
        print("fault log: the same row changed on both sides: " + ", ".join(map(str, bad)), file=sys.stderr)
        return 1
    with open(argv[2], "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
