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
# R-922 (main chat decision B, 6 Dec 2026): versions that owe NO watch line although watch code changed, each with
# its reason (printed in the release log). Only for a watch change a member has nothing new to read about on the
# watch. Never add a version to skip a real watch feature; the check should learn this case (card R-922 escapes).
WATCH_LINE_NOT_OWED = {
    "0.82.0": (
        "the only watch change since v0.81.0 is the rest card's button renamed from 'Done' to 'Complete set' "
        "(R-910, a77b6fbe6), the same words as the phone; the owner's 5 picked lines stay as he chose them"
    ),
}


# R-765 (A-62, T129): words that name one kind of phone. A line with them is a claim about that kind of phone, so it
# needs a real test on it (deviceFix.proof) before members read it. The member app (PHONE_KIND_WORDS in
# apps/mobile/src/lib/whatsNew.ts) and the admin panel (apps/dashboard/src/crm/logic/whatsNew.ts) keep the same text;
# test_release_notes_check.py checks the three copies agree.
PHONE_KIND_WORDS = (
    r"\b(?:some|certain|older|a few|many|most) (?:android )?(?:phones|watches|devices)\b|\bphones (?:that|which|where)\b|"
    r"\b(?:oppo|oneplus|one plus|samsung|galaxy|xiaomi|redmi|poco|vivo|iqoo|realme|motorola|nokia|pixel|huawei|tecno|infinix|"
    r"iphones?|ipads?|ios|android \d+)\b"
)
_PHONE_KIND = re.compile(PHONE_KIND_WORDS, re.I)
_PROOF_DATE = re.compile(r"^\d{1,2} [A-Z][a-z]{2} \d{4}$")
# Words that say nothing about WHICH phone, so they never make two names match.
_NOT_A_NAME = {"phone", "phones", "android", "and", "the", "some", "with", "watch", "watches", "older", "owner", "owners",
               "real", "cloud", "test", "emulator", "device", "devices", "screen", "home", "safari", "app"}


def names_phone_kind(text):
    """True when the line's words name one kind of phone ("On some phones", "OPPO", "iPhone", "Android 14"). PURE."""
    return bool(_PHONE_KIND.search(text or ""))


def _names(s):
    """The words of a phone's name that tell phones apart ("Android 14" stays one word: "android14")."""
    s = re.sub(r"android (\d+)", r"android\1", (s or "").lower())
    return {w for w in re.findall(r"[a-z0-9]+", s) if len(w) >= 3 and w not in _NOT_A_NAME}


def phone_proof_problem(line):
    """Why this line may not be shown yet (None when it may). `line`: {text, fix_on, device, date, what} with None for a
    missing field (fix_on None = no deviceFix). PURE; the twin of phoneProofProblem in whatsNew.ts."""
    text, on = line.get("text") or "", line.get("fix_on")
    if on is None:
        return (f"\"{text}\" names a kind of phone but has no deviceFix: add deviceFix: {{ on: '<that kind of phone>' }}"
                if names_phone_kind(text) else None)
    if not _names(on):
        return f"\"{text}\": deviceFix.on \"{on}\" names no phone; write the kind, like 'OPPO and OnePlus phones'"
    device, date, what = line.get("device"), line.get("date"), line.get("what")
    if device is None:
        return (f"\"{text}\" is a fix for {on} that was never tested on a real one. Test it on that kind of phone and add "
                "proof: { device, date, what } beside it, or leave the line out")
    if not (_names(on) & _names(device)):
        return f"\"{text}\": the proof was on \"{device}\", not on {on}"
    if not _PROOF_DATE.match((date or "").strip()):
        return f"\"{text}\": the proof's date \"{date}\" needs day, month and year, like '2 Dec 2026'"
    if not (what or "").strip():
        return f"\"{text}\": the proof does not say what was tested"
    return None


def _objects(src):
    """Every { ... } in `src` (comments already removed) that holds its own `text:` key, as its source text with the
    objects inside it kept. String literals never count as braces. PURE."""
    out, stack = [], []
    for m in re.finditer(_STR + r"|[{}]", src):
        tok = m.group(0)
        if tok == "{":
            stack.append((m.start(), []))
        elif tok == "}" and stack:
            start, kids = stack.pop()
            body = src[start:m.end()]
            own = body
            for ks, ke in sorted(kids, reverse=True):
                own = own[: ks - start] + " " * (ke - ks) + own[ke - start:]
            if re.search(r"\btext:\s*(?:" + _STR + ")", own):
                out.append(body)
            if stack:
                stack[-1][1].append((start, m.end()))
    return out


def _field(obj, key):
    m = re.search(r"\b" + key + r":\s*(" + _STR + ")", obj)
    return _unquote(m.group(1)) if m else None


def line_fields(obj):
    """{text, fix_on, device, date, what} of one line object's source. PURE."""
    fix = re.search(r"\bdeviceFix:\s*\{", obj)
    tail = obj[fix.end():] if fix else ""
    return {
        "text": " ".join((_field(obj, "text") or "").split()),
        "fix_on": _field(tail, "on") if fix else None,
        "device": _field(tail, "device") if re.search(r"\bproof:\s*\{", tail) else None,
        "date": _field(tail, "date") if re.search(r"\bproof:\s*\{", tail) else None,
        "what": _field(tail, "what") if re.search(r"\bproof:\s*\{", tail) else None,
    }


def _no_comments(src):
    return re.sub(r"(" + _STR + r")|//[^\n]*|/\*.*?\*/", lambda m: m.group(1) or "", src, flags=re.S)


def phone_problems(ts_source, version):
    """R-765: every line of `version`'s entry that names a kind of phone, or is tagged deviceFix, without a real test on
    that kind of phone. PURE."""
    start = ts_source.find("WHATS_NEW_LOG")
    src = _no_comments(ts_source[max(start, 0):])
    marks = list(re.finditer(r"\bversion:\s*(" + _STR + r")", src))
    for i, m in enumerate(marks):
        if _unquote(m.group(1)) == version:
            block = src[m.end(): marks[i + 1].start() if i + 1 < len(marks) else len(src)]
            found = (phone_proof_problem(line_fields(o)) for o in _objects(block))
            return [f"{version}: {p}." for p in found if p]
    return []


def untagged_phone_lines(ts_source):
    """R-765, every push: the texts in a What's new file (member app or admin panel) that name a kind of phone with no
    deviceFix, or carry a broken proof. A tagged line with no proof is fine here: the app hides it until proven. PURE."""
    out = []
    for o in _objects(_no_comments(ts_source)):
        f = line_fields(o)
        p = phone_proof_problem(f)
        if p and not (f["fix_on"] is not None and f["device"] is None and _names(f["fix_on"])):
            out.append(p)
    return out


def ts_phone_words(ts_source):
    """The PHONE_KIND_WORDS text a What's new file keeps (its String.raw parts joined), or None. PURE."""
    m = re.search(r"PHONE_KIND_WORDS\s*=\s*((?:String\.raw`[^`]*`\s*\+?\s*)+)", ts_source)
    return "".join(re.findall(r"String\.raw`([^`]*)`", m.group(1))) if m else None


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
    if watch_changed and not watch and version not in WATCH_LINE_NOT_OWED:
        out.append(
            f"{version}: the watch app changed since the last release, but no line is about the watch. "
            "Add one that starts \"On your watch, \" (it shows on the watch's \"New on your watch\" card)."
        )
    # R-765: the app hides an unproven phone fix, but Play, whats-new.json, our feed and the watch read this entry as
    # written, so the release stops instead.
    out.extend(phone_problems(ts_source, version))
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
    if wc and version in WATCH_LINE_NOT_OWED:
        print(f"Watch line not owed for {version}: {WATCH_LINE_NOT_OWED[version]}")
    found = problems(ts, version, wc)
    for p in found:
        print(f"::{'error' if strict else 'warning'}::{p}")
    if not found:
        print("Release notes: OK")
    return 1 if (found and strict) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
