#!/usr/bin/env python3
"""R-1164 (openspec watch-first-sets, design.md section 8 list K): plays the watch for phone part uf510.

The cloud phone cannot pair a watch. So this script reads the item that waits for a watch on the phone, and sends the
watch's own Done to the phone's receiver (RestActionReceiver) with the numbers that he set on the watch, while the
phone app is closed. run-device-qa.sh (part_uf510) calls it once per step.

Usage: watch_done.py <command> ...                (all files go to --out, as uf510-*.json / .xml / .sh / .txt)
  item NAME --set N [--w KG --r REPS]             the item that waits names set N of 4, with these numbers in its
       [--row-not NAME] [--row-as NAME]           boxes and in its goal (no --w and --r: empty boxes). It is another
       [--same NAME]                              row than NAME / the same row as NAME / the same item as NAME.
       [--of N] [--filled]                        N sets in place of 4. --filled: the app gave the row its numbers, so
                                                  a tick on the phone saves them too (a row that is not "open").
  send TAG --item NAME --w KG --r REPS            sends Done for the row of item NAME. --since TAG2: the phone's clock
       [--since TAG2 --min S --max S]             must be MIN to MAX seconds after send TAG2 (it waits for MIN when at
                                                  most 45 s are missing).
  cut TAG --item NAME --w KG --r REPS             R-1175: the app runs. Sends Done for the row of item NAME and ends the app
                                                  as soon as the phone's list holds that set, so before the app's save.
                                                  It says PROVEN when the list held the set after the app was gone, and
                                                  NOT PROVEN when the app was faster (then the set must be saved already)
  note up|none --item NAME                        the note "Set 4 is not saved yet" is up for the set of NAME, and its
                                                  second line begins with the exercise / no such note is up
  kept                                            what the phone keeps for its app after the last Done: 3 sets in the
                                                  list and 1 waiting set, each once, with its numbers and its time
  button TAG --item NAME --w KG --r REPS          R-1172: "Complete set" of the running rest means the row of item NAME with
         [--by-app TAG2]                          these numbers, from the closed app. --by-app: they are the open app's own
                                                  now, and the rest is still the one of button TAG2. NOT PROVEN when that
                                                  rest was over before the app was open
  ring start|end                                  R-1164: start = notes the rest that runs. end = waits until it is over; the
                                                  phone says one time that it posts "Rest is over" for it
  --self-test                                     the pure parts, 1 good and 3 bad samples each (no phone)

Exit: 0 = right. 1 = "APP: expected ..., got ...": the app did something wrong. 2 = "TEST FAULT: ...": this script or
the cloud phone could not do its work; it says nothing about the app, and it is never a pass.
"""
import argparse
import json
import os
import re
import shlex
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

import notif

PKG = "com.mettleup.app"
PREFS = f"/data/data/{PKG}/shared_prefs"
EXERCISE = "Dumbbell Preacher Curl"
SETS = 4
PATH_WORKOUT = "/forge/workout"
WAIT_S = 25  # the longest wait for an item or a note
NOTE = " is not saved yet"  # R-1179: the end of the title (RestWords.waitingNote)
LOCKED = "the watch is locked, the demo member has no MettleUp Plus"


class AppFault(Exception):
    """The app did something wrong."""


class TestFault(Exception):
    """The script or the cloud phone could not do its work."""


# ---------------------------------------------------------------------------------------------- pure parts
def parse_prefs(xml):
    """Android's shared preferences file as {key: value}. ValueError when it is not one."""
    if not xml or not xml.strip():
        raise ValueError("the file is empty or could not be read")
    try:
        root = ET.fromstring(xml.strip())
    except ET.ParseError as e:
        raise ValueError(f"not a preferences file ({e}): {xml.strip()[:80]!r}") from e
    if root.tag != "map":
        raise ValueError(f"not a preferences file (<{root.tag}>)")
    out = {}
    for el in root:
        name = el.get("name")
        if el.tag == "string":
            out[name] = el.text or ""
        elif el.tag in ("long", "int"):
            out[name] = int(el.get("value"))
        elif el.tag == "boolean":
            out[name] = el.get("value") == "true"
    return out


def number(v):
    """A number of a box: 60.0, or None when the box is empty ("" / null; the item says -1 for empty reps)."""
    if v is None or v == "" or v == -1:
        return None
    return float(v)


def parse_item(wear, card):
    """The item that waits for the watch, in one form. `wear` and `card` are the two preference files as dicts.

    The outbox has it until Google services took it; then the live card's row is read (the same row with its boxes).
    TestFault when there is no item to read or the watch is locked."""
    items = {}
    if wear.get("outbox"):
        try:
            items = json.loads(wear["outbox"]).get("items") or {}
        except (ValueError, AttributeError) as e:
            raise TestFault(f"the outbox does not read back: {e}") from e
    it = items.get(PATH_WORKOUT)
    if it is not None:
        if it.get("locked") is True:
            raise TestFault(LOCKED)
        row = json.loads(it["done"]) if it.get("done") else {}
        boxes = {"wOn": it.get("eWOn"), "rOn": it.get("eROn"), "w": it.get("eW"), "r": it.get("eR"),
                 "unit": it.get("eUnit"), "wNeed": it.get("eWNeed"), "rest": it.get("eRest")}
        lines, source, title = it, "outbox", it.get("title")
        text, on = it.get("text"), it.get("active") is True and it.get("logFlow") is True and it.get("eOn") is True
    else:
        if not card.get("done"):
            raise TestFault("no item waits for the watch and the live card keeps no row")
        try:
            row = json.loads(card["done"])
        except ValueError as e:
            raise TestFault(f"the row of the live card does not read back: {e}") from e
        lines = row.get("watch") or {}
        boxes = lines.get("entry") or {}
        source, title, text, on = "card", card.get("title"), card.get("text"), bool(boxes)
    return {
        "source": source, "on": on, "title": title, "text": text,
        "workout": row.get("workout"), "exKey": row.get("exKey"), "setKey": row.get("setKey"),
        "open": row.get("open"), "label": row.get("label"),
        "set": lines.get("set") or "", "goal": lines.get("goal") or "", "last": lines.get("last") or "",
        "wOn": boxes.get("wOn"), "rOn": boxes.get("rOn"), "w": number(boxes.get("w")), "r": number(boxes.get("r")),
        "unit": boxes.get("unit"), "wNeed": bool(boxes.get("wNeed")), "rest": number(boxes.get("rest")),
    }


def shown(v):
    """60.0 -> "60", 57.5 -> "57.5", None -> "empty"."""
    return "empty" if v is None else f"{v:g}"


def item_faults(item, set_no, w, r, of=SETS, filled=False):
    """What is wrong with the item, as a list of "expected ..., got ..." (empty = right)."""
    out = []

    def want(name, expected, got):
        if expected != got:
            out.append(f"expected {name} {expected!r}, got {got!r}")

    want("exercise", EXERCISE, item["title"])
    want("set", f"Set {set_no} of {of}", item["set"])
    want("the row's label", f"{EXERCISE}, set {set_no}", item["label"])
    want("an open row", not filled, item["open"])
    want("logging on the watch", True, item["on"])
    want("a weight and a reps box", (True, True), (item["wOn"], item["rOn"]))
    want("unit", "kg", item["unit"])
    if not (item["workout"] and item["exKey"] and item["setKey"]):
        out.append(f"expected a row with workout, exercise and set, got {item['workout']!r}, {item['exKey']!r}, {item['setKey']!r}")
    if (item["w"], item["r"]) != (w, r):
        out.append(f"expected the boxes {shown(w)} kg and {shown(r)} reps, got {shown(item['w'])} kg and {shown(item['r'])} reps")
    if w is None:
        want("goal", "", item["goal"])
    elif not re.fullmatch(rf"{re.escape(shown(w))} kg( each)? × {re.escape(shown(r))}", item["goal"]):
        out.append(f"expected goal '{shown(w)} kg × {shown(r)}' (or with 'each'), got {item['goal']!r}")
    return out


def item_change(old, new):
    """The fields in which two items differ (never where each was read)."""
    return [f"{k}: expected {old[k]!r}, got {new[k]!r}" for k in old if k != "source" and old[k] != new.get(k)]


def done_line(item, w, r, at_ms):
    """The shell line that sends the watch's Done, every text in safe single quotes. ValueError when a part is missing."""
    for k in ("workout", "exKey", "setKey", "label"):
        if not item.get(k):
            raise ValueError(f"the item has no {k}")
    if not isinstance(item["workout"], int):
        raise ValueError(f"workout is not a whole number: {item['workout']!r}")
    if not (0 < w <= 2000 and 0 < r <= 1000 and r == int(r) and at_ms > 0):
        raise ValueError(f"not a set: {w} x {r} at {at_ms}")
    log = json.dumps({"w": w, "r": int(r), "unit": "kg", "at": at_ms}, separators=(",", ":"))

    def q(v):
        if re.search(r"[\r\n\0]", v):
            raise ValueError(f"a text with a line break: {v!r}")
        return "'" + v.replace("'", "'\\''") + "'"

    return " ".join([
        "am broadcast", f"-n {PKG}/com.forgeai.rest.RestActionReceiver", "-a com.forgeai.rest.DONE",
        f"--el forgeai_done_workout {item['workout']}", f"--es forgeai_done_ex {q(item['exKey'])}",
        f"--es forgeai_done_set {q(item['setKey'])}", f"--es forgeai_done_label {q(item['label'])}",
        f"--es forgeai_done_log {q(log)}",
    ])


def one_done(what, got, want):
    """Faults of one kept Done. `got` / `want`: setKey, w, r; `want` also from_ms and to_ms for its time."""
    out = []
    if got["setKey"] != want["setKey"]:
        out.append(f"{what}: expected row {want['setKey']!r}, got {got['setKey']!r}")
    if (got["w"], got["r"]) != (want["w"], want["r"]):
        out.append(f"{what}: expected {shown(want['w'])} x {shown(want['r'])}, got {shown(got['w'])} x {shown(got['r'])}")
    if not want["from_ms"] <= got["at"] < want["to_ms"]:
        out.append(f"{what}: expected the time of its first Done ({want['from_ms']} to {want['to_ms']}), got {got['at']}")
    return out


def as_done(row, set_key):
    """A kept Done (its numbers stand as JSON text in `log`) in the form of one_done."""
    log = json.loads(row.get("log") or "{}")
    return {"setKey": row.get(set_key), "w": number(log.get("w")), "r": number(log.get("r")), "at": row.get("at") or 0}


CUT_LOOKS = 3000  # so many looks at the phone's list (a few ms each) before the app is ended in any case


def cut_script(line, pref_dir=PREFS):
    """What runs on the phone: the Done [line] goes out, and the app ends as soon as its set stands in the phone's list.

    The app marks that set "byApp" (OfflinePlan.kept), and the closed phone never does."""
    return "\n".join([
        f"p=$(pidof {PKG})",
        f"{line} > /data/local/tmp/uf510-said.txt 2>&1 &",
        "i=0; seen=no",
        f"while [ $i -lt {CUT_LOOKS} ]; do",
        f"  if grep -q byApp {pref_dir}/forgeai_offline_ticks.xml 2>/dev/null; then seen=yes; break; fi",
        "  i=$((i+1))",
        "done",
        "kill -9 $p",
        "wait",
        'echo "seen=$seen looks=$i pid=$p"',
        "cat /data/local/tmp/uf510-said.txt",
    ]) + "\n"


def cut_state(ticks, pending, set_key, w, r):
    """Where the set stood when the app was gone: (faults, words). `ticks`: the phone's list, `pending`: its one waiting Done."""
    mine = [t for t in ticks if t.get("setKey") == set_key]
    says = f"{shown(w)} x {shown(r)}"
    if len(mine) > 1:
        return [f"expected the set one time in the phone's list, got {len(mine)}"], ""
    if mine:
        got = as_done(mine[0], "setKey")
        if (got["w"], got["r"]) != (w, r):
            return [f"expected {says} in the phone's list, got {shown(got['w'])} x {shown(got['r'])}"], ""
        if mine[0].get("byApp") is True:
            return [], f"PROVEN: the app ended before its save, and the phone's list still holds {says}"
        return [], f"NOT PROVEN: the closed phone took {says} itself"
    if pending.get("set") == set_key:
        return [], "NOT PROVEN: the app ended before it took the Done, which still waits on the phone"
    return [], "NOT PROVEN: the app was faster, it had let the set go after its save"


def button_faults(rest, set_key, w, r, by_app):
    """What is wrong with "Complete set" of the rest that runs. `rest`: forgeai_rest_card as a dict (RestCard.setDoneTarget)."""
    if rest.get("doneSet") != set_key:
        return [f"expected the button for row {set_key!r}, got {rest.get('doneSet')!r}"]
    says = f"{shown(w)} x {shown(r)}"
    if by_app:
        want = f"{shown(w)}|{shown(r)}|"
        if rest.get("doneLog") or not (rest.get("doneValues") or "").startswith(want):
            return [f"expected the open app's numbers {says}, got values {rest.get('doneValues')!r} and log {rest.get('doneLog')!r}"]
        return []
    log = json.loads(rest.get("doneLog") or "{}")
    if (number(log.get("w")), number(log.get("r"))) != (w, r):
        return [f"expected the used numbers {says}, got log {rest.get('doneLog')!r}"]
    return []


# ---------------------------------------------------------------------------------------------- the phone
def adb(*args, limit=60):
    try:
        p = subprocess.run(["adb", *args], capture_output=True, timeout=limit)
    except (OSError, subprocess.TimeoutExpired) as e:
        raise TestFault(f"adb {' '.join(args)[:60]}: {type(e).__name__} (limit {limit} s)") from e
    return (p.stdout + p.stderr).decode("utf-8", "replace").replace("\r", "")


def clock():
    said = adb("shell", "date", "+%s").strip()
    if not re.fullmatch(r"\d{9,11}", said):
        raise TestFault(f"the phone's clock could not be read: {said[:80]!r}")
    return int(said)


def prefs(name, out):
    said = adb("exec-out", "su", "0", "cat", f"{PREFS}/{name}.xml")
    with open(os.path.join(out, f"uf510-{name}.xml"), "w", encoding="utf-8") as f:
        f.write(said)
    return parse_prefs(said)


def read_item(out):
    """The item now. The outbox file can be missing (nothing ever waited); the card's file cannot."""
    try:
        wear = prefs("forgeai_wear_sync", out)
    except ValueError as e:
        wear, why = {}, str(e)
    else:
        why = ""
    try:
        card = prefs("forgeai_workout_card", out)
    except ValueError as e:
        if not wear.get("outbox"):
            raise TestFault(f"neither file could be read: outbox: {why or 'has no item'}; card: {e}") from e
        card = {}
    return parse_item(wear, card)


def save(out, name, data):
    with open(os.path.join(out, f"uf510-{name}.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)


def load(out, name):
    try:
        with open(os.path.join(out, f"uf510-{name}.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError) as e:
        raise TestFault(f"the step '{name}' left no file: {e}") from e


def phone_said():
    """The phone's own lines about its last Dones, for the reader of a red run. Never decides anything."""
    try:
        lines = [x for x in adb("logcat", "-d", "-t", "60", "-s", "ForgeRest", "ForgeWear").splitlines() if ": " in x]
    except TestFault as e:
        return str(e)
    return " | ".join(x.split(": ", 1)[1][:140] for x in lines[-5:]) or "nothing"


# ---------------------------------------------------------------------------------------------- the commands
def cmd_item(a):
    end = time.time() + WAIT_S
    faults, item, unread = [], None, ""
    first = a.set == 1 and not a.same
    while True:
        try:
            item, unread = read_item(a.out), ""
        except TestFault as e:
            if str(e) == LOCKED:
                raise
            unread = str(e)
        if not unread:
            faults = item_faults(item, a.set, a.w, a.r, a.of, a.filled)
            if a.row_not and item["setKey"] == load(a.out, a.row_not)["setKey"]:
                faults.append(f"expected another row than {a.row_not}, got the same row {item['setKey']!r}")
            if a.row_as and item["setKey"] != load(a.out, a.row_as)["setKey"]:
                faults.append(f"expected the row of {a.row_as}, got {item['setKey']!r}")
            if a.same:
                faults += item_change(load(a.out, a.same), item)
            if not faults:
                break
        if time.time() > end:
            if unread:
                raise TestFault(f"{a.name}: no item could be read in {WAIT_S} s: {unread}")
            # Before the first Done, another exercise or another number of sets means that flow a made another workout.
            if first and item["set"] and (item["title"] != EXERCISE or not item["set"].endswith(f" of {SETS}")):
                raise TestFault(f"flow a did not make {SETS} sets of {EXERCISE}: the item says {item['title']!r}, {item['set']!r}")
            raise AppFault(f"{a.name}: " + "; ".join(faults) + f" [read from the {item['source']}; phone log: {phone_said()}]")
        time.sleep(1)
    if item["source"] == "card":
        print("INFO: item read from the card")
    save(a.out, a.name, item)
    return f"{a.name}: {item['set']}, boxes {shown(item['w'])} kg and {shown(item['r'])} reps, goal {item['goal']!r}"


def cmd_send(a):
    item = load(a.out, a.item)
    now = clock()
    gap = ""
    if a.since:
        t0 = load(a.out, f"send-{a.since}")["clock"]
        if a.min - (now - t0) > 45:
            raise TestFault(f"send {a.tag}: only {now - t0} s after {a.since} on the phone's clock, it must be {a.min}: the clock did not move")
        while now - t0 < a.min:
            time.sleep(max(1, a.min - (now - t0)))
            now = clock()
        gap = f", {now - t0} s after {a.since}"
        if now - t0 > a.max:
            raise TestFault(f"send {a.tag}: {now - t0} s after {a.since}, the limit is {a.max} s: the cloud phone was too slow for this step")
    try:
        line = done_line(item, a.w, a.r, now * 1000)
    except ValueError as e:
        raise TestFault(f"send {a.tag}: {e}") from e
    path = os.path.join(a.out, f"uf510-send-{a.tag}.sh")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(line + "\n")
    save(a.out, f"send-{a.tag}", {"clock": now, "w": a.w, "r": a.r, "item": a.item, "line": line})
    pushed = adb("push", path, "/data/local/tmp/uf510.sh")
    if "1 file pushed" not in pushed:
        raise TestFault(f"send {a.tag}: the file did not reach the phone: {pushed.strip()[-160:]!r}")
    said = adb("shell", "su", "0", "sh", "/data/local/tmp/uf510.sh")
    with open(os.path.join(a.out, "uf510-broadcasts.txt"), "a", encoding="utf-8") as f:
        f.write(f"{a.tag}: {said}\n")
    if "Broadcast completed" not in said or re.search(r"Exception|Error:", said):
        raise TestFault(f"send {a.tag}: Android did not deliver the Done: {said.strip()[-200:]!r}")
    return f"sent {a.tag}: Done for {item['label']}, {shown(a.w)} kg x {shown(a.r)}, phone clock {now}{gap}"


def prefs_or_none(name, out):
    """A preference file, or {} when it is not there or was cut in the middle of its writing."""
    try:
        return prefs(name, out)
    except ValueError:
        return {}


def cmd_cut(a):
    item = load(a.out, a.item)
    if not adb("shell", "pidof", PKG).strip():
        raise TestFault(f"cut {a.tag}: the app does not run, so this step cannot end it")
    # A set of an earlier step may still be on its way into the app's save.
    end = time.time() + WAIT_S
    while "byApp" in (prefs_or_none("forgeai_offline_ticks", a.out).get("ticks") or ""):
        if time.time() > end:
            raise TestFault(f"cut {a.tag}: another set still waits in the phone's list after {WAIT_S} s")
        time.sleep(1)
    now = clock()
    try:
        line = done_line(item, a.w, a.r, now * 1000)
    except ValueError as e:
        raise TestFault(f"cut {a.tag}: {e}") from e
    path = os.path.join(a.out, f"uf510-send-{a.tag}.sh")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(cut_script(line))
    save(a.out, f"send-{a.tag}", {"clock": now, "w": a.w, "r": a.r, "item": a.item, "line": line})
    pushed = adb("push", path, "/data/local/tmp/uf510-cut.sh")
    if "1 file pushed" not in pushed:
        raise TestFault(f"cut {a.tag}: the file did not reach the phone: {pushed.strip()[-160:]!r}")
    said = adb("shell", "su", "0", "sh", "/data/local/tmp/uf510-cut.sh", limit=120)
    with open(os.path.join(a.out, "uf510-broadcasts.txt"), "a", encoding="utf-8") as f:
        f.write(f"{a.tag}: {said}\n")
    look = re.search(r"seen=(yes|no) looks=\d+ pid=[\d ]+", said)
    if not look or re.search(r"Exception|Error:", said):
        raise TestFault(f"cut {a.tag}: the Done was not sent or the app was not ended: {said.strip()[-200:]!r}")
    if look.group(1) == "no" and "Broadcast completed" not in said:
        raise TestFault(f"cut {a.tag}: Android did not deliver the Done: {said.strip()[-200:]!r}")
    time.sleep(1)
    try:
        ticks = json.loads(prefs_or_none("forgeai_offline_ticks", a.out).get("ticks") or "[]")
    except ValueError:
        ticks = []
    faults, words = cut_state(ticks, prefs_or_none("forgeai_rest_done", a.out), item["setKey"], a.w, a.r)
    if faults:
        raise AppFault(f"cut {a.tag}: " + "; ".join(faults) + f" [phone log: {phone_said()}]")
    return f"cut {a.tag} ({item['label']}, {shown(a.w)} kg x {shown(a.r)}, app open): {words} [{look.group(0)}]"


def note_words(label):
    """R-1179: ("Set 4 is not saved yet", "Bench Press. ") for "Bench Press, set 4": the title and the start of the text."""
    m = re.fullmatch(r"(.*), ((?:set|drop set|warm-up) \d+)", label or "")
    if not m:
        raise ValueError(f"this label names no set: {label!r}")
    return m.group(2)[0].upper() + m.group(2)[1:] + NOTE, m.group(1) + ". "


def cmd_note(a):
    try:
        want, name = note_words(load(a.out, a.item)["label"])
    except ValueError as e:
        raise TestFault(str(e)) from e
    end = time.time() + WAIT_S
    while True:
        dump = adb("shell", "dumpsys", "notification", "--noredact")
        with open(os.path.join(a.out, f"notif-uf510-note-{a.state}.txt"), "w", encoding="utf-8") as f:
            f.write(dump)
        shown = [(notif.title(b), notif.text_of(b)) for b in notif.records(dump)]
        titles = [t for t, _ in shown]
        notes = [(t, text) for t, text in shown if t.endswith(NOTE)]
        if a.state == "none" and notes:
            raise AppFault(f"expected no note '...{NOTE}', got {notes} [phone log: {phone_said()}]")
        if a.state == "none" and titles:
            return f"no note, the app shows {titles}"
        if a.state == "up" and len(notes) == 1 and notes[0][0] == want and notes[0][1].startswith(name):
            return f"the note is up: {notes[0]}"
        if time.time() > end:
            if not titles and a.state == "none":
                raise TestFault("no notification of the app could be read, so 'no note' proves nothing")
            if "NotificationRecord(" not in dump:
                raise TestFault("the list of notifications could not be read")
            raise AppFault(f"expected the note {want!r} with a text that starts with {name!r}, got {shown} [phone log: {phone_said()}]")
        time.sleep(1)


def cmd_kept(a):
    """Before the app opens: a set that is lost, double or wrong here is the phone's fault, later it is the app's."""
    ms = {t: load(a.out, f"send-{t}")["clock"] * 1000 for t in ("s1", "s1b", "s2", "s3", "s4", "s4b")}
    rows = {n: load(a.out, f"item{n}") for n in (1, 2, 3, 4)}
    minute = 60_000

    def want(n, w, r, start, end):
        return {"setKey": rows[n]["setKey"], "w": w, "r": r, "from_ms": start, "to_ms": end}

    wants = [want(1, 57.5, 8, ms["s1"], ms["s1b"]), want(2, 62.5, 8, ms["s2"], ms["s2"] + minute),
             want(3, 62.5, 7, ms["s3"], ms["s3"] + minute)]
    try:
        ticks = json.loads(prefs("forgeai_offline_ticks", a.out).get("ticks") or "[]")
        pending = prefs("forgeai_rest_done", a.out)
        got = [as_done(t, "setKey") for t in ticks]
        last = as_done(pending, "set")
    except (ValueError, AttributeError) as e:
        raise TestFault(f"what the phone keeps could not be read: {e}") from e
    says = [f"{shown(g['w'])} x {shown(g['r'])}" for g in got]
    faults = [] if len(got) == 3 else [f"expected 3 sets in the phone's list, got {len(got)}: {says}"]
    for k, (g, w) in enumerate(zip(got, wants)):
        faults += one_done(f"set {k + 1}", g, w)
    if pending.get("set"):
        faults += one_done("set 4", last, want(4, 65.0, 5, ms["s4"], ms["s4b"]))
    else:
        faults.append("expected set 4 to wait for the app, got no waiting set")
    if faults:
        raise AppFault("; ".join(faults) + f" [phone log: {phone_said()}]")
    return f"the phone keeps {says} and {shown(last['w'])} x {shown(last['r'])}, each once, at the time of its first Done"


def cmd_button(a):
    set_key = load(a.out, a.item)["setKey"]
    old = load(a.out, f"button-{a.by_app}") if a.by_app else None
    end = time.time() + 10
    while True:
        rest = prefs_or_none("forgeai_rest_card", a.out)
        ends = rest.get("endsAt") or 0
        if old and (not ends or clock() * 1000 >= old["endsAt"]):
            return f"button {a.tag}: NOT PROVEN, the rest was over before the open app could be read"
        faults = button_faults(rest, set_key, a.w, a.r, bool(old)) if ends else ["expected a rest that runs, got none"]
        for k in ("startedAt", "endsAt"):
            if old and rest.get(k) != old[k]:
                faults.append(f"expected the same rest ({k} {old[k]}), got {rest.get(k)}")
        if not faults:
            break
        if time.time() > end:
            raise AppFault(f"button {a.tag}: " + "; ".join(faults) + f" [phone log: {phone_said()}]")
        time.sleep(1)
    save(a.out, f"button-{a.tag}", {"startedAt": rest.get("startedAt"), "endsAt": ends})
    return f"button {a.tag}: {shown(a.w)} x {shown(a.r)}" + (", PROVEN: the open app's numbers, and the same rest runs on" if old else "")


def cmd_ring(a):
    if a.when == "start":  # before the clock moves, for the end of the rest wipes it from the phone's file
        ends = prefs_or_none("forgeai_rest_card", a.out).get("endsAt") or 0
        left = ends / 1000 - clock()
        if not 0 < left <= 190:
            raise TestFault(f"ring: expected a rest with at most 190 s left, got endsAt {ends} ({left:.0f} s left)")
        save(a.out, "ring", {"endsAt": ends})
        return f"the rest of the closed app runs, {left:.0f} s left"
    ends = load(a.out, "ring")["endsAt"]
    said = f"end {ends}: posting Rest is over"  # RestCard.fireEnd
    end = time.time() + 200
    while said not in adb("logcat", "-d", "-s", "ForgeRest"):
        if time.time() > end:
            raise AppFault(f"expected 'Rest is over' for the rest that ends at {ends}, got none [phone log: {phone_said()}]")
        time.sleep(2)
    time.sleep(3)
    times = adb("logcat", "-d", "-s", "ForgeRest").count(said)
    if times != 1:
        raise AppFault(f"expected 'Rest is over' one time for one rest, got {times} times")
    return "the rest of the closed app ended, and 'Rest is over' was posted one time"


# ---------------------------------------------------------------------------------------------- self-test
def self_test():
    def refused(fn, *args):
        try:
            fn(*args)
        except (ValueError, TestFault):
            return True
        return False

    row = {"workout": 1764400000001, "exKey": "e1", "setKey": "s2", "open": True, "values": None, "label": f"{EXERCISE}, set 2"}
    it = {"active": True, "title": EXERCISE, "text": "Set 2 of 4 · 60 kg × 8", "done": json.dumps(row), "set": "Set 2 of 4",
          "last": "", "goal": "60 kg × 8", "logFlow": True, "eOn": True, "eWOn": True, "eROn": True, "eW": "60", "eR": 8,
          "eUnit": "kg", "eWNeed": True, "eRest": 90}
    wear = {"outbox": json.dumps({"at": 1, "items": {PATH_WORKOUT: it}})}
    entry = {"wOn": True, "rOn": True, "w": 60, "r": 8, "unit": "kg", "wNeed": True, "rest": 90}
    card = {"title": EXERCISE, "text": it["text"],
            "done": json.dumps({**row, "watch": {"set": "Set 2 of 4", "last": "", "goal": "60 kg × 8", "entry": entry}})}

    # the preferences file
    xml = "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n <string name=\"done\">{&quot;a&quot;:1}</string>\n <long name=\"at\" value=\"5\" />\n</map>\n"
    assert parse_prefs(xml) == {"done": '{"a":1}', "at": 5}
    assert refused(parse_prefs, "")
    assert refused(parse_prefs, "cat: /data/x.xml: No such file or directory")
    assert refused(parse_prefs, xml[:60])

    # the item
    item = parse_item(wear, {})
    assert item_faults(item, 2, 60.0, 8.0) == [] and item["source"] == "outbox"
    assert item_change(item, parse_item({}, card)) == [], item_change(item, parse_item({}, card))
    assert refused(parse_item, {}, {})
    assert refused(parse_item, {"outbox": json.dumps({"items": {PATH_WORKOUT: {**it, "locked": True}}})}, card)
    assert refused(parse_item, {"outbox": "{"}, card)
    # a wrong item: an old number, an empty box, no row at all
    assert item_faults(item, 2, 57.5, 8.0)
    assert item_faults(parse_item({"outbox": json.dumps({"items": {PATH_WORKOUT: {**it, "eW": "", "eR": -1, "goal": ""}}})}, {}), 2, 60.0, 8.0)
    assert item_faults(parse_item({"outbox": json.dumps({"items": {PATH_WORKOUT: {**it, "done": ""}}})}, {}), 2, 60.0, 8.0)
    # 6 sets: right with --of 6, wrong with the usual 4; a row that the app filled is right only with --filled
    six = {**item, "set": "Set 2 of 6"}
    assert item_faults(six, 2, 60.0, 8.0, of=6) == []
    assert item_faults(six, 2, 60.0, 8.0)
    assert item_faults({**six, "open": False}, 2, 60.0, 8.0, of=6, filled=True) == []
    assert item_faults(six, 2, 60.0, 8.0, of=6, filled=True)

    # the shell line: a shell reads back exactly the texts that went in, also with a quote in a name
    odd = {**item, "label": "Aakash's $HOME `curl`, set 2"}
    words = shlex.split(done_line(odd, 57.5, 8, 1764400000000))
    assert words[words.index("forgeai_done_label") + 1] == odd["label"]
    assert json.loads(words[words.index("forgeai_done_log") + 1]) == {"w": 57.5, "r": 8, "unit": "kg", "at": 1764400000000}
    assert words[words.index("--el") + 1:][:2] == ["forgeai_done_workout", "1764400000001"]
    assert refused(done_line, {**item, "setKey": None}, 60, 8, 1)
    assert refused(done_line, {**item, "exKey": "a\nreboot"}, 60, 8, 1)
    assert refused(done_line, item, 0, 8, 1)

    # what the phone keeps: right; then a wrong number, another row, the time of the second Done
    want = {"setKey": "s2", "w": 57.5, "r": 8.0, "from_ms": 100, "to_ms": 200}
    good = as_done({"setKey": "s2", "at": 150, "log": '{"w":57.5,"r":8,"unit":"kg"}'}, "setKey")
    assert one_done("x", good, want) == []
    assert one_done("x", {**good, "w": 60.0}, want)
    assert one_done("x", {**good, "setKey": "s1"}, want)
    assert one_done("x", {**good, "at": 200}, want)

    # the app ended right after a Done: the list has the set; then a double set, a wrong number, and the app was faster
    app = {"setKey": "s2", "at": 150, "byApp": True, "log": '{"w":60,"r":6,"unit":"kg"}'}
    assert cut_state([app], {}, "s2", 60.0, 6.0)[1].startswith("PROVEN")
    assert cut_state([app, app], {}, "s2", 60.0, 6.0)[0]
    assert cut_state([app], {}, "s2", 62.5, 6.0)[0]
    assert cut_state([], {}, "s2", 60.0, 6.0)[1].startswith("NOT PROVEN")
    assert cut_state([], {"set": "s2"}, "s2", 60.0, 6.0)[1].startswith("NOT PROVEN")
    assert cut_state([{**app, "byApp": None}], {}, "s2", 60.0, 6.0)[1].startswith("NOT PROVEN")
    script = cut_script(done_line(item, 60, 6, 1764400000000)).splitlines()
    assert script[1].endswith("2>&1 &") and script.index("kill -9 $p") > script.index("done")

    # the button of the rest: right; then the numbers of the plan, another row, and the open app with the old numbers
    closed = {"doneSet": "s6", "doneLog": '{"r":5,"unit":"kg","w":62.5}'}
    assert button_faults(closed, "s6", 62.5, 5.0, False) == []
    assert button_faults({"doneSet": "s6", "doneValues": "65|5||"}, "s6", 62.5, 5.0, False)
    assert button_faults(closed, "s7", 62.5, 5.0, False)
    assert button_faults({"doneSet": "s6", "doneValues": "62.5|5||"}, "s6", 62.5, 5.0, True) == []
    assert button_faults(closed, "s6", 62.5, 5.0, True)

    # the words of the note: a name with a comma; then a label with no set, no label, a set with no number
    assert note_words("Row, Cable, set 4") == ("Set 4 is not saved yet", "Row, Cable. ")
    assert refused(note_words, "Bench")
    assert refused(note_words, None)
    assert refused(note_words, "Bench, set")
    print("watch_done.py self-test: ok")
    return 0


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    if sys.argv[1:] == ["--self-test"]:
        return self_test()
    p = argparse.ArgumentParser(description="plays the watch for phone part uf510")
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("item")
    c.add_argument("name")
    c.add_argument("--set", type=int, required=True)
    c.add_argument("--w", type=float)
    c.add_argument("--r", type=float)
    c.add_argument("--row-not")
    c.add_argument("--row-as")
    c.add_argument("--same")
    c.add_argument("--of", type=int, default=SETS)
    c.add_argument("--filled", action="store_true")
    c.set_defaults(run=cmd_item)
    c = sub.add_parser("send")
    c.add_argument("tag")
    c.add_argument("--item", required=True)
    c.add_argument("--w", type=float, required=True)
    c.add_argument("--r", type=float, required=True)
    c.add_argument("--since")
    c.add_argument("--min", type=int, default=0)
    c.add_argument("--max", type=int, default=10 ** 9)
    c.set_defaults(run=cmd_send)
    c = sub.add_parser("cut")
    c.add_argument("tag")
    c.add_argument("--item", required=True)
    c.add_argument("--w", type=float, required=True)
    c.add_argument("--r", type=float, required=True)
    c.set_defaults(run=cmd_cut)
    c = sub.add_parser("note")
    c.add_argument("state", choices=["up", "none"])
    c.add_argument("--item", required=True)
    c.set_defaults(run=cmd_note)
    c = sub.add_parser("kept")
    c.set_defaults(run=cmd_kept)
    c = sub.add_parser("button")
    c.add_argument("tag")
    c.add_argument("--item", required=True)
    c.add_argument("--w", type=float, required=True)
    c.add_argument("--r", type=float, required=True)
    c.add_argument("--by-app")
    c.set_defaults(run=cmd_button)
    c = sub.add_parser("ring")
    c.add_argument("when", choices=["start", "end"])
    c.set_defaults(run=cmd_ring)
    for c in sub.choices.values():
        c.add_argument("--out", required=True)
    a = p.parse_args()
    try:
        print("ok: " + a.run(a))
        return 0
    except AppFault as e:
        print(f"APP: {e}")
        return 1
    except TestFault as e:
        print(f"TEST FAULT: {e}")
        return 2
    except Exception as e:  # anything not foreseen is the script's fault, never the app's
        print(f"TEST FAULT: {type(e).__name__}: {e}")
        return 2


if __name__ == "__main__":
    sys.exit(main())
