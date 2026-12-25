#!/usr/bin/env python3
"""R-884 (TEST-SYSTEM-REVIEW T-01, T-02, T-03, T-04, T-05): every red phone test labels itself, inside the run.

A red run used to mean "somebody reads a 350 MB evidence bundle". This script reads what is still on the
machine (Maestro's own step record and the failing step's screen tree, the after-failure look, the device
log, the run's timeline) and writes ONE line per red flow: a label and the line that proves it.

Labels, decided in this order (a crash outranks a cloud line that follows it):
  APP BUG        our app crashed or froze (FATAL EXCEPTION / ANR for com.mettleup.app, iPhone "Terminating
                 app due to uncaught exception", a crash report), a "must NOT show" check found the text on
                 screen, or a unit test of the app failed.
  CLOUD MACHINE  the machine, not the app and not the flow: no runner picked the job, the emulator did not
                 boot, an SDK / system image / font / package download failed, Maestro's phone driver died or
                 did not start ("iOS driver not ready in time"), a port was refused or busy, the runner was lost.
  WRONG TEST     the wanted text or id IS on the saved screen tree (on screen: checked too early or tapped
                 wrong; past the screen edge: the flow must scroll; twice: the flow must say which), or the
                 after-failure look found it by scrolling, or the part's first wait for the home tabs failed
                 with nothing done before it (start state).
  UNKNOWN        none of the above is proven. The line says what the screen DID show: one look at the
                 picture decides. Never a guess (TEST-SYSTEM-REVIEW T-01 risk: a wrong label is trusted).

Matching is Maestro's own: the WHOLE text (or id) must match the pattern, ignoring case; never a substring.

Modes (stdlib only, seconds):
  flow <maestro-output-dir> [--console F]   label one failed flow; prints LABEL<tab>WHY<tab>START(0|1);
                                            writes <dir>/label.json
  probe <out.txt> <package> <dump.xml>...   the after-failure look: keep our app's texts / ids from
                                            uiautomator dumps (never the notification shade's)
  dir <evidence-root> [--step NAME=OUTCOME]... [--summary F] [--json F]
                                            every red flow, crash, failed check, flaky part and start-state
                                            reset in one folder (a shard, ios-out, the journeys' qa-out)
  log <job-log> [--step NAME]               label a whole job log
  report <qa-out> [--summary F] [--json F]  merge the shards' labels.json, add jobs that left no evidence
                                            and the 7-day fix list (T-04: flaky twice in 7 days); exit 3
                                            when the round had more than 2 start-state resets (T-02)
  cloud-retry                               (qa-cloud-retry.yml) re-run the failed jobs of a finished run
                                            ONCE when every red job is CLOUD MACHINE (T-05)
"""
import argparse
import datetime
import glob
import http.client
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

APP_BUG = "APP BUG"
WRONG_TEST = "WRONG TEST"
CLOUD = "CLOUD MACHINE"
UNKNOWN = "UNKNOWN"
ORDER = [APP_BUG, CLOUD, WRONG_TEST, UNKNOWN]
PKG = "com.mettleup.app"
PROBE_NAME = "probe.txt"
LABELS_JSON = "labels.json"
RESET_LIMIT = 2  # more start-state resets than this in one round turns the round red (T-02)

# Maestro commands that only look: a failure after nothing but these happened before anything was done.
SAFE = {"defineVariablesCommand", "applyConfigurationCommand", "assertConditionCommand", "assertCommand",
        "assertNoDefectsWithAICommand", "assertWithAICommand", "waitForAnimationToEndCommand",
        "takeScreenshotCommand", "startRecordingCommand", "stopRecordingCommand"}
# The home tabs a part may wait for first (TEST-SYSTEM-REVIEW T-02: ^Profile$ in 73 flows, ^Workout$ in 40).
HOME_TABS = {"workout", "profile", "calendar", "gym", "progress", "home", "history", "shop"}

STAMP = re.compile(r"^\ufeff?\d{4}-\d\d-\d\dT[\d:.]+Z ")
ANSI = re.compile(r"\x1b\[[0-9;]*m")

# Only looked for NEXT TO the failure (the error lines and the lines before the first one): every phone log
# prints a harmless "emulator download failed (try 1)" early on.
CLOUD_RULES = [
    ("no runner picked the job", r"not acquired by Runner|was not acquired by|waiting for a runner to pick up"),
    ("a setup step said so", r"::error::CLOUD MACHINE: .*|##\[error\]CLOUD MACHINE: .*"),
    ("a download broke (SDK, system image, emulator, font or package)",
     r"Error on ZipFile|unknown archive|Failed to download|Downloading from \S+ failed|Could not resolve host|"
     r"unable to access 'https|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|503 Service|502 Bad Gateway|"
     r"504 Gateway|429 Too Many|toomanyrequests|error pulling image|TLS handshake|Read timed out|"
     r"An error occurred while preparing SDK package|fonts\.gstatic\.com|Failed to fetch font"),
    ("the emulator did not boot or went offline",
     r"Timeout waiting for emulator|emulator: ERROR|error: device offline|adb: device offline|"
     r"no devices/emulators found|device '\S+' not found|device still connecting|Simulator.*(failed to boot|timed out)|"
     r"Unable to boot device"),
    ("Maestro's phone driver died or did not start",
     r"iOS driver not ready in time|DeviceServerDiedException|Device server died|MaestroDriverStartupException|"
     r"did not start up in time|Unable to launch XCUITest|xctrunner.*(crash|terminated)"),
    ("a port was refused or busy",
     r"Failed to bind|EADDRINUSE|address already in use|Connection refused|port \d+ is (already )?in use"),
    ("the runner ran out of room or was lost",
     r"No space left on device|ENOSPC|lost communication with the server|received a shutdown signal|"
     r"runner has received a shutdown"),
]
CRASH_RULES = [
    ("our app crashed (iPhone)", r"Terminating app due to uncaught exception.*"),
    ("our app stopped responding", r"ANR in " + re.escape(PKG) + r".*"),
    ("our app crashed (native)", r"Fatal signal \d+.*\(" + re.escape(PKG) + r"\).*"),
]
SETUP_STEP = re.compile(r"^(Set up|Install|Checkout|Get the APK|Enable KVM|Free disk|Tools on this runner|"
                        r"Boot an iPhone simulator|CocoaPods|Get every shard|Hand the APK)", re.I)
UNIT_STEP = re.compile(r"unit test|npm test|vitest|jest", re.I)


# ------------------------------------------------------------------ small helpers

def clean(line):
    return ANSI.sub("", STAMP.sub("", line.rstrip("\r\n")))


def short(s, n=160):
    s = " ".join(str(s).split())
    return s if len(s) <= n else s[: n - 3] + "..."


def row(label, flow, why, **extra):
    r = {"label": label, "flow": flow, "why": short(why, 300)}
    r.update(extra)
    return r


def rx(pattern):
    """Maestro compiles a selector with IGNORE_CASE, DOT_MATCHES_ALL and MULTILINE."""
    try:
        return re.compile(pattern, re.I | re.S | re.M)
    except re.error:
        return None


def matches(pattern, value):
    """Maestro's rule: the WHOLE value matches the pattern, or equals it as plain text."""
    if not value:
        return False
    value = value.replace("\n", " ")
    r = rx(pattern)
    return bool(r and r.fullmatch(value)) or pattern == value


def bounds(b):
    m = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", b or "")
    return tuple(int(x) for x in m.groups()) if m else None


def read_text(path, limit=None):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.read(limit) if limit else f.read()
    except OSError:
        return ""


# ------------------------------------------------------------------ Maestro's step record

def find_commands(d):
    """The newest commands*.json under d that holds a FAILED step (None when none)."""
    found = []
    for p in glob.glob(os.path.join(d, "**", "commands*.json"), recursive=True):
        found.append((os.path.getmtime(p), p))
    for _, p in sorted(found, reverse=True):
        try:
            cmds = json.load(open(p, encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if isinstance(cmds, list) and any(c.get("metadata", {}).get("status") == "FAILED" for c in cmds):
            return p
    return None


def load_commands(d):
    p = d if d.endswith(".json") else find_commands(d)
    if not p:
        return [], -1
    cmds = json.load(open(p, encoding="utf-8"))
    idx = max(i for i, c in enumerate(cmds) if c.get("metadata", {}).get("status") == "FAILED")
    return cmds, idx


def nothing_done_before(cmds, failed):
    for c in cmds[:failed]:
        if c.get("metadata", {}).get("status") not in ("COMPLETED", "WARNED", "SKIPPED"):
            continue
        if not set(c.get("command", {})) <= SAFE:
            return False
    return True


def selector(command):
    """(kind, field, pattern) of the step: kind visible | notVisible | tap | other; field text | id."""
    for name, val in command.items():
        if not isinstance(val, dict):
            continue
        sel, kind = None, "other"
        cond = val.get("condition")
        if isinstance(cond, dict):
            for k in ("visible", "notVisible"):
                if isinstance(cond.get(k), dict):
                    sel, kind = cond[k], k
        if sel is None and isinstance(val.get("selector"), dict):
            sel = val["selector"]
            kind = "tap" if "tap" in name.lower() else "other"
        if sel:
            for key, field in (("textRegex", "text"), ("text", "text"), ("idRegex", "id"), ("id", "id")):
                if isinstance(sel.get(key), str) and sel[key]:
                    return kind, field, sel[key]
    return None, None, None


# ------------------------------------------------------------------ the saved screen

def tree_nodes(tree):
    out = []

    def walk(n):
        if not isinstance(n, dict):
            return
        a = n.get("attributes", {}) or {}
        out.append(a)
        for c in n.get("children", []) or []:
            walk(c)

    walk(tree)
    return out


def screen_box(nodes):
    best = None
    for a in nodes:
        b = bounds(a.get("bounds"))
        if b and b[0] == 0 and b[1] == 0 and (best is None or b[2] * b[3] > best[2] * best[3]):
            best = b
    return best


def on_screen(b, scr):
    if not b or not scr:
        return bool(b)
    x1, y1, x2, y2 = b
    return x2 > x1 and y2 > y1 and x1 < scr[2] and y1 < scr[3] and x2 > 0 and y2 > 0


def node_hits(nodes, field, pattern):
    keys = ("resource-id",) if field == "id" else ("text", "hintText", "accessibilityText")
    return [a for a in nodes if any(matches(pattern, a.get(k, "")) for k in keys)]


def shown_texts(nodes, scr, n=5):
    seen = []
    for a in nodes:
        t = a.get("text") or ""
        if t.strip() and on_screen(bounds(a.get("bounds")), scr) and t not in seen and not re.fullmatch(r"[\d:\u202f APM]+", t):
            seen.append(t)
        if len(seen) >= n:
            break
    return ", ".join("'%s'" % short(t, 40) for t in seen) or "nothing readable"


def load_tree(flow_dir, cmd, fallback=None):
    for art in cmd.get("metadata", {}).get("artifacts", []) or []:
        if art.get("type") == "SCREEN_HIERARCHY":
            p = os.path.join(flow_dir, art.get("path", ""))
            if os.path.isfile(p):
                try:
                    return json.load(open(p, encoding="utf-8"))
                except ValueError:
                    pass
    for p in sorted(glob.glob(os.path.join(flow_dir, "screen-hierarchy", "*.json"))) + ([fallback] if fallback else []):
        if p and os.path.isfile(p) and os.path.getsize(p) > 0:
            try:
                return json.load(open(p, encoding="utf-8"))
            except ValueError:
                continue
    return None


# ------------------------------------------------------------------ the after-failure look (probe)

def probe_rows(xml_paths, package):
    """Our app's texts, descriptions and ids from uiautomator dumps taken while scrolling after a failure."""
    rows = []
    for p in xml_paths:
        try:
            root = ET.parse(p).getroot()
        except (ET.ParseError, OSError):
            continue
        for n in root.iter("node"):
            if package and n.get("package") != package:
                continue
            for attr, kind in (("text", "text"), ("content-desc", "desc"), ("resource-id", "id")):
                v = (n.get(attr) or "").strip()
                if kind == "id" and ":id/" in v:
                    v = v.split(":id/", 1)[1]
                if v and (kind, v) not in rows:
                    rows.append((kind, v))
    return rows


def read_probe(path):
    rows = []
    for line in read_text(path).splitlines():
        if "\t" in line:
            k, v = line.split("\t", 1)
            rows.append((k, v))
    return rows


def find_up(start, stop, name):
    d = start
    while True:
        p = os.path.join(d, name)
        if os.path.isfile(p):
            return p
        if os.path.normcase(os.path.abspath(d)) == os.path.normcase(os.path.abspath(stop)) or os.path.dirname(d) == d:
            return None
        d = os.path.dirname(d)


# ------------------------------------------------------------------ crash lines

def crash_in_logcat(text):
    """The proof line of OUR app's Java crash in an Android device log, or None."""
    lines = text.splitlines()
    for i, l in enumerate(lines):
        if "FATAL EXCEPTION" in l:
            near = lines[i: i + 4]
            if any("Process: " + PKG in x for x in near):
                cause = next((x for x in lines[i + 1: i + 6] if "Exception" in x or "Error" in x), "")
                return short("FATAL EXCEPTION in %s: %s" % (PKG, cause.split(": ", 1)[-1] if cause else ""), 220)
    for why, pat in CRASH_RULES:
        m = re.search(pat, text)
        if m:
            return short(m.group(0), 220)
    return None


def cloud_line(text):
    for why, pat in CLOUD_RULES:
        m = re.search(pat, text)
        if m:
            line = next((l for l in text.splitlines() if re.search(pat, l)), m.group(0))
            return why, short(line, 200)
    return None


# ------------------------------------------------------------------ one flow

def label_flow(d, console=None, probe=None, tree_fallback=None, stop=None):
    """Label the newest failed flow under d (a Maestro --test-output-dir). Returns a row dict."""
    p = d if d.endswith(".json") else find_commands(d)
    flow = os.path.basename(os.path.dirname(p)) if p else os.path.basename(d.rstrip("/\\"))
    base = {"flow": flow, "wanted": "", "start_state": False, "where": d}
    con = read_text(console) if console else ""
    if not p:
        c = cloud_line(con)
        if c:
            return dict(base, label=CLOUD, why="%s: %s" % c)
        return dict(base, label=UNKNOWN, why="no Maestro step record (the flow may not have started)" +
                    (": " + short(con.strip().splitlines()[-1], 160) if con.strip() else ""))
    flow_dir = os.path.dirname(p)
    cmds, idx = load_commands(p)
    failed = cmds[idx]
    err = failed.get("metadata", {}).get("error", {}) or {}
    msg = err.get("message", "") if isinstance(err, dict) else str(err)
    # 1. our app crashed (outranks everything: a driver can die BECAUSE the app did)
    for lc in glob.glob(os.path.join(flow_dir, "logs", "*logcat*.txt")) + glob.glob(os.path.join(flow_dir, "*logcat*.txt")):
        c = crash_in_logcat(read_text(lc))
        if c:
            return dict(base, label=APP_BUG, why=c)
    # 2. the machine
    c = cloud_line(msg + "\n" + read_text(os.path.join(flow_dir, "logs", "maestro.log"))[-20000:] + "\n" + con[-20000:])
    if c:
        return dict(base, label=CLOUD, why="%s: %s" % c)
    kind, field, want = selector(failed.get("command", {}))
    base["wanted"] = want or ""
    if not want:
        return dict(base, label=UNKNOWN, why="step failed: %s" % short(msg or json.dumps(failed.get("command"))[:200]))
    tree = load_tree(flow_dir, failed, tree_fallback)
    nodes = tree_nodes(tree) if tree else []
    scr = screen_box(nodes)
    hits = node_hits(nodes, field, want)
    hits_on = [a for a in hits if on_screen(bounds(a.get("bounds")), scr)]
    what = "%s '%s'" % ("id" if field == "id" else "text", short(want, 90))
    # 3. a must-NOT-show check, and the screen shows it
    if kind == "notVisible":
        if hits_on:
            return dict(base, label=APP_BUG, why="the screen shows %s, which the flow says must not show" % what)
        return dict(base, label=UNKNOWN, why="must-not-show check of %s failed; not on the saved screen" % what)
    # 4. the wanted thing is there: the flow is wrong
    if kind == "tap" and len(hits_on) >= 2:
        return dict(base, label=WRONG_TEST, why="%s is on the saved screen %d times: the flow must say which" % (what, len(hits_on)))
    if hits_on:
        return dict(base, label=WRONG_TEST, why="%s is on the saved screen: checked too early, or tapped wrong" % what)
    if hits:
        return dict(base, label=WRONG_TEST, why="%s is in the screen tree but off the screen edge: the flow must scroll to it" % what)
    probe = probe or find_up(flow_dir, stop or d, PROBE_NAME)
    looked = probe is not None
    if probe:
        keys = ("id",) if field == "id" else ("text", "desc")
        if any(k in keys and matches(want, v) for k, v in read_probe(probe)):
            return dict(base, label=WRONG_TEST, why="%s was found after scrolling (the after-failure look): the flow did not scroll to it" % what)
    # 5. the part did not start on the home tabs
    bare = re.sub(r"^\^|\$$", "", want).strip().lower()
    if bare in HOME_TABS and nothing_done_before(cmds, idx):
        base["start_state"] = True
        return dict(base, label=WRONG_TEST,
                    why="start state: the part's first wait for the home tab %s failed with nothing done before it; the screen shows %s"
                    % (what, shown_texts(nodes, scr)))
    if not tree:
        return dict(base, label=UNKNOWN, why="wanted %s; no saved screen tree" % what)
    return dict(base, label=UNKNOWN,
                why="wanted %s: not on the saved screen%s; the screen shows %s"
                % (what, ", nor after scrolling" if looked else " (no after-failure look)", shown_texts(nodes, scr)))


# ------------------------------------------------------------------ one job log

def label_log(text, failed_step=None):
    """Label a whole job log (job-level faults, and logs from before R-884)."""
    lines = [clean(l) for l in text.splitlines()]
    errs = [i for i, l in enumerate(lines) if l.startswith("##[error]")]
    window = lines[max(0, errs[0] - 150): errs[0] + 1] + [lines[i] for i in errs[1:]] if errs else lines[-200:]
    wtext = "\n".join(window)
    if failed_step is None and errs:
        failed_step = next((l[len("##[group]Run "):] for l in reversed(lines[: errs[0]]) if l.startswith("##[group]Run ")), "")
    # labels the run already wrote (R-884 WHY / [label] lines)
    said = []
    for l in lines:
        m = re.search(r"\[qa\] WHY (\S+): (APP BUG|WRONG TEST|CLOUD MACHINE|UNKNOWN): (.*)", l) or \
            re.search(r"\[label\] (APP BUG|WRONG TEST|CLOUD MACHINE|UNKNOWN) (.+?): (.*)", l)
        if m:
            g = m.groups()
            said.append((g[1], g[0], g[2]) if g[0] not in ORDER else (g[0], g[1], g[2]))
    # 1. our app crashed
    c = crash_in_logcat("\n".join(lines))
    if c:
        return row(APP_BUG, failed_step or "job", c)
    if any(s[0] == APP_BUG for s in said):
        s = next(s for s in said if s[0] == APP_BUG)
        return row(APP_BUG, s[1], s[2])
    # 2. the machine, next to the failure only
    c = cloud_line(wtext)
    if c:
        return row(CLOUD, failed_step or "job", "%s: %s" % c)
    # 3. a unit test of the app failed
    if (failed_step and UNIT_STEP.search(failed_step)) or re.search(r"##\[group\]Run npm (run )?test", wtext):
        t = next((l for l in window if re.match(r"\s*(FAIL|✕|×)\s+\S", l)), None)
        if t:
            return row(APP_BUG, failed_step or "unit tests", "a unit test of the app failed: " + t.strip())
    if said:
        s = sorted(said, key=lambda s: ORDER.index(s[0]))[0]
        return row(s[0], s[1], s[2])
    part = next((l for l in window if re.search(r"\[qa\] .*FAILED", l)), None)
    if part:
        return row(UNKNOWN, failed_step or "job", part.split("[qa] ", 1)[-1])
    if failed_step and SETUP_STEP.search(failed_step):
        return row(CLOUD, failed_step, "setup step '%s' failed before any test ran: %s" % (failed_step, short(lines[errs[0]] if errs else "", 120)))
    return row(UNKNOWN, failed_step or "job", lines[errs[0]] if errs else "no error line in the log")


def label_job(job, log_text):
    """A finished job from the API (name, conclusion, steps) and its log text."""
    steps = job.get("steps") or []
    ran = [s for s in steps if s.get("name") != "Set up job" and s.get("conclusion") not in (None, "skipped")]
    if not steps or (not ran and job.get("conclusion") in ("failure", "timed_out")):
        return row(CLOUD, job.get("name", "job"), "no runner picked the job (no step ran)")
    if "not acquired by Runner" in (log_text or ""):
        return row(CLOUD, job.get("name", "job"), "no runner picked the job: " + short(log_text, 120))
    bad = next((s for s in steps if s.get("conclusion") == "failure"), None)
    r = label_log(log_text or "", failed_step=bad.get("name") if bad else None)
    if r["label"] == UNKNOWN and bad and SETUP_STEP.search(bad.get("name", "")):
        r = row(CLOUD, bad["name"], "setup step '%s' failed before any test ran" % bad["name"])
    # landing-train part 10 review fix 1: no known_faulty here. The run's own label_dir already applied main's fault
    # log and printed its labels; a job log holds only the first APP BUG line, so relabelling it could hide a second,
    # real app bug in the same job (and re-run it).
    r["job"] = job.get("name", "")
    return r


# ------------------------------------------------------------------ a folder of evidence

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# (?!\w), not \b: "\b" never matches after the "?" of "DOWN?" when a space follows; every other alternative ends
# in a word character, so for them (?!\w) is exactly \b (landing-train build answer, 18 Dec 2026).
# A part's own red end line in the runner (oldpart_end), and the lines a part begins with.
PART_END = re.compile(r"PART ([\w-]+) FAILED$")
PART_BEGINS = re.compile(r"(?:gate )?part \S+ (?:start|begins)\b")
SCAN_FIND = re.compile(r"(APP CRASH|NATIVE CRASH|ANR|UNHANDLED JS ERROR|JS ERROR|CAUGHT ERROR|DROPBOX REPORT|MAESTRO CRASH/ANR REPORT|SERVER OR NETWORK DOWN\?)(?!\w)(.*)")
# A copy of apps/mobile/qa/qa_report.py's pattern (qa_label cannot import apps/mobile/qa); a test locks them equal.
OUR_SB = r"https://(?:app\.mettleup\.fit|forgeai\.aakashpahuja\.in)/sb"
SERVER_FALLBACK = re.compile(r"ReactNativeJS.*'\[ForgeErr\] our server address " + OUR_SB + r" failed \(no answer(?: in 10 s)?\); (?:" + OUR_SB + r"|Supabase\\?'s own) for 10 minutes'")

# landing-train C.6: known faulty lines come from MAIN's fault log (never the branch's: a branch could add a line
# that hides its own bug). Read once a run; None = could not be read (nothing is relabelled, the summary says so).
_FAULT_ROWS = "unread"
FAULT_LOG_UNREAD = "Known faulty lines: main's fault log could not be read; no row was relabelled."
TRYOUT_LINE = "Try-out round: no fault-log row is asked for"


def main_fault_rows():
    """main's docs/qa/test-faults.jsonl rows via FETCH_HEAD (no ref written, so no fetch is refused), or None."""
    global _FAULT_ROWS
    if _FAULT_ROWS != "unread":
        return _FAULT_ROWS
    out = None
    try:
        sh = subprocess.run(["git", "rev-parse", "--is-shallow-repository"], cwd=ROOT, capture_output=True,
                            text=True, timeout=30)
        f = subprocess.run(["git", "fetch", "--quiet", "--no-tags"] + (["--depth=1"] if sh.stdout.strip() == "true" else [])
                           + ["origin", "main"], cwd=ROOT, capture_output=True, text=True, timeout=120)
        if f.returncode == 0:
            s = subprocess.run(["git", "show", "FETCH_HEAD:docs/qa/test-faults.jsonl"], cwd=ROOT, capture_output=True,
                               text=True, timeout=60)
            if s.returncode == 0:
                out = [json.loads(l) for l in s.stdout.splitlines() if l.strip()]
    except (OSError, subprocess.SubprocessError, ValueError):
        out = None
    _FAULT_ROWS = out
    return out


def known_faulty(rows, log_rows, failed_parts=()):
    """A CAUGHT ERROR row (not from a failed part) that a WRONG_TEST or CHECKER fault row's line matches becomes
    WRONG TEST. Every other row (crashes, ANRs, server-down rows, non-scan rows) is untouched."""
    import test_faults
    for r in rows:
        why = r.get("why") or ""
        if not why.startswith("CAUGHT ERROR"):
            continue
        pm = re.match(r"CAUGHT ERROR \(([^)]*)\)", why)
        if pm and pm.group(1) in failed_parts:
            continue
        for f in log_rows:
            line = f.get("line")
            if f.get("verdict") not in ("WRONG_TEST", "CHECKER") or not line or test_faults.line_problems(line):
                continue
            if re.search(line, why):
                r["label"] = WRONG_TEST
                r["why"] = short("known faulty test: " + str(f.get("id", "")) + ": " + why, 300)
                break
    return rows


def label_dir(root, steps=(), platform="android"):
    rows, info, labelled = [], [], set()
    steps = [s.split("=", 1) for s in steps if "=" in s]
    for name, outcome in steps:
        if outcome == "failure" and name != "test":
            rows.append(row(CLOUD, name, "setup step '%s' failed before the test ran" % name))
    if any(n == "test" and o == "failure" for n, o in steps) and not os.path.isfile(os.path.join(root, "timeline.txt")) \
            and platform == "android":
        rows.append(row(CLOUD, "emulator", "the emulator stopped before the test script started (no timeline)"))
    # every failed Maestro flow (a first try kept under try1/ is the flaky record, not a red row)
    for p in sorted(glob.glob(os.path.join(root, "**", "commands*.json"), recursive=True)):
        rel = os.path.relpath(p, root).replace("\\", "/")
        if rel.startswith("try1/") or "/try1/" in rel:
            continue
        try:
            cmds = json.load(open(p, encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if not (isinstance(cmds, list) and any(c.get("metadata", {}).get("status") == "FAILED" for c in cmds)):
            continue
        flow = os.path.basename(os.path.dirname(p))
        part_dir = os.path.join(root, rel.split("/")[0])
        fallback = os.path.join(root, "trees", flow + "-failed.json")
        if rel.split("/")[0].startswith("info-"):
            # landing-train C.4: an info-* part is information only, never a red row
            r = label_flow(p, tree_fallback=fallback if os.path.isfile(fallback) else None, stop=part_dir)
            r["where"] = rel.split("/")[0]
            r["why"] = short(r["why"], 300)
            info.append(r)
            labelled.add(flow)
            labelled.add(rel.split("/")[0])
            continue
        r = label_flow(p, tree_fallback=fallback if os.path.isfile(fallback) else None, stop=part_dir)
        r["where"] = rel.split("/")[0]
        r["why"] = short(r["why"], 300)
        rows.append(r)
        labelled.add(flow)
        labelled.add(rel.split("/")[0])
    # crashes the run's own scan found, the iPhone simulator log and crash reports
    section = ""
    for l in read_text(os.path.join(root, "scan.txt")).splitlines():
        # only the finding lines under the FINDINGS header; "scan: clean" names ANR too (run 47260622636)
        if not re.match(r"\[qa\]   \S", l):
            section = l
            continue
        m = SCAN_FIND.search(l) if "CRASH / ANR / JS-ERROR SCAN" in section else None
        if m:
            why = l.replace("[qa]", "").strip()
            if why.startswith("SERVER OR NETWORK DOWN?"):
                # landing-train C.5: maybe our server was down; never an app bug (<id> stays literal)
                rows.append(row(UNKNOWN, "crash scan", why + "; check app.mettleup.fit, then re-run: gh run rerun <id> --failed"))
                continue
            fm = re.match(r"CAUGHT ERROR \(([^)]*)\): (.*)", why)
            if fm and fm.group(1) != "final logcat" and SERVER_FALLBACK.search(fm.group(2)):
                # landing-train C.4: a failed part's fallback line is information, never the cause
                info.append(row(UNKNOWN, "crash scan", short("INFO: server fallback line in a failed part (not the cause): " + fm.group(2), 300)))
                continue
            rows.append(row(APP_BUG, "crash scan", why))
    sim = read_text(os.path.join(root, "simulator.log"))
    for why, pat in CRASH_RULES[:1]:
        for m in re.finditer(pat, sim):
            rows.append(row(APP_BUG, "simulator.log", short(m.group(0), 220)))
            break
    for cr in sorted(glob.glob(os.path.join(root, "crashes", "MettleUp*"))):
        rows.append(row(APP_BUG, "crash report", "the app crashed on the iPhone: " + os.path.basename(cr)))
    # every other failed check in the timeline (never silently dropped)
    timeline = read_text(os.path.join(root, "timeline.txt")).splitlines()
    told = False  # R-1099: a FAILED line since the last part began that already has its row
    for l in timeline:
        t = l.split("[qa] ", 1)[-1].strip()
        if PART_BEGINS.match(t):
            told = False
        end = PART_END.match(t)
        if end and (told or any(w.lower().startswith("part-" + end.group(1).lower()) for w in labelled)):
            continue  # the part's own end line (oldpart_end) repeats the row above it
        if t.startswith("SCAN FOUND "):
            continue  # the scan's findings have their rows already
        if "FAILED" not in t or "(try 1)" in t or t.startswith(("WHY ", "FLAKY ", "RETRY ", "FAIL FAST")):
            continue
        told = True
        yamls = re.findall(r"([\w.-]+)\.yaml", t)
        parts = re.findall(r"part-([\w-]+)\.log", t)
        if any(y in labelled for y in yamls) or any("part-" + p in labelled for p in parts):
            continue
        rows.append(row(UNKNOWN, (yamls or parts or ["check"])[0], t))
    flaky = []
    for l in read_text(os.path.join(root, "flaky.jsonl")).splitlines():
        try:
            flaky.append(json.loads(l))
        except ValueError:
            pass
    resets = len({m for m in re.findall(r"START-STATE RESET (\d+):", "\n".join(timeline))})
    if not rows and any(n == "test" and o == "failure" for n, o in steps):
        last = next((l.split("[qa] ", 1)[-1] for l in reversed(timeline) if l.strip()), "no timeline")
        rows.append(row(UNKNOWN, "test", "the test step failed but no red flow or FAILED line was found "
                                         "(stopped by the time limit?); the timeline's last line: " + last))
    # landing-train C.6: known faulty lines (main's log is fetched only when a CAUGHT ERROR row needs it)
    unread = False
    if any((r.get("why") or "").startswith("CAUGHT ERROR") for r in rows):
        log_rows = main_fault_rows()
        failed = {w[len("part-"):].upper() for w in (r.get("where") or "" for r in rows) if w.startswith("part-")} | \
                 {os.path.basename(p)[len("part-"):-len(".xml")].upper() for p in glob.glob(os.path.join(root, "part-*.xml"))
                  if re.search(r'failures="[1-9]', read_text(p))}
        known_faulty(rows, log_rows or [], failed)
        unread = log_rows is None
    rows.sort(key=lambda r: ORDER.index(r["label"]))
    return {"rows": rows, "info": info, "flaky": flaky, "resets": resets, "fault_log_unread": unread}


def markdown(res, title="Why it failed (R-884: labelled by the run itself)"):
    out = ["### " + title, ""]
    rows = res.get("rows", [])
    if rows:
        out += ["| Label | Flow or check | Proof | Where |", "|---|---|---|---|"]
        for r in rows:
            out.append("| **%s** | %s | %s | %s |" % (r["label"], r.get("flow", ""), r["why"].replace("|", "/"),
                                                     r.get("shard") or r.get("where") or r.get("job") or ""))
        counts = {}
        for r in rows:
            counts[r["label"]] = counts.get(r["label"], 0) + 1
        out += ["", "Count: " + ", ".join("%s %d" % (k, counts[k]) for k in ORDER if k in counts)]
    else:
        out.append("No red flow or check.")
    for r in res.get("info", []):
        out.append("**INFO** (information only, never fails the run): %s: %s" % (r.get("flow", ""), r["why"]))
    if res.get("fault_log_unread"):
        out.append(FAULT_LOG_UNREAD)
    if res.get("flaky"):
        out += ["", "**Flaky (failed once, passed when the whole part ran again; not a blocker):** " +
                ", ".join("%s (%s)" % (f.get("part"), short(f.get("first", ""), 90)) for f in res["flaky"])]
    if res.get("resets"):
        out += ["", "Start-state resets: %d (more than %d in a round turns it red)" % (res["resets"], RESET_LIMIT)]
    if res.get("fix_list") is not None:
        fl = res["fix_list"]
        out += ["", "**Fix list (flaky in 2 or more runs in the last 7 days):** " +
                (", ".join("%s (%d runs)" % (p, n) for p, n in fl) if fl else "empty")]
    return "\n".join(out) + "\n"


def fix_list(runs):
    """T-04: (part, number of runs) for every part flaky in 2 or more runs (runs = [{run, flaky: [...]}])."""
    count = {}
    for r in runs:
        for p in {f.get("part") for f in r.get("flaky", []) if f.get("part")}:
            count[p] = count.get(p, 0) + 1
    return sorted(((p, n) for p, n in count.items() if n >= 2), key=lambda x: (-x[1], x[0]))


def should_rerun(labels, attempt, conclusion, newer, branch="", workflow="", unread=False):
    """T-05 and landing-train G: re-run a finished run's failed jobs once. An Android phone run (qa-device.yml) on a
    land/ branch: when no red job is an app bug. iPhone, journeys and other branches: only when every red job is the
    cloud machine. Never with an unread log."""
    if not (attempt == 1 and conclusion == "failure" and not newer and not unread):
        return False
    if (branch or "").startswith("land/") and workflow == "qa-device.yml":
        return APP_BUG not in labels
    return bool(labels) and all(l == CLOUD for l in labels)


LAND_KEY = re.compile(r" \[land ([0-9a-f]{12})\]$")


def newer_run(run, others):
    """landing-train G1b: is another run of the same workflow and branch created after this one? On a land/ branch:
    when its change key differs, or its title without the "[land <key>]" tail is the same (the other profile's run
    of the same key is not newer: both stay free to re-run). Other branches: a later run of the same title."""
    key = lambda r: (LAND_KEY.search(r.get("display_title") or "") or [None, None])[1]  # noqa: E731
    bare = lambda r: LAND_KEY.sub("", r.get("display_title") or "")  # noqa: E731
    land = (run.get("head_branch") or "").startswith("land/")
    for o in others:
        if o["id"] == run["id"] or not o.get("created_at", "") > run.get("created_at", ""):
            continue
        if land:
            if key(o) != key(run) or bare(o) == bare(run):
                return True
        elif o.get("display_title") == run.get("display_title"):
            return True
    return False


# ------------------------------------------------------------------ the retry list (T-03)

def script_no_retry(text):
    m = re.search(r'^NO_RETRY="([^"]*)"', text, re.M)
    return m.group(1).split() if m else []


# Phone changes run-device-qa.sh's phone_restore does NOT put back before a rerun (the clock, the keys in
# PHONE_KEYS, wm size and density, dark mode, airplane mode, wifi and data are put back).
UNRESTORED = re.compile(r"appops set|pm (grant|revoke)|fallocate|set_dnd|setprop|\bdumpsys deviceidle\b|cmd alarm|"
                        r"cmd notification|svc power|\bpm (disable|enable|hide|uninstall)\b")
GENERIC_HELPERS = {"gate_flow", "uat_flow", "feel_shot", "feel_tree", "uat_fail", "log", "uat_part", "free_maestro",
                   "maestro", "gate_wake", "gate_dump", "push_fixture", "qa_gym", "exact_on", "now_ms"}


def script_phone_keys(text):
    m = re.search(r'^PHONE_KEYS="([^"]*)"', text, re.M)
    return set(m.group(1).split()) if m else set()


def _body(text, name):
    m = re.search(r"^%s\(\) \{(.*?)^\}" % re.escape(name), text, re.M | re.S)
    return m.group(1) if m else ""


def parts_that_change_the_phone(text):
    """The split u-parts (rerun as a whole by T-03) whose shell code (and the helpers it calls) changes the
    phone in a way phone_restore does not put back."""
    dispatched = re.findall(r'^qa_runs (u\w+) && ! qa_runs uat && \{ (?:log "gate part \w+ begins"; part_\1|upart \1 part_\1); \}$', text, re.M)
    keys = script_phone_keys(text)
    defined = set(re.findall(r"^([a-z_][a-z_0-9]*)\(\) \{", text, re.M))
    out = []
    for name in dispatched:
        body = _body(text, "part_" + name)
        if not body:
            continue
        for helper in set(re.findall(r"\b([a-z_][a-z_0-9]*)\b", body)) & defined - GENERIC_HELPERS - {"part_" + name}:
            body += _body(text, helper)
        bad = UNRESTORED.search(body) or any("%s/%s" % k not in keys for k in re.findall(r"settings put (\w+) (\w+)", body))
        if bad:
            out.append(name)
    return out


# ------------------------------------------------------------------ GitHub API (report, cloud-retry)

class _KeyStaysOnGitHub(urllib.request.HTTPRedirectHandler):
    """R-1070 (F406 part 5, 17 Dec 2026): GitHub answers an artifact or job-log download with a redirect to its file
    store, which refuses a request that still carries the GitHub key (401). So the key goes only to the host it was
    made for (phone_gate.api_bytes does the same). Before this, every qa-labels read failed in CI and the fix-me
    list stayed empty from 13 to 17 Dec 2026."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None and urllib.parse.urlsplit(newurl).netloc != urllib.parse.urlsplit(req.full_url).netloc:
            new.remove_header("Authorization")
        return new


_OPENER = urllib.request.build_opener(_KeyStaysOnGitHub)


def api(path, token, method="GET", raw=False, data=None, accept="application/vnd.github+json"):
    url = path if path.startswith("http") else "https://api.github.com" + path
    req = urllib.request.Request(url, data=None if data is None else json.dumps(data).encode(), method=method, headers={
        "Authorization": "Bearer " + token, "Accept": accept,
        "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "qa-label"})
    with _OPENER.open(req, timeout=60) as r:
        body = r.read()
    return body if raw else (json.loads(body) if body else {})


def job_log(repo, job_id, token):
    """The job's log text, or None when it cannot be read (landing-train G1a: an unread log never re-runs)."""
    try:
        return api("/repos/%s/actions/jobs/%s/logs" % (repo, job_id), token, raw=True).decode("utf-8", "replace")
    except (urllib.error.URLError, OSError):
        return None


def runs_last_days(repo, workflow, token, days=7):
    since = (datetime.datetime.utcnow() - datetime.timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
    out = []
    for page in range(1, 4):
        d = api("/repos/%s/actions/workflows/%s/runs?per_page=100&page=%d&created=%%3E%s" % (repo, workflow, page, since), token)
        out += d.get("workflow_runs", [])
        if len(d.get("workflow_runs", [])) < 100:
            break
    return out


def labels_of_run(repo, run_id, token, strict=False):
    """The run's qa-labels (labels.json), or None when it has none (no report job ran, or it expired after 14 days).
    A read error (a broken download too) is None, unless strict (R-1070: fix_me.py must never read "could not read"
    as "nothing was flaky"): then it tries 3 times, 10 s apart, and raises RuntimeError naming the run. A run re-run
    by "Re-run failed jobs" can hold one qa-labels per attempt: the newest is read."""
    err = None
    for attempt in range(3 if strict else 1):
        try:
            arts = api("/repos/%s/actions/runs/%s/artifacts?name=qa-labels" % (repo, run_id), token).get("artifacts", [])
            arts = sorted(arts, key=lambda a: a.get("created_at") or "", reverse=True)
            if not arts or arts[0].get("expired"):
                return None
            z = zipfile.ZipFile(io.BytesIO(api(arts[0]["archive_download_url"], token, raw=True)))
            return json.loads(z.read(LABELS_JSON).decode("utf-8"))
        except (urllib.error.URLError, OSError, http.client.HTTPException, KeyError, ValueError,
                zipfile.BadZipFile) as e:
            err = e
            if strict and attempt < 2:
                time.sleep(10)
    if strict:
        raise RuntimeError(f"could not read the qa-labels of run {run_id}: {type(err).__name__}: {err}")
    return None


def report(root, token=None, repo=None, run_id=None, workflow=None):
    res = {"rows": [], "info": [], "flaky": [], "resets": 0, "shards": {}}
    for p in sorted(glob.glob(os.path.join(root, "*", LABELS_JSON))):
        shard = os.path.basename(os.path.dirname(p))
        try:
            d = json.load(open(p, encoding="utf-8"))
        except ValueError:
            continue
        for r in d.get("rows", []):
            r["shard"] = shard
            res["rows"].append(r)
        for r in d.get("info", []):
            r["shard"] = shard
            res["info"].append(r)
        for f in d.get("flaky", []):
            f["shard"] = shard
            res["flaky"].append(f)
        res["resets"] += d.get("resets", 0)
        if d.get("fault_log_unread"):
            res["fault_log_unread"] = True
        res["shards"][shard] = len(d.get("rows", []))
    if token and repo and run_id:
        try:
            jobs = api("/repos/%s/actions/runs/%s/jobs?per_page=100" % (repo, run_id), token).get("jobs", [])
        except (urllib.error.URLError, OSError):
            jobs = []
        for j in jobs:
            m = re.match(r"device-qa \((.*)\)$", j.get("name", ""))
            if not m or m.group(1) in res["shards"]:
                continue
            if j.get("conclusion") in ("failure", "timed_out"):
                r = label_job(j, job_log(repo, j["id"], token))
                r["shard"] = m.group(1)
                res["rows"].append(r)
            elif j.get("conclusion") == "cancelled":
                res["rows"].append(row(UNKNOWN, m.group(1), "cancelled (the canary was red, or a newer run replaced this one)", shard=m.group(1)))
        if workflow:
            runs = [{"run": run_id, "flaky": res["flaky"]}]
            try:
                for r in runs_last_days(repo, workflow, token):
                    if str(r["id"]) == str(run_id):
                        continue
                    d = labels_of_run(repo, r["id"], token)
                    if d:
                        runs.append({"run": r["id"], "flaky": d.get("flaky", [])})
                res["fix_list"] = fix_list(runs)
            except (urllib.error.URLError, OSError) as e:
                res["fix_list_error"] = str(e)
    res["rows"].sort(key=lambda r: ORDER.index(r["label"]))
    return res


def only_red_parts(repo, run, others, token):
    """R-1293 (owner, 25 Dec 2026: "running only the failed test ... and not the whole test"): only_red.small_try with
    the parts of the branch's own round. What cannot be read now = (None, ""): GitHub's re-run of the failed jobs. The
    same when the branch has a newer commit: a start names a branch, and it must test the code of the red run."""
    if not LAND_KEY.search(run.get("display_title") or ""):
        return None, ""
    import only_red
    only_red.pg.REPO, only_red.pg.TOKEN = repo, token
    try:
        tip = api("/repos/%s/git/ref/heads/%s" % (repo, run.get("head_branch")), token)["object"]["sha"]
        if tip != run.get("head_sha"):
            return None, ""
        text = api("/repos/%s/contents/scripts/ci/qa_shards.py?ref=%s" % (repo, run.get("head_sha")), token, raw=True,
                   accept="application/vnd.github.raw+json").decode("utf-8")
        return only_red.small_try(run, others, only_red.round_parts(text) or ())
    except Exception as e:  # noqa: BLE001 whatever could not be read, the red jobs still get their second try
        print("::warning::The red parts of run %s could not be read (%s: %s)" % (run.get("id"), type(e).__name__, e))
        return None, ""


def cloud_retry(repo, run_id, token, summary=None):
    run = api("/repos/%s/actions/runs/%s" % (repo, run_id), token)
    jobs = api("/repos/%s/actions/runs/%s/jobs?per_page=100" % (repo, run_id), token).get("jobs", [])
    red = [j for j in jobs if j.get("conclusion") in ("failure", "timed_out")]
    # qa-device.yml's report job is red only because a shard was: it is not a fault of its own
    if any(j.get("name") != "report" for j in red):
        red = [j for j in red if j.get("name") != "report"]
    rows, unread = [], False
    for j in red:
        text = job_log(repo, j["id"], token)
        if text is None:
            # landing-train G1a: an unread log never re-runs, on any branch
            rows.append(row(UNKNOWN, j.get("name", "job"), "log could not be read: no automatic re-run",
                            job=j.get("name", "")))
            unread = True
        else:
            rows.append(label_job(j, text))
    newer, others = False, []
    try:
        wf = run.get("workflow_id")
        others = api("/repos/%s/actions/workflows/%s/runs?per_page=30&branch=%s" % (repo, wf, run.get("head_branch", "")),
                     token).get("workflow_runs", [])
        newer = newer_run(run, others)
    except (urllib.error.URLError, OSError):
        newer = True  # cannot tell: never risk cancelling a newer round
    own = (run.get("head_repository") or {}).get("full_name") == repo and run.get("event") in ("workflow_dispatch", "schedule", "push")
    labels = [r["label"] for r in rows]
    branch, workflow = run.get("head_branch") or "", os.path.basename(run.get("path") or "")
    go = own and should_rerun(labels, run.get("run_attempt", 1), run.get("conclusion"), newer, branch=branch,
                              workflow=workflow, unread=unread)
    phone_landing = branch.startswith("land/") and workflow == "qa-device.yml"
    small, second = only_red_parts(repo, run, others, token) if go and phone_landing else (None, "")
    go = go and second != "second"
    lines = ["### Cloud-fault re-run (R-884, T-05): run %s, attempt %s" % (run_id, run.get("run_attempt")), ""]
    lines.append(markdown({"rows": rows, "fault_log_unread": _FAULT_ROWS is None},
                          title="Red jobs of %s" % run.get("display_title", run_id)))
    if go and small:
        api("/repos/%s/actions/workflows/qa-device.yml/dispatches" % repo, token, method="POST",
            data={"ref": branch, "inputs": small})
        lines.append("**Second try started** (land/ branch: no red job is an app bug): only %s. Every green part of this "
                     "run keeps its pass. This run stays red in the record; a part that turns green is listed as flaky."
                     % small["only"].replace(",noaffected", "").replace(",", ", "))
    elif go and phone_landing:
        api("/repos/%s/actions/runs/%s/rerun-failed-jobs" % (repo, run_id), token, method="POST")
        lines.append("**Re-run started** (land/ branch: no red job is an app bug). Only the failed and cancelled jobs "
                     "run again; green jobs and the build are kept. Attempt 1 stays red in the record; a part that "
                     "turns green is listed as flaky.")
    elif go:
        api("/repos/%s/actions/runs/%s/rerun-failed-jobs" % (repo, run_id), token, method="POST")
        lines.append("**Re-run started**: every red job was the cloud machine, not the app or the test. Only the failed "
                     "and cancelled jobs run again; green jobs and the build are kept.")
    else:
        # landing-train G3: the first reason that holds, in this order
        why = ("log could not be read: no automatic re-run" if unread
               else "an APP BUG row: a crash that passes once is still a bug" if APP_BUG in labels
               else "not the first attempt" if run.get("run_attempt", 1) != 1
               else "its red parts already had their second try" if second == "second"
               else "a newer run started (a later run of the same kind, or one for a newer change key)" if newer
               else "the run was not 'failure' (cancelled? a red canary stops its round: re-run it by hand)"
               if run.get("conclusion") != "failure"
               else "not this repository's own dispatch, schedule or push" if not own
               else "a red job is not the cloud machine (only Android phone runs on land/ branches re-run other reds)"
               if rows else "no red job")
        lines.append("No re-run: " + why + ".")
    text = "\n".join(lines) + "\n"
    print(text)
    if summary:
        open(summary, "a", encoding="utf-8").write(text)
    return go


# ------------------------------------------------------------------ CLI

def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="mode", required=True)
    a = sub.add_parser("flow")
    a.add_argument("dir")
    a.add_argument("--console")
    a = sub.add_parser("probe")
    a.add_argument("out")
    a.add_argument("package")
    a.add_argument("xml", nargs="*")
    a = sub.add_parser("dir")
    a.add_argument("root")
    a.add_argument("--step", action="append", default=[])
    a.add_argument("--platform", default="android")
    a.add_argument("--summary")
    a.add_argument("--json")
    a = sub.add_parser("log")
    a.add_argument("file")
    a.add_argument("--step")
    a = sub.add_parser("report")
    a.add_argument("root")
    a.add_argument("--summary")
    a.add_argument("--json")
    a.add_argument("--workflow", default="qa-device.yml")
    a.add_argument("--tryout", action="store_true")
    sub.add_parser("cloud-retry")
    a = sub.add_parser("no-retry-check")
    a.add_argument("script")
    args = ap.parse_args(argv)
    token, repo, run_id = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPOSITORY"), os.environ.get("RUN_ID") or os.environ.get("GITHUB_RUN_ID")

    if args.mode == "flow":
        r = label_flow(args.dir, console=args.console)
        try:
            json.dump(r, open(os.path.join(args.dir, "label.json"), "w", encoding="utf-8"))
        except OSError:
            pass
        print("%s\t%s\t%d" % (r["label"], short(r["why"], 300), 1 if r.get("start_state") else 0))
        return 0
    if args.mode == "probe":
        rows = probe_rows(args.xml, args.package)
        with open(args.out, "w", encoding="utf-8", newline="\n") as f:
            for k, v in rows:
                f.write("%s\t%s\n" % (k, v.replace("\n", " ")))
        print("after-failure look: %d rows from %d screens" % (len(rows), len(args.xml)))
        return 0
    if args.mode == "dir":
        res = label_dir(args.root, args.step, args.platform)
        md = markdown(res)
        for r in res["rows"]:
            print("[label] %s %s: %s" % (r["label"], r["flow"], r["why"]))
        for f in res["flaky"]:
            print("[label] FLAKY %s: %s" % (f.get("part"), f.get("first", "")))
        if args.summary:
            open(args.summary, "a", encoding="utf-8").write(md)
        if args.json:
            json.dump(res, open(args.json, "w", encoding="utf-8"), indent=1)
        return 0
    if args.mode == "log":
        r = label_log(read_text(args.file), failed_step=args.step)
        print("%s\t%s" % (r["label"], r["why"]))
        return 0
    if args.mode == "report":
        res = report(args.root, token, repo, run_id, args.workflow)
        md = markdown(res, title="Why the round failed (R-884): every red flow of every shard")
        if args.tryout:
            # R-1099 12a A1.3/A1.9: a try-out red is counted apart; no fault-log suggestion
            md = "\n".join(l for l in md.split("\n") if l != FAULT_LOG_UNREAD)
            md += TRYOUT_LINE + "\n"
        print(md)
        if args.summary:
            open(args.summary, "a", encoding="utf-8").write(md)
        if args.json:
            json.dump(res, open(args.json, "w", encoding="utf-8"), indent=1)
        if res["resets"] > RESET_LIMIT:
            print("::error::%d start-state resets in this round (more than %d): parts keep starting away from the home tabs"
                  % (res["resets"], RESET_LIMIT))
            return 3
        return 0
    if args.mode == "cloud-retry":
        if not (token and repo and run_id):
            sys.exit("needs GITHUB_TOKEN, GITHUB_REPOSITORY and RUN_ID")
        cloud_retry(repo, run_id, token, os.environ.get("GITHUB_STEP_SUMMARY"))
        return 0
    if args.mode == "no-retry-check":
        text = read_text(args.script)
        missing = sorted(set(parts_that_change_the_phone(text)) - set(script_no_retry(text)))
        print("parts that change the phone outside NO_RETRY: %s" % (" ".join(missing) or "none"))
        return 1 if missing else 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
