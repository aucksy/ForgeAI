#!/usr/bin/env python3
"""The one try-out gate (R-1099 12a A4.1, A4.8; task 4.3).

Every shared thing calls this module, so they never disagree: the dispatcher (qa_dispatch.py, exits 7, 8, 9), the
landing robot (land.py `state`, a hold) and the pre-push hook (prepush_fast.py, a refusal). For one base and head it
works out the tests the shared thing would run that are new, changed or affected (tryout_plan.py in a throw-away
worktree of head), then asks the try-out store (tryout_results.py) for a clean record of each at this exact version:
the same file ids (tryout_results.file_ids, the function the writer calls), a non-empty change key equal to the
push's (land.change_key: a clean rebase keeps it) and the Maestro pin at head. App key, runner image and runtime are
never compared (review find 4). A test version that went red as a test fault (a faulty record, or a `tests` token on a
docs/qa/test-faults.jsonl row) is refused first (A4.5).

Fail open, backed up: the pre-push lets a push through when the store cannot be read (and says so); the robot and the
dispatcher fail closed.
"""
from __future__ import annotations

import contextlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import tryout_results as TR  # noqa: E402

ROOT = TR.ROOT
WHOLE_NAME = "whole Android run in try-out mode"
CODE_KINDS = ("unit", "worker", "panel", "journey", "typecheck")
ANDROID_SIDES = ["owner", "default"]
IOS_SIDES = ["big", "small"]
SAMPLES_DIR = "/tryout-samples/"
FAULTS = "docs/qa/test-faults.jsonl"
TOKEN = re.compile(r"^(?P<path>[^@\s]+)@(?P<blob>[0-9a-f]{12})$")  # the same as test_faults.py's `tests` check
# copied from openspec_guard.py (12a A4.8); keep the two the same
PREVIEW_YES = re.compile(r"^\s*(?:[-*]\s*)?Preview yes:\s*\"[^\"]+\"", re.M)
PREVIEW_SKIPPED = re.compile(r"^\s*(?:[-*]\s*)?Preview skipped:\s*(.*)$", re.M)
PLAN_TIMEOUT_S = 600


# ------------------------------------------------------------------ pure parts

def _entry(name, test, kind, sides, needs_whole=False):
    return {"name": name, "test": test, "kind": kind, "sides": list(sides), "needs_whole": needs_whole}


def _parts_of(path: str, part_of: dict) -> list[str]:
    v = part_of.get(path)
    if isinstance(v, (list, tuple, set)):
        return [str(x) for x in v] or [path.rsplit("/", 1)[-1].rsplit(".", 1)[0]]
    return [str(v)] if v else [path.rsplit("/", 1)[-1].rsplit(".", 1)[0]]


def entries(plan: dict, scope: str, part_of: dict) -> list[dict]:
    """PURE. One dict per test the shared thing would run that is new, changed or affected: name, test, kind, sides,
    needs_whole. part_of: Android flow path -> its part (or a list of parts, the first one names the entry).

    scope: `android:<parts>` (empty = every Android entry; the whole-run entry is always kept, since a changed shared
    step reaches every part), `ios:<names>` (every iPhone entry), `code` (the 5 code kinds), `all`. The lane samples
    (tryout-samples/) are never entries: the lane check judges them ("Open from build" (14))."""
    android, ios, code = [], [], []
    for path in plan.get("android_flows") or []:
        if SAMPLES_DIR in "/" + path:
            continue
        android.append((_entry(_parts_of(path, part_of)[0], path, "android", ANDROID_SIDES), _parts_of(path, part_of)))
    if plan.get("whole_android"):
        android.append((_entry(WHOLE_NAME, "whole-android", "android", ANDROID_SIDES, True), None))
    for path in list(plan.get("ios_flows") or []) + list(plan.get("whole_ios_sub") or []):
        if SAMPLES_DIR in "/" + path or any(e["test"] == path for e in ios):
            continue
        ios.append(_entry(path.rsplit("/", 1)[-1], path, "ios", IOS_SIDES))
    c = plan.get("code") or {}
    for app in sorted(c.get("unit") or {}):
        code += [_entry(t, t, "unit", [""]) for t in c["unit"][app]]
    code += [_entry(t, t, "worker", [""]) for t in c.get("worker") or []]
    code += [_entry(t, t, "panel", [""]) for t in c.get("panel") or []]
    code += [_entry(j, j, "journey", [""]) for j in c.get("journeys") or []]
    code += [_entry(f"type check {a}", a, "typecheck", [""]) for a in c.get("typecheck") or []]
    if scope.startswith("android:"):
        want = {p.lower() for p in re.split(r"[,\s]+", scope[len("android:"):]) if p}
        return [e for e, parts in android
                if not want or parts is None or any(p.lower() in want for p in parts)]
    if scope.startswith("ios:"):
        return ios
    if scope == "code":
        return code
    if scope == "all":
        return [e for e, _ in android] + ios + code
    raise ValueError(f"unknown scope {scope}")


def missing(entries_: list[dict], records: list[dict], ids_of, change_key: str, maestro: str) -> list[dict]:
    """PURE. The entries with no clean record on every side: Android on owner AND default, iPhone on big AND small, a
    code test once (any profile). A type check is never returned (review find 8: the push's own ci.yml type check is
    its record)."""
    out = []
    for e in entries_:
        if e["kind"] == "typecheck":
            continue
        code = e["kind"] in CODE_KINDS
        ids = ids_of(e)
        m = "" if code else maestro
        clean = [r for r in records if r.get("test") == e["test"] and r.get("verdict") == "clean"
                 and TR.matches(r, ids, change_key, m)]
        if not all(any(code or r.get("profile") == side for r in clean) for side in e["sides"]):
            out.append(e)
    return out


def _row_run(row: dict) -> str:
    runs = row.get("runs")
    if isinstance(runs, list) and runs:
        return str(runs[0])
    return str(row.get("run") or runs or "")


def faulty(entries_: list[dict], faulty_records: list[dict], fault_rows: list[dict], ids_of) -> list[tuple]:
    """PURE. (name, run_id, words) for each entry whose own blob (the first file id, 12 hex) went red as a test fault:
    a faulty record of the same test and blob, or a `<test>@<blob>` token in a fault row's `tests` (words "")."""
    out = []
    for e in entries_:
        ids = ids_of(e)
        if not ids:
            continue
        blob = str(ids[0])[:12]
        hit = next(((e["name"], str(r.get("run_id")), r.get("words") or "") for r in faulty_records
                    if r.get("test") == e["test"] and r.get("blob") == blob), None)
        if hit is None:
            for row in fault_rows:
                for tok in row.get("tests") or []:
                    m = TOKEN.match(str(tok))
                    if m and m.group("path") == e["test"] and m.group("blob") == blob:
                        hit = (e["name"], _row_run(row), "")
                        break
                if hit:
                    break
        if hit:
            out.append(hit)
    return out


def refusal(kind: str, name: str, topic: str = "", run: str = "", family: str = "") -> str:
    """PURE. The exact words of every gate (spec text)."""
    if kind == "try-out":
        return (f"REFUSED (try-out): {name} has no clean try-out for this version. Push this branch to lab/{topic} "
                f"and wait for 'clean'.")
    if kind == "faulty":
        line = (f"REFUSED (faulty version): {name} went red as a test fault in run {run}. Fix the test, try it out "
                f"on lab/, then run it.")
        return line + (f"\nSame word or id in: {family}" if family else "")
    if kind == "preview":
        return (f"REFUSED (Preview): shared phone runs on preview/ wait for his Preview yes. Run a try-out on "
                f"lab/{topic} instead.")
    if kind == "held-tryout":
        return f"held: no clean try-out: {name}"
    if kind == "held-faulty":
        return f"held: faulty version: {name} went red as a test fault in run {run}"
    raise ValueError(f"unknown refusal kind {kind}")


def short_ref(ref: str) -> str:
    """PURE (lean-enforce decision 0 b). The branch name of a full ref: refs/heads/land/x -> land/x."""
    return ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref


def topic_of(ref: str) -> str:
    """PURE. The text after the first `/` of the branch name (land/pick-x and refs/heads/land/pick-x -> pick-x); a
    name with no `/` is its own topic."""
    ref = short_ref(ref)
    return ref.split("/", 1)[1] if "/" in ref else ref


def preview_ok(tasks_text: str, away: bool) -> bool:
    """PURE. His `Preview yes: "<his words>"` line, or (only while he is away) a `Preview skipped:` line."""
    text = tasks_text or ""
    return bool(PREVIEW_YES.search(text)) or bool(away and PREVIEW_SKIPPED.search(text))


def _dedupe(names):
    seen, out = set(), []
    for n in names:
        if n not in seen:
            seen.add(n)
            out.append(n)
    return out


# ------------------------------------------------------------------ glue (git, the plan, the store)

@contextlib.contextmanager
def head_tree(head: str, root: str = ROOT):
    """A throw-away worktree of head, made and removed as land.py `phone_plan` does."""
    wt = os.path.join(os.environ.get("RUNNER_TEMP") or tempfile.gettempdir(),
                      f"tryout-gate-{head[:12]}-{os.getpid()}")
    shutil.rmtree(wt, ignore_errors=True)
    TR._git(root, "worktree", "add", "--quiet", "--detach", wt, head, check=True)
    try:
        yield wt
    finally:
        TR._git(root, "worktree", "remove", "--force", wt)
        shutil.rmtree(wt, ignore_errors=True)


PART_MAP = ("import json, sys; sys.path.insert(0, sys.argv[1]); import flows_to_check as F; "
            "print(json.dumps({k: sorted(v) for k, v in F.part_map().items()}))")


def plan_for(base: str, head: str, wt: str | None = None) -> dict:
    """tryout_plan.py --no-history for base..head inside a worktree of head (head's own copy of the script, so the
    import scan reads head's files; this checkout's copy with FLOWS_ROOT when head has none), plus `part_of`: each
    Android flow path -> its parts (the plan's own parts first). QA_GYM_KEY is set so the "no test-gym key" rule
    never drops a flow from the gate's list, and --no-history so a version refused for 3 rounds today stays in it."""
    if wt is None:
        with head_tree(head) as w:
            return plan_for(base, head, w)
    script_dir = os.path.join(wt, "scripts", "ci")
    if not os.path.isfile(os.path.join(script_dir, "tryout_plan.py")):
        script_dir = HERE
    env = {**os.environ, "FLOWS_ROOT": wt, "QA_GYM_KEY": os.environ.get("QA_GYM_KEY") or "gate"}
    run = dict(cwd=wt, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace",
               timeout=PLAN_TIMEOUT_S)
    r = subprocess.run([sys.executable, os.path.join(script_dir, "tryout_plan.py"), "--base", base, "--head", head,
                        "--no-history"], **run)
    lines = [ln for ln in (r.stdout or "").splitlines() if ln.startswith("{")]
    if r.returncode or not lines:
        raise RuntimeError(f"tryout_plan.py failed on {head[:12]}: {(r.stderr or '').strip()[-300:]}")
    plan = json.loads(lines[-1])
    pm = subprocess.run([sys.executable, "-c", PART_MAP, script_dir], **run)
    if pm.returncode:
        raise RuntimeError(f"part_map failed on {head[:12]}: {(pm.stderr or '').strip()[-300:]}")
    pmap = json.loads(pm.stdout.strip().splitlines()[-1])
    planned = set(plan.get("android_parts") or [])
    part_of = {}
    for path in plan.get("android_flows") or []:
        ps = list(pmap.get(path.rsplit("/", 1)[-1]) or [])
        part_of[path] = sorted(ps, key=lambda p: (p not in planned, p))
    plan["part_of"] = part_of
    return plan


def make_ids_of(plan: dict, head: str, root: str = ROOT):
    """ids_of(entry) for one head: tryout_results.file_ids, the function the writer calls, with the writer's own
    extra files (whole-android: the plan's whole_files; unit, worker, panel and journey: the changed files
    tryout_results.code_inputs gives the writer, so the two keys are equal)."""
    code = plan.get("code") or {}
    cache = {}

    def ids_of(e):
        key = (e["kind"], e["test"])
        if key not in cache:
            k = "whole-android" if e["test"] == "whole-android" else e["kind"]
            extra = None
            if k == "whole-android":
                extra = list(plan.get("whole_files") or [])
            elif k in ("unit", "worker", "panel", "journey"):
                extra = TR.code_inputs([{"test": e["test"], "kind": k}], code)[0]["changed"]
            cache[key] = TR.file_ids(k, e["test"], head, extra, root=root)
        return cache[key]
    return ids_of


def versions(head: str, root: str = ROOT) -> str:
    """Only the Maestro pin at head (image and runtime are never compared, review find 4)."""
    return TR.maestro_pin_at(head, root=root)


def fault_rows(head: str, root: str = ROOT) -> list[dict]:
    """docs/qa/test-faults.jsonl rows at origin/main and at head (a row lands on main as paperwork)."""
    out = []
    for rev in ("origin/main", head):
        for ln in TR._git(root, "show", f"{rev}:{FAULTS}").stdout.splitlines():
            try:
                row = json.loads(ln)
            except ValueError:
                continue
            if isinstance(row, dict) and row.get("tests"):
                out.append(row)
    return out


def family_of(words: str, test: str, wt: str) -> str:
    """Every other flow that looks for the same word or id (selector_check.uses, A6.1)."""
    if not words:
        return ""
    from pathlib import Path
    import selector_check
    flows = {}
    for p in selector_check.all_flows(Path(wt)):
        try:
            with open(os.path.join(wt, p), encoding="utf-8", errors="replace") as f:
                flows[p] = f.read()
        except OSError:
            continue
    return ", ".join(p for p in selector_check.uses(flows, words) if p != test)


def evaluate(base: str, head: str, scope: str, root: str = ROOT):
    """(faulty hits with their family, missing entries). Raises on a git, plan or store error."""
    import land
    with head_tree(head, root) as wt:
        plan = plan_for(base, head, wt)
        es = entries(plan, scope, plan.get("part_of") or {})
        if all(e["kind"] == "typecheck" for e in es):
            return [], []  # nothing waits for a try-out: the store is not read (main, the nightly, an app-only push)
        records = TR.load_records(root=root)
        ids_of = make_ids_of(plan, head, wt)
        hits = faulty(es, [r for r in records if r.get("kind") == "faulty"], fault_rows(head, root), ids_of)
        hits = [(n, run, words, family_of(words, next(e["test"] for e in es if e["name"] == n), wt))
                for n, run, words in hits]
        change_key = land.change_key(base, head, cwd=root) or ""
        miss = missing(es, [r for r in records if r.get("kind") != "faulty"], ids_of, change_key,
                       versions(head, root))
        return hits, miss


def check(base: str, head: str, scope: str, ref: str = "", root: str = ROOT) -> tuple[list[str], int]:
    """(lines, exit): faulty versions first (8, one refusal each), then tests with no clean try-out (7), else
    ([], 0); any store, plan or git error -> (["cannot read try-out results: <error>"], 1)."""
    try:
        hits, miss = evaluate(base, head, scope, root)
    except Exception as e:  # noqa: BLE001 - the callers decide: the pre-push fails open, the rest fail closed
        return [f"cannot read try-out results: {e}"], 1
    if hits:
        return [refusal("faulty", n, run=run, family=fam) for n, run, _w, fam in hits], 8
    if miss:
        return [refusal("try-out", n, topic_of(ref)) for n in _dedupe(e["name"] for e in miss)], 7
    return [], 0


def robot_hold(base: str, head: str, tip: str, root: str = ROOT) -> str | None:
    """The landing robot's hold (A4.3): scope `code` when the tip says Phones-skip: or Fixes red:, else `all`."""
    import land
    tip = tip or ""
    scope = "code" if land.PHONES_SKIP_RE.search(tip) or land.FIXES_RED_RE.search(tip) else "all"
    try:
        hits, miss = evaluate(base, head, scope, root)
    except Exception as e:  # noqa: BLE001 - the robot fails closed
        return f"held: cannot read try-out results: {e}"
    if hits:
        n, run, _w, _f = hits[0]
        return refusal("held-faulty", n, run=run)
    if miss:
        return refusal("held-tryout", ", ".join(_dedupe(e["name"] for e in miss)))
    return None


def prepush(base: str, sha: str, ref: str, root: str = ROOT) -> list[str]:
    """The pre-push gate (A4.4): land/ and main scope `all`, preview/ scope `code`, any other ref no gate; a
    land/release-* push is never gated (review find 9); a store error lets the push through (the robot checks)."""
    import land
    if ref == "refs/heads/main" or ref.startswith("refs/heads/land/"):
        scope = "all"
    elif ref.startswith("refs/heads/preview/"):
        scope = "code"
    else:
        return []
    branch = ref[len("refs/heads/"):]
    if land.is_release_branch(branch):
        return []
    lines, code = check(base, sha, scope, ref=branch, root=root)
    if code == 1:
        print("could not read try-out results; the robot checks again")
        return []
    return lines
