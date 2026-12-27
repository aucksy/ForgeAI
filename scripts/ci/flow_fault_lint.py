#!/usr/bin/env python3
"""Phone-test fault lint (R-886 and R-891, owner rule 4 Dec 2026: "a red test must mean a real bug").

Each rule below is a mistake a phone-test flow really made, that turned a release run red while the app was right
(card run_faults "test"). A lesson note alone does not stop the next one; this lint does. It reads every flow in
apps/mobile/qa/*.yaml (and run-device-qa.sh for the last rule) and fails CI on:

  loose-negative   (R-886, UATR358B, run 47260707437) a NEGATIVE check (assertNotVisible, a wait for notVisible,
                   a 'when: notVisible') whose text is only a number, maybe with a unit ('.*1,020 kg.*'). The
                   screen shows computed numbers elsewhere (the workout's running total 'N kg lifted', charts), so
                   the same number can appear in a correct line and the check fails while the app is right. Name the
                   words of the line you mean ('.*in one workout.*1,020 kg.*'), or, when the number must show
                   NOWHERE on purpose (a phone number, a body weight: privacy), say so in '# loose-ok: <reason>'.
  blind-swipe      (R-886, W4B run 47260738605, and v0290-l) fast vertical swipes (under 1000 ms) repeated in one
                   direction, then a bare check: a fling can carry the page past the line in either direction. Swipe
                   slowly and both ways, or put the check through sub-see / sub-find; a group that really must be
                   fast and one-way (to the very top, a gesture under test) says why in '# swipe-ok: <reason>'.
  neighbour-in-view (R-886, uat-rel-4-workout run 47260726836) '# in-view: ... the line found just above': a
                   neighbour that was in view a moment ago does not keep this line in view (the page moved on to the
                   next card). Use the scroll helper; no waiver.
  second-record    (R-886, gate-anim runs 47260695427 / 47281418594) a POSITIVE check of the 'New record' pop-up
                   right after set 2 or later, while nothing shows the earlier sets were NOT records. Since R-362 an
                   exercise gets ONE pop-up per workout, on its first record set; a later record set shows the medal
                   only. Check the pop-up after the first record set, or put an 'assertNotVisible: "New record.*"'
                   after the earlier set, or say why the earlier sets cannot be records in '# first-record: <reason>'.
  standin-restart  (R-891, run 47265635214) a QA stand-in answer for Find my gym (mettleup://qa-plan?find=found or
                   none) lives in the app's memory only. A restart after it is set (launchApp, stopApp, killApp,
                   clearState in a flow or its sub-flows, or a kill in run-device-qa.sh) drops it, and Verify then
                   opens a real WhatsApp check. Set the answer after the restart.

  merged-label     (R-998, run 48864549025) an iPhone flow (ios-*.yaml) matches one text of a tappable row EXACTLY
                   ('^A MettleUp backup$' or a bare "A MettleUp backup"), while the row also shows other text (a
                   hint, a subtitle). iPhone reads a tappable row as ONE label, "A MettleUp backup, <hint>", so the
                   exact match never finds it while the app is right. The rows come from the app code: a tag with
                   onPress and two or more text props (label, title, hint, subtitle, ...), or a Pressable /
                   Touchable with two or more <Text> inside. Match the start ('^A MettleUp backup.*'), or say why
                   this element is read alone in '# merged-ok: <reason>'.

  saved-line-tap   (R-1099, UATR637, runs 49954309278 / 50559372884) a tap on anything but Undo while a timed
                   "... saved" line (it shows 6 s, with Undo) may still be up: the line lifts what sits above it
                   (the rest bar) and drops it when it goes, so a tap aimed with the line up lands on the empty gap
                   while the app is right. Wait for the line to go first (extendedWaitUntil notVisible: <the same
                   text>), or say why nothing moves in '# saved-ok: <reason>' (the waiver also ends the watch on
                   that line).
  tick-under-bar   (TF-460, run 52024725096; R-943, run 48081111780; run 47042792015) on the iPhone a scroll can leave
                   a set's tick under the top bar, where it still counts as visible; the round help button is on the
                   same place, so the tap opens "Help and feedback" while the app is right. From the second tick on,
                   and in every repeat, tap only a tick 'below: "This workout so far: .*"' (that line is there after
                   the first working set), or say why the page cannot move in '# tick-ok: <reason>'.
  countdown-loop   (R-1099, TF-120, run 49940427270) a repeat whose while reads the rest countdown ('seconds left')
                   holds more than 2 s of optional waits a round (with the sub-flows it calls): each is spent in full
                   when its thing does not show, and the 90 s rest ran out before the loop saw 39 s. Waiver
                   '# loop-ok: <reason>'.
  inuse-late       (R-1099, TF-119, run 49861271417) outside a loop, the iPhone In use close step (2 s look) right
                   before a read or tap of the rest bar, with no optional 5 s wait for In use just before the step: on
                   a slow simulator In use opens later and covers 'Skip rest'. Waiver '# inuse-ok: <reason>'; today's
                   hits are counted in INUSE_KNOWN and may only go down.
  inside-start     (R-1131, F481 and F483) a flow opens an inside state of a join page by a link (mettleup://find-gym,
                   verify-gym, shop, j/ or c/ with from=), so it never walks how a member gets there; both faults were
                   "proven" that way. Waiver '# inside-ok: <reason>' for a look at the page only. The table of every
                   start of a join, docs/system-map/join-starts.json, is read too: each row names a proof flow that
                   exists, or the group that will write it ("waits"). For a row that starts outside the app the flow
                   holds no such link (waiver or not) and starts from a new phone; for S02 the app is also closed
                   after the gym's link and opened from its icon.
  env-name         (R-1154, 25 Dec 2026) a step calls a sub-flow and passes a name that the sub-flow never reads
                   ('ID:' to sub-see-id.yaml, which reads FIND), or leaves out a name it reads that nobody sets.
                   The sub-flow then looks for nothing the app has, and the run is red while the app is right. Pass
                   the names that stand as ${NAME} in the sub-flow. Old hits stand in ENV_KNOWN with their reason.

  centre-hurry     (R-1334, TF-443, run 51852237836) a must-pass scrollUntilVisible with centerElement: true and less
                   than 40 s. A line near the end of a page or sheet can never come to the middle. Maestro then takes
                   it as found only at its sixth look, and a slow phone had time for four looks in 15 s: red, while
                   the line was in full view. Give it 40 s (it costs nothing when the line is found), or look with
                   sub-see.yaml when the middle does not matter. No waiver.

  save-hurry       (R-1334, TF-442, run 51852247207) a QA link that SAVES something (mettleup://qa-videos, qa-referrer,
                   qa-draft, qa-backup, qa-update, qa-plan with desk= or deskNext=), then a restart, with less than 5 s
                   of optional waits and no tap between them. Nothing on the screen says that the save is done, so a
                   slow machine closes the app first. Put a pause of 5 s before the restart, or say what on the screen
                   proves the save in '# saved-by: <reason>' right above the link.

  early-swipe      (R-1334, TF-444, run 51879628308) a scrollUntilVisible right after the tap on "Start training", the
                   last tap of the setup. On a slow machine the next page is not drawn yet, so the look swipes, and the
                   page comes up already moved down: what stands at its top is out of sight for the next steps. Wait
                   for the page first (extendedWaitUntil on its first words), then look down. No waiver.

A waiver comment sits on the comment lines right above the command (or above the first swipe of a group) and must
give a reason of at least three words.

Run: python3 scripts/ci/flow_fault_lint.py [--list]       (exit 1 on any finding)
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_flow_fault_lint.py'
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lint_files  # noqa: E402  (R-1099 12a A5.1: --files / LINT_FILES = just the changed flows)

import yaml

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
SRC = ROOT / "apps" / "mobile" / "src"
SHELL = QA / "run-device-qa.sh"
STARTS = ROOT / "docs" / "system-map" / "join-starts.json"
SKIP = {"scrollable-screens.yaml"}


class Cmd:
    """One Maestro command, flattened in run order. depth > 0 = inside a runFlow / repeat / retry block."""

    def __init__(self, name, val, line, file, depth, parent=None):
        self.name, self.val, self.line, self.file, self.depth, self.parent = name, val, line, file, depth, parent

    def __repr__(self):
        return f"{self.file}:{self.line} {self.name}"


def _load(node):
    return node.value if isinstance(node, yaml.ScalarNode) else yaml.safe_load(yaml.serialize(node))


def parse(text: str, file: str = "flow.yaml") -> list[Cmd] | None:
    """Every command of a flow, nested blocks inline (after their parent), in order. None = does not parse."""
    try:
        docs = list(yaml.compose_all(text))
    except yaml.YAMLError:
        return None  # flow_scroll_lint already fails CI on a flow that does not parse
    if not docs or not isinstance(docs[-1], yaml.SequenceNode):
        return []
    out: list[Cmd] = []

    def walk(seq, depth, parent):
        for item in seq.value:
            if isinstance(item, yaml.ScalarNode):
                out.append(Cmd(item.value, None, item.start_mark.line + 1, file, depth, parent))
                continue
            if not isinstance(item, yaml.MappingNode):
                continue
            for k, v in item.value:
                c = Cmd(k.value, _load(v), item.start_mark.line + 1, file, depth, parent)
                out.append(c)
                if k.value in ("runFlow", "repeat", "retry") and isinstance(v, yaml.MappingNode):
                    for kk, vv in v.value:
                        if kk.value == "commands" and isinstance(vv, yaml.SequenceNode):
                            walk(vv, depth + 1, c)

    walk(docs[-1], 0, None)
    return out


def comment_above(lines: list[str], line_no: int, tag: str) -> str | None:
    """The reason of a '# <tag>: reason' comment on the comment lines right above line_no (1-based), else None."""
    j = line_no - 2
    while j >= 0 and lines[j].strip().startswith("#"):
        m = re.search(r"#\s*" + re.escape(tag) + r":(.*)", lines[j])
        if m:
            return m.group(1).strip()
        j -= 1
    return None


def waived(lines, line_no, tag) -> bool:
    r = comment_above(lines, line_no, tag)
    return r is not None and len(r.split()) >= 3


def text_target(val):
    if isinstance(val, str):
        return val
    if isinstance(val, dict):
        t = val.get("text")
        return t if isinstance(t, str) else None
    return None


# ------------------------------------------------------------------ loose-negative

NUMBER_ONLY = re.compile(
    r"^(?:\.\*)?\^?(?:\\b)?\s*\d[\d,.\s]*(?:\s*(?:kg|kgs|lb|lbs|reps?|sets?|%|km|mi|cm|in))?\s*(?:\\b)?\$?(?:\.\*)?$",
    re.I)


def number_only(t: str) -> bool:
    """'.*1,020 kg.*', '.*\\b38 kg.*', '.*98765.*' -> True; '.*in one workout.*1,020 kg.*' -> False. A text Maestro
    matches whole ('765 kg', '^38$') is not loose: only a pattern open on a side ('.*') can match inside a longer
    line such as the running total. A list number ('7\\. .*', a What's new line) is not a count. PURE."""
    raw = t.strip()
    if not (raw.startswith(".*") or raw.endswith(".*")):
        return False
    if re.match(r"^\^?\d+\\\.\s", raw):
        return False
    s = raw.replace("\\.", ".").replace("\\s", " ")
    return bool(NUMBER_ONLY.match(s)) and any(ch.isdigit() for ch in s)


def negative_targets(c: Cmd):
    if c.name == "assertNotVisible":
        t = text_target(c.val)
        if t:
            yield t
    elif c.name == "extendedWaitUntil" and isinstance(c.val, dict):
        t = text_target(c.val.get("notVisible"))
        if t:
            yield t
    if isinstance(c.val, dict) and isinstance(c.val.get("when"), dict):
        t = text_target(c.val["when"].get("notVisible"))
        if t:
            yield t


def loose_negatives(cmds, lines, file):
    out = []
    for c in cmds:
        for t in negative_targets(c):
            if number_only(t) and not waived(lines, c.line, "loose-ok"):
                out.append(f"{file}:{c.line}: loose-negative: '{t}' is only a number; a correct computed line "
                           f"(a running total, a chart) can show it too. Name the words of the line, or "
                           f"'# loose-ok: <why it must show nowhere>'")
    return out


# ------------------------------------------------------------------ blind-swipe

def _pct(v):
    try:
        return float(str(v).strip().rstrip("%"))
    except ValueError:
        return None


def swipe_dir(val) -> tuple[str | None, int]:
    """('down'|'up'|None for horizontal or unknown, duration ms) of one swipe command. 'down' = finger moves up the
    screen (the page moves on, further down). PURE."""
    if not isinstance(val, dict):
        return None, 400
    dur = val.get("duration", 400)
    try:
        dur = int(dur)
    except (TypeError, ValueError):
        dur = 400
    d = str(val.get("direction", "")).upper()
    if d in ("UP", "DOWN"):
        return ("down" if d == "UP" else "up"), dur
    if d in ("LEFT", "RIGHT"):
        return None, dur
    s, e = val.get("start"), val.get("end")
    if isinstance(s, str) and isinstance(e, str) and "," in s and "," in e:
        sx, sy = (_pct(p) for p in s.split(",", 1))
        ex, ey = (_pct(p) for p in e.split(",", 1))
        if None in (sx, sy, ex, ey):
            return None, dur
        if abs(ey - sy) <= abs(ex - sx):
            return None, dur
        if sy <= 3 or sy >= 97 or sx <= 3 or sx >= 97:
            return None, dur  # an edge gesture under test (the notification shade, the back edge), not a scroll
        return ("down" if ey < sy else "up"), dur
    return None, dur


def swipe_step(c: Cmd, cmds: list[Cmd], i: int):
    """When cmds[i] is a swipe, or a runFlow/repeat block holding only swipes and waits: (directions, fast, times,
    index after the block). Else None."""
    if c.name == "swipe" and c.depth == 0:
        d, dur = swipe_dir(c.val)
        return ({d} if d else set()), dur < 1000, 1, i + 1, False
    if c.name in ("runFlow", "repeat") and isinstance(c.val, dict) and c.val.get("commands") is not None:
        inner = []
        j = i + 1
        while j < len(cmds) and cmds[j].depth > c.depth:
            inner.append(cmds[j])
            j += 1
        top = [x for x in inner if x.depth == c.depth + 1]
        if not top or any(x.name not in ("swipe", "waitForAnimationToEnd", "scroll") for x in top):
            return None
        sw = [x for x in top if x.name == "swipe"]
        if not sw:
            return None
        dirs, fast = set(), True
        for x in sw:
            d, dur = swipe_dir(x.val)
            if d:
                dirs.add(d)
            fast = fast and dur < 1000
        times = 1
        if c.name == "repeat":
            times = int(c.val.get("times", 2) or 2) if str(c.val.get("times", "2")).isdigit() else 2
        cond = c.val.get("while") if c.name == "repeat" else c.val.get("when")
        guarded = isinstance(cond, dict) and cond.get("notVisible") is not None
        return dirs, fast, times * len(sw), j, guarded
    return None


HELPERS = ("sub-see.yaml", "sub-see-id.yaml", "sub-find.yaml", "xc-sub-find.yaml", "xj-sub-find.yaml")


def is_helper(c: Cmd) -> bool:
    return (c.name == "runFlow" and isinstance(c.val, dict)
            and os.path.basename(str(c.val.get("file", ""))) in HELPERS) or c.name == "scrollUntilVisible"


def bare_check(c: Cmd) -> bool:
    if c.name == "assertVisible":
        return True
    return c.name == "extendedWaitUntil" and isinstance(c.val, dict) and c.val.get("visible") is not None \
        and c.val.get("optional") is not True


def blind_swipes(cmds, lines, file):
    out = []
    i = 0
    top = [c for c in cmds]
    while i < len(top):
        c = top[i]
        if c.depth != 0:
            i += 1
            continue
        st = swipe_step(c, top, i)
        if not st:
            i += 1
            continue
        first = c
        dirs, fast, count, guarded = set(st[0]), st[1], st[2], st[4]
        j = st[3]
        while j < len(top):
            nxt = swipe_step(top[j], top, j) if top[j].depth == 0 else None
            if not nxt:
                if top[j].depth == 0 and top[j].name == "waitForAnimationToEnd":
                    j += 1
                    continue
                break
            dirs |= nxt[0]
            fast = fast and nxt[1]
            count += nxt[2]
            guarded = guarded or nxt[4]
            j = nxt[3]
        after = next((x for x in top[j:] if x.depth == 0), None)
        # Swipes TO THE TOP of a page, unguarded, are out of scope (a fling stops at the top, and the top is
        # what the check wants). A search (guarded by 'notVisible: <line>') or swipes down into the page can pass it.
        if (fast and count >= 2 and len(dirs) == 1 and (guarded or "down" in dirs)
                and after is not None and bare_check(after)
                and not waived(lines, first.line, "swipe-ok")):
            out.append(f"{file}:{first.line}: blind-swipe: {count} fast {next(iter(dirs))} swipes (under 1000 ms, "
                       f"one way), then a bare check at line {after.line}: a fling can pass the line. Swipe slowly "
                       f"and both ways, or check through sub-see; or '# swipe-ok: <reason>'")
        i = max(j, i + 1)
    return out


# ------------------------------------------------------------------ neighbour-in-view

# A claim that rests on ANOTHER line, box or button seen, found or tapped a moment before. "The top of the page,
# brought back just above" (after a swipe to the top) is not this: the top of a page cannot scroll away up.
NEIGHBOUR = re.compile(r"(?i)\b(line found|found just (above|below)|seen just (above|below)|"
                       r"line just (tapped|found|seen)|same \w+( \w+)? as the (line|one)|"
                       r"the line just (above|below)|sits just (above|below) the|next to the line)\b")


def neighbour_in_view(lines, file):
    out = []
    for n, s in enumerate(lines, 1):
        m = re.search(r"#\s*in-view:(.*)", s)
        if m and NEIGHBOUR.search(m.group(1)) and not _optional_below(lines, n):
            out.append(f"{file}:{n}: neighbour-in-view: '{m.group(1).strip()}' rests on a neighbour line; the page "
                       f"can move after it. Put the check through sub-see")
    return out


def _optional_below(lines, n) -> bool:
    """The command under the comment at line n (1-based) is optional: it cannot turn a run red."""
    j = n
    while j < len(lines) and lines[j].strip().startswith("#"):
        j += 1
    if j >= len(lines) or not lines[j].lstrip().startswith("- "):
        return False
    ind = len(lines[j]) - len(lines[j].lstrip())
    k = j + 1
    while k < len(lines) and (not lines[k].strip() or len(lines[k]) - len(lines[k].lstrip()) > ind):
        if re.match(r"^\s*optional:\s*true\b", lines[k]):
            return True
        k += 1
    return False


# ------------------------------------------------------------------ second-record

POPUP = re.compile(r"^\^?New record(?!s)")
SET_N = re.compile(r"\bset (\d+)\b")


def tick_set(c: Cmd) -> int | None:
    """The set number a command ticks complete, else None."""
    if c.name == "tapOn":
        t = text_target(c.val) or ""
        if "complete" in t:
            m = SET_N.search(t)
            return int(m.group(1)) if m else None
    if c.name == "runFlow" and isinstance(c.val, dict):
        f = os.path.basename(str(c.val.get("file", "")))
        env = c.val.get("env") or {}
        if "tick" in f or re.search(r"-set\.yaml$", f):
            if str(env.get("N", "")).isdigit():
                return int(env["N"])
            m = SET_N.search(str(env.get("WHO", "")))
            if m:
                return int(m.group(1))
    return None


def positive_popup(c: Cmd) -> str | None:
    t = None
    if c.name == "assertVisible":
        t = text_target(c.val)
    elif c.name == "extendedWaitUntil" and isinstance(c.val, dict) and c.val.get("optional") is not True:
        t = text_target(c.val.get("visible"))
    return t if t and POPUP.search(t) else None


def negative_popup(c: Cmd) -> bool:
    return any(POPUP.search(t) for t in negative_targets(c))


def second_records(cmds, lines, file):
    out = []
    last_tick = None
    ticks_seen = 0
    negative_after_tick = False
    for c in cmds:
        n = tick_set(c)
        if n is not None:
            last_tick, ticks_seen = n, ticks_seen + 1
            continue
        if negative_popup(c) and ticks_seen:
            negative_after_tick = True
        t = positive_popup(c)
        if t and last_tick is not None and last_tick >= 2 and not negative_after_tick \
                and not waived(lines, c.line, "first-record"):
            out.append(f"{file}:{c.line}: second-record: waits for the '{t}' pop-up after set {last_tick}, but "
                       f"nothing shows the earlier sets were not records (R-362: one pop-up per exercise per "
                       f"workout). Check after the first record set, assertNotVisible 'New record.*' after the "
                       f"earlier set, or '# first-record: <why the earlier sets are not records>'")
    return out


# ------------------------------------------------------------------ standin-restart

FIND_SET = re.compile(r"qa-plan\?[^\"' ]*\bfind=([A-Za-z${}_]+)")


def restart(c: Cmd) -> bool:
    if c.name in ("stopApp", "killApp", "clearState"):
        return True
    if c.name == "launchApp":
        return not (isinstance(c.val, dict) and c.val.get("stopApp") is False)
    return False


def find_op(c: Cmd) -> str | None:
    """'set' / 'off' when the command is an openLink of a qa-plan find= stand-in, else None."""
    if c.name != "openLink":
        return None
    link = c.val if isinstance(c.val, str) else (c.val or {}).get("link", "") if isinstance(c.val, dict) else ""
    m = FIND_SET.search(str(link))
    if not m:
        return None
    return "off" if m.group(1) == "off" else "set"


def inline(name: str, qa: Path, seen=None, depth=0) -> list[Cmd]:
    """A flow's commands with its sub-flow files inlined (run order), for restart questions."""
    seen = seen or set()
    p = qa / name
    if depth > 5 or name in seen or not p.is_file():
        return []
    seen = seen | {name}
    cmds = parse(p.read_text(encoding="utf-8"), name) or []
    out = []
    for c in cmds:
        out.append(c)
        if c.name == "runFlow":
            f = c.val if isinstance(c.val, str) else (c.val or {}).get("file") if isinstance(c.val, dict) else None
            if isinstance(f, str) and "$" not in f and (c.val.get("commands") is None if isinstance(c.val, dict) else True):
                out.extend(inline(os.path.basename(f), qa, seen, depth + 1))
    return out


def standin_in_flow(cmds, file):
    """Inside one (inlined) flow: a restart while a stand-in is set, with no new stand-in set after it."""
    out = []
    armed = False
    for i, c in enumerate(cmds):
        op = find_op(c)
        if op:
            armed = op == "set"
            continue
        if armed and restart(c):
            nxt = next((find_op(x) for x in cmds[i + 1:] if find_op(x)), None)
            if nxt != "set":
                out.append(f"{file}: standin-restart: {c.file}:{c.line} {c.name} restarts the app after the QA "
                           f"stand-in answer (qa-plan find=) was set; it lives in memory only. Set it after the restart")
            armed = False
    return out


def first_restart_before_find(cmds) -> Cmd | None:
    for c in cmds:
        if find_op(c):
            return None
        if restart(c):
            return c
    return None


SH_FIND = re.compile(r"qa-plan\?[^\"' ]*\bfind=([A-Za-z${}_]+)")
SH_FLOW = re.compile(r"(?:uat_flow\s+\S+\s+|\$QA_DIR/)([\w.-]+\.yaml)")


# The APP stopped (not Maestro's own driver: free_maestro force-stops dev.mobile.maestro, which keeps the app).
APP_STOP = re.compile(r"(?:force-stop|am kill|pm clear)\s+[\"']?(?:\$\{?PKG\}?|com\.mettleup\S*)")


def killers(sh: str) -> set[str]:
    """Shell functions whose body stops the app (force-stop, am kill, pm clear)."""
    out = set()
    for m in re.finditer(r"(?ms)^([A-Za-z_]\w*)\(\)\s*\{(.*?)^\}", sh):
        # The maestro() wrapper stops the app only to retry a flow that did not START on the home tabs (R-884);
        # a normal run never reaches that line.
        if m.group(1) != "maestro" and APP_STOP.search(m.group(2)):
            out.add(m.group(1))
    return out


def standin_in_shell(sh: str, qa: Path, file="run-device-qa.sh"):
    out = []
    kill = killers(sh)
    kill_re = re.compile(r"(?:^|[\s;&|(])(" + "|".join(map(re.escape, sorted(kill))) + r")\b") if kill else None
    armed_at = None
    for n, line in enumerate(sh.splitlines(), 1):
        s = line.strip()
        if s.startswith("#"):
            continue
        m = SH_FIND.search(s)
        if m:
            armed_at = None if m.group(1) == "off" else n
            continue
        if armed_at is None:
            continue
        if APP_STOP.search(s) or (kill_re and kill_re.search(s)):
            out.append(f"{file}:{n}: standin-restart: the app is stopped while the QA stand-in answer set at line "
                       f"{armed_at} is still wanted; set it after the stop")
            armed_at = None
            continue
        fm = SH_FLOW.search(s)
        if fm:
            r = first_restart_before_find(inline(fm.group(1), qa))
            if r is not None:
                out.append(f"{file}:{n}: standin-restart: {fm.group(1)} restarts the app ({r.file}:{r.line} "
                           f"{r.name}) before it uses the QA stand-in answer set at line {armed_at}; the answer "
                           f"lives in memory only. Set it inside the flow, after the restart")
                armed_at = None
    return out


# ------------------------------------------------------------------ merged-label (R-998)

TEXT_PROPS = ("label", "title", "hint", "subtitle", "sub", "description", "detail", "caption", "body", "note")
_PROP = re.compile(r"\b(" + "|".join(TEXT_PROPS) + r")=(\{[^{}]*\}|\"[^\"]*\"|'[^']*')")
_LIT = re.compile(r"""^\{?\s*(['"`])([^'"`$]+)\1\s*\}?$""")
_KEYREF = re.compile(r"^\{\s*([A-Z][A-Z0-9_]*)\.(\w+)\s*\}$")
_KEYDEF = re.compile(r"""^\s*(\w+)\s*:\s*(['"`])([^'"`$\n]+)\2\s*,?\s*(?://.*)?$""", re.M)
_OBJDEF = re.compile(r"\bconst\s+([A-Z][A-Z0-9_]*)\b[^=\n]*=\s*\{")
_TAG = re.compile(r"<([A-Z][\w.]*)\b")
_TOUCH = ("Pressable", "TouchableOpacity", "TouchableHighlight", "TouchableWithoutFeedback")
_TEXT_CHILD = re.compile(r"<Text\b[^>]*>\s*(\{[^{}]*\}|[^<{]+?)\s*</Text>")


def _tag_end(src: str, start: int) -> int:
    """Index just past the '>' that closes the opening tag starting at src[start] ('<'), braces respected."""
    depth, i, q = 0, start, None
    while i < len(src):
        ch = src[i]
        if q:
            if ch == q and src[i - 1] != "\\":
                q = None
        elif src.startswith("//", i) and depth > 0:
            i = src.find("\n", i)
            if i == -1:
                return len(src)
            continue
        elif src.startswith("/*", i):
            i = src.find("*/", i)
            if i == -1:
                return len(src)
            i += 2
            continue
        elif ch in "'\"`":
            q = ch
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
        elif ch == ">" and depth == 0:
            return i + 1
        i += 1
    return len(src)


def _top_level(head: str) -> str:
    """The opening tag with every {...} that holds JSX or nested braces blanked to {}: only the tag's OWN props stay
    (a Screen's right={<HeaderButton label=... onPress=... />} is not the Screen's label)."""
    out, i = [], 0
    while i < len(head):
        if head[i] == "{":
            depth, j = 0, i
            while j < len(head):
                if head[j] == "{":
                    depth += 1
                elif head[j] == "}":
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            group = head[i:j + 1]
            inner = group[1:-1]
            out.append(group if ("<" not in inner and "{" not in inner and "=>" not in inner) else "{}")
            i = j + 1
            continue
        out.append(head[i])
        i += 1
    return "".join(out)


def _words(val: str, objs: dict[str, dict[str, str]]) -> set[str]:
    val = val.strip()
    m = _LIT.match(val)
    if m:
        return {m.group(2).strip()}
    m = _KEYREF.match(val)
    if m and m.group(2) in objs.get(m.group(1), {}):
        return {objs[m.group(1)][m.group(2)]}
    return set()


def _word_objects(texts) -> dict[str, dict[str, str]]:
    """Words objects in UPPER_CASE (const START_WORDS = { fromBackup: 'A MettleUp backup', ... }): name -> key -> text."""
    objs: dict[str, dict[str, str]] = {}
    for t in texts:
        for m in _OBJDEF.finditer(t):
            depth, i = 0, m.end() - 1
            while i < len(t):
                if t[i] == "{":
                    depth += 1
                elif t[i] == "}":
                    depth -= 1
                    if depth == 0:
                        break
                i += 1
            block = objs.setdefault(m.group(1), {})
            for k, _q, v in _KEYDEF.findall(t[m.end():i]):
                block.setdefault(k, v.strip())
    return objs


def merged_rows(src_dir: Path = SRC) -> dict[str, str]:
    """Texts iPhone can only read as part of a longer label: text -> 'file:line'. From two kinds of rows in the app
    code: a tag with onPress and two or more text props, and a Pressable/Touchable with two or more <Text> inside.
    A text that the app ALSO shows on its own somewhere (a button, a page title, a lone <Text>) is left out: the
    flow may mean that one, and the lint must never cry wolf."""
    files = [p for p in src_dir.rglob("*") if p.suffix in (".ts", ".tsx") and p.is_file()]
    texts = {p: p.read_text(encoding="utf-8", errors="replace") for p in files}
    keys = _word_objects(texts.values())
    rows: dict[str, str] = {}
    alone: set[str] = set()
    for p, t in texts.items():
        if p.suffix != ".tsx":
            continue
        rel = p.relative_to(src_dir).as_posix()
        in_rows: list[tuple[int, int]] = []
        for m in _TAG.finditer(t):
            end = _tag_end(t, m.start())
            head = t[m.start():end]
            if len(head) > 6000:  # an opening tag this long = a parse slip, not a row
                continue
            flat = _top_level(head)
            props = _PROP.findall(flat)
            said: set[str] = set()
            for _name, val in props:
                said |= _words(val, keys)
            pressable = bool(re.search(r"\bonPress=", flat))
            line = t.count("\n", 0, m.start()) + 1
            if pressable and len(props) >= 2:
                for w in said:
                    rows.setdefault(w, f"{rel}:{line}")
            else:
                alone |= said
            name = m.group(1).split(".")[-1]
            if pressable and name in _TOUCH and not head.rstrip().endswith("/>"):
                close = t.find("</" + m.group(1) + ">", end)
                body = t[end:close if close != -1 else end]
                if len(re.findall(r"<Text\b", body)) >= 2:
                    in_rows.append((end, end + len(body)))
                    for k in _TEXT_CHILD.findall(body):
                        for w in _words(k if k.startswith("{") else "'" + k.replace("'", "") + "'", keys):
                            rows.setdefault(w, f"{rel}:{line}")
        for k in _TEXT_CHILD.finditer(t):
            if any(a <= k.start() < b for a, b in in_rows):
                continue
            v = k.group(1)
            alone |= _words(v if v.startswith("{") else "'" + v.replace("'", "") + "'", keys)
    return {w: where for w, where in rows.items() if len(w) >= 3 and w not in alone}


_POSITIVE_KEYS = re.compile(r"""^\s*(?:-\s*)?(tapOn|assertVisible|text|FIND|visible|element|scrollUntilVisible)\s*:\s*(['"])(.+)\2\s*$""")
_META = re.compile(r"[.*+?()\[\]{}|\\]")


def exact_words(pat: str) -> str | None:
    """The plain words an exact text match needs ('^Skip$', 'Skip'), or None when the pattern can match more."""
    w = pat[1:] if pat.startswith("^") else pat
    w = w[:-1] if w.endswith("$") else w
    return None if not w or _META.search(w) else w


def merged_labels(text: str, file: str, rows: dict[str, str]) -> list[str]:
    if not file.startswith("ios-"):
        return []
    out, lines = [], text.splitlines()
    for n, raw in enumerate(lines, 1):
        if raw.lstrip().startswith("#"):
            continue
        m = _POSITIVE_KEYS.match(raw)
        if not m:
            continue
        w = exact_words(m.group(3))
        if w is None or w not in rows or waived(lines, n, "merged-ok"):
            continue
        out.append(f"{file}:{n}: merged-label: \"{m.group(3)}\" matches one text of a row that also shows other "
                   f"text ({rows[w]}); iPhone reads the row as one label \"{w}, ...\", so this never matches. Use "
                   f"'^{w}.*', or say why it is read alone in '# merged-ok: <reason>'.")
    return out


# ------------------------------------------------------------------ saved-line-tap

SAVED_LINE = re.compile(r"(?<!\w)(?<!not )saved\$?$")  # "Rest 3:00 saved"; never a "Still not saved" heading


def _seen_targets(c: Cmd):
    """Texts a POSITIVE check of c finds (assertVisible, a wait for visible, sub-see / sub-find FIND)."""
    if c.name == "assertVisible":
        t = text_target(c.val)
        if t:
            yield t
    if c.name == "extendedWaitUntil" and isinstance(c.val, dict):
        t = text_target(c.val.get("visible"))
        if t:
            yield t
    if c.name == "runFlow" and isinstance(c.val, dict) and isinstance(c.val.get("env"), dict):
        if str(c.val.get("file", "")) in ("sub-see.yaml", "sub-find.yaml"):
            t = c.val["env"].get("FIND")
            if isinstance(t, str):
                yield t


def saved_line_taps(cmds, lines, file):
    out, up = [], None
    for c in cmds:
        for t in _seen_targets(c):
            if SAVED_LINE.search(t.strip()):
                up = t
        if up is None:
            continue
        if c.name == "extendedWaitUntil" and isinstance(c.val, dict) and text_target(c.val.get("notVisible")) == up:
            up = None
        elif c.name in ("assertNotVisible",) and text_target(c.val) == up:
            up = None
        elif c.name in ("tapOn", "longPressOn", "doubleTapOn"):
            t = text_target(c.val) or ""
            if "Undo" in t:
                up = None
            elif waived(lines, c.line, "saved-ok"):
                up = None  # the waiver says this tap is safe; the flow has moved on (a sheet opens over the line)
            else:
                out.append(f"{file}:{c.line}: saved-line-tap: a tap while the timed line '{up}' may still be up; "
                           f"when it goes the screen shifts and the tap can land on the gap. Put "
                           f"'extendedWaitUntil: notVisible: {up}' first, or '# saved-ok: <why nothing moves>'")
                up = None
    return out


# ------------------------------------------------------------------ tick-under-bar (TF-460)

TICK = re.compile(r"^\^?Mark .*complete\$?$")  # the spoken name of a set's tick that is not done yet


def ticks_under_bar(cmds, lines, file):
    if "ios" not in file:  # Android's scroll stops before the top bar; no such red there
        return []
    out, seen = [], False
    for c in cmds:
        if c.name != "tapOn" or not TICK.search((text_target(c.val) or "").strip()):
            continue
        p, loop = c.parent, False
        while p is not None:
            loop, p = loop or p.name == "repeat", p.parent
        safe = isinstance(c.val, dict) and "below" in c.val
        if (seen or loop) and not safe and not waived(lines, c.line, "tick-ok"):
            out.append(f"{file}:{c.line}: tick-under-bar: this tick can stand under the top bar, where the round help "
                       f"button takes the tap. Add 'below: \"This workout so far: .*\"' to the tap (ios-store-c.yaml "
                       f"shows the pull-down before it), or '# tick-ok: <why the page cannot move>'")
        seen = True
    return out


# ------------------------------------------------------------------ countdown-loop (TF-120) and inuse-late (TF-119)

COUNTDOWN = re.compile(r"seconds left", re.I)  # the rest bar's spoken countdown ("Rest, N seconds left. ...")
LOOP_BUDGET_MS = 2000  # optional waits per round: 2 s passed every run; 5 s let a 90 s rest run out (run 49940427270)
INUSE_STEP = "sub-ios-inuse-close.yaml"
INUSE_LABEL = re.compile(r"(?:[Ii]|\[Ii\])n use")  # the words, or a flow's "[Ii]n use" regex
REST_BAR = re.compile(r"Skip rest|seconds left|15 seconds (?:more|less)")
INUSE_LOOK_MS = 5000
# inuse-late hits on main on 21 Dec 2026, counted per flow: they may only go down (each is TF-119's case, not yet
# hit). Fix one by an optional 5 s wait for In use right before the close step, then lower its count here.
INUSE_KNOWN = {"sub-ios-rest-short.yaml": 1}


def _under(c: Cmd, parent: Cmd) -> bool:
    p = c.parent
    while p is not None:
        if p is parent:
            return True
        p = p.parent
    return False


def _sub_file(c: Cmd) -> str | None:
    """The sub-flow file a runFlow calls (no inline commands), else None."""
    if c.name != "runFlow":
        return None
    if isinstance(c.val, str):
        return os.path.basename(c.val)
    if isinstance(c.val, dict) and isinstance(c.val.get("file"), str) and c.val.get("commands") is None:
        return os.path.basename(c.val["file"])
    return None


def _optional_wait_ms(c: Cmd) -> int:
    if c.name == "extendedWaitUntil" and isinstance(c.val, dict) and c.val.get("optional") is True:
        try:
            return int(c.val.get("timeout") or 0)
        except (TypeError, ValueError):
            return 0
    return 0


def countdown_loops(cmds, lines, file, qa: Path = QA):
    """TF-120: a repeat that races the rest countdown (its while reads 'seconds left') spends every optional wait of
    each round in full when the thing does not show. More than LOOP_BUDGET_MS a round and the rest runs out first."""
    out = []
    for c in cmds:
        if c.name != "repeat" or not isinstance(c.val, dict) or not isinstance(c.val.get("while"), dict):
            continue
        w = c.val["while"]
        t = text_target(w.get("visible")) or text_target(w.get("notVisible")) or ""
        if not COUNTDOWN.search(t) or waived(lines, c.line, "loop-ok"):
            continue
        ms = 0
        for x in cmds:
            if not _under(x, c):
                continue
            ms += _optional_wait_ms(x)
            sub = _sub_file(x)
            if sub and "$" not in sub:
                ms += sum(_optional_wait_ms(y) for y in inline(sub, qa))
        if ms > LOOP_BUDGET_MS:
            out.append(f"{file}:{c.line}: countdown-loop: each round of this loop can wait {ms} ms for things that "
                       f"may not show (optional waits, with the sub-flows it calls), and it races the rest countdown "
                       f"('{t}'); over {LOOP_BUDGET_MS} ms a round the rest runs out first (TF-120). Keep the waits in "
                       f"the loop short, or say why in '# loop-ok: <reason>'")
    return out


def _rest_bar_target(c: Cmd) -> bool:
    if isinstance(c.val, dict) and c.val.get("optional") is True:
        return False  # an optional read or tap cannot turn the run red
    if c.name in ("tapOn", "assertVisible", "doubleTapOn", "longPressOn"):
        return bool(REST_BAR.search(text_target(c.val) or ""))
    if c.name == "extendedWaitUntil" and isinstance(c.val, dict):
        return bool(REST_BAR.search(text_target(c.val.get("visible")) or ""))
    return any(REST_BAR.search(t) for t in _seen_targets(c))


def inuse_late(cmds, lines, file, known=None):
    """TF-119: In use opens by itself 0.3 s after a tick, later on a slow simulator. The iPhone close step looks for it
    only 2 s (on purpose: loops call it each round). Outside a loop, when the rest bar is read right after the step,
    an optional wait of 5 s for In use must come right before it, or the late screen covers the bar."""
    known = INUSE_KNOWN if known is None else known
    hits = []
    # TF-252 (51285380212): the same early look as a loop. "While Skip rest is not visible: close In use" ends at its
    # first look when the bar shows for a moment, and the tap after the loop lands on In use.
    for c in cmds:
        w = c.val.get("while") if c.name == "repeat" and isinstance(c.val, dict) else None
        if not isinstance(w, dict) or not re.search("Skip rest", text_target(w.get("notVisible")) or ""):
            continue
        after = next((x for x in cmds if x.line > c.line and not _under(x, c)), None)
        if after is not None and _rest_bar_target(after) and not waived(lines, c.line, "inuse-ok"):
            hits.append(f"{file}:{c.line}: inuse-late: this loop ends as soon as 'Skip rest' shows, and In use can open "
                        f"just after that and take the next tap (TF-252). Use '- runFlow: sub-ios-inuse-wait.yaml', or "
                        f"say why in '# inuse-ok: <reason>'")
    for i, c in enumerate(cmds):
        if _sub_file(c) != INUSE_STEP or i + 1 >= len(cmds) or not _rest_bar_target(cmds[i + 1]):
            continue
        p = c.parent
        in_loop = False
        while p is not None:
            in_loop = in_loop or p.name == "repeat"
            p = p.parent
        if in_loop or waived(lines, c.line, "inuse-ok"):
            continue
        prev = cmds[i - 1] if i else None
        if (prev is not None and _optional_wait_ms(prev) >= INUSE_LOOK_MS
                and INUSE_LABEL.search(text_target(prev.val.get("visible")) or "")):
            continue
        hits.append(f"{file}:{c.line}: inuse-late: the In use close step looks only 2 s, and the rest bar is read "
                    f"right after it; on a slow phone In use opens later and covers the bar (TF-119). Put "
                    f"'extendedWaitUntil: visible: .*[Ii]n use\\. .*Back in .*, timeout: {INUSE_LOOK_MS}, optional: "
                    f"true' right before the step, or say why in '# inuse-ok: <reason>'")
    return hits if len(hits) > known.get(file, 0) else []


# ------------------------------------------------------------------ inside-start

# forgeai:// is the app's old scheme; it opens the same pages.
INSIDE_LINK = re.compile(r"^(?:mettleup|forgeai):///?(?:j/|c/|find-gym|verify-gym|shop)[^?]*\?(?:.*&)?from=")
# Made-up answers that live in the app's memory: they open no page and carry no gym, so they are no opening link.
ANSWER_LINK = re.compile(r"^mettleup://qa-(?:google|plan)\b")
START_IDS = [f"S{n:02d}" for n in range(1, 24)]
OUTSIDE_IDS = {"S01", "S02", "S03", "S04", "S05", "S06", "S07", "S08", "S16", "S17", "S23"}
STORE_IDS = {"S01", "S02", "S03", "S04", "S06"}  # only a real phone proves the store part (the F483 draft check)
START_TEXTS = ("start", "opens", "end", "desk")
WAITS = ("group B", "group C", "group D")
PROOF_DIR = "apps/mobile/qa/"


def link_of(c: Cmd) -> str | None:
    if c.name != "openLink":
        return None
    v = c.val.get("link") if isinstance(c.val, dict) else c.val
    return str(v or "").strip()


def inside_links(cmds, lines, file):
    return [f"{file}:{c.line}: inside-start: '{link_of(c)}' opens a join page from inside the app, so this flow does "
            f"not prove how a member gets there. Walk the real start, or say '# inside-ok: <why only the page is "
            f"looked at>'"
            for c in cmds if INSIDE_LINK.match(link_of(c) or "") and not waived(lines, c.line, "inside-ok")]


def new_phone(c: Cmd) -> bool:
    return c.name == "launchApp" and isinstance(c.val, dict) and c.val.get("clearState") is True


def icon_start(cmds) -> bool:
    """True when, inside one new phone, the app is closed after the last opening link and then opened with no link."""
    step = None  # None: no new phone yet; then new -> linked -> closed -> opened
    for c in cmds:
        if new_phone(c):
            if step == "opened":
                return True
            step = "new"
        elif step is None:
            continue
        elif c.name == "openLink":
            if not ANSWER_LINK.match(link_of(c)):
                step = "linked"
        elif c.name in ("stopApp", "killApp") and step == "linked":
            step = "closed"
        elif c.name == "launchApp" and step == "closed":
            step = "opened"
    return step == "opened"


def outside_problem(row_id: str, cmds) -> str | None:
    """Why these commands (sub-flows inlined) do not prove a start from outside the app, else None."""
    bad = next((c for c in cmds if INSIDE_LINK.match(link_of(c) or "")), None)
    if bad:
        return f"{bad.file}:{bad.line} opens '{link_of(bad)}'"
    if not any(new_phone(c) for c in cmds):
        return "no launchApp with clearState: true, so it is not a new phone"
    if row_id == "S02" and not icon_start(cmds):
        return "after the gym's link the app is never closed and then opened from its icon"
    return None


def start_table_faults(rows, qa: Path = QA) -> list[str]:
    """The faults of the table of every start of a join (docs/system-map/join-starts.json)."""
    if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
        return ["join-starts.json: inside-start: the table is not a list of rows"]
    out = []

    def bad(why):
        out.append(f"join-starts.json: inside-start: {why}")

    ids = [str(r.get("id")) for r in rows]
    for i in START_IDS:
        if ids.count(i) != 1:
            bad(f"{i} is in the table {ids.count(i)} times, not once")
    flows: dict[str, list[Cmd]] = {}
    for r in rows:
        rid = str(r.get("id"))
        name = f"{rid} {r.get('start')}"
        empty = [k for k in START_TEXTS if not isinstance(r.get(k), str) or not r[k].strip()]
        if empty:
            bad(f"{name}: no words for {', '.join(empty)}")
        phones = r.get("phones")
        if not isinstance(phones, list) or not phones or any(p not in ("android", "iphone") for p in phones):
            bad(f"{name}: phones is a list of android and iphone")
        if not isinstance(r.get("outside"), bool) or (rid in OUTSIDE_IDS and not r["outside"]):
            bad(f"{name}: outside must be {'true' if rid in OUTSIDE_IDS else 'true or false'}")
        if rid in STORE_IDS and not str(r.get("realPhone") or "").startswith("READY-FOR-MY-YES: "):
            bad(f"{name}: only a real phone proves the store part; realPhone must be 'READY-FOR-MY-YES: <words>'")
        proof, waits = r.get("proof"), r.get("waits")
        if not isinstance(proof, list) or not all(isinstance(p, str) for p in proof):
            bad(f"{name}: proof is a list of flow files")
            continue
        if waits is not None and waits not in WAITS:
            bad(f"{name}: waits must name its group: {', '.join(WAITS)}")
        elif waits is None and not proof:
            bad(f"{name}: no proof. Name a flow that walks it, or the group that will ('waits': 'group B')")
        elif waits is not None and proof:
            bad(f"{name}: it has a proof, so remove 'waits'")
        for p in proof:
            f = p[len(PROOF_DIR):]
            if not p.startswith(PROOF_DIR) or "/" in f or not (qa / f).is_file():
                bad(f"{name}: the proof {p} does not exist")
                continue
            if not (r.get("outside") is True or rid in OUTSIDE_IDS):
                continue
            if f not in flows:
                flows[f] = inline(f, qa)
            why = outside_problem(rid, flows[f])
            if why:
                bad(f"{name}: {f} starts inside the app, so it does not prove this start ({why})")
    return out


def start_file_faults(path: Path = STARTS, qa: Path = QA) -> list[str]:
    try:
        rows = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        return [f"join-starts.json: inside-start: the table cannot be read ({e})"]
    return start_table_faults(rows, qa)


# ------------------------------------------------------------------ env-name (R-1154)

_EXPR = re.compile(r"\$\{([^}]*)\}")
_QUOTED = re.compile(r"'[^']*'|\"[^\"]*\"")
_NAME = re.compile(r"(?<![\w.$])[A-Z][A-Z0-9_]*\b(?!\s*\()")
_SHELL_SET = re.compile(r"-e\s+[\"']?([A-Z][A-Z0-9_]*)=")
WORKFLOWS = ROOT / ".github" / "workflows"
# run-conditions.sh and run-journeys.sh give NAME=value to a function that puts the -e before it.
_WRAPPED_SET = re.compile(r"(?<![\w$])([A-Z][A-Z0-9_]*)=")
# Old flows that trip the rule, by (flow, name): why it does no harm. The list may only get shorter.
ENV_KNOWN: dict[tuple[str, str], str] = {
    **{(f, "GYM"): "sub-join-gym.yaml asks for GYM in its comment but joins by CODE alone: one name too many, no wrong step"
       for f in ("brand-theme.yaml", "redesign-r.yaml", "uat-e.yaml", "uat-rel-7-gym-checkin.yaml",
                 "uat-rel-r517-a-no-logo.yaml", "uat-rel-r878-d-checkin.yaml", "xc-2-join.yaml", "xj-1-join-order.yaml",
                 "xj-5-switch.yaml")},
    ("xc-sub-profile-tile.yaml", "TILE"): "a sub-flow that no flow calls any more, so it never runs",
}


def _reads(v) -> set[str]:
    """The names a command reads: NAME of every ${NAME}, also inside an expression (${STEP == 'one'})."""
    if isinstance(v, str):
        return {n for e in _EXPR.findall(v) for n in _NAME.findall(_QUOTED.sub("", e))}
    if isinstance(v, dict):
        return set().union(*(_reads(x) for x in v.values())) if v else set()
    if isinstance(v, list):
        return set().union(*(_reads(x) for x in v)) if v else set()
    return set()


def _passed(c: Cmd) -> set[str]:
    env = c.val.get("env") if isinstance(c.val, dict) else None
    return {str(k) for k in env} if isinstance(env, dict) else set()


def _header_env(text: str) -> set[str]:
    """The names a flow sets itself (`env:` above its `---`)."""
    head = re.split(r"(?m)^---\s*$", text, maxsplit=1)
    top = yaml.safe_load(head[0]) if len(head) > 1 else None
    env = top.get("env") if isinstance(top, dict) else None
    return {str(k) for k in env} if isinstance(env, dict) else set()


class EnvNames:
    """Which names every flow of a folder reads, and who sets them. A sub-flow also sees the names of its caller.
    A flow is parsed when it is asked for, once: reading all of them takes a minute."""

    def __init__(self, qa: Path):
        self.text = {p.name: p.read_text(encoding="utf-8") for p in sorted(qa.glob("*.yaml")) if p.name not in SKIP}
        self.called_by: dict[str, list[str]] = {}
        for f, t in self.text.items():
            for sub in {os.path.basename(s) for s in lint_files.SUB.findall(t)}:
                self.called_by.setdefault(sub, []).append(f)
        self.shell: set[str] = set()
        for s in sorted(qa.glob("*.sh")) + (sorted(WORKFLOWS.glob("*.yml")) if qa == QA else []):
            t = s.read_text(encoding="utf-8")
            self.shell |= set(_SHELL_SET.findall(t))
            if re.search(r"-e \"\$", t):
                self.shell |= set(_WRAPPED_SET.findall(t))
        self._cmds: dict[str, list[Cmd]] = {}
        self._needs: dict[str, set[str]] = {}
        self._given: dict[str, set[str]] = {}

    def cmds(self, f: str) -> list[Cmd]:
        if f not in self._cmds:
            self._cmds[f] = parse(self.text.get(f, ""), f) or []
        return self._cmds[f]

    def needs(self, f: str) -> set[str]:
        """The names the flow must get from outside: what a call inside it already sets is left out."""
        if f not in self._needs:
            self._needs[f] = set()  # a flow that calls itself ends here
            self._needs[f] = set().union(*(_reads(c.val) | (self.needs(_sub_file(c) or "") - _passed(c))
                                           for c in self.cmds(f))) - _header_env(self.text.get(f, ""))
        return self._needs[f]

    def given(self, f: str) -> set[str]:
        """The names the flow sets itself, and those that some caller, or the shell that starts it, gives it."""
        if f not in self._given:
            out = self._given[f] = self.shell | _header_env(self.text.get(f, ""))
            for caller in self.called_by.get(f, ()):
                out |= self.given(caller)
                for c in self.cmds(caller):
                    if _sub_file(c) == f:
                        out |= _passed(c)
        return self._given[f]


def env_names(cmds, lines, file, names: EnvNames) -> list[str]:
    out = []

    def bad(line, n, why):
        if (file, n) not in ENV_KNOWN:
            out.append(f"{file}:{line}: env-name: {why}")

    for c in cmds:
        sub = _sub_file(c)
        if sub is None or sub not in names.text:
            continue
        passed, reads = _passed(c), names.needs(sub) | _header_env(names.text[sub])
        for n in sorted(passed - reads):
            bad(c.line, n, f"{sub} never reads {n}; it reads {', '.join(sorted(reads)) or 'no name at all'}")
        # A scroll helper's FIND is always in the call itself: a FIND the shell set for another reason is no answer.
        missing = names.needs(sub) - passed
        for n in sorted(missing if not missing or sub in HELPERS else missing - names.given(file)):
            bad(c.line, n, f"{sub} reads {n}, and nobody sets it here")
    # Its own steps; a flow with callers is judged at each call.
    if file not in names.called_by:
        for c in cmds:
            own = {k: v for k, v in c.val.items() if k != "commands"} if isinstance(c.val, dict) else c.val
            for n in sorted(_reads(own) - names.given(file)):
                bad(c.line, n, f"this step reads {n}, and nobody sets it")
    return out


# ------------------------------------------------------------------ all

# ------------------------------------------------------------------ centre-hurry

CENTRE_MS = 40000  # six looks at 4 s each on the slow owner phone, with room (Maestro's own default is 20 s)


def centre_hurries(cmds, file):
    out = []
    for c in cmds:
        v = c.val
        if c.name != "scrollUntilVisible" or not isinstance(v, dict) or v.get("optional") is True:
            continue
        if v.get("centerElement") is not True:
            continue
        t = v.get("timeout", 20000)
        if str(t).isdigit() and int(t) < CENTRE_MS:
            out.append(f"{file}:{c.line}: centre-hurry: a look for a line in the MIDDLE of the screen has {int(t) // 1000} s; "
                       f"a line near the end of a page never gets there and a slow phone ends red. Give it {CENTRE_MS} "
                       f"ms, or use sub-see.yaml")
    return out


# ------------------------------------------------------------------ save-hurry

SAVING_LINK = re.compile(r"^(?:mettleup|forgeai):///?qa-(?:videos|referrer|draft|backup|update)\b|^(?:mettleup|forgeai):///?qa-plan\?(?:.*&)?desk(?:Next)?=")
SAVE_MS = 5000


def save_hurries(cmds, lines, file):
    out = []
    for i, c in enumerate(cmds):
        if not SAVING_LINK.search(link_of(c) or "") or waived(lines, c.line, "saved-by"):
            continue
        ms = 0
        for d in cmds[i + 1:]:
            if restart(d):
                if ms < SAVE_MS:
                    out.append(f"{file}:{c.line}: save-hurry: the link saves something and the app is closed at line "
                               f"{d.line} with {ms} ms of pause; a slow machine closes it before the save. Put a pause "
                               f"of {SAVE_MS} ms before the restart, or '# saved-by: <what on the screen proves it>'")
                break
            if d.name == "openLink":
                break
            if d.name in ("tapOn", "inputText") and not (isinstance(d.val, dict) and d.val.get("optional") is True):
                break  # the flow uses the app: seconds pass, and the page came from the answer
            ms += _optional_wait_ms(d)
    return out


# ------------------------------------------------------------------ early-swipe

SETUP_END = re.compile(r"Start training|welcome-screen-start")


def early_swipes(cmds, file):
    out = []
    for c, d in zip(cmds, cmds[1:]):
        if c.name != "tapOn" or d.name != "scrollUntilVisible":
            continue
        t = c.val.get("text") or c.val.get("id") or "" if isinstance(c.val, dict) else c.val or ""
        if SETUP_END.search(str(t)):
            out.append(f"{file}:{d.line}: early-swipe: this look swipes before the page after the setup is drawn, and the "
                       f"top of the page is then out of sight. Wait for the page first (extendedWaitUntil), then look down")
    return out


def flow_faults(text: str, file: str, qa: Path = QA, names: EnvNames | None = None) -> list[str]:
    cmds = names.cmds(file) if names is not None else parse(text, file)
    if cmds is None:
        return []
    lines = text.splitlines()
    out = loose_negatives(cmds, lines, file) + blind_swipes(cmds, lines, file) + neighbour_in_view(lines, file)
    out += second_records(cmds, lines, file)
    out += standin_in_flow(cmds, file)
    out += saved_line_taps(cmds, lines, file)
    out += ticks_under_bar(cmds, lines, file)
    out += countdown_loops(cmds, lines, file, qa)
    out += inuse_late(cmds, lines, file)
    out += inside_links(cmds, lines, file)
    out += centre_hurries(cmds, file)
    out += save_hurries(cmds, lines, file)
    out += early_swipes(cmds, file)
    if names is not None:
        out += env_names(cmds, lines, file, names)
    return out


def all_faults(qa: Path = QA, src: Path = SRC, argv=None) -> list[str]:
    out = []
    rows = merged_rows(src) if src.is_dir() else {}
    names = EnvNames(qa)
    for p in lint_files.keep(sorted(qa.glob("*.yaml")), argv):
        if p.name in SKIP:
            continue
        body = p.read_text(encoding="utf-8")
        out += flow_faults(body, p.name, qa, names)
        out += merged_labels(body, p.name, rows)
    sh = qa / SHELL.name
    if sh.is_file():
        out += standin_in_shell(sh.read_text(encoding="utf-8"), qa)
    if qa == QA:
        out += start_file_faults()
    return out


def main(argv) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # an old Python prints as before
        pass
    found = all_faults(argv=argv)
    for f in found:
        print(f)
    if found:
        print(f"\nphone-test fault lint: {len(found)} finding(s). Each rule is a test mistake that once turned a "
              f"release run red while the app was right (see the top of scripts/ci/flow_fault_lint.py).")
        return 1
    print("phone-test fault lint: 0 findings (loose-negative, blind-swipe, neighbour-in-view, second-record, "
          "standin-restart, merged-label, saved-line-tap, tick-under-bar, countdown-loop, inuse-late, inside-start, centre-hurry, save-hurry, early-swipe, "
          "env-name)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
