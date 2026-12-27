#!/usr/bin/env python3
"""R-1166 (plan apple-watch-foundation, tasks 5.3 and 5.4): a simulated iPhone and a simulated Apple Watch talk.

Job `pair` of .github/workflows/apple-watch.yml, on a Mac:  apple_watch_pair.py <MettleUp.app> <folder for the results>

Parts, each with its own result line at the end:
  1 near    the iPhone app is open, the watch logs the next set
  2 closed  the iPhone app is closed, the watch logs a set, then the iPhone app opens
  3 away    the iPhone is off, the watch logs three sets, then the iPhone starts
  4 both    the watch logs 20 sets while the iPhone ticks and unticks another row; both must still answer after it
  5 rest    "+15s" and the orange line of the real rest page move and end the iPhone's rest (R-1167, task B.13)
  6 gone    a set for a workout that the iPhone no longer has: the watch says so, also after it is started again
  7 colour  inside part 3, while the iPhone is off: the pages draw with the gym's colour, and orange without one (R-1273)
and the answers P3, P4 and P6 of design.md section 6.

What proves a part: the app's own saved workout and its table watch_sets, read from a COPY of the iPhone's database, and
the log file of the watch app. Maestro's pictures of the ticked rows come on top.

HOW THIS TEST CAN BE WRONG, and what stands against it
 1. Device names. No name is looked up: the test makes its own iPhone and watch and uses their ids. The kinds come from
    what the newest system on this Mac supports.
 2. Two watches paired. A ready-made iPhone can come with a watch. This iPhone is new, so it has only ours.
 3. A slow start. The first run of this test died of a 20-minute limit. Every wait has its own limit, many times the
    normal time, and prints how long it took. A limit that is hit while the Mac starts devices is a CLOUD line.
 4. The log of the part before. The watch app adds to one file. Before each start the app is ended and the file is moved
    away, so an old "answer saved" can never count. Answers are matched to the keys of the sets logged in this part.
 5. An app started too early. "Started" is tried 3 times; the watch app itself waits up to 60 s for the first message,
    and part 1 opens it only after the flow has photographed the open workout.
 6. The watch app sleeps, as on a wrist that is lowered. When no answer shows, the test opens it again with `listen`,
    which logs no set. The line then says "after the watch app was opened again".
    Apple can also open it by itself, and then it writes no log. So a set that has left the watch's own outbox file
    counts as answered: only a final answer takes it out.
 7. A word on the screen has changed. test_apple_watch_pair.py looks up every word of the three flows in the app's code.
    A flow that fails while the database is right gives NOT PROVEN with the label TEST, never "sets lost".
 8. `clearState` in a flow removes the iPhone app, and the watch app with it. No flow here uses it.
 9. Reading the database while the app writes. Only a copy is opened; a copy taken at a bad moment is taken again.
10. "In use" and record pop-ups cover the rows. The flows close "In use". The workout of part 4 has no rest and no
    earlier numbers, so nothing pops up there.
11. The two sides miss each other in part 4. The watch starts at the iPhone's first tick, and the test counts the
    iPhone's ticks between the watch's first and last set. Under 3 = NOT PROVEN, not a pass.
12. Nothing crosses, and the test calls that a "no" too early. A new pair first compares its lists of apps; on this slow
    Mac that took 20 minutes after the start, and until then the watch says active=false (run 51647418991: the first
    message came 3 seconds before the test gave up). So the test first waits for the end of that work (16), `ping` asks Apple's session itself, past our code, again and again for 20 minutes, and no device starts
    again in between (that begins the 20 minutes anew). Still nothing = the job says so in one line and is not red
    (P3 = no). It IS red when the iPhone app never made its link files: then our part did not run at all.
13. An app that broke and started again would look fine. The process number of part 4 is compared, and every crash
    report of the two apps makes the job red.
14. The watch still has the rows of the part before when part 4 starts, and logs one that is no longer there. So part 4
    first waits until the watch's own file holds the new rows.
15. A new message of the iPhone would take the colour of part 7 away. So part 7 runs while the iPhone is off; it puts
    the watch's file back as it was, also when it fails.
16. The iPhone app sends nothing while Apple says that there is no watch app, and Apple knows a watch app that was put
    there by hand only after that first comparing. Run 52045580366 started too early: the watch was heard, the iPhone
    said nothing, and six parts were red for this one reason. So part 1 looks if the iPhone app has sent its state; if
    it never does, the job is red with that one line, and no other part runs. It looks only when the workout is open: on
    its Welcome page the app has not started its side of the link. Run 52084889544 waited 20 minutes there, for nothing.
    Run 52072915374 showed why Apple forgets it again. The iPhone also tries to put the watch app there by itself. On
    a watch of the simulator that can never work: it says "Current available space is 0 bytes". The try fails 10
    minutes after it began, and then the iPhone notes "not installed", also when the app is there. So the test puts the
    app there at once, waits until Apple's own try has failed, and puts it there again: only that note stays. It looks
    at the note again before each part, because an iPhone that starts anew can try again.
17. The demo has no account, so at its second start the app shows its sign-in page once, with "Not now". `closed` writes
    that answer into the app's own database, as the button does.
"""
from __future__ import annotations

import copy
import json
import os
import re
import shutil
import signal
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path

PHONE_ID = "com.mettleup.app"
WATCH_ID = "com.mettleup.app.watchkitapp"
QA = Path(__file__).resolve().parents[2] / "apps" / "mobile" / "qa"
PARTS = ["1 near", "2 closed", "3 away", "4 both", "5 rest", "6 gone", "7 colour"]
DARK_BLUE = "#0A1F44"
REST_S = 120
SIGN_IN_KEY = "upgrade_signin_seen"  # UPGRADE_SEEN_KEY of the app (upgradeAsk.ts)
DRAFT_KEY = "activeWorkoutDraft"
MUTE = ("the watch was heard, but the iPhone app never sent its state: Apple still says that there is no watch app (CLOUD), "
        "or the app does not send; read the lines 'wcd' and 'appconduitd' of iphone-system.log")
NO_TALK = "the simulators of this Mac do not pass messages"
ROW_A = "Link Row A"
ROW_B = "Link Row B"
TOTAL_S = 115 * 60
OWN_S = 3000  # Apple's own try to put the watch app on the watch; it failed 39 minutes after the pair was made in run 52072915374
HELLO_S = 1200  # the first message of a new pair
STATE_S = 300  # the iPhone app's own state, after the workout is open
WORDS_S = 30  # the first line of a watch app that has our words; it comes in about 1 s
LATE_S = 600  # after the iPhone was off or its app closed: late is not lost


class Unproven(Exception):
    """The machine or this test did not get far enough: says nothing about the app."""


class Bad(Exception):
    """The app did something wrong."""


# ---------------------------------------------------------------- pure helpers (test_apple_watch_pair.py)


def version_key(version: str) -> list[int]:
    return [int(n) for n in re.findall(r"\d+", version)]


def newest(runtimes: dict, system: str, patterns: list[str]) -> tuple[str, str] | None:
    """(device type id, runtime id) of the newest usable `system`; the first pattern with a match wins."""
    fits = [r for r in runtimes["runtimes"] if r.get("isAvailable") and f".{system}-" in r["identifier"]]
    for r in sorted(fits, key=lambda r: version_key(r["version"]), reverse=True):
        for pattern in patterns:
            types = [t for t in r.get("supportedDeviceTypes", []) if re.match(pattern, t["name"])]
            if types:
                best = max(types, key=lambda t: (version_key(t["name"]), t["name"]))
                return best["identifier"], r["identifier"]
    return None


def pair_state(pairs: dict, watch: str) -> str:
    for p in pairs.get("pairs", {}).values():
        if p.get("watch", {}).get("udid") == watch:
            return p.get("state", "")
    return "not paired"


def read_log(text: str) -> dict:
    """The LINKTEST lines of the watch app."""
    out: dict = {"logged": [], "counted": 0, "answers": [], "waiting": None, "waitings": [], "heard": [], "ping": [], "session": None, "other": []}
    for line in text.splitlines():
        if not line.startswith("LINKTEST "):
            continue
        w = line[len("LINKTEST "):].split(" ")
        if w[0] == "logged" and len(w) >= 2:
            out["logged"].append(w[1])
        elif w[0] == "answer" and len(w) == 3:
            out["answers"].append((w[1], w[2]))
        elif w[0] == "waiting" and len(w) == 2:
            out["waiting"] = int(w[1])
            out["waitings"].append(int(w[1]))
            out["counted"] = len(out["logged"])  # the line "waiting" comes just after the line "logged"
        elif w[0] == "heard" and len(w) == 3:
            out["heard"].append((w[1], int(w[2])))
        elif w[0] == "ping" and len(w) >= 4:
            out["ping"].append((w[1], int(w[2]), " ".join(w[3:])))
        elif w[0] == "session":
            out["session"] = " ".join(w[1:])
        else:
            out["other"].append(" ".join(w))
    return out


def rows_of(draft: dict | None) -> list[tuple[dict, dict]]:
    return [(ex, s) for ex in (draft or {}).get("exercises", []) for s in ex.get("sets", [])]


def ticked(draft: dict | None) -> set[str]:
    return {s["key"] for _, s in rows_of(draft) if s.get("done")}


def spoken_row(draft: dict, key: str) -> str:
    """The row as SetRow.tsx reads it out, as a pattern: every odd letter becomes a dot, so no escaping is needed."""
    for ex in draft["exercises"]:
        n = 0
        for s in ex["sets"]:
            plain = not s.get("isWarmup") and s.get("setType") not in ("drop", "failure")
            if not s.get("isWarmup") and s.get("setType") != "drop":
                n += 1
            if s["key"] == key:
                name = re.sub(r"[^A-Za-z0-9 ]", ".", ex["name"])
                return f"{name} set {n}" if plain else f"{name} .*"
    raise Unproven(f"the row {key} is not in the saved workout")


def tick_problems(before: dict, after: dict, logged: list[str], handled: list[dict], *, answers=("saved",),
                  ignore: frozenset = frozenset()) -> list[str]:
    """Every logged set ticked once, with its own numbers, in order; nothing else changed. [] = right."""
    bad = []
    if len(set(logged)) != len(logged):
        bad.append(f"the watch logged the same row twice: {logged}")
    if before.get("startedAt") != after.get("startedAt"):
        bad.append("another workout is open now")
    shape = [(ex["key"], [s["key"] for s in ex["sets"]]) for ex in before["exercises"]]
    if shape != [(ex["key"], [s["key"] for s in ex["sets"]]) for ex in after["exercises"]]:
        bad.append("the workout has other rows than before")
    new = ticked(after) - ticked(before) - ignore
    if set(logged) - ticked(after):
        bad.append(f"LOST: not ticked on the iPhone: {sorted(set(logged) - ticked(after))}")
    if new - set(logged):
        bad.append(f"ticked without a set of the watch: {sorted(new - set(logged))}")
    rows = {s["key"]: s for _, s in rows_of(after)}
    typed = {s["key"]: s for _, s in rows_of(before)}
    times = []
    for key in logged:
        mine = [h for h in handled if h["set_key"] == key]
        if len(mine) != 1:
            bad.append(f"{key}: handled {len(mine)} times, must be 1")
            continue
        h, row = mine[0], rows.get(key, {})
        if h["answer"] not in answers:
            bad.append(f"{key}: the answer is {h['answer']}")
        if h["answer"] != "saved":
            continue
        times.append(row.get("doneAt") or 0)
        weight = h["w"] if h["w"] is None or h["unit"] != "lb" else h["w"] * 0.45359237
        if weight is not None and (row.get("weightKg") is None or abs(weight - row["weightKg"]) > 0.06):
            bad.append(f"{key}: the watch sent {weight} kg, the row has {row.get('weightKg')}")
        if h["r"] is not None and h["r"] != row.get("reps"):
            bad.append(f"{key}: the watch sent {h['r']} reps, the row has {row.get('reps')}")
        # The watch shows what was typed on the iPhone, so the same numbers must come back.
        for name, far in (("weightKg", 0.06), ("reps", 0)):
            was, now = typed.get(key, {}).get(name), row.get(name)
            if was is not None and (now is None or abs(was - now) > far):
                bad.append(f"{key}: {name} was typed as {was} and is {now} after the set of the watch")
    if times != sorted(times):
        bad.append("the rows are not ticked in the order of the watch")
    return bad


def two_row_workout(draft: dict, now: int, rows: int = 30) -> dict:
    """The open workout, changed for part 4: exercise A with one row for the iPhone, exercise B with `rows` for the
    watch. The first row of B is ticked, so the watch goes on in B while A is open."""
    usable = [e for e in draft["exercises"] if e.get("logType") in (None, "weight_reps")]
    if not usable:
        raise Unproven("the demo workout has no exercise with weight and reps")

    def exercise(src: dict, key: str, name: str, count: int) -> dict:
        ex = copy.deepcopy(src)
        for k in ("supersetGroup", "roundRestSec", "previousWarmups", "lastFrom", "elsewhere", "swappedFrom", "startRows"):
            ex.pop(k, None)
        ex.update(key=key, name=name, previousSets=[], restSec=0, recordToasted=True, bests=None)
        ex["sets"] = [{"key": f"{key}_{n}", "weightKg": 20, "reps": 8, "isWarmup": False, "done": False}
                      for n in range(1, count + 1)]
        return ex

    out = copy.deepcopy(draft)
    a, b = exercise(usable[0], "aw_a", ROW_A, 1), exercise(usable[-1], "aw_b", ROW_B, rows)
    b["sets"][0].update(done=True, doneAt=now)
    out["exercises"] = [a, b]
    return out


def with_rest(draft: dict, now: int) -> dict:
    """The workout of part 4 with a rest after each set."""
    out = two_row_workout(draft, now)
    for ex in out["exercises"]:
        ex["restSec"] = REST_S
    return out


def pages(other: list[str], kind: str) -> list[str]:
    """What the lines `page <kind> ...` of the watch say, in their order."""
    start = f"page {kind} "
    return [line[len(start):] for line in other if line.startswith(start)]


def install_note(phone_log: str) -> str:
    """What the iPhone has noted about the watch app, from the lines of `appconduitd`: "asked" = Apple's own try has not
    ended, so its end can still wipe the note; "failed" = it wiped it; "installed" = noted and safe; "" = nothing yet."""
    note = ""
    for line in phone_log.splitlines():
        if WATCH_ID not in line or "appconduitd" not in line:
            continue
        if f"install operation for {WATCH_ID}" in line:  # "Enqueueing (first) ..." and "Dequeued ..."
            note = "asked"
        elif f"Failed to install app {WATCH_ID}" in line:
            note = "failed"
        elif f"Setting state to installed for {WATCH_ID}" in line and note != "asked":
            note = "installed"
    return note


def talk(watch_log: str, phone_heard: bool) -> dict:
    """What crossed, by each way. `none`: not one message in either direction."""
    log = read_log(watch_log)
    ways = {
        "watch->iPhone": phone_heard or "fast reply" in log["other"] or any(r == "fast" and a == "reply" for r, _, a in log["ping"]),
        "iPhone->watch fast": any(r == "fast" for r, _ in log["heard"]),
        "iPhone->watch sure": any(r in ("sure", "stored") for r, _ in log["heard"]),
    }
    down = ways["iPhone->watch fast"] or ways["iPhone->watch sure"]
    return {"ways": ways, "yes": ways["watch->iPhone"] and down, "none": not any(ways.values()),
            "started": log["session"] is not None and "active=true" in log["session"]}


def size_answer(watch_log: str) -> str:
    """P6: do about 64 KB (60,000 letters) fit by both roads, both ways?"""
    log = read_log(watch_log)
    up = {(road, size): what for road, size, what in log["ping"] if size > 0}
    down = {road: max([n for r, n in log["heard"] if r == road], default=0) for road in ("fast", "sure")}
    ok = up.get(("fast", 60_000)) == "reply" and up.get(("sure", 60_000)) == "accepted" and min(down.values()) >= 60_000
    text = ", ".join(f"{road} {size}: {what}" for (road, size), what in sorted(up.items())) or "nothing sent"
    return (f"{'yes' if ok else 'no'}: watch->iPhone {text}; iPhone->watch largest that arrived: "
            f"fast {down['fast']}, sure {down['sure']} bytes")


def verdict(results: dict[str, tuple[str, str]], no_talk: bool, crashes: list[str]) -> tuple[list[str], int]:
    """One line for each part, and the exit code. Only a silent pair of simulators ends without red."""
    lines = []
    for part in PARTS:
        state, why = results.get(part, ("NOT RUN", "the test did not get here"))
        if no_talk and state != "PASS":
            state, why = "NOT PROVEN", NO_TALK
        lines.append(f"PART {part}: {state}" + (f" - {why}" if why else ""))
    lines += [f"CRASH: {c}" for c in crashes]
    if crashes:
        return lines, 1
    if no_talk:
        return lines, 0
    return lines, 0 if all(results.get(p, ("",))[0] == "PASS" for p in PARTS) else 1


# ---------------------------------------------------------------- the Mac


class Mac:
    def __init__(self, app: Path, out: Path):
        self.app, self.out = app, out
        self.began = time.time()
        self.phone = self.watch = ""
        self.data: dict[str, Path] = {}
        self.watch_text = ""  # every log of the watch app, of all parts
        self.streams: list[subprocess.Popen] = []
        self.probes: dict[str, str] = {}
        self.results: dict[str, tuple[str, str]] = {}
        self.phone_heard = False
        self.mute = False  # the watch was heard, and the iPhone app never sent its state
        self.watch_app = app  # the watch app inside the built iPhone app
        self.ready = False  # both apps are on the two devices
        self.flow_now: Flow | None = None
        (out / "pictures").mkdir(parents=True, exist_ok=True)

    # ---- small things

    def say(self, text: str) -> None:
        line = f"[{int(time.time() - self.began) // 60:02d}:{int(time.time() - self.began) % 60:02d}] {text}"
        print(line, flush=True)
        with open(self.out / "pair.log", "a", encoding="utf-8") as f:
            f.write(line + "\n")

    def left(self) -> float:
        return TOTAL_S - (time.time() - self.began)

    def sim(self, *args: str, limit: float = 120, must: bool = True) -> str:
        cmd = ["xcrun", "simctl", *args]
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=max(5, min(limit, self.left())))
        except subprocess.TimeoutExpired:
            if must:
                raise Unproven(f"CLOUD: 'simctl {' '.join(args)}' took over {limit:.0f} s") from None
            return ""
        if r.returncode and must:
            raise Unproven(f"CLOUD: 'simctl {' '.join(args)}' failed: {r.stderr.strip()[-300:]}")
        return r.stdout if not r.returncode else ""

    def wait(self, what: str, limit: float, look, every: float = 0.5):
        """The first true value of look(), or None after `limit` seconds. Prints how long it took."""
        start = time.time()
        while True:
            value = look()
            took = time.time() - start
            if value:
                self.say(f"  {what}: after {took:.1f} s")
                return value
            if took > limit or self.left() <= 0:
                self.say(f"  {what}: NOT within {took:.0f} s")
                return None
            time.sleep(every)

    def picture(self, name: str) -> None:
        for side, udid in (("iphone", self.phone), ("watch", self.watch)):
            if udid:
                self.sim("io", udid, "screenshot", str(self.out / "pictures" / f"{name}-{side}.png"), limit=60, must=False)

    # ---- the two devices

    def set_up(self) -> None:
        runtimes = json.loads(self.sim("list", "runtimes", "-j"))
        kinds = {"iPhone": newest(runtimes, "iOS", [r"iPhone \d+ Pro Max$", r"iPhone \d+( Pro)?$"]),
                 "Apple Watch": newest(runtimes, "watchOS", [r"Apple Watch Series \d+"])}
        for name, kind in kinds.items():
            if not kind:
                raise Unproven(f"CLOUD: this Mac has no simulator for an {name}")
            self.say(f"{name}: {kind[0].split('.')[-1]} with {kind[1].split('.')[-1]}")
        self.phone = self.sim("create", "Link iPhone", *kinds["iPhone"]).strip()
        self.watch = self.sim("create", "Link Watch", *kinds["Apple Watch"]).strip()
        pair = self.sim("pair", self.watch, self.phone).strip()
        self.sim("pair_activate", pair, must=False)  # it says "already active" when it is
        self.boot_both()
        self.sim("install", self.phone, str(self.app), limit=600)
        watch_apps = list((self.app / "Watch").glob("*.app"))
        if len(watch_apps) != 1:
            raise Unproven(f"TEST: {len(watch_apps)} apps in the Watch folder of the built app")
        self.watch_app = watch_apps[0]
        self.put_watch_app()
        self.own_try_ended()
        self.ready = True

    def note(self) -> str:
        file = self.out / "iphone-system.log"
        return install_note(file.read_text(encoding="utf-8", errors="replace")) if file.exists() else ""

    def put_watch_app(self) -> None:
        self.sim("install", self.watch, str(self.watch_app), limit=600)
        self.say("  the watch app is installed by hand")

    def own_try_ended(self) -> None:
        """Fault 16: only what is installed after Apple's own try stays noted on the iPhone."""
        since: list[float] = []

        def ended() -> bool:
            note = self.note()
            if note != "installed":
                since.clear()
            elif not since:
                since.append(time.time())
            return note == "failed" or bool(since) and time.time() - since[0] > 180  # noted, and no try of its own

        self.wait("Apple's own try to put the watch app on the watch has ended", OWN_S, ended, every=10)
        self.say(f"  the iPhone's note about the watch app: '{self.note()}'")
        if self.note() != "installed":
            self.noted_again(clean=True)

    def noted_again(self, clean: bool = False) -> None:
        """`clean`: when the second copy is not noted, the app is taken off first (its data goes too)."""
        time.sleep(10)  # the note is wiped 2 seconds after the line "Failed to install"
        self.put_watch_app()
        if self.wait("the iPhone notes the watch app", 180, lambda: self.note() == "installed", every=5) or not clean:
            return
        self.sim("uninstall", self.watch, WATCH_ID, must=False)
        self.put_watch_app()
        self.wait("the iPhone notes the new watch app", 180, lambda: self.note() == "installed", every=5)

    def boot_both(self) -> None:
        for udid in (self.phone, self.watch):
            self.sim("boot", udid, limit=300, must=False)  # one that is on already refuses; `bootstatus -b` starts one that is off
        self.started(self.phone, "the iPhone")
        self.started(self.watch, "the watch")
        self.sim("ui", self.phone, "appearance", "dark", must=False)
        self.connected()
        self.stream(self.watch, "watch")
        self.stream(self.phone, "iphone")

    def connected(self) -> None:
        self.wait("the pair is connected", 300, lambda: "(active, connected)" in self.pair_now(), every=5)
        self.say(f"pair: {self.pair_now()}")

    def is_off(self, udid: str) -> bool:
        text = self.sim("list", "devices", "-j", must=False)
        devices = [d for group in json.loads(text)["devices"].values() for d in group] if text else []
        return any(d["udid"] == udid and d.get("state") != "Booted" for d in devices)

    def started(self, udid: str, who: str) -> None:
        start = time.time()
        self.sim("bootstatus", udid, "-b", limit=1200)
        self.say(f"  {who} has started: after {time.time() - start:.0f} s more")

    def pair_now(self) -> str:
        text = self.sim("list", "pairs", "-j", must=False)
        return pair_state(json.loads(text), self.watch) if text else ""

    def stream(self, udid: str, name: str) -> None:
        # `wcd` is Apple's own part that carries the messages; it says why nothing crosses.
        cmd = ["xcrun", "simctl", "spawn", udid, "log", "stream", "--level", "info", "--style", "compact", "--predicate",
               'eventMessage CONTAINS "[WatchLink]" OR eventMessage CONTAINS "LINKTEST" OR '
               'eventMessage CONTAINS "[ForgeErr]" OR process == "wcd" OR process == "appconduitd" OR '
               'subsystem == "com.facebook.react.log"']
        with open(self.out / f"{name}-system.log", "ab") as f:
            self.streams.append(subprocess.Popen(cmd, stdout=f, stderr=subprocess.STDOUT))

    def folder(self, udid: str, app_id: str) -> Path:
        """The app's data folder. simctl tells it only while the device is on, so the newest answer is kept."""
        text = self.sim("get_app_container", udid, app_id, "data", limit=60, must=False).strip()
        if text:
            self.data[app_id] = Path(text)
        if app_id not in self.data:
            raise Unproven(f"CLOUD: no data folder of {app_id}")
        return self.data[app_id]

    def open_app(self, udid: str, app_id: str, *args: str) -> None:
        for attempt in (1, 2, 3):
            if self.sim("launch", "--terminate-running-process", udid, app_id, *args, limit=180, must=False):
                return
            self.say(f"  {app_id} did not open (try {attempt})")
            time.sleep(15)
        raise Unproven(f"CLOUD: {app_id} did not open in 3 tries")

    def open_phone(self) -> None:
        self.open_app(self.phone, PHONE_ID)
        self.say("  the iPhone app is opened")

    def close_phone(self) -> None:
        self.sim("terminate", self.phone, PHONE_ID, must=False)
        time.sleep(3)

    def phone_pid(self) -> str:
        """The process number; "-" = the app does not run; "" = the iPhone gave no list, so nobody knows."""
        for _ in range(3):
            text = self.sim("spawn", self.phone, "launchctl", "list", must=False)
            for line in text.splitlines():
                if f"UIKitApplication:{PHONE_ID}[" in line:
                    return line.split()[0]
            if text:
                return "-"
            time.sleep(2)
        return ""

    # ---- the watch app and its log

    def log_file(self) -> Path:
        return self.folder(self.watch, WATCH_ID) / "Documents" / "link-test.log"

    def command(self, name: str) -> None:
        """Opens the watch app with `-linkTest <name>` and an empty log. Apple itself opens the watch app for a message of
        the iPhone. When that falls between our end and our start, our start only brings that app to the front: it has not
        got our words and writes no line (run 52099423223, part 6). With our words it writes its first line in about 1 s."""
        for attempt in (1, 2, 3):
            self.sim("terminate", self.watch, WATCH_ID, must=False)
            self.keep_log()
            self.log_file().unlink(missing_ok=True)
            self.open_app(self.watch, WATCH_ID, "-linkTest", name)
            self.say(f"  the watch app is opened with '{name}'")
            end = time.time() + WORDS_S
            while not self.text():
                if time.time() > end:
                    break
                time.sleep(0.5)
            else:
                return
            self.say(f"  no line of the watch app in {WORDS_S} s: Apple had opened it without our words (try {attempt})")

    def text(self) -> str:
        file = self.log_file() if WATCH_ID not in self.data else self.data[WATCH_ID] / "Documents" / "link-test.log"
        try:
            return file.read_text(encoding="utf-8", errors="replace")
        except FileNotFoundError:
            self.folder(self.watch, WATCH_ID)  # an app that was installed again has another folder
            return ""

    def keep_log(self) -> None:
        text = self.text()
        if text:
            self.watch_text += text
            with open(self.out / "watch-link-test.log", "a", encoding="utf-8") as f:
                f.write(text + "----\n")

    def log(self) -> dict:
        return read_log(self.text())

    def log_sets(self, name: str, count: int, limit: float) -> list[str]:
        self.command(name)
        done = self.wait(f"the watch has logged {count}", limit,
                         lambda: self.log()["counted"] >= count or "no next set" in self.log()["other"])
        log = self.log()
        if not done or len(log["logged"]) < count:
            raise Bad(f"the watch logged {len(log['logged'])} of {count} sets; its log: {self.text()[-400:]!r}")
        return log["logged"]

    def answers_for(self, keys: list[str], limit: float) -> dict[str, str]:
        """The watch's answers for these sets. The watch app may sleep, so it is opened once more when they stay out."""
        def all_in(found):
            return lambda: not set(keys) & (set(self.outbox()) - {k for _, k in self.log()["answers"]} - set(found))
        first: dict[str, str] = {}
        if not self.wait("the watch has every answer", limit, all_in(first)):
            first = {k: a for a, k in self.log()["answers"]}
            self.command("listen")
            self.wait("the watch has every answer, after the watch app was opened again", 90, all_in(first))
        time.sleep(1)  # the file is written just before the line in the log
        # Apple may open the watch app in the background, without our launch words: it then writes no log.
        gone = {k: "answered while the watch app wrote no log" for k in keys if k not in self.outbox()}
        return {**gone, **first, **{k: a for a, k in self.log()["answers"]}}

    def outbox(self) -> list[str]:
        """The rows that still wait on the watch, from the app's own file. Only a final answer takes a set out of it."""
        file = self.folder(self.watch, WATCH_ID) / "Library" / "Application Support" / "apple-watch-link" / "outbox.json"
        try:
            return [s["setKey"] for s in json.loads(file.read_text(encoding="utf-8"))["sets"]]
        except FileNotFoundError:
            return []

    def watch_rows(self) -> list[str]:
        """The next rows as the watch has them on its disk."""
        return [r["setKey"] for r in (self.watch_file("phone-state.json").get("workout") or {}).get("rows", [])]

    def link_file(self, name: str) -> Path:
        return self.folder(self.watch, WATCH_ID) / "Library" / "Application Support" / "apple-watch-link" / name

    def watch_file(self, name: str) -> dict:
        """A file of the link on the watch; {} = not there."""
        file = self.link_file(name)
        try:
            return json.loads(file.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {}

    # ---- the iPhone's own files

    def phone_has(self, name: str) -> bool:
        """`install-id.json`: our part of the link ran. `sent-counter.json`: it has also sent the state of the app."""
        base = self.data.get(PHONE_ID)
        return base is not None and (base / "Library" / "Application Support" / "apple-watch-link" / name).exists()

    def silent(self) -> bool:
        """Not one message has crossed so far."""
        self.inbox()
        return talk(self.watch_text + self.text(), self.phone_heard)["none"]

    def keep_files(self, tag: str) -> None:
        """What both apps have on their disks now: enough to find a fault without a second run."""
        to = self.out / "files" / tag
        to.mkdir(parents=True, exist_ok=True)
        for app_id, side in ((PHONE_ID, "iphone"), (WATCH_ID, "watch")):
            if app_id in self.data:
                link = self.data[app_id] / "Library" / "Application Support" / "apple-watch-link"
                for file in link.glob("*") if link.is_dir() else []:
                    shutil.copy(file, to / f"{side}-{file.name}")
        if PHONE_ID in self.data:
            draft, handled = self.saved(keep=to / "forgeai.db")
            (to / "saved.json").write_text(json.dumps({"open workout": draft, "handled": handled}, indent=1), encoding="utf-8")

    def inbox(self) -> str:
        """The iPhone's inbox file as text: it names the watch and every set that has arrived."""
        base = self.data.get(PHONE_ID) or self.folder(self.phone, PHONE_ID)
        try:
            text = (base / "Library" / "Application Support" / "apple-watch-link" / "inbox.json").read_text(encoding="utf-8")
        except FileNotFoundError:
            return ""
        if json.loads(text).get("watch"):
            self.phone_heard = True
        return text

    def database(self) -> Path:
        return (self.data.get(PHONE_ID) or self.folder(self.phone, PHONE_ID)) / "Documents" / "SQLite" / "forgeai.db"

    def saved(self, keep: Path | None = None) -> tuple[dict | None, list[dict]]:
        """(the open workout, the handled sets), from a copy of the database. The newest rows stand in the -wal file, so
        both files are copied, and the copy counts only when the app wrote to neither of them in between: a mix of an old
        and a new file would look like a lost set."""
        files = [Path(str(self.database()) + end) for end in ("", "-wal")]
        for _ in range(30):
            with tempfile.TemporaryDirectory() as folder:
                try:
                    copied = Path(folder) / "copy.db"
                    was = stamps(files)
                    for src, end in zip(files, ("", "-wal")):
                        if src.exists():
                            shutil.copyfile(src, str(copied) + end)
                    if stamps(files) != was:
                        time.sleep(0.1)
                        continue
                    if not copied.exists():
                        return None, []
                    found = read_saved(copied)  # closing it takes the -wal file into the copy
                    if keep:
                        shutil.copyfile(copied, keep)
                    return found
                except (sqlite3.DatabaseError, FileNotFoundError, json.JSONDecodeError):
                    time.sleep(0.3)
        raise Unproven("TEST: no good copy of the iPhone's database in 30 tries")

    def change_draft(self, change) -> dict:
        """Changes the saved workout while the app is closed."""
        self.close_phone()
        draft, _ = self.saved()
        if not draft:
            raise Unproven("there is no open workout on the iPhone")
        new = change(draft)
        db = sqlite3.connect(self.database(), timeout=20)
        try:
            with db:
                db.execute("UPDATE meta SET value = ? WHERE key = ?", (json.dumps(new), DRAFT_KEY))
        finally:
            db.close()
        return new

    # ---- Maestro

    def flow(self, name: str, env: dict[str, str]) -> "Flow":
        self.flow_now = Flow(self, name, env)
        return self.flow_now

    def show_rows(self, draft: dict, keys: list[str], tag: str) -> None:
        rows = [spoken_row(draft, k) for k in keys]
        rows += [rows[-1]] * (3 - len(rows))
        self.flow("ios-aw-rows", {"ROW1": rows[0], "ROW2": rows[1], "ROW3": rows[2], "TAG": tag}).finish(900)

    # ---- the parts

    def part(self, name: str, work) -> None:
        self.say(f"PART {name}")
        if self.left() < 240:
            self.results[name] = ("NOT RUN", "CLOUD: the time of the job is used up")
            return
        try:
            if name != "7 colour" and self.note() == "failed":  # part 7 runs inside part 3, while the iPhone is off
                self.noted_again()
            note = work()
            self.results[name] = ("PASS", note or "")
        except Bad as e:
            self.results[name] = ("FAIL", str(e))
        except Unproven as e:
            self.results[name] = ("NOT PROVEN", str(e))
        except Exception as e:  # a fault of this script never stops the other parts
            self.results[name] = ("NOT PROVEN", f"TEST: {type(e).__name__}: {e}")
        if self.flow_now:  # a flow that still runs would hold the iPhone of the next part
            self.flow_now.stop()
            self.flow_now = None
        self.say(f"PART {name}: {' - '.join(self.results[name])}")
        self.picture(name.replace(" ", "-"))
        try:
            self.keep_files(name.replace(" ", "-"))
        except Exception as e:  # only evidence: it never changes a result
            self.say(f"  the files of this part were not kept: {type(e).__name__}: {e}")

    def judge(self, before: dict, logged: list[str], answers: dict[str, str], allowed=("saved",),
              ignore: frozenset = frozenset()) -> dict:
        """Raises Bad when a set was lost, doubled or changed, or got no answer."""
        after, handled = self.saved()
        if not after:
            raise Bad("the open workout is gone from the iPhone")
        problems = tick_problems(before, after, logged, handled, answers=allowed, ignore=ignore)
        problems += [f"{k}: no answer on the watch" for k in logged if k not in answers]
        if not problems and self.outbox():
            problems.append(f"still waiting on the watch: {self.outbox()}")
        if problems:
            raise Bad("; ".join(problems))
        return after

    def open_workout(self) -> dict:
        draft, _ = self.saved()
        if not draft:
            raise Unproven("part 1 left no open workout on the iPhone")
        return draft

    def hello(self) -> None:
        """P3 without our engine: does one message get an answer? The first one of a new pair can take 20 minutes."""
        self.open_phone()
        self.folder(self.phone, PHONE_ID)
        time.sleep(15)
        start, tries = time.time(), 0
        while True:
            tries += 1
            if self.note() == "failed":
                self.noted_again()
            # The watch app starts anew each time: a session that began before the lists were compared stays silent.
            self.command("ping")
            self.wait("the ping has ended", 150, lambda: "ping end" in self.text())
            time.sleep(5)
            self.say(f"  ping {tries}, session: {self.log()['session']}; ping: {self.log()['ping']}; the iPhone's link files: "
                     f"{self.phone_has('install-id.json')}, it has sent its state: {self.phone_has('sent-counter.json')}")
            quiet = self.silent()
            if not quiet or time.time() - start > HELLO_S or self.left() < 1500:
                self.say(f"  {'nothing has crossed' if quiet else 'the first message has crossed'} after {time.time() - start:.0f} s")
                self.picture("0-hello")
                return
            if tries % 4 == 0:
                self.open_phone()
            time.sleep(15)

    def near(self) -> str:
        flow = self.flow("ios-aw-link", {})
        flow.reach("ios-aw-1-open", 1200, lambda: self.saved()[0] is not None)
        before = self.open_workout()
        self.picture("1-near-open")
        self.has_sent()
        logged = self.log_sets("logNext", 1, 240)
        answers = self.answers_for(logged, 180)
        self.inbox()
        self.wait("the row is ticked on the iPhone", 120, lambda: set(logged) <= ticked(self.saved()[0]))
        self.picture("1-near-logged")
        self.judge(before, logged, answers)
        flow.finish(300)
        return f"the watch says: {answers[logged[0]]}"

    def has_sent(self) -> None:
        """Fault 16: the watch can only show a workout that the iPhone app has sent. Not asked while nothing crosses at all."""
        if self.silent() or self.wait("the iPhone app has sent its state", STATE_S, lambda: self.phone_has("sent-counter.json"), every=2):
            return
        self.say(f"  the iPhone's note about the watch app: '{self.note()}'")
        self.mute = True
        raise Unproven(MUTE)

    def answer_sign_in(self) -> None:
        """"Not now" on the sign-in page that a phone without an account shows once. Only while the app is closed."""
        db = sqlite3.connect(self.database(), timeout=20)
        try:
            with db:
                db.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (SIGN_IN_KEY, str(int(time.time() * 1000))))
        finally:
            db.close()

    def closed(self) -> str:
        before = self.open_workout()
        self.close_phone()
        self.answer_sign_in()
        logged = self.log_sets("logNext", 1, 240)
        woke = self.wait("the closed iPhone app ticks the row by itself", 90, lambda: set(logged) <= ticked(self.saved()[0]))
        arrived = logged[0] in self.inbox()
        if woke:
            self.probes["P4"] = "yes: the row was ticked before the iPhone app was opened"
        else:
            self.probes["P4"] = ("no: the set " + ("reached the iPhone, but our JavaScript did not run"
                                                   if arrived else "did not reach the closed app") + " within 90 s")
        self.picture("2-closed-before-open")
        self.open_phone()
        self.wait("the row is ticked after the app was opened", LATE_S, lambda: set(logged) <= ticked(self.saved()[0]))
        after = self.judge(before, logged, self.answers_for(logged, 180))
        self.show_rows(after, logged, "2")
        return ""

    def away(self) -> str:
        before = self.open_workout()
        waited = len(self.outbox())
        self.close_phone()
        self.sim("shutdown", self.phone, limit=180)
        try:
            self.wait("the watch has lost the iPhone", 60, lambda: "disconnected" in self.pair_now(), every=3)
            if self.is_off(self.watch):
                self.say("  the watch went off with the iPhone; it is started again alone")
                self.sim("boot", self.watch, limit=300, must=False)
                self.started(self.watch, "the watch")
                self.stream(self.watch, "watch")
            logged = self.log_sets("logThree", 3, 240)
            says, kept = self.log()["waiting"], self.outbox()
            if says != len(kept) or len(kept) < 3 or not set(logged) <= set(kept):
                raise Bad(f"the watch says 'waiting {says}' and holds {kept}; it had {waited} and logged {logged}")
            self.picture("3-away-iphone-off")
            self.part("7 colour", self.colour)
            # The watch app is closed: only Apple's sure road can bring the sets now.
            self.sim("terminate", self.watch, WATCH_ID, must=False)
        finally:
            self.sim("boot", self.phone, limit=300, must=False)
            self.started(self.phone, "the iPhone")
            self.stream(self.phone, "iphone")
        self.connected()
        self.folder(self.phone, PHONE_ID)
        self.open_phone()
        here = lambda: set(logged) & ticked(self.saved()[0])  # noqa: E731
        alone = self.wait("a row is ticked while the watch app is closed", 240, here)
        self.probes["sure road"] = ("the sets arrived while the watch app was closed" if alone
                                    else "nothing arrived while the watch app was closed")
        if not alone:
            self.command("listen")
            if not self.wait("a row is ticked with the watch app open", LATE_S, here):
                raise Bad(f"LOST or late: none of {logged} reached the iPhone; waiting on the watch: {self.outbox()}")
        self.wait("all three rows are ticked", 60, lambda: set(logged) <= ticked(self.saved()[0]))
        if alone:
            self.command("listen")
        after = self.judge(before, logged, self.answers_for(logged, 90))
        # The app's own times: the time this test needs to look does not count.
        times = [h["handled_at"] for h in self.saved()[1] if h["set_key"] in logged]
        took = (max(times) - min(times)) / 1000
        if took > 10:
            raise Bad(f"all three rows are right, but it took {took:.0f} s from the first to the last (at most 10)")
        self.show_rows(after, logged, "3")
        return f"three rows within {took:.1f} s of the first"

    def colour(self) -> str:
        """The gym's colour, from the message that the watch keeps to its pages (R-1273). The iPhone is off."""
        file = self.link_file("phone-state.json")
        kept = file.read_text(encoding="utf-8")
        state = json.loads(kept)
        sent = (state.get("settings") or {}).get("accent")
        if sent != "":
            raise Bad(f"this member has no gym, and the iPhone sent the colour {sent!r}")
        try:
            for accent, wanted in ((DARK_BLUE, "gym #3473E1"), ("", "gym none")):
                self.sim("terminate", self.watch, WATCH_ID, must=False)
                state["settings"]["accent"] = accent
                file.write_text(json.dumps(state), encoding="utf-8")
                self.command("look")
                shown = self.wait("the watch shows its workout", 60, lambda: pages(self.log()["other"], "set") or pages(self.log()["other"], "rest"))
                said = lambda: [x for x in self.log()["other"] if x.startswith("gym ")]  # noqa: E731
                right = self.wait(f"the watch says '{wanted}'", 20, lambda: said()[-1:] == [wanted])
                self.picture("7-colour-" + wanted.split()[1].strip("#"))
                if not shown or not right:
                    raise Bad(f"with the colour {accent!r} the watch says {said()} and not '{wanted}'; its page: {shown}")
        finally:
            self.sim("terminate", self.watch, WATCH_ID, must=False)
            file.write_text(kept, encoding="utf-8")
        return "gym #3473E1 for #0A1F44, and none without a gym"

    def both(self) -> str:
        self.sim("terminate", self.watch, WATCH_ID, must=False)
        now = int(time.time() * 1000)
        before = self.change_draft(lambda d: two_row_workout(d, max(now, int(d["startedAt"]) + 1)))
        row = "aw_a_1"
        self.open_phone()
        self.command("listen")
        if not self.wait("the watch has the rows of this part", 180, lambda: "aw_b_2" in self.watch_rows()):
            raise Bad(f"the changed workout did not reach the watch in 180 s; it has {self.watch_rows()[:3]}")
        flow = self.flow("ios-aw-both", {"ROW": f"{ROW_A} set 1"})
        seen: set[int] = set()

        def ticks() -> set[int]:
            for _, s in rows_of(self.saved()[0]):
                if s["key"] == row and s.get("doneAt"):
                    seen.add(s["doneAt"])
            return seen

        flow.reach("ios-aw-4-before", 900, ticks)
        if not self.wait("the iPhone's first tick", 120, ticks):
            raise Unproven("TEST: the flow did not tick the iPhone's row")
        pid = self.phone_pid()
        self.command("logTwenty")
        self.wait("the watch has logged 20 and has 20 answers", 300,
                  lambda: ticks() and len(self.log()["logged"]) >= 20 and len(self.log()["answers"]) >= 20)
        logged = self.log()["logged"]
        at_once = len(self.log()["answers"])
        self.picture("4-both-twenty")
        if len(logged) < 20:
            raise Bad(f"the watch stopped after {len(logged)} of 20 sets")
        # A watch app that sleeps writes no answers: opened again it must have them all.
        answers = self.answers_for(logged, 5)
        flow.finish(600)
        # The iPhone's own row is unticked all the time: a set of the watch for it proves nothing.
        self.judge(before, [k for k in logged if k != row], answers, allowed=("saved", "already", "differs"), ignore=frozenset([row]))
        more = self.log_sets("logNext", 1, 120)
        if more[0] not in self.answers_for(more, 60):
            raise Bad("the iPhone app no longer answers after the 20 sets")
        pid_now = self.phone_pid()
        if pid and pid_now and pid_now != pid:
            raise Bad(f"the iPhone app ended and started again during the part (process {pid}, then {pid_now})")
        self.judge(before, [k for k in logged + more if k != row], {**answers, more[0]: ""},
                   allowed=("saved", "already", "differs"), ignore=frozenset([row]))
        _, handled = self.saved()
        times = [h["at"] for h in handled if h["set_key"] in logged]
        between = lambda at: [t for t in at if min(times) <= t <= max(times)]
        # A tick stands in the database for about 3 s only, so our looks miss some (run 52099423223: 9 taps, 2 ticks seen).
        # Maestro's own file has the time of each tap; one tap ticks the row, the next one unticks it.
        met, ticked = between(flow.taps()), between(seen)
        if len(met) < 6 or not ticked:
            raise Unproven(f"TEST: only {len(met)} taps of the iPhone ({len(ticked)} ticks seen in its database) fell between "
                           "the 20 sets of the watch")
        return (f"{len(met)} taps (tick, untick) of the iPhone fell between the 20 sets of the watch; "
                f"{at_once} of 20 answers came while the watch app stayed open")

    def press(self, name: str) -> tuple[int, dict]:
        """One button of the real rest page: (the end of the rest before it, the iPhone's state after it)."""
        heard = self.watch_file("phone-state.json").get("restHeard")
        self.command(name)
        done = self.wait(f"the watch has pressed {name}", 180,
                         lambda: [x for x in self.log()["other"] if x.startswith(("pressed ", "no ", "the set page "))])
        ends = pages(self.log()["other"], "rest")
        if not done or not done[0].startswith("pressed ") or not ends:
            raise Bad(f"the watch did not get to its rest page: {self.text()[-400:]!r}")
        if not self.wait("the iPhone has settled the button", 60,
                         lambda: self.watch_file("phone-state.json").get("restHeard") not in (None, heard)):
            raise Bad(f"the iPhone did not take '{name}' of the watch in 60 s; the watch has: "
                      f"{self.watch_file('phone-state.json').get('rest')}")
        self.picture(f"5-{name}")
        return int(ends[0]), self.watch_file("phone-state.json")

    def rest(self) -> str:
        self.change_draft(lambda d: with_rest(d, max(int(time.time() * 1000), int(d["startedAt"]) + 1)))
        self.open_phone()
        self.command("listen")
        if not self.wait("the watch has the rows of this part", 180, lambda: "aw_b_2" in self.watch_rows()):
            raise Bad(f"the changed workout did not reach the watch in 180 s; it has {self.watch_rows()[:3]}")
        before, state = self.press("restPlus")
        now = (state.get("rest") or {}).get("endsAt")
        if now is None or abs(now - before - 15_000) > 2000:
            raise Bad(f"the rest was to end at {before + 15_000} after '+15s'; the iPhone says {now}")
        off = now - before - 15_000
        _, state = self.press("restEnd")
        if state.get("rest"):
            raise Bad(f"the watch ended the rest, and the iPhone still has one: {state['rest']}")
        return f"the iPhone's rest moved by 15 s ({off:+d} ms) and then ended"

    def gone(self) -> str:
        """The draft goes while the iPhone app is closed and the watch still shows its next set."""
        draft = self.open_workout()
        self.close_phone()
        self.put_draft(None)
        try:
            return self.gone_seen()
        finally:
            self.close_phone()
            self.put_draft(draft)  # the long messages of P6 need an open workout

    def put_draft(self, draft: dict | None) -> None:
        db = sqlite3.connect(self.database(), timeout=20)
        try:
            with db:
                db.execute("DELETE FROM meta WHERE key = ?", (DRAFT_KEY,))
                if draft:
                    db.execute("INSERT INTO meta (key, value) VALUES (?, ?)", (DRAFT_KEY, json.dumps(draft)))
        finally:
            db.close()

    def gone_seen(self) -> str:
        logged = self.log_sets("logNext", 1, 240)
        self.open_phone()
        said = self.answers_for(logged, LATE_S).get(logged[0])
        if said not in ("noWorkout", "kept"):
            raise Bad(f"the workout of {logged[0]} is gone from the iPhone, and the watch got the answer {said!r}")
        titles = []
        for look in (1, 2):
            self.command("look")
            found = self.wait("the watch shows a message", 60, lambda: pages(self.log()["other"], "message"))
            self.picture(f"6-gone-{look}")
            if not found or "Not saved" not in found[0]:
                raise Bad(f"look {look}: the watch does not say that the set was not saved: {self.log()['other'][-5:]}")
            titles.append(found[0])
        if not self.watch_file("notices.json"):
            raise Bad("the watch shows the message but keeps no file of it")
        return f"the answer is '{said}', and the watch says '{titles[0]}' before and after a new start"

    def sizes(self) -> None:
        """P6. The iPhone's message is made long by the name of the workout."""
        self.command("sizes")
        self.wait("the long messages of the watch are sent", 150, lambda: "ping end" in self.text())
        time.sleep(5)
        name = self.open_workout().get("workoutName")
        for size in (16_384, 60_000):
            self.change_draft(lambda d: {**d, "workoutName": ("Long name " * (size // 10 + 1))[:size]})
            self.command("listen")
            time.sleep(10)
            self.open_phone()
            self.wait(f"{size} bytes by both roads", 90,
                      lambda: {"fast", "sure"} <= {r for r, n in self.log()["heard"] if n >= size})
        self.change_draft(lambda d: {**d, "workoutName": name})

    # ---- the end

    def crashes(self) -> list[str]:
        found = []
        folder = Path.home() / "Library" / "Logs" / "DiagnosticReports"
        for file in sorted(folder.glob("*.ips")) if folder.is_dir() else []:
            if file.stat().st_mtime > self.began:
                shutil.copy(file, self.out)
                if file.name.startswith("MettleUp"):  # others are only kept, for the search
                    found.append(file.name)
        return found

    def finish(self) -> int:
        try:
            self.keep_log()
            self.inbox()
        except Exception as e:  # the results must come out in every case
            self.say(f"the last logs could not be read: {e}")
        for p in self.streams:
            p.terminate()
        t = talk(self.watch_text, self.phone_heard)
        session = read_log(self.watch_text)["session"] or ""
        no_talk = our_part = False
        if t["none"] and session:
            our_part = self.phone_has("install-id.json")
            no_talk = our_part
        ways = ", ".join(f"{k} {'yes' if v else 'no'}" for k, v in t["ways"].items())
        if self.probes.get("sure road"):
            ways += f", watch->iPhone sure: {self.probes['sure road']}"
        if no_talk and ("companion=false" in session or "active=false" in session):
            p3 = f"not known: Apple's session on the watch was not ready yet, or does not know the iPhone app ({session})"
        elif no_talk:
            p3 = f"no: {NO_TALK} ({session}; the app was built without signing, which nobody has ruled out as the reason)"
        elif t["none"] and session:
            p3 = "not known: nothing crossed, and the iPhone app never made its link files: our part of the link did not run"
        elif not t["started"] and t["none"]:
            p3 = "not known: the watch app never got as far as Apple's session"
        else:
            p3 = (f"{'yes' if t['yes'] else 'no, only in one direction'}: {ways}; "
                  f"the iPhone app has sent its state: {self.phone_has('sent-counter.json')}")
        lines = [f"PROBE P3 {p3}",
                 f"PROBE P4 {'not known: ' + NO_TALK if no_talk else self.probes.get('P4', 'not known: part 2 did not get that far')}",
                 f"PROBE P6 {'not known: ' + NO_TALK if no_talk else self.probes.get('P6', 'not known: the test did not get that far')}"]
        parts, code = verdict(self.results, no_talk, self.crashes())
        lines += parts
        if no_talk:
            lines.append(f"RESULT: {NO_TALK}. Nothing is proven or broken by this run; only a real iPhone and watch can tell.")
            print(f"::warning title=Apple Watch pair::{NO_TALK}")
        for line in parts:
            if not no_talk and ": PASS" not in line:
                print(f"::error title=Apple Watch pair::{line}")
        text = "\n".join(lines) + "\n"
        print("\n" + text, flush=True)
        (self.out / "result.txt").write_text(text, encoding="utf-8")
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
                f.write("```\n" + text + "```\n")
        return code


def stamps(files: list[Path]) -> list[tuple[int, int] | None]:
    return [(f.stat().st_mtime_ns, f.stat().st_size) if f.exists() else None for f in files]


def read_saved(file: Path) -> tuple[dict | None, list[dict]]:
    db = sqlite3.connect(file)
    try:
        db.row_factory = sqlite3.Row
        tables = {r["name"] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        draft, handled = None, []
        if "meta" in tables:
            row = db.execute("SELECT value FROM meta WHERE key = ?", (DRAFT_KEY,)).fetchone()
            draft = json.loads(row["value"]) if row and row["value"] else None
        if "watch_sets" in tables:
            handled = [dict(r) for r in db.execute("SELECT id, set_key, w, r, unit, at, answer, handled_at FROM watch_sets")]
        return draft, handled
    finally:
        db.close()


class Flow:
    """One Maestro run. A driver that never started (R-956) gets one more try; no other failure does."""

    DRIVER = re.compile(r"iOS driver not ready in time|IOSDriverTimeoutException|MaestroDriverStartupException")

    def __init__(self, mac: Mac, name: str, env: dict[str, str]):
        self.mac, self.name, self.env, self.tries = mac, name, env, 0
        self.start()

    def start(self) -> None:
        self.tries += 1
        self.folder = self.mac.out / f"maestro-{self.name}-{self.mac.watch_text.count('LINKTEST')}-{self.tries}"
        self.folder.mkdir(parents=True, exist_ok=True)
        self.file = self.folder / "output.log"
        cmd = ["maestro", "--device", self.mac.phone, "test"]
        for k, v in self.env.items():
            cmd += ["-e", f"{k}={v}"]
        cmd += [str(QA / f"{self.name}.yaml"), "--test-output-dir", str(self.folder), "--debug-output", str(self.folder)]
        with open(self.file, "wb") as f:
            self.process = subprocess.Popen(cmd, cwd=self.folder, stdout=f, stderr=subprocess.STDOUT, start_new_session=True,
                                            env={**os.environ, "MAESTRO_CLI_NO_ANALYTICS": "1"})
        self.mac.say(f"  flow {self.name} started (try {self.tries})")

    def text(self) -> str:
        return self.file.read_text(encoding="utf-8", errors="replace")

    def taps(self) -> list[int]:
        """When each tap that worked was made (ms), from Maestro's own file. Call it after finish()."""
        out = []
        for file in self.folder.rglob("commands.json"):
            for step in json.loads(file.read_text(encoding="utf-8")):
                note = step.get("metadata", {})
                if "tapOnElement" in step.get("command", {}) and note.get("status") == "COMPLETED":
                    out.append(int(note["timestamp"]))
        return out

    def ended(self) -> bool:
        """True when it has ended for good."""
        if self.process.poll() is None:
            return False
        if self.process.returncode and self.tries == 1 and self.DRIVER.search(self.text()) and "COMPLETED" not in self.text():
            self.clean()
            self.start()
            return False
        return True

    def reach(self, picture: str, limit: float, also) -> None:
        """Until the flow has taken `picture`. When Maestro words its log in another way: until also() holds for 60 s."""
        since: list[float] = []

        def there() -> str:
            if re.search(re.escape(picture) + r".*COMPLETED", self.text()):
                return "picture"
            if self.ended():
                return "ended"
            if not since and also():
                since.append(time.time())
            return "also" if since and time.time() - since[0] > 60 else ""

        how = self.mac.wait(f"the flow has reached {picture}", limit, there, every=1)
        if how == "ended" or not how:
            self.stop()
            raise Unproven(f"{self.label()}: the flow {self.name} did not reach {picture}: {self.last_words()}")

    def finish(self, limit: float) -> None:
        """Call it after the database was judged: a failure here is the screen or the flow, not a lost set."""
        done = self.mac.wait(f"the flow {self.name} has ended", limit, self.ended, every=1)
        code = self.process.returncode
        self.stop()
        if not done or code:
            raise Unproven(f"{self.label()}: the saved workout is right, but the flow {self.name} did not see it on the screen: "
                           f"{self.last_words()}")

    def label(self) -> str:
        return "CLOUD (Maestro's driver did not start)" if self.DRIVER.search(self.text()) else "TEST"

    def last_words(self) -> str:
        lines = [ln.strip() for ln in self.text().splitlines() if ln.strip()]
        failed = [ln for ln in lines if "FAILED" in ln]
        return " | ".join((failed or lines)[-2:])[:300]

    def stop(self) -> None:
        if self.process.poll() is None:
            try:
                os.killpg(self.process.pid, signal.SIGKILL)
            except ProcessLookupError:
                self.mac.say("  the flow had just ended")
            self.process.wait()
        self.clean()

    def clean(self) -> None:
        subprocess.run(["pkill", "-f", "maestro-driver-ios"], check=False)
        self.mac.sim("terminate", self.mac.phone, "dev.mobile.maestro-driver-iosUITests.xctrunner", must=False, limit=30)


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print(__doc__)
        return 2
    mac = Mac(Path(argv[1]).resolve(), Path(argv[2]).resolve())
    flows = {"1 near": mac.near, "2 closed": mac.closed, "3 away": mac.away, "4 both": mac.both, "5 rest": mac.rest, "6 gone": mac.gone}
    try:
        mac.set_up()
        mac.hello()
    except Exception as e:  # the results must come out in every case
        mac.say(f"NOT READY: {type(e).__name__}: {e}")
        if not mac.ready:
            mac.results = {p: ("NOT RUN", str(e)) for p in PARTS}
            return mac.finish()
    for name in flows:  # part 7 starts from part 3
        mac.part(name, flows[name])
        if mac.mute:
            mac.results.update({p: ("NOT RUN", MUTE) for p in PARTS if p != name})
            break
        if name == "1 near":
            try:
                silent = mac.silent()
            except Exception as e:  # not known: go on
                mac.say(f"what has crossed could not be read: {type(e).__name__}: {e}")
                silent = False
            if silent:
                mac.say("nothing crossed in the ping and in part 1, so the other parts cannot say anything")
                break
    else:
        try:
            mac.sizes()
            mac.keep_log()
            mac.probes["P6"] = size_answer(mac.watch_text)
        except Exception as e:  # P6 is a question, not a part: it never makes the job red
            mac.say(f"P6: {type(e).__name__}: {e}")
            mac.probes["P6"] = f"not known: {e}"
    return mac.finish()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
