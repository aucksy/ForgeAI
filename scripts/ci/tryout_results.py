#!/usr/bin/env python3
"""Try-out results kept by exact versions (R-1099 12a A1.8, A1.9; tasks 1.13, 1.14 (d), 1.18 (c)).

Store: the orphan branch `tryout-results`, one file per round `results/<YYYY-MM-DD>/<run_id>-<attempt>.json` (a list
of records), so two rounds never edit one file. A push made with the workflow key starts no workflow.

    python3 scripts/ci/tryout_results.py add --records <report json> --run-id <id> --attempt <n> --branch <b>
        --sha <sha> [--date YYYY-MM-DD] [--app-key K] [--maestro V] [--image I] [--runtime R]
        [--minutes <json> | --jobs <jobs api json file>]
        [--whole-android true|false --whole <whole report json> --whole-files <json list>]   (task 1.18 c)
        [--code-plan <the plan's code key, JSON>]   (task 2.8: code records keyed by code_records)
    python3 scripts/ci/tryout_results.py lookup --test <path> --file-ids <json> --app-key <K> --versions <json>

`add` writes the round's file, deletes record files older than 30 days, commits and pushes (up to 3 tries of
`git pull --rebase`). `lookup` fetches the branch one commit deep and prints the newest record whose file ids, app key
and versions (maestro, image, runtime) are all equal, or nothing. `file_ids` is the ONE function the writer and every
gate call, so the two never disagree.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

BRANCH = "tryout-results"
REMOTE_REF = "refs/remotes/origin/tryout-results"
KEYS = ["test", "kind", "profile", "verdict", "faults", "first_step", "file_ids", "app_key", "maestro", "image",
        "runtime", "branch", "sha", "run_id", "round", "minutes", "date"]
KEEP_DAYS = 30
RUNFLOW = re.compile(r"(?:file:|runFlow:)\s*['\"]?([^\s'\"]+\.ya?ml)")
HEX40 = re.compile(r"^[0-9a-f]{40}$")


def _git(root, *args, check=False, input=None):
    r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       input=input)
    if check and r.returncode:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr.strip()[-300:]}")
    return r


# ------------------------------------------------------------------ file ids

def _android_subs(name: str, root: str) -> list[str]:
    import flows_to_check as F
    qa = Path(root) / "apps" / "mobile" / "qa"
    if qa.resolve() == F.QA.resolve():
        return sorted(F.sub_flows(name))
    old_qa, old_subs = F.QA, dict(F._subs)
    F.QA, F._subs = qa, {}
    try:
        return sorted(F.sub_flows(name))
    finally:
        F.QA, F._subs = old_qa, old_subs


def _ios_files(test: str, sha: str, root: str) -> list[str]:
    seen, todo = set(), [test]
    while todo:
        p = todo.pop(0)
        r = _git(root, "show", f"{sha}:{p}")
        if r.returncode:
            continue
        for m in RUNFLOW.finditer(r.stdout):
            sub = m.group(1)
            if "${" in sub:
                continue
            rel = posixpath.normpath(posixpath.join(posixpath.dirname(p), sub))
            if rel not in seen and rel != test:
                seen.add(rel)
                todo.append(rel)
    return sorted(seen)


def _blobs(extra, rev) -> list[str]:
    if isinstance(extra, dict):
        return [extra[k] if isinstance(extra[k], str) and HEX40.match(extra[k]) else rev(k) for k in sorted(extra)]
    return [rev(p) for p in sorted(extra or [])]


def file_ids(kind: str, test: str, sha: str, extra=None, root: str = ROOT) -> list[str]:
    """The git ids a record is keyed on (task 1.13): the test's blob first, then what it runs or reads."""
    def rev(p):
        return _git(root, "rev-parse", f"{sha}:{p}").stdout.strip()

    if kind == "android":
        name = test.rsplit("/", 1)[-1]
        return [rev(test)] + [rev("apps/mobile/qa/" + s) for s in _android_subs(name, root)]
    if kind == "ios":
        return [rev(test)] + [rev(p) for p in _ios_files(test, sha, root)]
    if kind == "whole-android":
        return [rev(p) for p in sorted(extra or [])]
    if kind in ("unit", "worker", "panel"):
        return [rev(test)] + _blobs(extra, rev)
    if kind == "journey":
        return [rev("apps/mobile/qa/run-journeys.sh")] + _blobs(extra, rev)
    if kind == "typecheck":
        return [rev(test)]
    raise ValueError(f"unknown kind {kind}")


# ------------------------------------------------------------------ reading the store

def fetch(root: str = ROOT, depth: int | None = 1) -> bool:
    args = ["fetch", "-q"] + ([f"--depth={depth}"] if depth else []) + ["origin", f"+{BRANCH}:{REMOTE_REF}"]
    return _git(root, *args).returncode == 0


def _read_files(root: str, prefix: str) -> list[dict]:
    names = _git(root, "ls-tree", "-r", "--name-only", REMOTE_REF, "--", prefix).stdout.split()
    out = []
    for n in sorted(names):
        if not n.endswith(".json"):
            continue
        try:
            data = json.loads(_git(root, "show", f"{REMOTE_REF}:{n}").stdout)
        except ValueError:
            continue
        out += [r for r in data if isinstance(r, dict)] if isinstance(data, list) else []
    return out


def day_records(day: str, root: str = ROOT) -> list[dict]:
    """Every record in results/<day>/*.json (empty when the branch or the day is missing)."""
    if not fetch(root):
        return []
    return _read_files(root, f"results/{day}/")


def matches_versions(rec: dict, file_ids_: list[str], app_key: str, versions: dict) -> bool:
    return (list(rec.get("file_ids") or []) == list(file_ids_) and rec.get("app_key") == app_key
            and all(rec.get(k) == versions.get(k) for k in ("maestro", "image", "runtime")))


def lookup(test: str, file_ids_: list[str], app_key: str, versions: dict, root: str = ROOT) -> dict | None:
    if not fetch(root):
        return None
    hits = [r for r in _read_files(root, "results/") if r.get("test") == test
            and matches_versions(r, file_ids_, app_key, versions)]
    hits.sort(key=lambda r: (str(r.get("date")), int(r.get("run_id") or 0)))
    return hits[-1] if hits else None


# ------------------------------------------------------------------ writing

def round_number(earlier, test, branch, run_id) -> int:
    """A1.9: 1 + the DISTINCT run ids among earlier records of the same test on the same branch (one round writes 2
    records per test: owner and default, or big and small)."""
    ids = {str(e.get("run_id")) for e in earlier
           if e.get("test") == test and e.get("branch") == branch and str(e.get("run_id")) != str(run_id)}
    return 1 + len(ids)


def _t(s):
    return dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))


def _mins(a, b):
    return (_t(b) - _t(a)).total_seconds() / 60 if a and b else 0.0


def minutes_from_jobs(jobs: list[dict]) -> dict:
    """A1.9 minutes from the jobs API (the run's jobs list): wait = started_at - created_at; setup = the "Set up ..."
    steps; build = the rest of a build job; tests = the rest of every other job."""
    m = {"build": 0.0, "setup": 0.0, "tests": 0.0, "wait": 0.0}
    for j in jobs:
        m["wait"] += max(0.0, _mins(j.get("created_at"), j.get("started_at")))
        run = max(0.0, _mins(j.get("started_at"), j.get("completed_at")))
        setup = sum(max(0.0, _mins(s.get("started_at"), s.get("completed_at"))) for s in j.get("steps") or []
                    if str(s.get("name", "")).startswith("Set up"))
        m["setup"] += setup
        name = str(j.get("name", ""))
        m["build" if name == "build" or name.endswith("/ build") else "tests"] += max(0.0, run - setup)
    return {k: round(v, 1) for k, v in m.items()}


def build_records(recs: list[dict], *, run_id, branch, sha, date, app_key="", maestro="", image="", runtime="",
                  minutes=None, root: str = ROOT, earlier=()) -> list[dict]:
    out = []
    for r in recs:
        kind = r.get("kind") or "android"
        ids = r.get("file_ids") or file_ids(kind, r["test"], sha, root=root)
        code = kind in CODE_KINDS  # task 2.4: a code record has its own app key and no phone versions
        rec = {"test": r["test"], "kind": kind, "profile": r.get("profile", ""), "verdict": r.get("verdict", ""),
               "faults": int(r.get("faults") or 0), "first_step": r.get("first_step", ""), "file_ids": ids,
               "app_key": r.get("app_key", "") if code else app_key, "maestro": "" if code else maestro,
               "image": "" if code else image, "runtime": "" if code else runtime, "branch": branch,
               "sha": sha, "run_id": int(run_id), "round": round_number(earlier, r["test"], branch, run_id),
               "minutes": dict(minutes or {"build": 0, "setup": 0, "tests": 0, "wait": 0}), "date": date}
        out.append({k: rec[k] for k in KEYS})
    return out


CODE_KINDS = ("typecheck", "unit", "worker", "panel", "journey")


def code_app_key(app: str, sha: str, root: str = ROOT, mobile_key: str = "") -> str:
    """Task 2.4: information only. apps/mobile: the app key of scripts/ci/app_key.py (the code job passes it). Any
    other app or Worker folder: the blob ids of its package-lock.json and tsconfig.json joined by ","; a folder with
    no lock file of its own uses the workspace root's (npm workspaces have one lock), a missing tsconfig gives ""."""
    if app == "apps/mobile":
        return mobile_key

    def rev(p):
        r = _git(root, "rev-parse", f"{sha}:{p}")
        return r.stdout.strip() if r.returncode == 0 else ""
    lock = rev(f"{app}/package-lock.json") or rev("package-lock.json")
    return f"{lock},{rev(app + '/tsconfig.json')}"


def code_records(results: list[dict], sha: str, root: str = ROOT, mobile_key: str = "") -> list[dict]:
    """Task 2.4: the code job's results -> record inputs for build_records/add. A result: {test, kind, verdict,
    faults, first_step, app (apps/mobile, apps/dashboard or the Worker test's folder), changed: the changed files
    it reaches (unit, worker, panel; with vitest only, every changed file of its app) or, for a journey, the changed
    apps/ files}."""
    out = []
    for r in results:
        kind = r["kind"]
        if kind not in CODE_KINDS:
            raise ValueError(f"not a code kind: {kind}")
        extra = None if kind == "typecheck" else list(r.get("changed") or [])
        app = r.get("app") or "/".join(r["test"].split("/")[:2])
        out.append({"test": r["test"], "kind": kind, "profile": "", "verdict": r.get("verdict", ""),
                    "faults": int(r.get("faults") or 0), "first_step": r.get("first_step", ""),
                    "file_ids": file_ids(kind, r["test"], sha, extra, root=root),
                    "app_key": code_app_key(app, sha, root=root, mobile_key=mobile_key)})
    return out


def split_code(recs: list[dict]) -> tuple[list[dict], list[dict]]:
    """(phone records, code records) of a report's records."""
    return ([r for r in recs if r.get("kind") not in CODE_KINDS], [r for r in recs if r.get("kind") in CODE_KINDS])


def code_inputs(recs: list[dict], plan: dict) -> list[dict]:
    """Task 2.8: the report's code records -> code_records inputs, with `app` and `changed` from the plan's code key.
    typecheck: the app folder, no changed files (its key is the app's tree); unit: the changed sources of its app
    (with vitest every changed file of its app, task 2.4); panel: apps/dashboard's; worker and journey: every changed
    source (a Worker test or journey can reach any app)."""
    src = plan.get("unit_changed_src") or {}
    every = sorted({f for v in src.values() for f in v})
    out = []
    for r in recs:
        kind, test = r["kind"], r["test"]
        if kind == "typecheck":
            app, changed = test, []
        elif kind == "panel":
            app, changed = "apps/dashboard", list(src.get("apps/dashboard") or [])
        elif kind == "unit":
            app = "/".join(test.split("/")[:2])
            changed = list(src.get(app) or [])
        elif kind == "worker":
            app, changed = test.rsplit("/", 1)[0] if "/" in test else test, every
        else:
            app, changed = "apps/mobile", every
        out.append(dict(r, app=app, changed=changed))
    return out


def whole_records(whole: list[dict], whole_files, sha, root: str = ROOT) -> list[dict]:
    """Task 1.18 (c): one `whole-android` record per profile of the whole run's report records (`tryout_report.py
    --whole`): "clean" when every flow reads "clean", else `<N> faults found, first at <flow>: <its first fault
    line>` (N = the sum; a flow not clean with no counted fault, such as "not tried (machine)", counts 1). Keyed on the
    blobs of the plan's whole_files. No records for a profile (stage 2 not run) = no record."""
    ids = file_ids("whole-android", "whole-android", sha, whole_files, root=root)
    by_prof: dict[str, list[dict]] = {}
    for r in whole:
        if "/tryout-samples/" in str(r.get("test", "")):
            continue  # the lane samples are judged by the lane check, never by a whole run ("Open from build" (14))
        by_prof.setdefault(r.get("profile", ""), []).append(r)
    out = []
    for prof in sorted(by_prof):
        rs = by_prof[prof]
        bad = [r for r in rs if r.get("verdict") != "clean"]
        if not bad:
            verdict, n, first = "clean", 0, ""
        else:
            n = sum(max(int(r.get("faults") or 0), 1) for r in bad)
            f = bad[0]
            word = "fault" if n == 1 else "faults"
            verdict = f"{n} {word} found, first at {f['test']}: {f.get('first_line') or f.get('verdict', '')}"
            first = f["test"]
        out.append({"test": "whole-android", "kind": "whole-android", "profile": prof, "verdict": verdict,
                    "faults": n, "first_step": first, "file_ids": ids})
    return out


def add(recs: list[dict], *, run_id, attempt, branch, sha, date=None, root: str = ROOT, app_key="", maestro="",
        image="", runtime="", minutes=None, whole_android=False, whole=None, whole_files=None) -> str:
    """Write results/<date>/<run_id>-<attempt>.json on the tryout-results branch and push it. Returns the path."""
    date = date or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    if whole_android and whole:
        recs = list(recs) + whole_records(whole, whole_files, sha, root=root)
    have = fetch(root, depth=None)
    earlier = _read_files(root, "results/") if have else []
    records = build_records(recs, run_id=run_id, branch=branch, sha=sha, date=date, app_key=app_key,
                            maestro=maestro, image=image, runtime=runtime, minutes=minutes, root=root,
                            earlier=earlier)
    rel = f"results/{date}/{run_id}-{attempt}.json"
    cut = (dt.date.fromisoformat(date) - dt.timedelta(days=KEEP_DAYS)).isoformat()
    wt = tempfile.mkdtemp(prefix="tryout-results-")
    shutil.rmtree(wt)
    try:
        if have:
            _git(root, "worktree", "add", "-q", "--detach", wt, REMOTE_REF, check=True)
            _git(wt, "checkout", "-q", "-B", BRANCH, check=True)
        else:
            _git(root, "worktree", "add", "-q", "--detach", wt, check=True)
            _git(wt, "checkout", "-q", "--orphan", BRANCH, check=True)
            _git(wt, "rm", "-rqf", "--cached", ".", check=False)
            for n in os.listdir(wt):
                if n != ".git":
                    p = os.path.join(wt, n)
                    shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
        os.makedirs(os.path.join(wt, "results", date), exist_ok=True)
        with open(os.path.join(wt, rel), "w", encoding="utf-8", newline="\n") as f:
            json.dump(records, f, indent=1)
        _git(wt, "add", rel, check=True)
        res = os.path.join(wt, "results")
        for day in sorted(os.listdir(res)):
            if re.match(r"^\d{4}-\d{2}-\d{2}$", day) and day < cut:
                _git(wt, "rm", "-rq", f"results/{day}", check=True)
        ident = ["-c", "user.name=github-actions[bot]",
                 "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"]
        _git(wt, *ident, "commit", "-q", "-m", f"try-out results {run_id}-{attempt} ({branch})", check=True)
        for i in range(3):
            if _git(wt, "push", "-q", "origin", f"HEAD:refs/heads/{BRANCH}").returncode == 0:
                break
            _git(wt, *ident, "pull", "-q", "--rebase", "origin", BRANCH)
        else:
            raise RuntimeError("could not push the try-out results after 3 tries")
        return rel
    finally:
        _git(root, "worktree", "remove", "--force", wt)
        shutil.rmtree(wt, ignore_errors=True)


# ------------------------------------------------------------------ command line

def _jobs_minutes(path):
    """--jobs <file>: the jobs API answer ({"jobs": [...]} or a list) -> minutes (A1.9); None without it."""
    if not path:
        return None
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    return minutes_from_jobs(data.get("jobs", []) if isinstance(data, dict) else data)


def main(argv: list[str]) -> int:
    args = argv[1:]

    def opt(name, default=None):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default

    if not args or args[0] not in ("add", "lookup"):
        print(__doc__.split("\n\n")[2])
        return 2
    if args[0] == "lookup":
        rec = lookup(opt("--test"), json.loads(opt("--file-ids", "[]")), opt("--app-key", ""),
                     json.loads(opt("--versions", "{}")))
        if rec:
            print(json.dumps(rec))
        return 0
    with open(opt("--records"), encoding="utf-8") as f:
        recs = json.load(f)
    if opt("--code-plan"):
        # task 2.8: code records keyed by their blobs and the changed files they reach (task 2.4)
        phone, code = split_code(recs)
        recs = phone + code_records(code_inputs(code, json.loads(opt("--code-plan") or "{}")), opt("--sha", ""))
    whole = []
    if opt("--whole") and os.path.isfile(opt("--whole")):
        with open(opt("--whole"), encoding="utf-8") as f:
            whole = json.load(f)
    whole_android = opt("--whole-android", "false") == "true"
    if not recs and not (whole_android and whole):
        print("try-out results: no records to keep")
        return 0
    # the whole-android records are made here, so the count line below names them too
    extra = whole_records(whole, json.loads(opt("--whole-files", "[]")), opt("--sha", "")) \
        if whole_android and whole else []
    rel = add(list(recs) + extra, run_id=opt("--run-id"), attempt=opt("--attempt", "1"), branch=opt("--branch", ""),
              sha=opt("--sha", ""), date=opt("--date"), app_key=opt("--app-key", ""), maestro=opt("--maestro", ""),
              image=opt("--image", ""), runtime=opt("--runtime", ""),
              minutes=(json.loads(opt("--minutes")) if opt("--minutes") else _jobs_minutes(opt("--jobs"))))
    print(f"try-out results: {len(recs) + len(extra)} records ({len(extra)} whole-android) in {rel}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
