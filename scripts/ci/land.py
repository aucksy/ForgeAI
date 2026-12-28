#!/usr/bin/env python3
"""The landing robot (R-929, owner 6 Dec 2026: "Just ensure you fix this for good without compromising on accuracy of
releases").

Main moves only to a commit whose CI (ci.yml) already passed with current main inside it: the "Not Rocket Science
Rule" (Bors, GitHub merge queue, Google TAP). Code goes to a branch land/<short-topic>; ci.yml runs there (it runs on
every branch); .github/workflows/land.yml runs this script after every CI run and on a timer:

  green, main inside the branch       -> main is fast-forwarded to that exact commit (no merge commit, no force),
                                         the workflows a push to main would have started are started, branch deleted
  green, main moved on by paperwork    -> rebase, land at once, then ci.yml is started on main for the landed commit
    only (ci_scope.is_paper: notes,      (the R-887 rule: paperwork is never read by a test). R-1076: a fix-me list
    plans) and main's tip is green       save with no check of its own counts as the commit below it; while main's
                                         check runs the robot waits (land.yml starts again when it passes); once
                                         this run has moved main, a later branch is rebased and tested instead
  green, main moved on by code         -> rebase onto main, push the branch, start ci.yml on it (a GITHUB_TOKEN push
                                         starts no workflow), land on the next green
  red                                  -> main untouched, the branch stays for its owner; the summary says why
  only cancelled runs                  -> ci.yml again, at most MAX_RETRIES times per commit, then red
  no CI run 10 min after the push      -> ci.yml started once (a lost run)
  rebase conflict                      -> stop, say so, branch kept
  docs/LAND-PAUSED.md on main          -> nothing lands but land/release-* (a release between his approval and the
                                         tag: only its version bump lands)
  a fault-log lock owed past 7 days    -> held (R-993) when the branch's own files touch the lock's area (app code
                                         or phone tests; app or server code or JS test files; cards; checks; every
                                         file for other causes; wait-guard); a branch that builds an overdue lock, a
                                         release branch or a "Fixes red:" tip lands (owed_hold, test_faults.lock_area)
  phone tests (R-1067)                 -> a branch whose own diff touches apps/mobile/src, apps/dashboard/src,
                                         apps/mobile/qa or .maestro/ios: flows_to_check.py --json (from main, on the
                                         branch's files) names its Android parts (both phones; a whole run when broad
                                         or over 12 parts), iPhone trials and journeys; a branch that edits the phone-
                                         test tools (PHONE_TOOLS) and gets no Android item has one whole run on the
                                         default profile (F406: changes 10 and 11 landed untested); it starts them on the
                                         branch with the change key in the run name, cancels runs of an older push,
                                         and lands only when every one passed (a red one: PHONES RED, branch kept;
                                         cancelled twice: red). A push that repairs only phone-test flows keeps every
                                         part that passed on the same app with the same flows, and lets its going runs
                                         finish (R-1293, only_red.py). Never for land/release-* (the release round follows);
                                         a tip with "Fixes red:" or "Phones-skip: <reason>" passes, logged.
  the desk's money code (R-1378)       -> a branch that changes it (money_files.py names it) always runs the desk-and-
                                         phone test (J1 to J8) and lands only when it is green, also with
                                         "Phones-skip:" or "Fixes red:" (owner, 28 Dec 2026, question 53)

Every run looks at EVERY land/ branch, so a run that GitHub drops from the one-at-a-time queue loses nothing.

Commands:
  sweep                    land.yml: act on every land/ branch (needs GITHUB_TOKEN, GITHUB_REPOSITORY, a full clone)
  rearm                    land.yml's last step: start land-rearm.yml when a sweep left work the robot can move on by itself
  status [branch]          what the robot would do now; read-only (a plain script for helpers; no model needed)
  direct-check --base B --head H
                           the laptop hook (red_main_guard.py) asks this before a push straight to main: exit 0 = only
                           paperwork (or every code commit says "Direct to main because: <reason>"), exit 2 = refused,
                           with the reason on stdout

Tests: scripts/ci/test_land.py. First fast-forward trial: land/r929-trial2 (R-929 G6).
"""
from __future__ import annotations

import functools
import hashlib
import http.client
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ci_scope  # noqa: E402
import behind_main  # noqa: E402  R-1099: a branch behind main in its tests is rebased first
import qa_shards  # noqa: E402
import money_files  # noqa: E402  R-1378
import only_red  # noqa: E402  R-1293: after a repair of a phone test only the red parts run again

CI_FILE = "ci.yml"
LAND_PREFIX = "land/"
PAUSE_FILE = "docs/LAND-PAUSED.md"
APP_JSON = "apps/mobile/app.json"
MAX_RETRIES = 2
KICK_AFTER_S = 600
STUCK_AFTER_S = 24 * 3600
REARM_STOP_AT = 6  # landing-train D: this many unfinished sweeps in a row stop the re-arming (critic finding 8)
# part 10 review fix 4: a sweep in which only branches whose state could not be read waited counts toward the same
# REARM_STOP_AT stop, so one branch that can never be read stops waking the robot. rearm prints UNREAD_MARK as a
# ::warning:: (a job annotation), and unfinished_before reads it back from earlier runs' annotations.
UNREAD_WAIT = "its state could not be read"
UNREAD_MARK = "Only branches whose state could not be read wait"
REARM_SLEEP_MIN = 28  # landing-train D: a sweep that leaves work waiting arms the next one this much later
RED = ("failure", "timed_out", "startup_failure")
# Inputs land.py gives a push-on-main workflow it starts after a landing ({before}/{after} are filled in).
KNOWN_INPUTS = {"qa-autostart.yml": {"before": "{before}", "after": "{after}", "live": "true"}}
EMERGENCY_RE = re.compile(r"(?im)^\s*Direct to main because:\s*\S.{2,}$")
VERSION_LINE_RE = re.compile(r'^\s*"version"\s*:\s*"[^"]*",?\s*$')


class LandError(Exception):
    pass


# ------------------------------------------------------------------------------------------------- pure rules
def verdict(runs):
    """'pass' | 'fail' | 'wait' | 'none' | 'cancelled' for the CI runs of one commit (pull request runs ignored)."""
    runs = [r for r in runs if r.get("event") != "pull_request"]
    if not runs:
        return "none"
    if any(r.get("status") == "completed" and r.get("conclusion") == "success" for r in runs):
        return "pass"
    if any(r.get("status") != "completed" for r in runs):
        return "wait"
    if any(r.get("conclusion") in RED for r in runs):
        return "fail"
    return "cancelled"


def decide(verdict, main_inside, paper_drift, main_green, paused, retries, head_age_s, stale_checks=False):
    """What the robot does with one land branch. PURE. stale_checks (R-1099, owner 19 Dec 2026: old tests ran on old
    branches): main changed a test or check file after the branch was cut, so its CI verdict and its phone runs would
    use OLD tests: bring main in first, whatever the verdict."""
    if paused:
        return "paused"
    if stale_checks and not main_inside:
        return "rebase"
    if verdict == "wait":
        return "wait"
    if verdict == "none":
        return "kick" if head_age_s >= KICK_AFTER_S else "wait"
    if verdict == "cancelled":
        return "retry" if retries < MAX_RETRIES else "red"
    if verdict != "pass":
        return "red"
    if main_inside:
        return "land"
    if paper_drift and main_green:
        return "rebase_land"
    return "rebase"


def path_matches(path, pattern):
    """GitHub `paths:` glob: ** crosses folders, * and ? stay inside one."""
    rx, i = "", 0
    while i < len(pattern):
        if pattern.startswith("**/", i):
            rx += "(?:.*/)?"
            i += 3
        elif pattern.startswith("**", i):
            rx += ".*"
            i += 2
        elif pattern[i] == "*":
            rx += "[^/]*"
            i += 1
        elif pattern[i] == "?":
            rx += "[^/]"
            i += 1
        else:
            rx += re.escape(pattern[i])
            i += 1
    return re.fullmatch(rx, path) is not None


def _on(doc):
    on = doc.get("on", doc.get(True))  # PyYAML reads a bare `on:` key as True
    if isinstance(on, str):
        return {on: {}}
    if isinstance(on, list):
        return {k: {} for k in on}
    return on or {}


def push_on_main_workflows(folder):
    """Every workflow a push to main starts: [{file, paths (None = any), dispatch, inputs, required_inputs}]."""
    import yaml
    out = []
    for name in sorted(os.listdir(folder)):
        if not name.endswith((".yml", ".yaml")):
            continue
        with open(os.path.join(folder, name), encoding="utf-8") as f:
            doc = yaml.safe_load(f) or {}
        on = _on(doc)
        if "push" not in on:
            continue
        push = on.get("push") or {}
        branches, ignore = push.get("branches"), push.get("branches-ignore")
        if branches is None and ignore is None and push.get("tags") is not None:
            continue  # tags only (release-apk.yml)
        if branches is not None and not any(path_matches("main", str(b)) for b in branches):
            continue
        if ignore and any(path_matches("main", str(b)) for b in ignore):
            continue
        wd = on.get("workflow_dispatch")
        inputs = (wd.get("inputs") or {}) if isinstance(wd, dict) else {}
        out.append({"file": name, "paths": push.get("paths"), "paths_ignore": push.get("paths-ignore"),
                    "dispatch": "workflow_dispatch" in on, "inputs": inputs,
                    "required_inputs": [k for k, v in inputs.items() if isinstance(v, dict) and v.get("required")
                                        and "default" not in v]})
    return out


def followups(changed, before, after, folder):
    """[(workflow file, inputs)] to start on main after main moved before..after by the robot (its push started
    nothing). ci.yml is left out: it ran on this very commit on the land branch."""
    todo = []
    for w in push_on_main_workflows(folder):
        if w["file"] == CI_FILE:
            continue
        hit = list(changed)
        if w["paths_ignore"]:
            hit = [p for p in hit if not any(path_matches(p, g) for g in w["paths_ignore"])]
        if w["paths"] is not None:
            hit = [p for p in hit if any(path_matches(p, g) for g in w["paths"])]
        if not hit:
            continue
        if not w["dispatch"]:
            raise LandError(f"{w['file']} reacts to a push on main but cannot be started by hand (no "
                            "workflow_dispatch); add one so landed commits still start it")
        given = KNOWN_INPUTS.get(w["file"], {})
        missing = set(w["required_inputs"]) - set(given)
        if missing:
            raise LandError(f"{w['file']} needs inputs land.py does not know: {sorted(missing)}")
        todo.append((w["file"], {k: v.format(before=before, after=after) for k, v in given.items()}))
    return todo


def is_direct_paper(path):
    """Paperwork that may still go straight to main."""
    if ci_scope.covered(path, ci_scope.READ_BY_CODE):
        return False
    return ci_scope.is_paper(path) or path.endswith(".md")


def app_json_version_only(diff):
    lines = [ln for ln in diff.splitlines() if ln[:1] in "+-" and not ln.startswith(("+++", "---"))]
    return bool(lines) and all(VERSION_LINE_RE.match(ln[1:]) for ln in lines)


def direct_blockers(paths, app_json_diff):
    """Files in a direct push to main that are not paperwork. PURE."""
    bad = []
    for p in paths:
        if p == APP_JSON and app_json_version_only(app_json_diff):
            continue
        if not is_direct_paper(p):
            bad.append(p)
    return bad


def is_release_branch(branch):
    """land/release-<version>: the version bump itself still lands while landing is paused for that release."""
    return branch.startswith(LAND_PREFIX + "release")


def emergency_reason(message):
    return bool(EMERGENCY_RE.search(message or ""))


# R-993 (owner, 11 Dec 2026, "go with all 5 of your picks"): a fault-log lock may stay owed 7 days at most; after that
# the robot holds the branches it touches until it is built. wait-guard (R-1073, F406 decision 39, 17 Dec 2026): an
# overdue lock holds only a branch whose own files touch its area (test_faults.lock_area: app code or phone tests;
# app or server code or JS test files; cards; checks; every file for other causes), so the work that builds locks
# keeps landing.
# A branch that builds one of the overdue locks (its log gives that row a lock commit) still lands, and so do release
# branches and red-main fixes ("Fixes red: <run>" on the tip).
# Owner order (20 Dec 2026, "Anything that's blocking it, please fix it ... don't stop ... just holding the work"),
# applied 21 Dec after TF-088/TF-097 held 9 app branches (the journeys among them) for a day: an overdue lock holds
# only a branch whose own commits name the card that owes it ("owed:R-1043" holds a branch with "R-1043" in its
# messages). Every other branch lands; the owing chat builds its lock.
FAULT_LOG = "docs/qa/test-faults.jsonl"
FIXES_RED_RE = re.compile(r"(?i)Fixes red:\s*#?\d+")


# Owner order 20 Dec 2026 ("please get my onboarding journey along with the new workout experience out as soon as
# possible. Anything that's blocking it, please fix it"): an overdue lock never holds a journey branch: 1a (R-1081),
# 1b (R-1082), the combined test app (R-1088, R-1103) and F438. The robot prints a loud WARNING instead. Remove a card
# here once its journey has shipped.
JOURNEY_CARDS = re.compile(r"\b(?:R-1081|R-1082|R-1088|R-1103|F438)\b")
JOURNEY_BRANCH = re.compile(r"(?i)(?:f438|r1081|r1082|r1088|r1103|onboarding)")


def journey_branch(branch, messages):
    """PURE. True for a branch of the onboarding or workout journeys (by its name or the cards its own commits name)."""
    return bool(JOURNEY_BRANCH.search(branch or "")) or bool(messages and JOURNEY_CARDS.search(messages))


def owed_hold(main_rows, branch_rows, branch, tip_message, today, paths=None, messages=None):
    """None, or why this branch is held. PURE. paths: the branch's own changed files (merge-base..head); None (not
    known) holds for every overdue lock, as before wait-guard. messages: the branch's own commit messages
    (merge-base..head); given, an overdue lock holds only a branch that names the card owing it (owner order,
    20 Dec 2026: nothing holds the journeys); None (not known) holds as before."""
    import test_faults as tf
    late = tf.overdue(main_rows, today)
    if not late or is_release_branch(branch) or FIXES_RED_RE.search(tip_message or ""):
        return None
    built = {r.get("id") for r in branch_rows if tf.SHA_RE.match(str(r.get("lock", "")))}
    if any(r["id"] in built for r in late):
        return None
    if messages is not None:
        late = [r for r in late if re.search(r"\b%s\b" % re.escape(str(r["lock"])[5:]), messages)]
        if not late:
            return None
    if paths is not None:
        late = [r for r in late if tf.holds(r, paths)]
        if not late:
            return None
    names = "; ".join(f"{r['id']} ({r['cause']}, owed by {r['lock'][5:]}, due {tf.owed_due(r)}, holds branches that "
                      f"change {tf.AREA_NAMES[tf.lock_area(r)]})" for r in late[:6])
    if journey_branch(branch, messages):
        return (f"WARNING, not held (owner order 20 Dec 2026: nothing holds the onboarding and workout journeys): "
                f"{len(late)} fault-log lock(s) owed past 7 days touch this branch: {names}"
                f"{' ...' if len(late) > 6 else ''}. Build them now (testing chat).")
    return (f"held: {len(late)} fault-log lock(s) owed past 7 days touch this branch: {names}"
            f"{' ...' if len(late) > 6 else ''}. Build one (the check, then its commit as the row's lock in "
            "docs/qa/test-faults.jsonl) on this branch or on its own land branch; this branch lands once none that "
            "touches it is overdue.")


def remap_locks(text, mapping):
    """PURE. The fault log's text with every lock (and fix) commit that a rebase replaced written as its new commit.
    mapping: old full sha -> new full sha. A row names a commit by a prefix of 7+ characters; the new one keeps that
    length. Lines are rewritten only where a field changes, so the rest of the file stays byte for byte."""
    import test_faults as tf
    out, changed = [], False
    for line in (text or "").splitlines():
        if not line.strip():
            out.append(line)
            continue
        r = json.loads(line)
        hit = False
        for key in ("lock", "fix"):
            v = str(r.get(key, ""))
            if tf.SHA_RE.match(v):
                new = next((n for o, n in mapping.items() if o.startswith(v)), None)
                if new:
                    r[key] = new[:len(v)]
                    hit = True
        out.append(json.dumps(r, ensure_ascii=False) if hit else line)
        changed = changed or hit
    return ("\n".join(out) + "\n") if changed else text


def follow_rebase(old_base, old_head, new_head, onto):
    """After a rebase onto `onto`: when the branch's fault log names a commit the rebase replaced (a lock built on this
    branch), commit the log with the new commit ids, so main never holds a lock id no branch has (R-993 review).
    Returns the new head (unchanged when nothing named a replaced commit, or the rebase dropped a commit)."""
    old = git("rev-list", "--reverse", f"{old_base}..{old_head}").split()
    new = git("rev-list", "--reverse", f"{onto}..{new_head}").split()
    if not old or len(old) != len(new):
        return new_head
    p = subprocess.run(["git", "show", f"{new_head}:{FAULT_LOG}"], capture_output=True, text=True, encoding="utf-8",
                       errors="replace")
    if p.returncode != 0:
        return new_head
    text = remap_locks(p.stdout, dict(zip(old, new)))
    if text == p.stdout:
        return new_head
    with open(FAULT_LOG, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    git("add", FAULT_LOG)
    # The robot reads "Phones-skip:" and "Fixes red:" from the newest commit, so its own commit repeats that message
    # (22 Dec 2026: without it a panel-only branch lost its skip line and 6 phone runs started).
    git("commit", "--quiet", "-m", "Land robot: the fault log's lock ids follow the rebase (R-993)",
        "-m", git("log", "-1", "--format=%B", new_head))
    return git("rev-parse", "HEAD")


def log_at(rev):
    """The fault log at a commit ([] when it has none)."""
    import test_faults as tf
    p = subprocess.run(["git", "show", f"{rev}:{FAULT_LOG}"], capture_output=True, text=True, encoding="utf-8",
                       errors="replace")
    return tf.load(p.stdout) if p.returncode == 0 else []


# ------------------------------------------------------------------------------------------------- phone tests (R-1067)
# The phone tests a land branch touches run on the branch before it lands (owner, 16 Dec 2026: "I just do not want to
# say that a cloud test run failed because of a faulty test ever again"). openspec/changes/phones-before-landing.
PHONE_DIRS = ("apps/mobile/src/", "apps/dashboard/src/", "apps/mobile/qa/", ".maestro/ios/")
WHOLE_OVER = 12  # more parts than this = a whole run on each phone (the pre-flight's limit in qa-autostart.yml)
QA_WF, IOS_WF, JOURNEYS_WF = "qa-device.yml", "ios.yml", "qa-journeys.yml"
IOS_ALONE = ("ios-r950", "ios-r1014", "ios-r1132", "ios-r1131-gym", "ios-boardkg", "ios-r1131c", "ios-r1208-near", "ios-f444")  # ios.yml refuses them with other names: their test build differs
IOS_SKIP = ("ios-store-shots", "ios-uload")  # App Store pictures; R-1287 films of pages that load: they test nothing
LAND_KEY_RE = re.compile(r" \[land ([0-9a-f]{12})\]$")
PHONES_SKIP_RE = re.compile(r"(?im)^\s*Phones-skip:\s*(\S.{2,})$")
PLAN_BUDGET_S = 12 * 60  # a robot run works out new plans for 12 minutes at most; the rest wait for the next run
# F406 (18 Dec 2026): the tools that run the phone tests. flows_to_check.py maps flows to parts, not the runner, so
# changes 10 and 11 (run-device-qa.sh, qa_report.py, qa_label.py) landed with "phones: none needed". An edit to one
# of these with no Android item in its plan gets ONE whole Android run on the default profile.
PHONE_TOOLS = (".github/workflows/qa-device.yml", "scripts/ci/qa_label.py", "scripts/ci/qa_shards.py",
               "scripts/ci/qa_dispatch.py", "scripts/ci/run_end.py", "scripts/ci/phone_gate.py")
WHOLE_DEFAULT = ("default", "Device QA (Android emulator)")


def is_phone_tool(path):
    """PURE. A file that runs the phone tests (not a flow): PHONE_TOOLS, or a non-flow file under apps/mobile/qa/
    (run-device-qa.sh, qa_report.py, the xj/xc servers...); flows (.yaml), notes (.md) and fixtures/ are not tools."""
    if path in PHONE_TOOLS:
        return True
    return (path.startswith("apps/mobile/qa/") and not path.startswith("apps/mobile/qa/fixtures/")
            and not path.endswith((".yaml", ".yml", ".md")))


def needs_phones(branch, paths):
    """PURE. A land branch needs phone tests when its own diff touches app or phone-test files, or the phone-test
    tools. Never a release branch: the release round on both phones starts after its version bump lands
    (qa-autostart.yml, R-885)."""
    return not is_release_branch(branch) and any(p.startswith(PHONE_DIRS) or is_phone_tool(p) for p in paths)


def _whole(prof, title, key):
    return {"id": f"android-{prof}", "workflow": QA_WF, "inputs": {"api": "34", "profile": prof, "key": key},
            "title": f"{title} [land {key}]"}


def phone_items(plan, key, paths=()):
    """PURE. The runs a branch needs, from flows_to_check.py --json: each with its workflow, inputs and exact title.
    paths = the branch's own files: a phone-tool edit with no Android item adds one whole default run (F406)."""
    items = []
    parts, broad = plan.get("parts") or [], plan.get("broad") or []
    if broad or len(parts) > WHOLE_OVER:
        for prof, title in (WHOLE_DEFAULT, ("owner", "Device QA (owner phone, api 34)")):
            items.append(_whole(prof, title, key))
    elif parts:
        only = ",".join(parts)
        for prof in ("default", "owner"):
            items.append({"id": f"android-{prof}", "workflow": QA_WF,
                          "inputs": {"only": only, "api": "34", "profile": prof, "key": key},
                          "title": f"Device QA (partial {only}, api 34, profile {prof}) [land {key}]"})
    elif any(is_phone_tool(p) for p in paths):
        items.append(_whole(*WHOLE_DEFAULT, key))
    names = [n for n in plan.get("ios") or [] if n not in IOS_SKIP]
    rest = [n for n in names if n not in IOS_ALONE]
    for item_id, ns in ([("ios", rest)] if rest else []) + [(n, [n]) for n in IOS_ALONE if n in names]:
        only = ",".join(ns)
        items.append({"id": item_id, "workflow": IOS_WF, "inputs": {"only": only, "key": key},
                      "title": f"iPhone trial only={only} [land {key}]"})
    if plan.get("journeys"):
        items.append({"id": "journeys", "workflow": JOURNEYS_WF, "inputs": {"key": key},
                      "title": f"Cross-role journeys (owner phone, api 34) [land {key}]"})
    return items


# part 10 review fix 3: only these logins may name a cancel (cancel_run.py runs as github-actions[bot] in a workflow
# and as aucksy on his laptop); a record from anyone else is ignored and the cancel counts as unnamed.
RECORD_LOGINS = ("github-actions[bot]", "aucksy")


def record_in(comments, run_id, attempt):
    """PURE. landing-train E: (who, why) from the first commit comment by RECORD_LOGINS whose first line is exactly
    "Robot record: cancelled run <run_id> attempt <attempt>" (written by scripts/ci/cancel_run.py before it cancels),
    else None."""
    head = f"Robot record: cancelled run {run_id} attempt {attempt}"
    for c in comments or []:
        if ((c.get("user") or {}).get("login") or "") not in RECORD_LOGINS:
            continue
        lines = (c.get("body") or "").splitlines()
        if lines and lines[0] == head:
            who = next((l[len("Who: "):] for l in lines[1:] if l.startswith("Who: ")), "")
            why = next((l[len("Why: "):] for l in lines[1:] if l.startswith("Why: ")), "")
            return who, why
    return None


def item_result(item, runs, red_ids=(), named=None):
    """PURE. (result, run) of one phone item: pass | wait | fail | retry | missing | cancelled. Only runs whose title is
    exactly the item's title count; the newest first. red_ids: cancelled runs with a failed job (a red canary) count as
    red. named (landing-train E): {run id: (who, why)} of runs cancelled with scripts/ci/cancel_run.py; the newest run
    named -> "cancelled" (the robot waits for a new push or a re-run); named runs never count toward "cancelled twice"."""
    return runs_result([r for r in runs if r.get("display_title") == item["title"]], red_ids, named)


def runs_result(mine, red_ids=(), named=None):
    """PURE. item_result for runs that are already known to be the item's own (R-1293: or one part's own)."""
    mine = sorted(mine, key=lambda r: r.get("created_at") or "", reverse=True)
    ok = next((r for r in mine if r.get("status") == "completed" and r.get("conclusion") == "success"), None)
    if ok:
        return "pass", ok
    going = next((r for r in mine if r.get("status") != "completed"), None)
    if going:
        return "wait", going
    red = next((r for r in mine if r.get("conclusion") in RED or r.get("id") in red_ids), None)
    if red:
        return "fail", red
    if mine:  # only cancelled or skipped runs
        named = named or {}
        if mine[0].get("id") in named:
            return "cancelled", mine[0]
        unnamed = [r for r in mine if r.get("id") not in named]
        return ("retry", mine[0]) if len(unnamed) < 2 else ("fail", mine[0])
    return "missing", None


def phones_verdict(results):
    """PURE. pass | wait | fail for all items (no items = pass); a named cancel ("cancelled") is a wait."""
    rs = [r for r, _ in results.values()]
    if "fail" in rs:
        return "fail"
    if all(r == "pass" for r in rs):
        return "pass"
    return "wait"


def gate_phones(action, phones):
    """PURE. The robot's action once the phone verdict is known ("none" = not worked out: the action stays)."""
    if phones == "fail" and action in ("land", "rebase", "rebase_land"):
        return "phones_red"
    if phones == "wait" and action in ("land", "rebase_land"):
        return "phones_wait"
    return action


def hold_for_main(action, main_state):
    """PURE. R-1076: main moved only by paperwork and main's build check is still going ('wait'): wait for it (land.yml
    starts again when it passes) instead of testing the branch again. Runs after gate_phones, so red phones still
    show as phones_red."""
    return "wait" if action == "rebase" and main_state == "wait" else action


def after_move(action, start_main, main_now):
    """PURE. R-1076 (critic A1): every action was worked out against main as it was when this robot run started.
    Once this run has moved main (it landed a branch), a later "rebase and land at once" would put two changes on
    main that were never tested together: it becomes a plain rebase, so the branch is tested with the new main."""
    return "rebase" if action == "rebase_land" and main_now != start_main else action


def wait_reason(a, st):
    """PURE. landing-train D (design.md D): why a branch whose final action is `a` waits on something the robot can
    move on by itself (so the sweep arms its next run), or None (red, phones_red, held, paused: a person moves them)."""
    if a == "wait":
        return "CI or main's check is going"
    if a in ("kick", "retry"):
        return "ci.yml started"
    if a in ("rebase", "rebase_land"):
        return None if (st.get("conflict") or st.get("deleted") or st.get("landed")) else "rebased, CI started"
    if a == "phones_wait":
        ph = st.get("phones") or {}
        if ph.get("later") or any(r in ("wait", "missing", "retry") for r, _ in (ph.get("results") or {}).values()):
            return "phone tests going or due"
        return None  # only items cancelled with a name: a person moves them
    if a == "land":
        return "main moved while landing" if st.get("land_failed") else None
    return None


def note_wait(waits, b, a, st):
    """PURE apart from appending: records branch b's wait (design.md D), when it has one."""
    w = wait_reason(a, st)
    if w is not None:
        waits.append((b, w))


def rearm_plan(waits):
    """PURE. The plan land.py rearm reads after the sweep; "unread_only" (only when true) = every wait is a branch whose
    state could not be read (review fix 4)."""
    plan = {"wanted": bool(waits), "why": "; ".join(f"{b}: {w}" for b, w in waits), "sleep_minutes": REARM_SLEEP_MIN}
    if waits and all(w == UNREAD_WAIT for _, w in waits):
        plan["unread_only"] = True
    return plan


def sweep_event(env):
    """PURE. A re-arm run (REARM_RUN set) reads like a timer run, so parked() lets it read the parked branches."""
    return "schedule" if env.get("REARM_RUN") else env.get("GITHUB_EVENT_NAME", "")


def stale_runs(runs, key, same=lambda r: False):
    """PURE. Runs of another change key still queued or running on the branch: they test an older push. R-1293: a run
    of a push with the same app (same) goes on; its parts count."""
    out = []
    for r in runs:
        m = LAND_KEY_RE.search(r.get("display_title") or "")
        if m and m.group(1) != key and r.get("status") != "completed" and not same(r):
            out.append(r)
    return out


def phone_line(ph):
    """PURE. One line for the robot log: each item's result and run."""
    bits = []
    for it in ph["items"]:
        res, run = ph["results"][it["id"]]
        flaky = res == "pass" and run and (run.get("run_attempt") or 1) > 1
        if res == "wait" and run and (run.get("run_attempt") or 1) > 1:
            # landing-train G5: a going re-run says who started it
            n = run["run_attempt"]
            login = (run.get("triggering_actor") or {}).get("login") or "unknown"
            bits.append(f"{it['id']}: re-running its red jobs by itself (attempt {n}) (run {run['id']})"
                        if login == "github-actions[bot]" else
                        f"{it['id']}: re-running its red jobs (attempt {n}, started by {login}) (run {run['id']})")
            continue
        if res == "cancelled" and run:
            # landing-train E: cancelled with cancel_run.py; the robot waits for a new push or a re-run
            who, why = ph.get("named", {}).get(run["id"], ("", ""))
            bits.append(f"{it['id']}: cancelled by {who}: {why}. It starts again after a new push, or re-run it: "
                        f"gh run rerun {run['id']}")
            continue
        bits.append(f"{it['id']} {res}" + (f" (run {run['id']})" if run else "")
                    + (f" FLAKY: passed on re-run attempt {run['run_attempt']}" if flaky else "")
                    + (" stopped by its red canary" if res == "fail" and run
                       and run.get("id") in ph.get("canary", ()) else
                       " cancelled with no name given" if res in ("retry", "fail") and run
                       and run.get("conclusion") == "cancelled" else ""))
    if ph.get("skip"):
        return f"phones skipped: {ph['skip']}"
    if ph.get("later"):
        return "phones: plan at the next robot run (time budget)"
    return f"phones [{ph['key']}]: " + ", ".join(bits) if bits else "phones: none needed"


def change_key(base, head, cwd=None):
    """The first 12 characters of the stable patch-id of the branch's own code diff with no context lines (git diff
    -U0; paperwork, *.md, docs/ and openspec/ left out). A clean rebase, an edit on main next to the branch's lines and
    a card or notes push keep it; a new code push changes it. None when there is no code diff."""
    names = subprocess.run(["git", "diff", "--name-only", base, head], capture_output=True, text=True,
                           cwd=cwd).stdout.splitlines()
    code = [p for p in names if p and not ci_scope.is_paper(p) and not p.endswith(".md")
            and not p.startswith(("docs/", "openspec/"))]
    if not code:
        return None
    d = subprocess.run(["git", "diff", "-U0", base, head, "--", *code], capture_output=True, cwd=cwd).stdout
    if not d.strip():
        return None
    p = subprocess.run(["git", "patch-id", "--stable"], input=d, capture_output=True, cwd=cwd).stdout.decode().split()
    return p[0][:12] if p else None


@functools.lru_cache(maxsize=None)
def files_naming(sha, word):
    """The files of the phone runs that have this word anywhere, and the CI scripts that import or start that script (a
    remark that only names it does not count), at that commit."""
    n = "[^[:alnum:]_]"
    uses = f"^[[:space:]]*(import|from)[[:space:]]([^#]*{n})?{word}({n}|$)|[\"'/]{word}[.]py|import(_module|__)[(][\"']{word}[\"']"
    out = []
    for how in (["-lwF", "-e", word, sha, "--", *only_red.PHONE_FILES, only_red.SCRIPTS + "*.sh"],
                ["-lE", "-e", uses, sha, "--", only_red.SCRIPTS + "*.py"]):
        r = subprocess.run(["git", "grep", *how], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode not in (0, 1):  # 1 = no file has it
            raise LandError(f"git grep failed on {sha[:12]}: {r.stderr.strip()[-200:]}")
        out += [x.split(":", 1)[1] for x in r.stdout.splitlines()]
    return tuple(out)


def app_key(base, head):
    """R-1293: what the branch changes in the app and the test tools: change_key's files without the phone-test flows,
    the code tests and the scripts that only ci.yml's checks use (only_red.check_only).
    Two pushes of a branch with one app key test the same app. Stricter than a patch id, which does not see a changed
    space or a changed picture: every changed line as it is (no line numbers), and the content of each binary file.
    "flows only" = the branch changes no app and no tool; None = the commit changes nothing at all."""
    if base == head:
        return None
    names = git("diff", "--no-renames", "--name-only", "-z", base, head).split("\0")
    code = [p for p in names if p and not ci_scope.is_paper(p) and not p.endswith(".md")
            and not p.startswith(("docs/", "openspec/")) and not only_red.is_flow(p)
            and not only_red.check_only(p, lambda word: files_naming(head, word))]
    if not code:
        return "flows only" if any(names) else None
    d = subprocess.run(["git", "diff", "--no-renames", "--no-ext-diff", "-U0", base, head, "--", *code],
                       capture_output=True, check=True).stdout
    h = hashlib.sha256(b"\n".join(x for x in d.split(b"\n") if not x.startswith((b"@@ ", b"index "))))
    binary = [x.split("\t", 2)[2] for x in git("diff", "--no-renames", "--numstat", "-z", base, head, "--",
                                               *code).split("\0") if x.startswith("-\t-\t")]
    if binary:
        h.update(git("ls-tree", "-r", "-z", head, "--", *binary).encode())
    return h.hexdigest()[:12]


def phone_plan(mb, head):
    """flows_to_check.py --json from main's own scripts, run on the branch's files (a temporary worktree of head)."""
    return ask_flows(head, "--json", "--base", mb, "--head", head)


def ask_flows(head, *args):
    wt = os.path.join(os.environ.get("RUNNER_TEMP") or "/tmp", "land-plan-" + head[:12])
    git("worktree", "add", "--quiet", "--detach", wt, head)
    try:
        r = subprocess.run([sys.executable, os.path.join(HERE, "flows_to_check.py"), *args], cwd=wt,
                           env={**os.environ, "FLOWS_ROOT": wt}, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)
        if r.returncode != 0 or not r.stdout.strip():
            raise RuntimeError(f"flows_to_check.py {args[0]} failed on {head[:12]}: {(r.stderr or '').strip()[-300:]}")
        return json.loads(r.stdout.strip().splitlines()[-1])
    finally:
        git("worktree", "remove", "--force", wt, check=False)


def workflow_runs(workflow):
    """The 100 newest runs of one workflow: one API call per robot run, shared by every branch (the GET memo)."""
    return api(f"/repos/{REPO}/actions/workflows/{workflow}/runs?per_page=100").get("workflow_runs", [])


def branch_runs(branch, workflow, alone=False):
    """This branch's runs of one workflow, from the 100 newest runs of that workflow. A branch with none there, or
    alone=True, is asked for on its own (its runs are older than the newest 100, or it has none yet)."""
    mine = [] if alone else [r for r in workflow_runs(workflow) if r.get("head_branch") == branch]
    if mine:
        return mine
    q = urllib.parse.quote(branch, safe="")
    return api(f"/repos/{REPO}/actions/workflows/{workflow}/runs?branch={q}&per_page=100").get("workflow_runs", [])


NET_FAULT = re.compile(r"(?i)unable to access|could not resolve|timed out|early EOF|RPC failed|hung up|returned error: "
                       r"(?:5|429|403)|connection (?:reset|refused|closed)|GnuTLS|SSL")


class OldRuns:
    """R-1293: what the runs of this branch's earlier pushes still prove for the new head (only_red.judge)."""

    def __init__(self, mb, head, main_sha, key, runs):
        self.mb, self.head, self.main, self.key, self.runs = mb, head, main_sha, key, runs
        self.apps, self.files, self.rounds, self.app, self.reach, self.alive = {}, {}, {}, None, None, set()

    def names(self, a, b):
        out = git("diff", "--no-renames", "--name-only", "-z", a, b, "--", *only_red.FLOW_DIRS)
        return [p for p in out.split("\0") if only_red.is_flow(p)]

    def round_of(self, sha):
        """The parts of a whole round at that commit; None = not readable."""
        if sha not in self.rounds:
            self.rounds[sha] = only_red.round_parts(git("show", f"{sha}:scripts/ci/qa_shards.py", check=False))
        return self.rounds[sha]

    def have(self, sha):
        """The commit is here, or GitHub gave it. False = it is gone; a network fault is raised, so the branch waits
        for the next robot run: "gone" would start every part again and cancel a good run that still goes."""
        if git_ok("cat-file", "-e", sha + "^{commit}"):
            return True
        r = subprocess.run(["git", "fetch", "--quiet", "origin", sha], capture_output=True, text=True,
                           encoding="utf-8", errors="replace")
        if r.returncode and NET_FAULT.search(r.stderr or ""):
            raise LandError(f"commit {sha[:12]} could not be fetched now: {r.stderr.strip()[-200:]}")
        return r.returncode == 0

    def same(self, run):
        """The run's commit has the same app and tools as the new head. A commit that cannot be read: no."""
        sha = run.get("head_sha") or ""
        if sha not in self.apps:
            self.app = self.app or app_key(self.mb, self.head)
            base = git("merge-base", self.main, sha, check=False) if sha and self.app and self.have(sha) else None
            self.apps[sha] = base if base and app_key(base, sha) == self.app else None
        return self.apps[sha] is not None

    def changed(self, run, lane, parts):
        sha = run["head_sha"]
        if sha not in self.files:
            self.files[sha] = (self.names(sha, self.head),
                               self.names(self.mb, self.head) + self.names(self.apps[sha], sha))
        diff, own = self.files[sha]
        if not diff:
            return set(), ""
        if self.reach is None:
            try:
                self.reach = ask_flows(self.head, "--part-flows")
                self.alive = set(git("ls-tree", "-r", "--name-only", self.head, "--", *only_red.FLOW_DIRS).splitlines())
            except Exception as e:  # noqa: BLE001 no map of the flows = nothing can be kept
                print(f"::warning::The flows of each part could not be read: {e}", flush=True)
                self.reach = {}
        if not self.reach:
            return None, "the flows of each part could not be read"
        return only_red.touched(diff, own, self.alive, self.reach, lane, parts)

    def settled(self, run, lane, parts):
        """A run of THIS push on the same phone that began after `run` ended is still going or red: the reds of `run`
        were read when it was started, and the item waits (or is red) anyway. Saves about 15 API calls."""
        return any(only_red.key_of(r) == self.key and only_red.covers(r, lane, parts) and (r.get("created_at") or "") > (run.get("updated_at") or "9")
                   and (r.get("status") != "completed" or r.get("conclusion") in RED)
                   for rs in self.runs.values() for r in rs)

    def read(self, run, lane, parts):
        """{part: state}; None = not readable now (network, limit), so the robot waits and starts nothing twice."""
        pg = only_red.pg
        if run.get("conclusion") in RED and lane != "journeys":
            if self.settled(run, lane, parts):
                return None
            if API["left"] is not None and API["left"] < PARK_BELOW_LEFT:
                print(f"::warning::Run {run['id']} is read later: {API['left']} GitHub calls left this hour", flush=True)
                return None
        saved = pg.api, pg.api_bytes, pg.REPO, pg.TOKEN

        def log_bytes(path):  # a log costs a call too, and its answer does not say how many are left
            API["calls"] += 1
            if API["left"] is not None:
                API["left"] -= 1
            return saved[1](path)

        pg.api, pg.api_bytes, pg.REPO = api, log_bytes, REPO  # count and share the calls of this robot run
        pg.TOKEN = pg.TOKEN or os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
        try:
            got = only_red.states_of(run, lane, parts)
            if lane in ("default", "owner") and pg.run_kind(run.get("display_title")) == lane:
                ran = self.round_of(run["head_sha"]) or ()  # a whole round proves only the parts it had then
                got = {p: s for p, s in got.items() if p in ran}
            return got
        except (OSError, http.client.HTTPException) as e:
            print(f"::warning::Run {run['id']} could not be read now: {e}", flush=True)
            return None
        except Exception as e:  # noqa: BLE001 a log this reader does not understand proves nothing
            print(f"::warning::Run {run['id']} was not understood ({type(e).__name__}: {e}); its parts run again",
                  flush=True)
            return {}
        finally:
            pg.api, pg.api_bytes, pg.REPO, pg.TOKEN = saved


def phones_state(branch, head, main_sha, deadline=None):
    """The phone tests of one branch: key, items, each item's result, the verdict and the old-key runs to cancel."""
    none = {"key": None, "items": [], "results": {}, "verdict": "pass", "stale": []}
    try:
        mb = git("merge-base", main_sha, head)
        # machine-wait (change 8 verify): --no-renames, so a renamed file counts under its old and its new path
        paths = git("diff", "--no-renames", "--name-only", mb, head).splitlines()
    except LandError:  # R-1378: "I cannot see what changed" never reads as "nothing changed"; the next look tries again
        return {**none, "verdict": "wait", "later": True}
    # only a real release (land/release-0.88.0) goes without: its own round runs the journeys
    money = [] if re.match(re.escape(LAND_PREFIX) + r"release-\d", branch) else money_files.between(mb, head, paths)
    phones = needs_phones(branch, paths)
    if not (money or phones):
        return none
    tip = git("log", "-1", "--format=%B", head, check=False)
    skip = PHONES_SKIP_RE.search(tip)
    skipped = bool(FIXES_RED_RE.search(tip) or skip)
    if skipped and not money:
        return {**none, "skip": skip.group(1).strip() if skip else "the tip says Fixes red:"}
    key = change_key(mb, head)
    if not key:
        return none
    if deadline and time.time() > deadline:
        return {**none, "key": key, "verdict": "wait", "later": True}
    if skipped or not phones:
        items = phone_items({"journeys": True}, key)
    else:
        plan = phone_plan(mb, head)
        items = phone_items({**plan, "journeys": plan.get("journeys") or bool(money)}, key, paths)
    used = {i["workflow"] for i in items}
    runs = {wf: branch_runs(branch, wf) if wf in used else [r for r in workflow_runs(wf) if r.get("head_branch") == branch]
            for wf in (QA_WF, IOS_WF, JOURNEYS_WF)}

    def read(runs):
        mine = [r for rs in runs.values() for r in rs if r.get("conclusion") == "cancelled"
                and (r.get("display_title") or "").endswith(f"[land {key}]")]
        fails = {r["id"]: failed_jobs(r["id"]) for r in mine}
        red_ids = {rid for rid, js in fails.items() if js}
        # decided fix (18 Dec 2026): a run whose failed jobs include its canary was cancelled by that red canary
        # (qa-device.yml "A red canary stops the round"); it is red and its line says so, never "no name given"
        canary = {rid for rid, js in fails.items() if any("canary" in j for j in js)}
        # landing-train E: who cancelled (cancel_run.py's record on the run's commit); a red canary is red, not named
        named = {}
        for r in mine:
            if r["id"] not in red_ids:
                rec = cancel_record(r)
                if rec is not None:
                    named[r["id"]] = rec
        def one(i):
            lane, parts = only_red.lane_of(i), only_red.item_parts(i, whole)
            return only_red.judge(i, runs[i["workflow"]], key, whole, same,
                                  lambda r: old.changed(r, lane, parts), lambda r: old.read(r, lane, parts),
                                  lambda mine: runs_result(mine, red_ids, named))
        return {i["id"]: one(i) for i in items}, named, canary

    def results_of(judged):
        return {iid: (j["result"], j["run"]) for iid, j in judged.items()}

    old = OldRuns(mb, head, main_sha, key, runs)
    # the round's parts as the BRANCH has them; not readable = nothing is kept
    known = old.round_of(head) if any(i["id"].startswith("android-") and "only" not in i["inputs"] for i in items) else ()
    whole, same = known or qa_shards.whole_round_parts(), old.same if known is not None else lambda r: False
    judged, named, canary = read(runs)
    results = results_of(judged)
    # R-1068 (plan review C3): an item read as missing or cancelled once is about to be started, and the shared list
    # holds only the 100 newest runs of a workflow; so first ask GitHub for this branch's own runs of that workflow.
    again = {i["workflow"] for i in items if results[i["id"]][0] in ("missing", "retry")}
    if again:
        runs.update({wf: branch_runs(branch, wf, alone=True) for wf in again})
        judged, named, canary = read(runs)
        results = results_of(judged)
    stale = [r for rs in runs.values() for r in stale_runs(rs, key, same)]
    items = [judged[i["id"]]["item"] for i in items]
    return {"key": key, "items": items, "results": results, "verdict": phones_verdict(results), "stale": stale,
            "named": named, "canary": canary, "kept": only_red.kept_line(judged),
            **({"money": ", ".join(p.rsplit("/", 1)[-1] for p in money)} if money else {})}


def journeys_busy():
    # R-1068 (plan review C4): read fresh; another robot run may have started a journeys run a moment ago
    rs = api(f"/repos/{REPO}/actions/workflows/{JOURNEYS_WF}/runs?per_page=30", fresh=True).get("workflow_runs", [])
    return any(r.get("status") != "completed" for r in rs)


def start_phones(st, lines, budget, start=True):
    """Cancel old-key runs, then (start=True) start every missing or cancelled-once item; one journeys start per robot
    run. start=False (the API budget is low, R-1068): cancel only."""
    ph, b = st["phones"], st["branch"]
    for r in ph["stale"]:
        api(f"/repos/{REPO}/actions/runs/{r['id']}/cancel", {})
        say(lines, f"  {b}: cancelled run {r['id']} ({r.get('display_title')}): it tests an older push")
    if not start:
        return
    for it in ph["items"]:
        if ph["results"][it["id"]][0] not in ("missing", "retry"):
            continue
        if it["id"] == "journeys":
            if budget["journeys"] or journeys_busy():
                say(lines, f"  {b}: journeys wait: a journeys run is already queued or running")
                continue
            budget["journeys"] = True
        dispatch(it["workflow"], b, it["inputs"])
        say(lines, f"  {b}: started {it['workflow']} \"{it['title']}\"")


def start_phones_safely(st, lines, budget, start=True):
    """R-1067 task 6.2: start one branch's phone runs. An error is that branch's alone: said, never raised, so one
    branch whose phone start fails never stops the robot for every other land/ branch."""
    try:
        start_phones(st, lines, budget, start=start)
        return True
    except Exception as e:  # noqa: BLE001
        msg = f"{st['branch']}: the phone tests could not start ({type(e).__name__}: {e})"
        print("::error::" + msg, flush=True)
        say(lines, f"- **{msg}**; the robot goes on with the other branches")
        return False


# ------------------------------------------------------------------------------------------------- git and GitHub
def git(*args, check=True, capture=True):
    r = subprocess.run(["git", *args], capture_output=capture, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        raise LandError(f"git {' '.join(args)} failed: {(r.stderr or '').strip()[:400]}")
    return (r.stdout or "").strip() if capture else ""


def git_ok(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True).returncode == 0


REPO = os.environ.get("GITHUB_REPOSITORY", "aucksy/ForgeAI")


# F406 part 3 (faster-check, R-1068): GitHub gives this robot's token about 1,000 API calls an hour for the whole repo,
# and a robot run starts at every push to a land/ branch and at the end of every build check and phone run. So one
# robot run reads each GET once (the memo, emptied at the start of every sweep and after any write), counts its calls,
# keeps the "left this hour" number GitHub sends, and starts no phone run when that number is low.
API = {"calls": 0, "left": None}
_GET_MEMO = {}
LOW_API_LEFT = 100  # under this many calls left this hour a robot run starts no phone run (landing goes on)
PARK_BELOW_LEFT = 300  # under this many calls left, a land branch with no push for 3 days waits for a timer run
PARK_AFTER_S = 72 * 3600


def api(path, body=None, method=None, fresh=False):
    """fresh=True: read GitHub again even when this robot run read the same list before (a run another robot run
    may have just started)."""
    m = method or ("POST" if body is not None else "GET")
    if m == "GET" and not fresh and path in _GET_MEMO:
        return _GET_MEMO[path]
    if m != "GET":
        _GET_MEMO.clear()  # a write can change what the next read says
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    req = urllib.request.Request("https://api.github.com" + path, method=m,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
                                          "User-Agent": "land-robot", **({"Authorization": f"Bearer {tok}"} if tok else {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            API["calls"] += 1
            left = str((getattr(r, "headers", None) or {}).get("X-RateLimit-Remaining") or "")
            if left.isdigit():
                API["left"] = int(left)
            raw = r.read()
            out = json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        # R-1067 task 6.2: GitHub's answer says WHY it refused (a 422 names the input or the ref); it still costs a call
        API["calls"] += 1
        body = (e.read() or b"").decode("utf-8", "replace")[:500]
        print(f"::error::GitHub {e.code} on {req.get_method()} {path.split('?')[0]}: {body}", flush=True)
        e.msg = f"{e.msg}: {body}"
        raise
    if m == "GET":
        _GET_MEMO[path] = out
    return out


def api_budget_low():
    """True when GitHub said fewer than LOW_API_LEFT calls are left this hour."""
    return API["left"] is not None and API["left"] < LOW_API_LEFT


def parked(branch, age_s, event, left):
    """PURE. Only when GitHub says fewer than PARK_BELOW_LEFT calls are left this hour: a land branch with no push for
    PARK_AFTER_S is read only by the timer's robot runs (event "schedule"), so the robot runs that every push, build
    check and phone run start keep their calls for the branches people are working on. With calls to spare nothing is
    parked, because GitHub may drop or delay a timer run (plan review B1). A release branch is never parked."""
    return (event != "schedule" and left is not None and left < PARK_BELOW_LEFT and not is_release_branch(branch)
            and age_s >= PARK_AFTER_S)


def head_age(branch, head, now):
    """Seconds since the branch tip's commit (a robot rebase makes a new commit, so it counts as fresh). Read only
    when the budget is low (it fetches the branch)."""
    git("fetch", "--quiet", "origin", f"+refs/heads/{branch}:refs/remotes/origin/{branch}")
    return now - int(git("log", "-1", "--format=%ct", head) or now)


def ci_runs(sha):
    return api(f"/repos/{REPO}/actions/workflows/{CI_FILE}/runs?head_sha={sha}&per_page=50").get("workflow_runs", [])


def cancel_record(run):
    """landing-train E: (who, why) when scripts/ci/cancel_run.py recorded this run's cancel on its commit, else None
    (also when GitHub cannot be read: the cancel then counts as unnamed, as before)."""
    try:
        comments = api(f"/repos/{REPO}/commits/{run['head_sha']}/comments?per_page=100")
    except (urllib.error.URLError, OSError):
        return None
    return record_in(comments, run["id"], run.get("run_attempt") or 1)


def failed_jobs(run_id):
    try:
        js = api(f"/repos/{REPO}/actions/runs/{run_id}/jobs?filter=latest&per_page=100").get("jobs", [])
        return [j["name"] for j in js if j.get("conclusion") in RED]
    except Exception:
        return []


def dispatch(workflow, ref, inputs=None):
    api(f"/repos/{REPO}/actions/workflows/{workflow}/dispatches", {"ref": ref, "inputs": inputs or {}})


# R-1076 (plans-are-paperwork): a commit with no build check of its own that the robot may look past to the commit
# below it. Only the fix-me list: fix-me.yml writes it with scripts/ci/fix_me.py and pushes it with the workflow key,
# which starts no check. Not docs/release/store-truth.json: the store-claims check on every push reads it.
WALK_PAST = ("docs/qa/fix-me.json",)
MAX_PAPER_WALK = 25
_MAIN_CHECK = {}


def walk_past(files):
    """PURE. R-1076: True when a commit's files are all ones the robot may look past (WALK_PAST)."""
    return bool(files) and all(f in WALK_PAST for f in files)


def fix_list_parent(sha):
    """R-1076. The first parent of `sha` when that commit only saves the fix-me list, else None."""
    parent = git("rev-parse", "-q", "--verify", f"{sha}^", check=False)
    if not parent:
        return None
    files = git("diff", "--no-renames", "--name-only", parent, sha, check=False).split()
    return parent if walk_past(files) else None


def main_check(main_sha, runs_of=None, parent_of=None):
    """R-1076. 'pass' | 'wait' | 'no': the build check of main's tip. A tip with no check (or only cancelled ones)
    that only saves the fix-me list is as green as the commit below it. The walk stops at a verdict, at any other
    commit with no verdict ('no') or after MAX_PAPER_WALK commits ('no')."""
    runs_of = runs_of or ci_runs
    parent_of = parent_of or fix_list_parent
    sha = main_sha
    for _ in range(MAX_PAPER_WALK):
        v = verdict(runs_of(sha))
        if v in ("pass", "wait"):
            return v
        if v not in ("none", "cancelled"):
            return "no"
        sha = parent_of(sha)
        if not sha:
            return "no"
    return "no"


# ------------------------------------------------------------------------------------------------- the sweep
def branches():
    out = git("ls-remote", "--heads", "origin", f"refs/heads/{LAND_PREFIX}*")
    res = []
    for ln in out.splitlines():
        sha, ref = ln.split("\t")
        res.append((ref[len("refs/heads/"):], sha))
    return res


def state(branch, head, main_sha, paused, now, deadline=None):
    git("fetch", "--quiet", "origin", f"+refs/heads/{branch}:refs/remotes/origin/{branch}")
    runs = ci_runs(head)
    v = verdict(runs)
    retries = sum(1 for r in runs if r.get("event") == "workflow_dispatch")
    inside = git_ok("merge-base", "--is-ancestor", main_sha, head)
    paper, green, mc = False, False, None
    stale = [] if inside else behind_main.behind_files(lambda *a: git(*a, check=False), head, main_sha)  # R-1099
    if not inside:
        mb = git("merge-base", main_sha, head, check=False)
        # R-1076: --no-renames, so a file moved from code into docs/ shows its old (code) name too
        moved = git("diff", "--no-renames", "--name-only", mb, main_sha, check=False).split() if mb else []
        paper = bool(mb) and bool(moved) and all(ci_scope.is_paper(p) for p in moved)
        if paper:  # R-1076: main's check, looking below a fix-me list save that has no check of its own
            if main_sha not in _MAIN_CHECK:
                _MAIN_CHECK[main_sha] = main_check(main_sha)
            mc = _MAIN_CHECK[main_sha]
            green = mc == "pass"
    age = now - int(git("log", "-1", "--format=%ct", head) or now)
    action = decide(verdict=v, main_inside=inside, paper_drift=paper, main_green=green,
                    paused=paused and not is_release_branch(branch),
                    retries=retries, head_age_s=age, stale_checks=bool(stale) and not is_release_branch(branch))
    phones = None
    if v in ("wait", "pass") and action != "paused" and not (stale and action == "rebase"):
        phones = phones_state(branch, head, main_sha, deadline)
        action = gate_phones(action, phones["verdict"])
    action = hold_for_main(action, mc)  # R-1076
    red_run = next((r for r in runs if r.get("conclusion") in RED), None)
    hold = warn = None
    if action in ("land", "rebase", "rebase_land"):
        import test_faults as tf
        own_base = git("merge-base", main_sha, head, check=False)
        try:  # wait-guard: the branch's own files; not known (None) holds as before
            # machine-wait (change 8 verify): --no-renames, so a renamed file counts under its old and its new path
            own = git("diff", "--no-renames", "--name-only", own_base, head).splitlines() if own_base else None
        except LandError:
            own = None
        try:  # owner order 20 Dec 2026: an overdue lock holds only the branch whose commits name its owing card
            msgs = git("log", "--format=%B", f"{own_base}..{head}") if own_base else None
        except LandError:
            msgs = None
        hold = owed_hold(log_at(main_sha), log_at(head), branch, git("log", "-1", "--format=%B", head, check=False),
                         tf.today_ist(), own, msgs)
        if hold and hold.startswith("WARNING"):
            warn, hold = hold, None
        elif hold:
            action = "held"
    return {"branch": branch, "head": head, "verdict": v, "action": action, "age": age, "retries": retries,
            "red_run": red_run, "hold": hold, "phones": phones, "stale": stale, "warn": warn}


def say(lines, text):
    print(text, flush=True)
    lines.append(text)


def start_followups(old_main, new_main, lines):
    changed = git("diff", "--name-only", old_main, new_main).split()
    git("checkout", "--quiet", "--detach", new_main)  # read the workflows as they are on the new main
    for wf, inputs in followups(changed, old_main, new_main, os.path.join(".github", "workflows")):
        dispatch(wf, "main", inputs)
        say(lines, f"  started {wf} on main{(' with ' + json.dumps(inputs)) if inputs else ''} (a robot push starts "
                   "no workflow by itself)")


def delete_branch(branch, sha):
    git_ok("push", f"--force-with-lease=refs/heads/{branch}:{sha}", "origin", f":refs/heads/{branch}")


def do_land(st, main_sha, lines):
    b, sha = st["branch"], st["head"]
    if not git_ok("push", "origin", f"{sha}:refs/heads/main"):
        say(lines, f"- {b}: main moved while landing; it is rebased on the next run")
        st["land_failed"] = True  # landing-train D: wait_reason re-arms
        return main_sha
    say(lines, f"- **{b}: LANDED** main {main_sha[:12]} -> {sha[:12]} (the commit CI passed on)")
    start_followups(main_sha, sha, lines)
    delete_branch(b, sha)
    return sha


def do_rebase(st, main_sha, lines, land_now):
    b, head = st["branch"], st["head"]
    git("checkout", "--quiet", "--detach", head)
    # A branch that joins other branches holds repairs of clashes in its join commits. A rebase drops the joins and
    # meets each clash again (25 Dec 2026, Mobile's find), so main is joined into such a branch. The join repeats the
    # message of the newest commit: the robot reads "Phones-skip:" and "Fixes red:" there (as in follow_rebase).
    joined = bool(git("rev-list", "--merges", "--max-count=1", f"{main_sha}..{head}", check=False))
    how = "merge" if joined else "rebase"
    todo = (["git", "merge", "--quiet", "--no-ff", "-m", f"Land robot: main {main_sha[:12]} joined into {b}",
             "-m", git("log", "-1", "--format=%B", head), main_sha]
            if joined else ["git", "rebase", "--quiet", main_sha])
    r = subprocess.run(todo, capture_output=True, text=True)
    if r.returncode != 0:
        git_ok(how, "--abort")
        say(lines, f"- **{b}: CONFLICT** {'joining' if joined else 'rebasing onto'} main {main_sha[:12]}; nothing landed, "
                   f"branch kept. Its owner: git fetch; git {how} origin/main; fix; "
                   f"git push --force-with-lease origin HEAD:{b}")
        st["conflict"] = True  # landing-train D: a person moves it, no re-arm
        return main_sha
    new = git("rev-parse", "HEAD")
    if new != main_sha and not joined:
        new = follow_rebase(git("merge-base", main_sha, head, check=False) or main_sha, head, new, main_sha)
    if new == main_sha:
        say(lines, f"- {b}: everything in it is already on main; branch deleted")
        st["deleted"] = True  # landing-train D: nothing left to wait for
        delete_branch(b, head)
        return main_sha
    if not git_ok("push", f"--force-with-lease=refs/heads/{b}:{head}", "origin", f"{new}:refs/heads/{b}"):
        say(lines, f"- {b}: its owner pushed again while rebasing; that push's own CI decides")
        return main_sha
    if land_now:
        if not git_ok("push", "origin", f"{new}:refs/heads/main"):
            dispatch(CI_FILE, b)
            say(lines, f"- {b}: main moved while landing; rebased to {new[:12]} and CI started on it")
            return main_sha
        say(lines, f"- **{b}: LANDED** {new[:12]} (CI passed on {head[:12]}; main had moved only by paperwork, "
                   "which no test reads); ci.yml started on main for this commit")
        dispatch(CI_FILE, "main")
        st["landed"] = True  # landing-train D: nothing left to wait for
        start_followups(main_sha, new, lines)
        delete_branch(b, new)
        return new
    dispatch(CI_FILE, b)
    if st.get("stale"):
        say(lines, f"- {b}: main changed {len(st['stale'])} test or check file(s) after it was made "
                   f"({', '.join(st['stale'][:4])}); rebased to {new[:12]} and CI started on it, so it runs main's "
                   "newest tests (R-1099)")
        return main_sha
    say(lines, f"- {b}: green on {head[:12]}, but main moved on (code); rebased to {new[:12]} and CI started on it, "
               "so it is tested together with current main before it lands")
    return main_sha


def sweep(dry=False, only=None):
    """c11-rearm-fix (robot runs 50261980639 .. 50292322956): do_rebase and start_followups check out other commits
    (a waiting branch's head, the new main). The sweep always ends on the commit it started on, so land.yml's next
    step runs the robot's own tested scripts, never a waiting branch's older land.py ("unknown command rearm")."""
    home = git("rev-parse", "HEAD")
    try:
        return _sweep(dry, only)
    finally:
        if not git_ok("checkout", "--quiet", "--detach", home):
            print(f"::warning::The sweep could not return to {home[:12]}; land.yml's next step checks it out itself.",
                  flush=True)


def _sweep(dry=False, only=None):
    lines = []
    _GET_MEMO.clear()
    API.update(calls=0, left=None)
    event = sweep_event(os.environ)  # landing-train D: a re-arm run reads parked branches like a timer run
    git("fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main")
    main_sha = git("rev-parse", "refs/remotes/origin/main")
    start_main = main_sha  # R-1076: after_move() compares with it
    paused = git_ok("cat-file", "-e", f"{main_sha}:{PAUSE_FILE}")
    if paused:
        say(lines, f"**Landing paused**: {PAUSE_FILE} is on main (a release is between approval and its tag).")
    found = [(b, s) for b, s in branches() if only is None or b == only]
    if not found:
        say(lines, "No land/ branches." if only is None else f"{only}: no such land branch (landed or deleted?)")
    now = int(time.time())
    budget = {"journeys": False}
    deadline = time.time() + PLAN_BUDGET_S
    states, parked_list = [], []
    waits = []  # landing-train D: (branch, why) for every branch that waits on something the robot moves by itself
    for b, head in found:
        try:
            low = API["left"] is not None and API["left"] < PARK_BELOW_LEFT  # known after the first branch's reads
            if only is None and low and parked(b, head_age(b, head, now), event, API["left"]):
                parked_list.append(b)
                continue
            states.append(state(b, head, main_sha, paused, now, deadline))
        except Exception as e:  # one broken branch never stops the others
            say(lines, f"- {b}: could not read its state ({type(e).__name__}: {e})")
            if not dry:
                waits.append((b, UNREAD_WAIT))
    if parked_list:
        say(lines, f"Parked (no push for {PARK_AFTER_S // 3600} h and {API['left']} GitHub API calls left this hour; "
                   "the next timer run reads them): " + ", ".join(parked_list))
    stuck = [s for s in states if s["action"] in ("red", "phones_red", "phones_wait") and s["age"] >= STUCK_AFTER_S]
    if stuck:
        say(lines, "**Stuck over 24 h:** " + ", ".join(s["branch"] for s in stuck))
    for st in sorted(states, key=lambda s: -s["age"]):
        a, b = after_move(st["action"], start_main, main_sha), st["branch"]
        try:
            ph = st.get("phones")
            if ph and ph.get("skip"):
                say(lines, f"  {b}: phone tests skipped: {ph['skip']}")
            if ph and ph.get("money"):
                say(lines, f"  {b}: the desk's money code changed ({ph['money']}): the desk-and-phone test always runs")
            if ph and ph.get("kept"):
                say(lines, f"  {b}: {ph['kept']}")
            if ph and ph["key"] and ph["items"] and not dry and not paused:
                low = api_budget_low()
                if low:
                    say(lines, f"  {b}: phone runs start at a later robot run: GitHub API budget low "
                               f"({API['left']} calls left this hour)")
                start_phones_safely(st, lines, budget, start=not low)
            if st.get("warn"):
                say(lines, f"  **{b}: {st['warn']}**")
            if dry or a in ("wait", "paused", "held", "phones_wait"):
                extra = f" ({st['hold']})" if st.get("hold") else ""
                if st["red_run"]:
                    extra += f" (red run {st['red_run']['id']}: {st['red_run'].get('html_url', '')})"
                if ph:
                    extra += " " + phone_line(ph)
                say(lines, f"- {b}: {a} (CI {st['verdict']} on {st['head'][:12]}){extra}")
                continue
            try:
                if a == "land":
                    main_sha = do_land(st, main_sha, lines)
                elif a in ("rebase", "rebase_land"):
                    main_sha = do_rebase(st, main_sha, lines, land_now=(a == "rebase_land"))
                elif a in ("kick", "retry"):
                    dispatch(CI_FILE, b)
                    say(lines, f"- {b}: {'no CI run 10 min after the push' if a == 'kick' else 'CI was cancelled'}; "
                               f"ci.yml started on it")
                elif a == "red":
                    rr = st["red_run"]
                    jobs = ", ".join(failed_jobs(rr["id"])) if rr else "only cancelled runs"
                    say(lines, f"- **{b}: RED** on {st['head'][:12]}; main untouched, branch kept for its owner. "
                               + (f"Run {rr['id']} ({rr.get('html_url', '')}), failed: {jobs}" if rr else jobs))
                elif a == "phones_red":
                    bad = [(it["id"], st["phones"]["results"][it["id"]][1]) for it in st["phones"]["items"]
                           if st["phones"]["results"][it["id"]][0] == "fail"]
                    txt = "; ".join(f"{i}: run {r['id']} ({r.get('html_url', '')})"
                                    + ("" if r.get("conclusion") in RED else ", cancelled twice") for i, r in bad)
                    say(lines, f"- **{b}: PHONES RED** on {st['head'][:12]} (change key {st['phones']['key']}); main "
                               f"untouched, branch kept for its owner. {txt}. Fix the app or the test and push; a "
                               "runner fault with no file change: gh run rerun <id> --failed")
            except LandError as e:
                say(lines, f"- **{b}: ROBOT ERROR** {e}")
                api_line(lines)
                write_summary(lines)
                raise
        finally:  # landing-train D: runs after continue, a normal end and a rising LandError
            if not dry:
                note_wait(waits, b, a, st)
    api_line(lines)
    if not dry:
        write_rearm(waits)  # landing-train D: the only call; a robot error leaves no file ("did not finish")
    write_summary(lines)
    return lines


def api_line(lines):
    say(lines, f"GitHub API: {API['calls']} calls in this robot run"
               + (f", {API['left']} left this hour" if API["left"] is not None else ""))


def write_summary(lines):
    p = os.environ.get("GITHUB_STEP_SUMMARY")
    if p:
        with open(p, "a", encoding="utf-8") as f:
            f.write("### Landing robot (R-929)\n\n" + "\n".join(lines) + "\n")


def rearm_path(env=os.environ):
    """landing-train D: where the sweep leaves its plan for the step "Arm the next sweep (land-train D)"."""
    return os.path.join(env.get("RUNNER_TEMP") or tempfile.gettempdir(), "land-rearm.json")


def write_rearm(waits):
    with open(rearm_path(), "w", encoding="utf-8") as f:
        f.write(json.dumps(rearm_plan(waits)))


# ------------------------------------------------------------------------------------------------- rearm
ARM_STEP = "Arm the next sweep (land-train D)"
SWEEP_STEP = "Land what is green"


def land_job(jobs):
    """PURE. landing-train D: the robot job of one land.yml run that armed (or tried to arm) its next sweep: the job
    named "land" that was not skipped and whose step ARM_STEP ran. None for dry sweeps, skipped workflow_run starts
    and runs from before landing-train."""
    for j in jobs or []:
        if j.get("name") != "land" or j.get("conclusion") == "skipped":
            continue
        if any(st.get("name") == ARM_STEP and st.get("conclusion") != "skipped" for st in j.get("steps") or []):
            return j
    return None


def sweep_finished(job):
    """PURE. True when the job's step "Land what is green" succeeded (not failed, skipped after a failed self-test,
    or cancelled). GitHub's API returns no step summary, so this reads the step's result."""
    return any(st.get("name") == SWEEP_STEP and st.get("conclusion") == "success" for st in job.get("steps") or [])


def unfinished_before(run_id, gh=None):
    """The number of land.yml runs right before this one whose sweep did not finish, newest first, up to REARM_STOP_AT
    (critic 2 finding 6: read from GitHub's run list, so every wake keeps the count, not only a re-arm chain)."""
    gh = gh or api
    k = 0
    try:
        runs = gh("/repos/aucksy/ForgeAI/actions/workflows/land.yml/runs?status=completed&per_page=20")
        for r in runs.get("workflow_runs", []):
            if str(r.get("id")) == str(run_id):
                continue
            j = land_job(gh(f"/repos/aucksy/ForgeAI/actions/runs/{r.get('id')}/jobs").get("jobs", []))
            if j is None:
                continue  # a dry sweep or a skipped start: it neither counts nor breaks the chain
            if sweep_finished(j) and not unread_marked(j, gh):
                break
            k += 1
            if k >= REARM_STOP_AT:
                break
    except Exception as e:
        print(f"::warning::Could not read earlier robot runs: {e}; counted {k} so far.", flush=True)
    return k


def unread_marked(job, gh):
    """Review fix 4: True when the job's annotations hold UNREAD_MARK (its sweep finished, but only unreadable branches
    waited). An unreadable answer is False (the run counts as finished, as before)."""
    if not job.get("id"):
        return False
    try:
        anns = gh(f"/repos/aucksy/ForgeAI/check-runs/{job['id']}/annotations?per_page=100")
    except Exception:
        return False
    return isinstance(anns, list) and any(UNREAD_MARK in (a.get("message") or "") for a in anns if isinstance(a, dict))


def rearm(path=None, now=None, run_id=None, start=None, gh=None, env=os.environ):
    """landing-train D (design.md D), land.yml's last step: arm one next sweep 28 minutes later while work waits."""
    run_id = str(run_id or env.get("GITHUB_RUN_ID", ""))
    summary = env.get("GITHUB_STEP_SUMMARY")

    def tell(line):
        print(line, flush=True)
        if summary:
            with open(summary, "a", encoding="utf-8") as f:
                f.write(line + "\n")

    try:
        with open(path or rearm_path(), encoding="utf-8") as f:
            plan = json.loads(f.read())
        if not isinstance(plan, dict):
            plan = None
    except (OSError, ValueError):
        plan = None
    if plan is not None:
        tell("Sweep finished: yes")
        if plan.get("unread_only"):
            n = unfinished_before(run_id, gh) + 1
            tell(f"::warning::{UNREAD_MARK} ({n} in a row)")
            if n >= REARM_STOP_AT:
                tell(f"::warning::The landing robot did not finish {REARM_STOP_AT} sweeps in a row; re-arming stopped. "
                     f"Only branches whose state could not be read waited (run {run_id}). A push to a land/ branch or "
                     "the end of a test run wakes it again.")
                return 0
    else:  # the self-test failed, the sweep failed, or a robot error: the sweep did not finish
        n = unfinished_before(run_id, gh) + 1
        tell(f"Sweep finished: no (did not finish {n} in a row)")
        if n >= REARM_STOP_AT:
            tell(f"::warning::The landing robot did not finish {REARM_STOP_AT} sweeps in a row; re-arming stopped. "
                 f'Look at the step "Robot self-test (seconds)" or "Land what is green" of run {run_id}. A push to a '
                 "land/ branch or the end of a test run wakes it again.")
            return 0
        plan = {"wanted": True, "why": f"the sweep did not finish ({n} in a row)"}
    if not plan.get("wanted"):
        print("No re-arm: nothing waits that the robot can move on by itself.", flush=True)
        return 0
    try:
        (start or dispatch)("land-rearm.yml", "main", {"armed_by": run_id, "sleep_minutes": str(REARM_SLEEP_MIN)})
    except (urllib.error.URLError, OSError) as e:
        print(f"::warning::Re-arm not started: {e}. The next run end or the timer still wakes the robot.", flush=True)
        return 0
    at = (now or datetime.now(timezone.utc)).astimezone(timezone.utc) + timedelta(minutes=REARM_SLEEP_MIN)
    print(f"Next sweep armed for {at:%H:%M} UTC (re-arm by run {run_id}: {plan.get('why', '')})", flush=True)
    return 0


# ------------------------------------------------------------------------------------------------- direct-check
def direct_check(base, head):
    """(ok, text) for a push of base..head straight to main."""
    commits = git("rev-list", f"{base}..{head}").split()
    blocked = []
    for c in commits:
        parent = git("rev-parse", "-q", "--verify", f"{c}^", check=False) or "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
        paths = git("diff", "--name-only", parent, c).split()
        appd = git("diff", "-U0", parent, c, "--", APP_JSON, check=False) if APP_JSON in paths else ""
        bad = direct_blockers(paths, appd)
        if bad and not emergency_reason(git("log", "-1", "--format=%B", c)):
            blocked.append((c, bad))
    if blocked:
        names = sorted({p for _, bad in blocked for p in bad})
        return False, ("LANDING LOCK (R-929, owner 6 Dec 2026): code does not go straight to main any more; it lands "
                       "only after CI passed on it with current main inside.\nNot paperwork in this push: "
                       + ", ".join(names[:8]) + (" ..." if len(names) > 8 else "")
                       + "\nPush it to a land branch instead (the robot fast-forwards main after CI is green):\n"
                       "  git push origin HEAD:land/<short-topic>\nCheck it later with: python scripts/ci/land.py "
                       "status land/<short-topic>\nPaperwork may still go direct: docs/**, openspec/** (plans), *.md, cards, the "
                       "app.json version line. Real emergency only: a line 'Direct to main because: <reason>' in EVERY "
                       "code commit of the push.")
    touched_cards = [p for p in git("diff", "--name-only", base, head).split() if p.startswith("docs/changes/")]
    if touched_cards:
        r = subprocess.run([sys.executable, os.path.join(HERE, "card_check.py"), "--base", base, "--head", head],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            tail = "\n".join((r.stdout + r.stderr).strip().splitlines()[-12:])
            return False, ("LANDING LOCK (R-929): a card in this push fails the card check that CI runs on main, so "
                           "the push would turn main red. Fix the card first.\n" + tail)
    return True, ""


def main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    cmd = argv[0]
    if cmd == "sweep":
        sweep()
        return 0
    if cmd == "rearm":
        return rearm()
    if cmd == "status":
        sweep(dry=True, only=argv[1] if len(argv) > 1 else None)
        return 0
    if cmd == "direct-check":
        a = dict(zip(argv[1::2], argv[2::2]))
        ok, text = direct_check(a["--base"], a["--head"])
        if not ok:
            print(text)
            return 2
        return 0
    print(f"unknown command {cmd}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
