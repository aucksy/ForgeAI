#!/usr/bin/env python3
"""R-724 (test only): the watch lock test's helper (.github/workflows/watch-lock.yml).

The phone half (scripts/ci/watch_lock_phone.sh) drives the real QA phone app and, after each step, keeps
what the phone hands the watch: the /forge/workout item waiting in the phone's Wear outbox (U-W2, saved in
forgeai_wear_sync.xml; the phone's Data Layer is switched off, so the item stays there), the lock words the
phone saved (lockTitle / lockText) and the ForgeWear log lines. The watch half (scripts/ci/watch_lock_watch.sh)
writes each item into the watch app's saved state exactly as WatchState.onWorkout saves a /forge/workout item,
opens the watch app, and checks the words on its screen.

Commands:
  phone <forgeai_wear_sync.xml> <step>          print the step's capture as JSON (lock words + workout item)
  phone-check <out-dir>                         the phone checks; writes <out-dir>/phone-facts.md; exit 1 on a fail
  watch-prefs <item.json> <now_ms> [saved_at]   print forgeai_watch.xml for that item (saved_at = "Workout saved")
  words <tree.xml>                              the words on a watch screen (text and spoken labels, | between)
  watch-check <tree.xml> <has|-> <not|->        exit 1 unless every '&&'-joined <has> is on screen and no <not> is
  on-glass <trees> <width> <texts>              R-730: exit 1 unless each '&&'-joined text is a node whose box lies on
                                                the round glass (inside the screen and the circle), not only in the tree;
                                                <trees> is ','-joined (before and after a scroll): any one may show it
  lock-lines                                    R-730: the lock title and its sentences, '&&'-joined (as the watch splits)
"""
from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from xml.sax.saxutils import escape

EXERCISE = "Dumbbell Preacher Curl"
LOCK_TITLE = "MettleUp Plus"  # planWords.ts WATCH_LOCKED.title (PLUS_NAME)
# R-730: three short sentences, one block each on the watch (WatchCopy.lockLines).
LOCK_TEXT = "The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone."  # WATCH_LOCKED.text
UNLOCK_WITHIN_MS = 15_000


def prefs_map(path: str) -> dict:
    """An Android SharedPreferences file as a dict (string, boolean, long, int, float)."""
    try:
        root = ET.parse(path).getroot()
    except (ET.ParseError, OSError):
        return {}
    out: dict = {}
    for el in root:
        name = el.get("name")
        if name is None:
            continue
        if el.tag == "string":
            out[name] = el.text or ""
        elif el.tag == "boolean":
            out[name] = el.get("value") == "true"
        elif el.tag in ("long", "int"):
            out[name] = int(el.get("value", "0"))
        elif el.tag == "float":
            out[name] = float(el.get("value", "0"))
    return out


def phone(path: str, step: str) -> dict:
    p = prefs_map(path)
    workout = None
    try:
        box = json.loads(p.get("outbox") or "{}")
        workout = (box.get("items") or {}).get("/forge/workout")
    except ValueError:
        pass
    return {
        "step": step,
        "prefs_read": bool(p),
        "lockTitle": p.get("lockTitle", ""),
        "lockText": p.get("lockText", ""),
        "workout": workout,
    }


LOG_RE = re.compile(r"^\s*(\d+)\.(\d{3})\s+\d+\s+\d+\s+[VDIWEF]\s+(\S+)\s*:\s?(.*)$")


def log_lines(path: Path) -> list[tuple[int, str]]:
    """`adb logcat -v epoch` lines as (ms, message)."""
    out = []
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return out
    for line in text.splitlines():
        m = LOG_RE.match(line)
        if m:
            out.append((int(m.group(1)) * 1000 + int(m.group(2)), m.group(4)))
    return out


def first(lines: list[tuple[int, str]], since: int, pattern: str) -> tuple[int, str] | None:
    rx = re.compile(pattern)
    for ms, msg in lines:
        if ms >= since and rx.search(msg):
            return ms, msg
    return None


def phone_check(out: str) -> int:
    o = Path(out)
    times = {}
    for line in (o / "phone" / "times.txt").read_text().splitlines():
        k, _, v = line.partition(" ")
        if v.strip().isdigit():
            times[k] = int(v)
    # The whole-test reader (logcat-all.txt) plus every read taken after a step: Maestro clears the log
    # when each flow starts, so no single read after the fact holds it all.
    seen_lines: set[tuple[int, str]] = set()
    for f in [o / "phone" / "logcat-all.txt", o / "phone" / "logcat-end.txt", *sorted((o / "phone").glob("p*-logcat.txt"))]:
        seen_lines.update(log_lines(f))
    logs = sorted(seen_lines)
    cap = {}
    for s in ("p1", "p2", "p3", "p4", "p5"):
        f = o / "items" / f"{s}.json"
        cap[s] = json.loads(f.read_text()) if f.exists() else {}
    rows: list[tuple[str, bool, str]] = []

    def check(name: str, ok: bool, saw: str) -> None:
        rows.append((name, bool(ok), saw))

    def item(s: str) -> dict:
        return cap.get(s, {}).get("workout") or {}

    def show(s: str) -> str:
        w = item(s)
        if not w:
            return "no /forge/workout item in the phone's outbox"
        keys = ("active", "locked", "title", "text", "set", "last", "goal", "saved", "logFlow", "eOn")
        return ", ".join(f"{k}={w.get(k)!r}" for k in keys if k in w)

    order = ["p1", "p2", "p3", "p4", "p5", "end"]
    # P5's clock starts when the phone applies gym Plus (the qa-plan screen's own log line), not when the
    # Maestro flow was started (Maestro takes several seconds to start).
    plan5 = first(logs, times.get("p5", 0), r"\[QA\] member plan") if "p5" in times else None
    if plan5:
        times["p5plan"] = plan5[0]

    def seen(s: str, pattern: str, within: int | None = None) -> tuple[bool, str]:
        t = times.get(s)
        if t is None:
            return False, f"no start time for {s}"
        nxt = order[order.index(s) + 1]
        until = times.get(nxt, 1 << 62)
        hit = first(logs, t, pattern)
        if not hit or hit[0] > until:
            return False, f"no log line /{pattern}/ while {s} ran"
        if within is not None:
            if "p5plan" not in times:
                return False, f"'{hit[1]}' seen, but no '[QA] member plan' line to time it from"
            t = times["p5plan"]
        gap = hit[0] - t
        if within is not None and gap > within:
            return False, f"'{hit[1]}' came {gap} ms after the plan changed (over {within} ms)"
        return True, f"'{hit[1]}' {gap} ms after {'the plan changed' if within is not None else s + ' began'}"

    ex = re.escape(EXERCISE)
    # Step 1, the free month (the baseline): the workout reaches the watch.
    ok, saw = seen("p1", rf"^watch next: {ex} \|")
    check("P1 free month: the phone sends the open workout", ok and item("p1").get("active") is True and item("p1").get("title") == EXERCISE, f"{saw}; item: {show('p1')}")
    # Step 1, Basic mid-workout: nothing locks, the next set still goes to the watch.
    ok, saw = seen("p2", r"^watch next: locked")
    check("P2 Basic mid-workout: no lock is sent while the workout is open", not ok, saw)
    ok, saw = seen("p2", rf"^watch next: {ex} \| Set 3 of 3 \|")
    check("P2 Basic mid-workout: set 2 ticked on Basic still sends set 3", ok, saw)
    check("P2 Basic mid-workout: the phone's saved lock words stay empty", cap["p2"].get("prefs_read") and cap["p2"].get("lockTitle") == "", f"lockTitle={cap['p2'].get('lockTitle')!r}")
    w = item("p2")
    check("P2 Basic mid-workout: the item the watch gets is the open workout", w.get("active") is True and w.get("title") == EXERCISE and w.get("logFlow") is True and w.get("locked") is not True, show("p2"))
    # Step 2, Finish: the lock words are saved; the item the watch gets is the closed, saved workout.
    check("P3 finished: the phone saves the lock words", cap["p3"].get("lockTitle") == LOCK_TITLE and cap["p3"].get("lockText") == LOCK_TEXT, f"lockTitle={cap['p3'].get('lockTitle')!r}, lockText={cap['p3'].get('lockText')!r}")
    w = item("p3")
    check("P3 finished: the item the watch gets is 'closed, saved' (no lock words in it)", w.get("active") is False and w.get("saved") is True and LOCK_TITLE not in str(w.get("title", "")), show("p3"))
    # Step 2, the next workout on Basic: the locked item.
    ok, saw = seen("p4", r"^watch next: locked")
    check("P4 next workout on Basic: the phone sends 'locked'", ok, saw)
    w = item("p4")
    check("P4 next workout on Basic: the item carries the lock words and no sets", w.get("active") is True and w.get("title") == LOCK_TITLE and w.get("text") == LOCK_TEXT and w.get("logFlow") is False and not w.get("set"), show("p4"))
    # R-730: and says it is the lock, so the watch shows its own screen and does no workout work.
    check("P4 next workout on Basic: the item says locked = true", w.get("locked") is True, show("p4"))
    # Step 3, gym Plus: the workout goes to the watch again at once.
    ok, saw = seen("p5", r"^watch lock changed: workout sent again", UNLOCK_WITHIN_MS)
    check(f"P5 gym Plus: the phone sends the workout again within {UNLOCK_WITHIN_MS // 1000} s", ok, saw)
    ok, saw = seen("p5", rf"^watch next: {ex} \|", UNLOCK_WITHIN_MS)
    check(f"P5 gym Plus: the open workout reaches the watch's item within {UNLOCK_WITHIN_MS // 1000} s", ok, saw)
    check("P5 gym Plus: the phone's saved lock words are empty again", cap["p5"].get("prefs_read") and cap["p5"].get("lockTitle") == "", f"lockTitle={cap['p5'].get('lockTitle')!r}")
    w = item("p5")
    check("P5 gym Plus: the item the watch gets is the open workout (not locked)", w.get("active") is True and w.get("title") == EXERCISE and w.get("logFlow") is True and w.get("locked") is not True, show("p5"))

    lines = ["# Phone facts (R-724 watch lock test, phone half)", ""]
    lines.append("What the real QA phone app handed the watch after each step (its Wear outbox, its saved lock words")
    lines.append("and its ForgeWear log lines). The phone's Data Layer is switched off, so each item waits in the outbox.")
    lines.append("")
    for name, ok, saw in rows:
        lines.append(f"- {'PASS' if ok else 'FAIL'}: {name}. Saw: {saw}")
    lines.append("")
    lines.append("## ForgeWear log (watch lines)")
    for ms, msg in logs:
        if msg.startswith("watch next") or msg.startswith("watch lock") or "Data Layer" in msg:
            lines.append(f"- {ms}: {msg}")
    (o / "phone-facts.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    bad = [r for r in rows if not r[1]]
    for name, ok, saw in rows:
        print(f"{'PASS' if ok else 'FAIL'}: {name}. Saw: {saw}")
    return 1 if bad else 0


def x(v: str) -> str:
    return escape(str(v), {'"': "&quot;"})


def watch_prefs(item_path: str, now_ms: int, saved_at: int | None) -> str:
    """forgeai_watch.xml as WatchState.onWorkout leaves it after this /forge/workout item (no rest running)."""
    cap = json.loads(Path(item_path).read_text())
    w = cap.get("workout") or {}
    if not w:
        raise SystemExit(f"{item_path}: no /forge/workout item captured on the phone")
    active = w.get("active") is True
    e_on = active and w.get("eOn") is True

    def s(k: str, keep: bool = True) -> str:
        return str(w.get(k, "")) if keep else ""

    def b(k: str) -> str:
        return "true" if (e_on and w.get(k) is True) else "false"

    def num(k: str, default: str) -> str:
        v = w.get(k)
        return str(int(v)) if e_on and isinstance(v, (int, float)) and not isinstance(v, bool) else default

    def dbl(k: str) -> str:
        try:
            return repr(float(w.get(k))) if e_on and str(w.get(k, "")).strip() else ""
        except ValueError:
            return ""

    rows = [
        f'    <boolean name="active" value="{"true" if active else "false"}" />',
        f'    <long name="workoutAt" value="{now_ms}" />',
        f'    <long name="workoutSeq" value="{now_ms}" />',
        f"    <string name=\"title\">{x(s('title'))}</string>",
        f"    <string name=\"text\">{x(s('text', active))}</string>",
        f"    <string name=\"done\">{x(s('done', active))}</string>",
        f"    <string name=\"set\">{x(s('set', active))}</string>",
        f"    <string name=\"last\">{x(s('last', active))}</string>",
        f"    <string name=\"goal\">{x(s('goal', active))}</string>",
        f"    <string name=\"accent\">{x(s('accent'))}</string>",
        f'    <boolean name="logFlow" value="{"true" if w.get("logFlow") is True else "false"}" />',
        # R-730: WatchState.onWorkout keeps "locked" for an open lock item (absent = an older phone app: false).
        f'    <boolean name="locked" value="{"true" if (active and w.get("locked") is True) else "false"}" />',
        f'    <boolean name="eOn" value="{"true" if e_on else "false"}" />',
        f'    <boolean name="eWOn" value="{b("eWOn")}" />',
        f'    <boolean name="eROn" value="{b("eROn")}" />',
        f"    <string name=\"eW\">{dbl('eW')}</string>",
        f'    <long name="eR" value="{num("eR", "-1")}" />',
        f"    <string name=\"eUnit\">{x(w.get('eUnit', 'kg') if e_on and w.get('eUnit') == 'lb' else 'kg')}</string>",
        f"    <string name=\"eStep\">{dbl('eStep')}</string>",
        f'    <boolean name="eWarm" value="{b("eWarm")}" />',
        f'    <boolean name="eRpe" value="{b("eRpe")}" />',
        f'    <long name="eRest" value="{num("eRest", "0")}" />',
        f'    <boolean name="eWNeed" value="{b("eWNeed")}" />',
        '    <long name="startedAt" value="0" />',
        '    <long name="endsAt" value="0" />',
        f'    <long name="restSeq" value="{now_ms}" />',
        '    <string name="next"></string>',
        '    <boolean name="ringThroughDnd" value="false" />',
        '    <string name="restDone"></string>',
        '    <boolean name="phoneAppSeen" value="true" />',
    ]
    if saved_at is not None:
        rows.append(f'    <long name="savedAt" value="{saved_at}" />')
    return "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n" + "\n".join(rows) + "\n</map>\n"


def words(tree: str) -> list[str]:
    try:
        root = ET.parse(tree).getroot()
    except (ET.ParseError, OSError):
        return []
    out = []
    for el in root.iter():
        for a in ("text", "content-desc"):
            v = (el.get(a) or "").strip()
            if v:
                out.append(v)
    return out


def watch_check(tree: str, has: str, nots: str) -> int:
    said = " | ".join(words(tree))
    miss = [h for h in has.split("&&") if h and h != "-" and h not in said]
    bad = [n for n in nots.split("&&") if n and n != "-" and n in said]
    for h in miss:
        print(f"missing on the watch: '{h}'")
    for n in bad:
        print(f"must not be on the watch: '{n}'")
    return 1 if (miss or bad) else 0


BOUNDS_RE = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")


def lock_lines() -> list[str]:
    """R-730: the lock title and the sentences of LOCK_TEXT, as WatchCopy.lockLines splits them."""
    return [LOCK_TITLE] + [t.strip() for t in re.split(r"(?<=[.!?])\s+", LOCK_TEXT) if t.strip()]


def on_glass(trees: str, width: int, texts: str) -> int:
    """R-730: each text is drawn where the member can read it: its node's box inside the screen and, at its top
    and bottom centre, inside the round glass with a 2 px margin (a line cut by the screen's edge has its box
    clipped to that edge, so it fails). A word check alone passed R-724 while the line was cut on screen."""
    roots = []
    for tree in [t for t in trees.split(",") if t]:
        try:
            roots.append((tree, ET.parse(tree).getroot()))
        except (ET.ParseError, OSError):
            print(f"no screen tree at {tree}")
    if not roots:
        return 1
    c = width / 2.0
    bad = 0
    for want in [t for t in texts.split("&&") if t and t != "-"]:
        seen = []
        ok = False
        for tree, root in roots:
            for el in root.iter():
                if (el.get("text") or "").strip() != want and (el.get("content-desc") or "").strip() != want:
                    continue
                m = BOUNDS_RE.match(el.get("bounds") or "")
                if not m:
                    continue
                l, t, r, b = (int(v) for v in m.groups())
                inside = 0 <= l < r <= width and 0 <= t < b <= width
                cx = (l + r) / 2.0
                round_ok = all(((cx - c) ** 2 + (y - c) ** 2) ** 0.5 <= c - 2 for y in (t, b))
                seen.append(f"[{l},{t}][{r},{b}] in {tree.rsplit('/', 1)[-1]}")
                ok = ok or (inside and round_ok)
        if ok:
            print(f"ON GLASS: '{want}' at {'; '.join(seen)} (screen {width} px)")
        else:
            print(f"OFF GLASS: '{want}' at {'; '.join(seen) or 'nowhere (not a whole line on the watch)'} (screen {width} px)")
            bad += 1
    return 1 if bad else 0


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print(__doc__)
        return 2
    cmd = argv[1]
    if cmd == "phone":
        print(json.dumps(phone(argv[2], argv[3]), indent=1, ensure_ascii=False))
        return 0
    if cmd == "phone-check":
        return phone_check(argv[2])
    if cmd == "watch-prefs":
        saved = int(argv[4]) if len(argv) > 4 and argv[4] else None
        sys.stdout.write(watch_prefs(argv[2], int(argv[3]), saved))
        return 0
    if cmd == "words":
        print(" | ".join(words(argv[2])))
        return 0
    if cmd == "watch-check":
        return watch_check(argv[2], argv[3], argv[4])
    if cmd == "on-glass":
        return on_glass(argv[2], int(argv[3]), argv[4])
    if cmd == "lock-lines":
        print("&&".join(lock_lines()))
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
