#!/usr/bin/env python3
"""R-722 + R-723 (owner, 30 Nov 2026): the release's What's new lines follow the rules before anything is built.

    python3 scripts/ci/release_notes_check.py <version, like 0.82.0> <whatsNew.ts> [--strict]

- R-722: at most 5 picked lines (PICKED_LINES_MAX in whatsNew.ts), plus "Stability improvements." only from the
  entry's `stability: true` flag, never typed by hand; and Play's 500 characters hold every line whole
  (play_upload.release_notes cuts whole lines, so a line that does not fit would silently vanish from Play).
- R-723: when the watch app's code changed since the last release tag, the entry owes at least one watch line
  (watch_news.watch_line: "Watch: ...", "Your watch ...", "On your watch, ..."), or the watch's "New on your
  watch" card and the phone's watch pop-up would have nothing to say. A watch line as the watch shows it is
  at most WATCH_MAX_CHARS letters (WatchNews.MAX_CHARS).

--strict (a v* tag): a problem prints ::error:: and stops the release. Otherwise (a manual dry run) it prints
::warning:: and passes, so a dry run still shows everything else.
"""
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from play_upload import STABILITY_LINE, release_notes, whats_new_lines, _STR, _unquote  # noqa: E402
from watch_news import watch_line, watch_shown  # noqa: E402

PICKED_MAX = 5
WATCH_MAX_CHARS = 90
WEAR_DIR = "apps/mobile/android/wear/"
# Paths under the watch app that are not watch code a member would notice: its JVM tests, and the lines file
# the release build itself writes (watch_news.py).
WEAR_NOT_CODE = ("/src/test/", "/src/main/res/values/watch_news.xml")


def _hand_lines(ts_source, version):
    """The entry's typed lines, without the line the stability flag adds. PURE."""
    lines = whats_new_lines(re.sub(r"\bstability:\s*true\b", "stability: false", ts_source), version)
    return [t for t in lines if t.strip()]


def problems(ts_source, version, watch_changed):
    """Every rule `version`'s entry breaks, as plain messages ([] when none). PURE."""
    # A blank line shows nowhere (Play and the app drop it), so it never counts.
    lines = [t for t in whats_new_lines(ts_source, version) if t.strip()]
    if not lines:
        return [f"{version}: no What's new entry, or it has no lines. Add the release's lines to WHATS_NEW_LOG."]
    out = []
    hand = _hand_lines(ts_source, version)
    if len(hand) > PICKED_MAX:
        out.append(
            f"{version}: {len(hand)} lines; keep the {PICKED_MAX} most valuable "
            "(plus stability: true if you want \"Stability improvements.\" last)."
        )
    if any(t.strip().lower().rstrip(".") == STABILITY_LINE.lower().rstrip(".") for t in hand):
        out.append(f"{version}: \"{STABILITY_LINE}\" is typed by hand; delete it and set stability: true instead.")
    notes = release_notes(lines) or ""
    shown = notes.count("\n") + 1 if notes.startswith("• ") else 0
    if shown < len(lines):
        out.append(
            f"{version}: Play's 500 characters hold only {shown} of the {len(lines)} lines whole "
            f"({len(chr(10).join('• ' + ' '.join(t.split()) for t in lines))} characters). Shorten them."
        )
    watch = [t for t in lines if watch_line(t) is not None]
    for t in watch:
        w = watch_shown(t)
        if len(" ".join(w.split())) > WATCH_MAX_CHARS:
            out.append(
                f"{version}: the watch line \"{w}\" is {len(w)} letters on the watch; keep it to {WATCH_MAX_CHARS}."
            )
    if watch_changed and not watch:
        out.append(
            f"{version}: the watch app changed since the last release, but no line is about the watch. "
            "Add one that starts \"On your watch, \" (it shows on the watch's \"New on your watch\" card)."
        )
    return out


def watch_changed(paths):
    """True when any changed path is watch-app code. PURE."""
    for p in paths:
        p = (p or "").strip().replace("\\", "/")
        if p.startswith(WEAR_DIR) and not any(x in p for x in WEAR_NOT_CODE):
            return True
    return False


def versions(ts_source):
    """Every version in WHATS_NEW_LOG, in file order. PURE."""
    start = ts_source.find("WHATS_NEW_LOG")
    src = re.sub(r"(" + _STR + r")|//[^\n]*|/\*.*?\*/", lambda m: m.group(1) or "", ts_source[start:], flags=re.S)
    return [_unquote(m.group(1)) for m in re.finditer(r"\bversion:\s*(" + _STR + r")", src)]


def _key(v):
    return tuple(int(x) for x in re.findall(r"\d+", v)[:3])


def newer(a, b):
    """True when version a is above version b. PURE."""
    return _key(a) > _key(b)


def _git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True, check=False)


def last_release_tag(tags, version):
    """The highest plain release tag (vX.Y.Z, no pre-release) below `version`, or None. By version, not by
    history: some releases were tagged off main (v0.71.0, v0.72.0, v0.77.0), where git describe cannot
    see them and would pick an older tag. PURE."""
    plain = [t.strip() for t in tags if re.fullmatch(r"v\d+\.\d+\.\d+", t.strip())]
    below = [t for t in plain if newer(version, t[1:])]
    return max(below, key=lambda t: _key(t[1:])) if below else None


def changed_since_last_tag(version):
    """(last tag, changed paths) between the last release tag (not this one, not a pre-release) and HEAD;
    (None, []) when there is no earlier tag."""
    r = _git("tag", "--list", "v[0-9]*")
    if r.returncode != 0:
        raise RuntimeError(f"git tag --list failed: {r.stderr.strip()}")
    tag = last_release_tag(r.stdout.splitlines(), version)
    if not tag:
        return None, []
    d = _git("diff", "--name-only", tag, "HEAD")
    if d.returncode != 0:
        raise RuntimeError(f"git diff {tag} HEAD failed: {d.stderr.strip()}")
    return tag, d.stdout.splitlines()


def main(argv):
    args = [a for a in argv[1:] if a != "--strict"]
    strict = "--strict" in argv[1:]
    if len(args) != 2:
        print("usage: release_notes_check.py <version> <whatsNew.ts> [--strict]", file=sys.stderr)
        return 2
    version, src = args[0].strip().lstrip("v"), args[1]
    with open(src, encoding="utf-8") as f:
        ts = f.read()
    tag, paths = changed_since_last_tag(version)
    wc = watch_changed(paths)
    print(f"What's new {version}: last release tag {tag or '(none)'}; watch app changed: {'yes' if wc else 'no'}")
    for t in whats_new_lines(ts, version):
        print(f"  - {t}")
    found = problems(ts, version, wc)
    for p in found:
        print(f"::{'error' if strict else 'warning'}::{p}")
    if not found:
        print("Release notes: OK")
    return 1 if (found and strict) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
