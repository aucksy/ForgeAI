#!/usr/bin/env python3
"""Which phone tests a try-out round runs (R-1099 12a A1.2; TF-031, TF-071, TF-084, TF-119, TF-120, TF-088).

A push to a lab/ branch starts a round (.github/workflows/qa-tryout.yml); its plan job runs this script and passes the
JSON on. Base = `git merge-base origin/main HEAD` (or --base / --head for a replay). The round tries:

1. every new or changed flow (git diff --name-status, A or M, apps/mobile/qa/**.yaml and .maestro/ios/**.yaml);
2. every flow the app change affects (flows_to_check.py --json key "flows");
3. for a changed Android shared step (a flow other flows run): stage 1 = its 3 to 5 most-used callers, the top one of
   each part (screen area), filled to 3; stage 2 = one whole Android run in try-out mode (whole_android, the
   qa-tryout.yml stage1 and android-whole-* jobs). For a changed iPhone shared step: every other iPhone flow that runs
   it (whole_ios_sub), in the round's one ios.yml call;
4. a phone-test tool edit (land.is_phone_tool) also sets whole_android; whole_files lists the tool files and the
   changed shared sub-flows (the whole run's record is keyed on their blobs).

A test version with 3 fault rounds today (same test, file ids and change key) is dropped with the words of
`refusal`; the round still runs the rest.

    python3 scripts/ci/tryout_plan.py [--base B] [--head H] [--no-history]

Output keys exactly: android_parts, android_flows, ios_trials, ios_flows, whole_android, whole_files, whole_ios_sub,
code, refused, changed_steps, lane_changed. Flows are repo paths; changed_steps = {flow path: [changed line numbers]}.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

QA_DIR = "apps/mobile/qa/"
IOS_DIR = ".maestro/ios/"
REFUSAL = "3 rounds today for this version: read the whole test against the app, change it, then try again"
NO_GYM_KEY = "not tried (no test-gym key)"
# A1.10 / task 1.15 (c): the lane's own files; a change to one runs the samples in the round.
LANE_FILES = (".github/workflows/qa-tryout.yml", ".github/actions/install-maestro/action.yml")
LANE_DIRS = ("apps/mobile/qa/tryout-samples/", ".maestro/ios/tryout-samples/", "scripts/ci/tryout_samples/")
# ios.yml "Trial names (R-874)": these trials run alone (their test build differs). Round 50533747745 handed ios-r950
# and ios-r1014 to ios.yml with 39 other trials and the check refused the whole list.
RUN_ALONE = ("ios-r950", "ios-r1014", "ios-r1132", "ios-r1131-gym", "ios-boardkg", "ios-r1131c", "ios-r1208-near", "ios-store-gym", "ios-f444")
RUN_ALONE_WHY = ("not tried in this round: {t} runs alone (its test build differs); push its change on a lab/ branch "
                 "of its own")
# R-1208, R-1283: trials that only take pictures for the owner. No round starts it; the main chat starts each by its name.
BY_NAME = ("ios-r1208-near", "ios-store-gym", "ios-ipad")
BY_NAME_WHY = "not tried in this round: {t} only takes pictures; start it by its name (gh workflow run ios.yml -f only={t})"
LANE_TRYOUT_LINE = (".github/workflows/qa-device.yml", ".github/workflows/ios.yml")
SAMPLES = ["apps/mobile/qa/tryout-samples/good.yaml", "apps/mobile/qa/tryout-samples/bad.yaml",
           ".maestro/ios/tryout-samples/good.yaml", ".maestro/ios/tryout-samples/bad.yaml"]


# ------------------------------------------------------------------ pure parts

def is_flow_path(path: str) -> bool:
    return path.endswith(".yaml") and path.startswith((QA_DIR, IOS_DIR))


def new_and_changed(name_status: str) -> list[str]:
    """PURE. The A and M flow paths of `git diff --name-status` output (sub-folders included)."""
    out = []
    for ln in name_status.splitlines():
        bits = ln.split("\t")
        if len(bits) >= 2 and bits[0] in ("A", "M") and is_flow_path(bits[-1]):
            out.append(bits[-1])
    return sorted(set(out))


def stage1_callers(callers: dict[str, int], part_of: dict[str, str]) -> list[str]:
    """PURE. Callers ranked by their runFlow count for the sub-flow (high first, ties by file name); the top caller of
    each part in rank order until 5; filled to 3 from the next-ranked callers when fewer than 3 parts exist."""
    ranked = sorted(callers, key=lambda c: (-callers[c], c))
    picked, parts = [], set()
    for c in ranked:
        p = part_of.get(c, c)
        if p not in parts and len(picked) < 5:
            parts.add(p)
            picked.append(c)
    for c in ranked:
        if len(picked) >= 3:
            break
        if c not in picked:
            picked.append(c)
    return picked


def changed_steps(hunk_lines: list[int], manifest_steps: list[dict]) -> list[str]:
    """PURE. The T labels whose line range (`line` to `end_line`, both included) overlaps a changed line."""
    hit = set(hunk_lines)
    out = []
    for s in manifest_steps:
        lo = int(s["line"])
        hi = int(s.get("end_line") or lo)
        if any(lo <= n <= hi for n in hit):
            out.append(s["label"])
    return out


def hunk_lines(diff_u0: str) -> list[int]:
    """PURE. The new-side line numbers a `git diff -U0` touches (a pure deletion counts the line after it)."""
    out = []
    for m in re.finditer(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@", diff_u0, re.M):
        start, count = int(m.group(1)), int(m.group(2) if m.group(2) is not None else 1)
        out.extend(range(start, start + count) if count else [start])
    return sorted(set(out))


def is_fault(verdict: str) -> bool:
    return bool(verdict) and verdict[0].isdigit()


def refusal(test: str, file_ids: list[str], change_key: str, records: list[dict], today: str) -> str | None:
    """PURE. The refusal words when today's records (UTC date) of this test, file ids and change key hold 3 or more
    DISTINCT run ids with a fault verdict; one round's 2 records (owner and default, big and small) count once."""
    runs = {r.get("run_id") for r in records
            if r.get("date", "")[:10] == today and r.get("test") == test and list(r.get("file_ids") or []) ==
            list(file_ids) and (r.get("change_key") or "") == (change_key or "") and is_fault(r.get("verdict", ""))}
    return REFUSAL if len(runs) >= 3 else None


def gym_refusal(key: str, texts: list[str]) -> str | None:
    """PURE (task 1.15 b). With QA_GYM_KEY empty, a tried flow that makes a test gym (it or a sub-flow it runs holds
    `${CODE}`, e.g. sub-join-gym.yaml) is left out with NO_GYM_KEY."""
    if key:
        return None
    return NO_GYM_KEY if any("${CODE}" in t for t in texts) else None


def lane_changed(paths: list[str], workflow_diff_u0: str) -> bool:
    """PURE (task 1.15 c). True when the diff touches a lane file (qa-tryout.yml, scripts/ci/tryout_*.py, the sample
    folders, scripts/ci/tryout_samples/, the install-maestro action) or a `git diff -U0` line of qa-device.yml or
    ios.yml (workflow_diff_u0) that holds "tryout"."""
    for p in paths:
        if p in LANE_FILES or p.startswith(LANE_DIRS):
            return True
        if p.startswith("scripts/ci/tryout_") and p.endswith(".py") and "/" not in p[len("scripts/ci/"):]:
            return True
    for ln in (workflow_diff_u0 or "").splitlines():
        if ln[:1] in "+-" and not ln.startswith(("+++", "---")) and "tryout" in ln:
            return True
    return False


def plan(changed: list[str], affected: list[str], pmap: dict[str, set[str]], callers: dict[str, dict[str, int]],
         tools: list[str], ios_callers: dict[str, list[str]], trial_of, ios_affected: list[str] = (),
         refuse=lambda path: None, pick_parts=None, is_ios=None) -> dict:
    """PURE. The round's plan from hand-made inputs.

    changed: new or changed flow paths; affected: flow FILE NAMES from flows_to_check "flows" (Android);
    pmap: flow name -> parts (part_map); callers: changed Android sub-flow name -> {caller name: runFlow count};
    tools: changed phone-test tool paths; ios_callers: changed iPhone sub-flow path -> the other iPhone flow paths
    that run it; trial_of(name) -> iPhone trial name or None; ios_affected: trial names flows_to_check names;
    refuse(path) -> words or None (3 fault rounds today, no test-gym key); pick_parts(hits, pmap) -> the parts
    (flows_to_check.pick_parts: each flow's most specific part plus the chain parts it leans on, TF-027); without it,
    every part that runs a tried flow; is_ios(name) -> True for an iPhone flow kept in apps/mobile/qa (default: it
    has a trial name)."""
    is_ios = is_ios or (lambda n: bool(trial_of(n)))
    android, ios, ios_sub, refused = set(), set(), set(), []
    whole_files = set(tools)
    stage_only = set()  # callers reached only through a changed shared step: stage 1 picks, stage 2 covers the rest
    for path in changed:
        name = path.rsplit("/", 1)[1]
        for c in ios_callers.get(path, []):
            if c != path:
                ios_sub.add(c)
        if path.startswith(IOS_DIR) or is_ios(name):
            ios.add(path)
            continue
        android.add(path)
        cs = {c: n for c, n in (callers.get(name) or {}).items() if not is_ios(c)}
        if cs:
            whole_files.add(path)
            stage_only |= set(cs)
            part_of = {c: sorted(pmap.get(c) or {c})[0] for c in cs}
            for c in stage1_callers(cs, part_of):
                android.add(QA_DIR + c)
    for name in affected:
        if name in stage_only or QA_DIR + name in ios_sub:
            continue
        (ios if is_ios(name) else android).add(QA_DIR + name)
    ios_sub -= ios
    kept_android, parts = [], set()
    for path in sorted(android):
        why = refuse(path)
        if why:
            refused.append({"test": path, "why": why})
            continue
        name = path.rsplit("/", 1)[1]
        ps = pmap.get(name)
        if not ps and "/" in path[len(QA_DIR):]:
            ps = None  # a flow in a sub-folder (tryout-samples) belongs to no part; the copy's runner hosts it
        elif not ps:
            refused.append({"test": path, "why": "not tried (no part of the phone-test runner runs it)"})
            continue
        kept_android.append(path)
        parts |= set(ps or ())
    kept_ios, trials = [], set(ios_affected)
    for path in sorted(ios):
        why = refuse(path)
        if why:
            refused.append({"test": path, "why": why})
            continue
        kept_ios.append(path)
        trials.add(trial_of(path.rsplit("/", 1)[1]) or "ios-tryout")
    for path in sorted(ios_sub):
        t = trial_of(path.rsplit("/", 1)[1])
        if t:
            trials.add(t)
        else:
            trials.add("ios-tryout")
    kept_ios, ios_sub = ios_trial_rules(trials, kept_ios, ios_sub, trial_of, refused)
    if pick_parts is not None:
        parts = set(pick_parts({p.rsplit("/", 1)[1]: [] for p in kept_android if "/" not in p[len(QA_DIR):]},
                               pmap))
    if not parts and any(p.startswith(QA_DIR + "tryout-samples/") for p in kept_android):
        parts = {"uh"}  # task 1.16 (a): the copy's runner hosts the samples in part uh; an empty `only` = whole run
    whole = bool(whole_files)
    return {"android_parts": sorted(parts), "android_flows": kept_android, "ios_trials": sorted(trials),
            "ios_flows": kept_ios, "whole_android": whole, "whole_files": sorted(whole_files) if whole else [],
            "whole_ios_sub": sorted(ios_sub), "code": {}, "refused": refused, "changed_steps": {},
            "lane_changed": False}


def ios_trial_rules(trials: set, kept_ios: list, ios_sub, trial_of, refused: list):
    """ios.yml's "Trial names (R-874)" rules, applied to the round's one trial list (changes `trials` and `refused`):
    a RUN_ALONE trial runs only by itself, so with any other trial it is left to its own round and named in refused
    (two run-alone trials and nothing else: the first by name stays); ios-r783-cards brings ios-gate-qr (it reads
    that member); ios-r862-help with ios-gate-qr brings ios-share-r858 (its clean install). Returns the iPhone flows
    and shared-step callers without the dropped trials' flows."""
    named = sorted(t for t in trials if t in BY_NAME)
    for t in named:
        trials.discard(t)
        refused.append({"test": t, "why": BY_NAME_WHY.format(t=t)})
    alone = sorted(t for t in trials if t in RUN_ALONE)
    others = trials - set(alone)
    drop = alone if others else alone[1:]
    for t in drop:
        trials.discard(t)
        refused.append({"test": t, "why": RUN_ALONE_WHY.format(t=t)})
    if not drop:
        if "ios-r783-cards" in trials:
            trials.add("ios-gate-qr")
        if "ios-r862-help" in trials and "ios-gate-qr" in trials:
            trials.add("ios-share-r858")

    def keep(path):
        return trial_of(path.rsplit("/", 1)[1]) not in [*drop, *named]

    return [p for p in kept_ios if keep(p)], {p for p in ios_sub if keep(p)}


# TF-334 (25 Dec 2026, run 51723592944): the try-out step of one Mac may take 90 minutes, and each flow runs on 2
# iPhones. There 14 flows (28 tries) got through 18 tries in 85 minutes: 4.7 minutes a try, so about 9.5 minutes a
# flow. 7 flows need about 70 minutes; 9 would already pass the limit.
IOS_FLOWS_A_MAC = 7


def ios_mac_parts(flows: list[str], trial_of, most: int = IOS_FLOWS_A_MAC) -> list[list[str]]:
    """PURE. The tried iPhone flows with no trial name (the ones the "tryout" group of ios.yml runs), in parts of at
    most `most`, one Mac each and near the same size. The order stays; no flow is lost or run twice. A flow with a
    trial name runs in the group of its trial, so it does not count here."""
    mine = [f for f in dict.fromkeys(flows) if trial_of(f.rsplit("/", 1)[-1]) is None]
    n = -(-len(mine) // most)
    return [mine[len(mine) * i // n:len(mine) * (i + 1) // n] for i in range(n)]


# R-1050 (30 Dec 2026): in the night of 0.89.0 the iPhone group "join" ran 11 trials on ONE Mac for 5 hours (run
# 52557974669), and every other group was done in 2. Each trial of this group also runs alone, so the group goes on more
# Macs. The minutes are the longest of the last green runs; a name with no row counts IOS_OTHER.
IOS_MINUTES = {
    "ios-r917": 44, "ios-r942": 22, "ios-r951": 16, "ios-r998": 13, "ios-r866": 32, "ios-r950": 45, "ios-r1014": 52,
    "ios-r1023": 38, "ios-r1131": 20, "ios-r1132": 24, "ios-r1131-gym": 34, "ios-boardkg": 25, "ios-r1131c": 54,
    "ios-r1140": 33, "ios-r1142": 26, "ios-f580": 22, "ios-r1136-gym-change": 20, "ios-f444": 18,
}
IOS_OTHER, IOS_MINUTES_A_MAC = 25, 100
IOS_SPLIT = ("join",)  # only a group whose names never lean on each other (ios-r783-cards reads ios-gate-qr's member)


def ios_group_parts(group: str, names: list[str], most: int = IOS_MINUTES_A_MAC) -> list[list[str]]:
    """PURE. The names of one iPhone check group in parts of about `most` minutes, one Mac each: the longest name first,
    to the part with the least minutes. The order inside a part stays; no name is lost or runs twice."""
    if group not in IOS_SPLIT:
        return [list(names)]
    size = {n: IOS_MINUTES.get(n, IOS_OTHER) for n in names}
    parts: list[list[str]] = [[] for _ in range(max(1, -(-sum(size.values()) // most)))]
    for n in sorted(size, key=lambda n: -size[n]):
        min(parts, key=lambda p: sum(size[x] for x in p)).append(n)
    return [sorted(p, key=names.index) for p in parts if p] or [[]]


# ------------------------------------------------------------------ the code tests (A2.1, task 2.2)

CODE_APPS = ("apps/mobile", "apps/dashboard")
UNIT_DIRS = ("apps/mobile/test/", "apps/dashboard/test/", "apps/dashboard/src/")  # flows_to_check UNIT_DIRS of the apps
UNIT_FILE = re.compile(r"\.test\.(?:[cm]?[jt]sx?)$")  # flows_to_check.UNIT_FILE
# The globs of ci.yml's two `node --test` lines (a * never crosses a /).
WORKER_TEST = re.compile(r"^(?:deploy/panel|scripts/watch|scripts/backup|deploy/hq|deploy/mail|apps/hq/test)/[^/]+\.test\.mjs$")
PANEL_SPEC = re.compile(r"^apps/dashboard/e2e/[^/]+\.spec\.mjs$")
SOURCE_FILE = re.compile(r"\.(?:[cm]?[jt]sx?)$")


# R-1222 (23 Dec 2026, a red landing of F480): this test reads EVERY file of the apps and the Workers (each outside address,
# store and binding must be on docs/legal/data-flows.json), so no import leads to it. It runs with any change it reads.
READS_ALL = "apps/dashboard/test/legal/dataFlows.test.ts"
READ_ROOTS = re.compile(r"^(?:apps/(?!.*/(?:test|e2e|androidTest)/)|deploy/|supabase/|packages/|docs/legal/data-flows\.json$)")


def read_by_it(changed: list[str]) -> set[str]:
    """PURE. The changed files that READS_ALL reads (tests and papers are not)."""
    return {p for p in changed if READ_ROOTS.match(p) and not re.search(r"\.test\.[cm]?[jt]sx?$|\.md$", p)}


def app_of(path: str) -> str | None:
    return next((a for a in CODE_APPS if path.startswith(a + "/")), None)


def is_unit_test(path: str) -> bool:
    return path.startswith(UNIT_DIRS) and bool(UNIT_FILE.search(path))


def code_plan(changed: list[str], reaches: dict[str, set[str]], fjson: dict) -> dict:
    """PURE. The `code` key: the code tests a round runs (design A2.1).

    changed: the new, changed or renamed paths of the diff (any file); reaches: test path -> the repo paths it
    imports, transitively (tryout_imports.reached); fjson: flows_to_check.py --json ("specs", "journeys")."""
    changed_set = set(changed)
    typecheck = sorted({a for a in (app_of(p) for p in changed) if a})
    unit, src = {}, {}
    worker = set()
    for p in changed:
        if is_unit_test(p):
            unit.setdefault(app_of(p), set()).add(p)
        elif WORKER_TEST.match(p):
            worker.add(p)
        elif app_of(p) and SOURCE_FILE.search(p) and not PANEL_SPEC.match(p) and "/e2e" not in p:
            src.setdefault(app_of(p), set()).add(p)
    for test, files in reaches.items():
        if not (set(files) & changed_set):
            continue
        if is_unit_test(test) and app_of(test):
            unit.setdefault(app_of(test), set()).add(test)
        elif WORKER_TEST.match(test):
            worker.add(test)
    panel = {p for p in changed if PANEL_SPEC.match(p)} | set(fjson.get("specs") or [])
    return {"typecheck": typecheck, "unit": {a: sorted(t) for a, t in sorted(unit.items())},
            "unit_changed_src": {a: sorted(f) for a, f in sorted(src.items())}, "worker": sorted(worker),
            "panel": sorted(panel), "journeys": sorted(fjson.get("journeys") or [])}


# ------------------------------------------------------------------ git and the repo

def git(*args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout


def runflow_count(text: str, sub: str) -> int:
    return len(re.findall(r"(?:file:|runFlow:)\s*['\"]?(?:[^\s'\"]*/)?" + re.escape(sub) + r"\b", text))


def ios_names(pmap: dict) -> set[str]:
    """The iPhone flows kept in apps/mobile/qa: every flow of an iPhone trial and every sub-flow they run, that no
    Android part runs."""
    import flows_to_check as F
    out = set()
    for files in F.IOS_TRIAL.values():
        for f in files:
            out.add(f)
            out |= F.sub_flows(f)
    return {n for n in out if n not in pmap and (F.QA / n).is_file()}


def ios_callers_of(path: str, ios_qa: set[str] = frozenset()) -> list[str]:
    """The other iPhone flow paths (.maestro/ios and the iPhone flows in apps/mobile/qa) that run `path`."""
    import flows_to_check as F
    name = path.rsplit("/", 1)[1]
    out = []
    for p in sorted(F.MAESTRO_IOS.rglob("*.yaml")) + sorted(F.QA / n for n in ios_qa):
        rel = p.relative_to(F.ROOT).as_posix()
        if rel != path and runflow_count(p.read_text(encoding="utf-8", errors="replace"), name):
            out.append(rel)
    return out


def flow_texts(path: str, rev: str | None = None) -> list[str]:
    """The flow's text and the text of every flow it runs (runFlow / file:, followed), from the working tree, or from
    `rev` when given."""
    import tryout_results as TR
    root = TR.ROOT

    def read(p):
        if rev:
            return git("show", f"{rev}:{p}")
        try:
            with open(os.path.join(root, p), encoding="utf-8", errors="replace") as f:
                return f.read()
        except OSError:
            return ""
    out, seen, todo = [], {path}, [path]
    while todo:
        p = todo.pop(0)
        text = read(p)
        out.append(text)
        for m in TR.RUNFLOW.finditer(text):
            if "${" in m.group(1):
                continue
            rel = os.path.normpath(os.path.join(os.path.dirname(p), m.group(1))).replace(os.sep, "/")
            if rel not in seen:
                seen.add(rel)
                todo.append(rel)
    return out


def code_plan_of_repo(name_status: str, fjson: dict) -> dict:
    """Task 2.2/2.3: the `code` key for this diff; every unit and Worker test file is scanned (tryout_imports)."""
    import tryout_imports
    changed = [ln.split("\t")[-1] for ln in name_status.splitlines()
               if "\t" in ln and ln.split("\t")[0][:1] in ("A", "M", "R")]
    tests = [t for t in git("ls-files", "--", *UNIT_DIRS, "deploy/panel", "deploy/hq", "deploy/mail", "apps/hq/test",
                            "scripts/watch", "scripts/backup").splitlines()
             if is_unit_test(t) or WORKER_TEST.match(t)]
    root = os.path.dirname(os.path.dirname(HERE))
    reaches = {t: tryout_imports.reached(t, root) for t in tests}
    if READS_ALL in reaches:
        reaches[READS_ALL] = set(reaches[READS_ALL]) | read_by_it(changed)
    return code_plan(changed, reaches, fjson)


def main(argv: list[str]) -> int:
    import flows_to_check as F
    import land
    args = argv[1:]

    def opt(name, default=None):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default

    head = opt("--head", "HEAD")
    base = opt("--base") or git("merge-base", "origin/main", head).strip()
    if not base:
        print("::error::tryout_plan: no merge base with origin/main", file=sys.stderr)
        return 1
    name_status = git("diff", "--name-status", f"{base}..{head}")
    paths = [ln.split("\t")[-1] for ln in name_status.splitlines() if "\t" in ln]
    changed = new_and_changed(name_status)
    lane = lane_changed(paths, git("diff", "-U0", f"{base}..{head}", "--", *LANE_TRYOUT_LINE))
    if lane:  # A1.10: the samples join the round (the copy's runner hosts the Android ones, task 1.16 a)
        changed = sorted(set(changed) | set(SAMPLES))
    r = subprocess.run([sys.executable, os.path.join(HERE, "flows_to_check.py"), "--base", base, "--head", head,
                        "--json"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    lines = [ln for ln in (r.stdout or "").splitlines() if ln.startswith("{")]
    fjson = json.loads(lines[-1]) if lines else {}
    affected = list(fjson.get("flows") or [])
    pmap = F.part_map()
    callers = {}
    for path in changed:
        if path.startswith(QA_DIR) and path.count("/") == 3:
            name = path.rsplit("/", 1)[1]
            cs = F.callers_of(name)
            if cs:
                callers[name] = {c: runflow_count((F.QA / c).read_text(encoding="utf-8", errors="replace"), name)
                                 for c in cs}
    tools = sorted(p for p in paths if land.is_phone_tool(p))
    ios_qa = ios_names(pmap)
    ios_callers = {p: ios_callers_of(p, ios_qa) for p in changed}
    is_ios = lambda n: n in ios_qa or (n not in pmap and bool(F.ios_trial_name(n)))  # noqa: E731
    # Task 1.13: today's records (UTC date) and the branch's change key feed `refusal`; --no-history skips the store.
    import datetime as dt
    import tryout_results as TR
    today = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    records = [] if "--no-history" in args else TR.day_records(today)
    change = (land.change_key(base, head) or "") if records else ""
    sha = git("rev-parse", head).strip()

    gym_key = os.environ.get("QA_GYM_KEY", "")

    def refuse(path):
        why = gym_refusal(gym_key, flow_texts(path))
        if why:
            return why
        if not records:
            return None
        kind = "ios" if path.startswith(IOS_DIR) or is_ios(path.rsplit("/", 1)[1]) else "android"
        return refusal(path, TR.file_ids(kind, path, sha), change, records, today)
    out = plan(changed, affected, pmap, callers, tools, ios_callers, F.ios_trial_name,
               ios_affected=list(fjson.get("ios") or []), refuse=refuse, pick_parts=F.pick_parts, is_ios=is_ios)
    steps = {}
    for path in changed:
        steps[path] = hunk_lines(git("diff", "-U0", f"{base}..{head}", "--", path))
    out["changed_steps"] = steps
    out["lane_changed"] = lane
    out["code"] = code_plan_of_repo(name_status, fjson)
    for r in out["refused"]:
        print(f"{r['test']}: {r['why']}", file=sys.stderr)
    print(json.dumps(out))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
