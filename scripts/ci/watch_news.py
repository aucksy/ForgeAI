#!/usr/bin/env python3
"""R-723 (F301, owner 30 Nov 2026): the watch's one-time "New on your watch" card gets its lines from the same
What's new log as the phone (apps/mobile/src/lib/whatsNew.ts). The release build runs this before the watch build
and writes them into the watch app as an Android resource file, with the build's own version name:

    python3 scripts/ci/watch_news.py <version name, like 0.82.0 or 0.82.0-dryrun.4> <whatsNew.ts> <out.xml>

The watch shows the card only when that version equals its own (WatchNews.kt), so lines left from another build
never show. The committed file is empty (render_xml("", [])): a local or CI build without this step shows no card.

Which lines: the version's watch lines (the same rule as watchUpdateCard.ts watchLine: "Watch: ...", or a line
that starts "Your watch" / "On your watch"), shown without a leading "On your watch, " (the card's title already
says it), at most 2, in the log's order.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from play_upload import whats_new_lines  # noqa: E402

MAX_LINES = 2


def watch_line(text):
    """The Python twin of watchUpdateCard.ts watchLine: the line as the phone's watch pop-up shows it, or None
    for a line that is not about the watch. PURE."""
    t = (text or "").strip()
    m = re.match(r"^watch:\s*(.+)$", t, re.I | re.S)
    if m:
        return m.group(1)[:1].upper() + m.group(1)[1:]
    if re.match(r"^(on )?your watch\b", t, re.I):
        return t
    return None


def watch_shown(text):
    """The line as the watch's own card shows it: watch_line, without a leading "On your watch, ". PURE."""
    w = watch_line(text)
    if w is None:
        return None
    m = re.match(r"^on your watch,?\s+(.+)$", w, re.I | re.S)
    if m:
        w = m.group(1)[:1].upper() + m.group(1)[1:]
    return w


def watch_news_lines(ts_source, version):
    """The version's watch lines as the watch shows them, de-duplicated, at most MAX_LINES. PURE."""
    out = []
    for t in whats_new_lines(ts_source, version):
        w = watch_shown(t)
        if w and w not in out:
            out.append(" ".join(w.split()))
    return out[:MAX_LINES]


def escape_res(s):
    """A string as an Android string resource reads it back unchanged. PURE."""
    s = s.replace("\\", "\\\\").replace("'", "\\'").replace('"', '\\"')
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    # A % would read as a format placeholder to the resource compiler.
    s = s.replace("%", "\\%")
    if s[:1] in ("@", "?"):
        s = "\\" + s
    return s


def render_xml(version_name, lines):
    """The watch_news.xml resource file. PURE."""
    items = "".join(f"    <item>{escape_res(t)}</item>\n" for t in lines)
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<!-- R-723: the watch's one-time \"New on your watch\" lines. The release build writes this file\n"
        "     (scripts/ci/watch_news.py); the repo keeps it empty, so other builds show no card. -->\n"
        "<resources>\n"
        f'  <string name="watch_news_version" translatable="false">{escape_res(version_name)}</string>\n'
        '  <string-array name="watch_news" translatable="false">\n'
        f"{items}"
        "  </string-array>\n"
        "</resources>\n"
    )


def main(argv):
    if len(argv) != 4:
        print("usage: watch_news.py <version name> <whatsNew.ts> <out.xml>", file=sys.stderr)
        return 2
    name, src, out = argv[1], argv[2], argv[3]
    m = re.fullmatch(r"v?(\d+\.\d+\.\d+)(?:-.*)?", name.strip())
    if not m:
        print(f"'{name}' is not a version name like 0.82.0 or 0.82.0-dryrun.4", file=sys.stderr)
        return 2
    with open(src, encoding="utf-8") as f:
        lines = watch_news_lines(f.read(), m.group(1))
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(render_xml(name.strip().lstrip("v"), lines))
    print(f"New on your watch ({name}): {len(lines)} line(s)")
    for t in lines:
        print(f"  - {t}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
