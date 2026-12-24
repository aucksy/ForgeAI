"""Read the device QA output folder (qa-out/) after run-device-qa.sh. No adb needed.

Usage: qa_report.py <check> <qa-out dir>
  scan      crash / ANR / JS-error scan of every part's device log, the final logcat and the
            dropbox dump. Prints what it found, writes scan.txt, exits 1 on any finding.
            (audit QA-07, QA-08)
  skipped   lists every step Maestro did NOT run: conditional blocks whose condition was false
            and optional taps whose target was not on screen, as "SKIPPED: <why>" lines; writes
            skipped.txt. Never fails. (audit QA-10)
  summary   writes a Markdown summary (parts run / passed / failed, skipped steps, scan result,
            rest-alert timing, permission check) to $GITHUB_STEP_SUMMARY and summary.md.
"""
import datetime
import glob
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

PKG = "com.mettleup.app"

# --- crash / ANR / JS error patterns. Both logcat layouts match: "time" ("10-09 16:35:29.286 E/Tag( 123): msg")
# and the default "threadtime" ("10-09 16:35:29.286  1234  1250 E Tag     : msg").
NATIVE_CRASH = [
    re.compile(r"Fatal signal \d+.*\(" + re.escape(PKG) + r"\)"),
    re.compile(r">>> " + re.escape(PKG) + r" <<<"),
]
ANR = re.compile(r"ANR in " + re.escape(PKG) + r"\b")
# Error-level lines from React Native's JS console (console.error, fatal JS errors), its native
# bridge, or the app's own QA tag (if a QA build ever logs swallowed errors under "ForgeQA").
JS_ERROR = re.compile(r"\s[EF][/ ]\s*(ReactNativeJS|ReactNative|unknown:ReactNative|ForgeQA)\s*[(:]")
# Audit v2 (16 Oct 2026, part MK, run 38887471485): two lines React Native's NATIVE side logs at
# error level about its own bookkeeping, which Monkey's synthetic input sets off (a MOVE/UP sent to
# a view that never got the DOWN, or a CANCEL with no DOWN, run 38892561249; a frame callback
# removed twice). No JavaScript ran, nothing
# failed for the member, and a real finger always starts with DOWN. Listed as warnings, not
# failures. Only these exact messages, only under React Native's native tags.
RN_NATIVE_NOISE = re.compile(
    r"\s[EF][/ ]\s*(ReactNative|unknown:ReactNative)\s*[(:].*("
    r"Unexpected state: received touch event but didn't get starting ACTION_DOWN for this gesture before"
    r"|Received an ACTION_CANCEL touch event for which we have no corresponding ACTION_DOWN"
    r"|Tried to remove non-existent frame callback)"
)
JS_ANY = re.compile(r"\s[VDIWEF][/ ]\s*ReactNativeJS\s*[(:]")
UNHANDLED = re.compile(r"(?i)unhandled (promise )?rejection|unhandled (js )?exception")
JS_WARN = re.compile(r"\sW[/ ]\s*(ReactNativeJS|ForgeQA)\s*[(:]")
# Audit toolkit (14 Oct 2026): an error the app catches on purpose is logged at warn level under
# "ForgeErr" (or a feature tag such as "ForgeHealth") instead of being dropped. Any such line in a
# phone test means something a person tapped quietly did not work — it fails the test, as the
# dead Health Connect button would have.
SWALLOWED = re.compile(r"\s[WEF][/ ]\s*(ForgeErr|ForgeHealth)\s*[(:]")
# The app's JavaScript logs a caught error as console.warn('[ForgeErr] ...'), which reaches logcat as
# "W ReactNativeJS: '[ForgeErr] ..." — a JS warning line, so it needs its own failing rule.
JS_SWALLOWED = re.compile(r"ReactNativeJS.*\[ForgeErr\]")
# landing-train C (F406 change 11, R-1091, 18 Dec 2026): the app's own server fallback line ("our server address
# <ours>/sb failed (no answer); <next> for 10 minutes") is the app working as built: it moved to its next address.
# In a part that PASSED it is allowed by its exact wording between our own two addresses (never by its tag or head),
# listed and counted in scan.txt; in a failed part it stays a finding. More than FALLBACK_EVENTS_MAX events (lines
# more than FALLBACK_GAP_S seconds apart start a new one) fail the piece. A canceled "(no answer)" fetch never counts.
OUR_SB = r"https://(?:app\.mettleup\.fit|forgeai\.aakashpahuja\.in)/sb"
SERVER_FALLBACK = re.compile(r"ReactNativeJS.*'\[ForgeErr\] our server address " + OUR_SB + r" failed \(no answer(?: in 10 s)?\); (?:" + OUR_SB + r"|Supabase\\?'s own) for 10 minutes'")
FALLBACK_EVENTS_MAX = 2
FALLBACK_GAP_S = 5
CANCELED_FETCH = "Fetch request has been canceled"
# Review fix 2 (part 10): only a canceled line that says "(no answer)" is not counted; "(no answer in 10 s)" is the
# app's own 10-second timeout, so that line always counts, canceled or not.
NOT_COUNTED = re.compile(r"failed \(no answer\);.*" + re.escape(CANCELED_FETCH))


def not_counted(line):
    return bool(NOT_COUNTED.search(line))
# The head every line of ONE log call shares: "10-09 16:35:29.286  1234  1250 E Tag" (threadtime)
# or "10-09 16:35:29.286 E/Tag( 123)" (time).
ENTRY_HEAD = re.compile(r"^(\d\d-\d\d \d\d:\d\d:\d\d\.\d+\s+(?:\d+\s+\d+\s+[VDIWEF] [^:]*|[VDIWEF]/[^(]*\(\s*\d+\)))")


def read(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def part_of(path, out):
    rel = os.path.relpath(path, out).replace("\\", "/")
    # The same name parts() gives: part-br-welcome/... is "BR-WELCOME", as part-br-welcome.xml is.
    first = rel.split("/")[0]
    return first[len("part-"):].upper() if first.startswith("part-") else rel


def entry_key(l):
    """(time, process id, text) of a logcat line, or None when it has no head. Both head forms give the same key:
    "12-17 21:11:40.983 W/ReactNativeJS(18853): msg" and "12-17 21:11:40.983 18853 18901 W ReactNativeJS: msg"."""
    head = ENTRY_HEAD.match(l)
    if not head:
        return None
    time = re.match(r"\d\d-\d\d \d\d:\d\d:\d\d\.\d+", l).group(0)
    pid = re.search(r"\d+", head.group(1)[len(time):]).group(0)
    text = l[head.end():].strip()
    return (time, pid, text)


def fallback_events(entries):
    """Groups allowed fallback entries (part, key, line) into events: one entry per key (an entry with no key is
    always kept), sorted by time; a gap over FALLBACK_GAP_S seconds from the previous entry starts a new event. An
    entry with no key or no readable time is an event of its own, after the timed ones, in list order."""
    kept, seen = [], set()
    for e in entries:
        if e[1] is None:
            kept.append(e)
        elif e[1] not in seen:
            seen.add(e[1])
            kept.append(e)
    new_year = any(e[1] is not None and e[1][0].startswith("12-") for e in kept)
    timed, untimed = [], []
    for e in kept:
        t = None
        if e[1] is not None:
            year = "2001-" if new_year and e[1][0].startswith("01-") else "2000-"
            try:
                t = datetime.datetime.strptime(year + e[1][0], "%Y-%m-%d %H:%M:%S.%f")
            except ValueError:
                t = None
        if t is None:
            untimed.append([e])
        else:
            timed.append((t, e))
    timed.sort(key=lambda x: x[0])
    events, prev = [], None
    for t, e in timed:
        if prev is None or (t - prev).total_seconds() > FALLBACK_GAP_S:
            events.append([e])
        else:
            events[-1].append(e)
        prev = t
    return events + untimed


def java_crash(text):
    """FATAL EXCEPTION blocks that belong to our process (other apps' crashes don't count)."""
    hits = []
    lines = text.splitlines()
    for i, l in enumerate(lines):
        if "FATAL EXCEPTION" in l and any(f"Process: {PKG}" in x for x in lines[i + 1:i + 3]):
            hits.append("\n".join(lines[i:i + 12]))
    return hits


def expected_errors(out):
    """UAT WP4b (17 Oct 2026): errors a part MADE ON PURPOSE around the app (a damaged database, a
    held write lock, a full phone; run-device-qa.sh / uat-wp4b.sh). expected-errors.txt holds
    "<PART>\\t<regex>" lines. Only an error/caught-error LINE in that part's OWN log that matches
    its regex is listed as expected; anywhere else (another part, the final logcat) the same line
    still fails, unless a part's own log excused the same moment (same time, process id and text), and crashes / ANRs are never excused. The part itself checks the line appeared."""
    rules = {}
    for line in read(os.path.join(out, "expected-errors.txt")).splitlines():
        if "\t" not in line:
            continue
        part, rx = line.split("\t", 1)
        try:
            rules.setdefault(part.strip().upper(), []).append(re.compile(rx.strip()))
        except re.error:
            continue
    return rules


# R-1099 (D5): the release check reads one line per find from the job log: "[qa] SCAN FOUND <type>: <text>", or one
# "[qa] SCAN CLEAN". A crash, anr or app_error find stops a release; network does not when its cloud row is written.
SCAN_TYPES = ("crash", "anr", "app_error", "network", "other")
SCAN_MAX = 10  # lines of one type; the count of the rest is in one more line of that type


def scan_type(finding):
    """The type of one finding of scan() (its first words name what it is)."""
    head = finding.split("\n", 1)[0]
    if head.startswith("SERVER OR NETWORK DOWN"):
        return "network"
    if head.startswith("CAUGHT ERROR") and SERVER_FALLBACK.search(head):
        return "network"  # the app moved to its next server address in a part that failed
    if head.startswith("ANR "):
        return "anr"
    if head.startswith("DROPBOX REPORT"):
        return "anr" if "data_app_anr" in head else "crash"
    if head.startswith("MAESTRO CRASH/ANR REPORT"):
        return "anr" if "anr-report" in head else "crash"
    if head.startswith(("APP CRASH", "NATIVE CRASH")):
        return "crash"
    if head.startswith(("JS ERROR", "CAUGHT ERROR", "UNHANDLED JS ERROR")):
        return "app_error"
    return "other"


def scan_lines(findings):
    """The release check's lines for these findings (one line each, never cut to nothing for any type)."""
    if not findings:
        return ["[qa] SCAN CLEAN"]
    lines = []
    for kind in SCAN_TYPES:
        mine = [" ".join(f.split())[:300] for f in findings if scan_type(f) == kind]
        lines += [f"[qa] SCAN FOUND {kind}: {f}" for f in mine[:SCAN_MAX]]
        if len(mine) > SCAN_MAX:
            lines.append(f"[qa] SCAN FOUND {kind}: {len(mine) - SCAN_MAX} more (scan.txt)")
    return lines


def scan(out):
    findings, warns = [], []
    expected = expected_errors(out)
    logs = sorted(glob.glob(os.path.join(out, "part-*", "**", "*logcat*"), recursive=True))
    final = os.path.join(out, "logcat.txt")
    if os.path.exists(final):
        logs.append(final)
    results = dict(parts(out))
    timeline = read(os.path.join(out, "timeline.txt"))
    fallbacks = []  # (part, key, line): one per SERVER FALLBACK line
    copies = []  # ("final logcat", key, line): the excused final copies of allowed fallback lines
    fallback_keys = set()
    excused_keys = set()
    final_excused = []
    failed_fallback = {}  # key -> the failed part's name
    for path in logs:
        where = part_of(path, out) if path != final else "final logcat"
        made = expected.get(where, []) if path != final else []
        # One log call printed over several lines (an error and its "Caused by" lines) shares one
        # head (time, pid, tid, level, tag): an expected entry is excused as a whole.
        excused = set()
        text = read(path)
        for block in java_crash(text):
            findings.append(f"APP CRASH ({where}):\n{block}")
        for l in text.splitlines():
            here = where
            head = ENTRY_HEAD.match(l)
            erring = JS_ERROR.search(l) or SWALLOWED.search(l) or JS_SWALLOWED.search(l)
            if erring and made and (any(r.search(l) for r in made) or (head and head.group(1) in excused)):
                if head:
                    excused.add(head.group(1))
                warns.append(f"EXPECTED: the error part {where} made on purpose ({where}): {l.strip()}")
                k = entry_key(l)
                if k:
                    excused_keys.add(k)
                continue
            # The app's server fallback line: allowed in a part that passed (the line itself must match; no head
            # clause, so a different [ForgeErr] line at the same moment is never let through).
            if path != final and erring and SERVER_FALLBACK.search(l):
                k = entry_key(l)
                if part_result(out, where, results, timeline) == "passed":
                    fallbacks.append((where, k, l.strip()))
                    if k is not None:
                        fallback_keys.add(k)
                    continue
                if k is not None:
                    failed_fallback.setdefault(k, where)
            # The final logcat (read last) excuses only the moment a part's own log excused (time, pid, text).
            if path == final and erring and not any(p.search(l) for p in NATIVE_CRASH) and not ANR.search(l):
                k = entry_key(l)
                if k is not None and k in fallback_keys:
                    final_excused.append(l.strip())
                    copies.append(("final logcat", k, l.strip()))
                    continue
                if k is not None and k in excused_keys:
                    final_excused.append(l.strip())
                    continue
                if k is not None and k in failed_fallback:
                    here = f"final logcat, copy of {failed_fallback[k]}"
            if any(p.search(l) for p in NATIVE_CRASH):
                findings.append(f"NATIVE CRASH ({here}): {l.strip()}")
            elif ANR.search(l):
                findings.append(f"ANR ({here}): {l.strip()}")
            elif RN_NATIVE_NOISE.search(l):
                warns.append(f"React Native bookkeeping, not an app error ({here}): {l.strip()}")
            elif JS_ERROR.search(l):
                findings.append(f"JS ERROR ({here}): {l.strip()}")
            elif SWALLOWED.search(l) or JS_SWALLOWED.search(l):
                findings.append(f"CAUGHT ERROR ({here}): {l.strip()}")
            elif JS_ANY.search(l) and UNHANDLED.search(l):
                findings.append(f"UNHANDLED JS ERROR ({here}): {l.strip()}")
            elif JS_WARN.search(l):
                warns.append(f"JS warning ({here}): {l.strip()}")
    # Canceled fetches are allowed and listed but never counted; part entries come first, so a final copy always
    # joins its part's entry and never adds an event.
    canceled = [e for e in fallbacks if not_counted(e[2])]
    events = fallback_events([e for e in fallbacks + copies if not not_counted(e[2])])
    if len(events) > FALLBACK_EVENTS_MAX:
        e = events[FALLBACK_EVENTS_MAX]
        findings.append(f"SERVER OR NETWORK DOWN? ({e[0][0]}): {len(events)} server fallback events in this test piece "
                        f"(at most {FALLBACK_EVENTS_MAX} allowed): {e[0][2]}")
    # Android's dropbox keeps crash/ANR reports even after Maestro clears logcat.
    drop = read(os.path.join(out, "dropbox.txt"))
    for entry in re.split(r"\n(?=\d{4}-\d\d-\d\d \d\d:\d\d:\d\d )", drop):
        if f"Process: {PKG}" in entry:
            head = entry.strip().splitlines()[:6]
            findings.append("DROPBOX REPORT: " + " | ".join(h.strip() for h in head))
    reports = glob.glob(os.path.join(out, "part-*", "**", "crash-report*"), recursive=True) + \
        glob.glob(os.path.join(out, "part-*", "**", "anr-report*"), recursive=True)
    for r in reports:
        findings.append(f"MAESTRO CRASH/ANR REPORT: {os.path.relpath(r, out)}")
    # De-duplicate: the final logcat repeats the last part's lines.
    seen, uniq = set(), []
    for f in findings:
        key = re.sub(r"^\w[\w /]*\(([^)]*)\)", "", f)
        if key not in seen:
            seen.add(key)
            uniq.append(f)
    lines = [f"[qa] device logs scanned: {len(logs)} (every part's log + the final logcat + dropbox)"]
    if uniq:
        lines.append(f"[qa] CRASH / ANR / JS-ERROR SCAN: {len(uniq)} finding(s)")
        lines += ["[qa]   " + f for f in uniq[:40]]
    else:
        lines.append("[qa] crash / ANR / JS-error scan: clean")
    # Every allowed line in full, never cut.
    if fallbacks:
        lines.append(f"[qa] Server fallbacks: {len(fallbacks)} (the app moved to its next address); {len(canceled)} "
                     f"canceled fetches (not counted); {len(events)} counted events (at most {FALLBACK_EVENTS_MAX})")
        lines += [f"[qa]   SERVER FALLBACK ({p}): {l}" for p, _, l in fallbacks]
    else:
        lines.append("[qa] Server fallbacks: 0")
    lines += [f"[qa]   EXCUSED IN ITS PART (final logcat): {l}" for l in final_excused]
    if warns:
        lines.append(f"[qa] JS warnings (not failing): {len(warns)}")
        lines += ["[qa]   " + w for w in warns[:20]]
    # No device log at all = nothing was scanned: no end line, so the piece counts as not proven.
    lines += scan_lines(uniq) if uniq or logs else ["[qa] SCAN NOT DONE: no device log was saved"]
    text = "\n".join(lines)
    print(text)
    with open(os.path.join(out, "scan.txt"), "w", encoding="utf-8") as f:
        f.write(text + "\n")
    return 1 if uniq else 0


def describe(cmd):
    """Short human text for a Maestro command from commands.json."""
    k, v = next(iter(cmd.items()))
    if k == "tapOnElement":
        sel = v.get("selector", {})
        return "tap " + repr(sel.get("textRegex") or sel.get("idRegex") or sel)
    if k == "runFlowCommand":
        cond = v.get("condition", {})
        bits = []
        for ck in ("visible", "notVisible"):
            if ck in cond:
                s = cond[ck]
                bits.append(f"{'when' if ck == 'visible' else 'unless'} {s.get('textRegex') or s.get('idRegex') or s!r} on screen")
        inner = [describe(c) for c in v.get("commands", [])[:3]]
        return f"block ({', '.join(bits) or 'condition'}) -> " + "; ".join(inner)
    return k


def sub_see_look(cmd):
    """One of sub-see.yaml's two optional looks (12 Nov 2026): a scrollUntilVisible at 10 % visibility. One
    of them finds nothing whenever the thing is above (or below) the screen; that is not a check left out."""
    k, v = next(iter(cmd.items()), (None, None))
    return bool(k) and "scrollUntilVisible" in k and isinstance(v, dict) and v.get("visibilityPercentage") == 10


def skipped(out, quiet=False):
    rows = []
    for path in sorted(glob.glob(os.path.join(out, "part-*", "*", "*", "commands.json"))):
        part = part_of(path, out)
        try:
            cmds = json.loads(read(path))
        except ValueError:
            rows.append((part, "?", f"commands.json unreadable: {path}"))
            continue
        for c in cmds:
            meta, cmd = c.get("metadata", {}), c.get("command", {})
            st = meta.get("status")
            seq = meta.get("sequenceNumber", "?")
            if st == "SKIPPED":
                # A skipped block that holds an assertion is a CHECK that did not run this time.
                kind = "CHECK NOT RUN: conditional " if '"assertConditionCommand"' in json.dumps(cmd) else "conditional "
                rows.append((part, seq, kind + describe(cmd) + " -- condition was false, block not run"))
            elif st == "WARNED" and sub_see_look(cmd):
                continue  # sub-see.yaml looked one way and found nothing; its assert right after is the check
            elif st == "WARNED":
                rows.append((part, seq, "optional " + describe(cmd) + " -- not on screen, step not run"))
    lines = [f"SKIPPED: part {p} step {s}: {why}" for p, s, why in rows]
    if not quiet:
        print("\n".join(f"[qa] {l}" for l in lines) or "[qa] no skipped steps")
    with open(os.path.join(out, "skipped.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + ("\n" if lines else ""))
    return rows


def fired_dialog_taps(out):
    """Optional 'Wait' taps that DID fire: an "isn't responding" dialog was on screen."""
    hits = []
    for path in sorted(glob.glob(os.path.join(out, "part-*", "*", "*", "commands.json"))):
        try:
            cmds = json.loads(read(path))
        except ValueError:
            continue
        for c in cmds:
            v = c.get("command", {}).get("tapOnElement")
            if v and v.get("selector", {}).get("textRegex") == "Wait" and c.get("metadata", {}).get("status") == "COMPLETED":
                hits.append(part_of(path, out))
    return hits


def parts(out):
    res = []
    for x in sorted(glob.glob(os.path.join(out, "part-*.xml"))):
        name = os.path.basename(x)[5:-4].upper()
        try:
            suite = ET.parse(x).getroot().find("testsuite")
            failed = int(suite.get("failures", "0")) > 0 if suite is not None else True
        except (ET.ParseError, OSError):
            failed = True
        res.append((name, "failed" if failed else "passed"))
    return res


# Part P2 runs as two flows (part-p2a.xml, part-p2b.xml) and has no part-p2.xml of its own: it
# showed "no result file" in runs where both halves passed (30 Oct 2026). Such a part takes its
# halves' result, and a "P2 PAUSE FAILED" line between them fails it too. A part counts as passed
# only when this returns exactly "passed" (used by summary and by scan's server fallback rule).
def part_result(out, part, results=None, timeline=None):
    if results is None:
        results = dict(parts(out))
    if timeline is None:
        timeline = read(os.path.join(out, "timeline.txt"))
    P = part.upper()
    if P in results:
        r = results[P]
    else:
        halves = [v for k, v in results.items() if re.fullmatch(re.escape(P) + "[A-Z]", k)]
        if not halves:
            return "no result file (did not finish)"
        r = "failed" if "failed" in halves else "passed"
    if f"PART {P} FAILED" in timeline or re.search(rf"\[qa\] {re.escape(P)} \w+ FAILED", timeline):
        r = "failed"
    return r


def summary(out):
    timeline = read(os.path.join(out, "timeline.txt"))
    started = re.findall(r"part (\w+) start", timeline)
    results = dict(parts(out))

    md = ["## Cloud phone test", ""]
    md.append("| Part | Result |")
    md.append("|---|---|")
    for p in started:
        md.append(f"| {p} | {part_result(out, p, results, timeline)} |")
    n_pass = sum(1 for p in started if part_result(out, p, results, timeline) == "passed")
    md += ["", f"**Parts run:** {len(started)} · **passed:** {n_pass} · **failed:** {len(started) - n_pass}", ""]

    side = [l for l in timeline.splitlines() if re.search(
        r"PROFILE|UAT|ORDER KEPT|ORDER NOT KEPT|DND|LONGREST|ANIM:|MK:|MK FAILED|REST ALERT|REST CARD|ONGOING CARD|REST IS OVER|WIDGET LINK|NOTIFICATIONS OFF|BACKUP M|BIG TEXT|THREE-BUTTON NAV|FAILED|NOT FOUND|MISSING|exact alarm|LATE", l)]
    if side:
        md += ["### Side checks", ""] + ["- " + l.replace("[qa] ", "") for l in side] + [""]

    scan_txt = read(os.path.join(out, "scan.txt")).strip()
    md += ["### Crash / ANR / JS-error scan", "", "```", scan_txt or "scan did not run", "```", ""]
    waits = fired_dialog_taps(out)
    if waits:
        md += [f"An \"isn't responding\" dialog was dismissed with Wait in part(s) {', '.join(waits)}. "
               "If it was ForgeAI's, the scan above lists an ANR.", ""]

    rows = skipped(out, quiet=True)
    md += [f"### Skipped steps ({len(rows)})", ""]
    if rows:
        md += ["These steps did not run, so they proved nothing in this run:", ""]
        md += [f"- SKIPPED: part {p} step {s}: {why}" for p, s, why in rows]
    else:
        md += ["None."]
    md.append("")
    perm = read(os.path.join(out, "permissions-check.txt")).strip()
    if perm:
        md += ["### Permission list (this build vs scripts/ci/approved-permissions.txt)", "", "```", perm, "```", ""]
    text = "\n".join(md) + "\n"
    with open(os.path.join(out, "summary.md"), "w", encoding="utf-8") as f:
        f.write(text)
    target = os.environ.get("GITHUB_STEP_SUMMARY")
    if target:
        with open(target, "a", encoding="utf-8") as f:
            f.write(text)
    else:
        print(text)
    return 0


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    check, out = sys.argv[1], sys.argv[2]
    if check == "scan":
        return scan(out)
    if check == "skipped":
        skipped(out)
        return 0
    if check == "summary":
        return summary(out)
    print("unknown check " + check)
    return 2


if __name__ == "__main__":
    sys.exit(main())
