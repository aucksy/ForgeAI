#!/usr/bin/env python3
"""The quick CI checks, run by git BEFORE every push (R-993, owner 11 Dec 2026: "a fault is closed only when its lock
is built and runs before push").

Why: by 11 Dec 2026 the fault log (docs/qa/test-faults.jsonl) held 14 reds of cause lint-not-run-before-push, 5 of
card-paperwork and 4 of checker-wrong-rule: each a check of ci.yml's `check` job that runs in seconds on the laptop
but was first run in the cloud, after the push, on main. precommit_fast.py (R-898) covered a few of them and was
never wired to anything. This is the lock:

  1. git runs scripts/githooks/pre-push (core.hooksPath=scripts/githooks; set once per clone, see docs/LANDING.md),
     which runs this with git's push lines on stdin.
  2. A push to main: land.py direct-check first (code goes to land/<topic>; only paperwork, or a commit that says
     "Direct to main because: <reason>", goes straight to main). Lock for new-test-not-run-alone: a new test meets
     its first run on a land branch, where a red stops nothing but that branch.
  3. Every quick step of ci.yml's check job, READ FROM ci.yml (so a new quick lint is run here the day it is added):
     each step before "Set up Node" with a run block (left_out() names the few that are not, with the reason), and
     the node-only steps between "Set up Node" and "Install JS dependencies" when node is found. Run on the pushed
     commit with the same range CI uses (base = where it left origin/main). Lines that need the network (git fetch,
     pip install) or cannot fail (`|| true`) are dropped. A dirty tree or a pushed commit that is not HEAD runs in a
     throw-away worktree. A clean result is remembered per (tree, base, these scripts) in the git folder.
  4. Every new or changed test file of the push runs alone: python test files always, node --test and ONE vitest
     file (owner's laptop rule: one small test file, one worker) when node and node_modules are there; the rest is
     named, and land CI runs it before main moves.

Exit 0 = push, 1 = a check failed (each printed), 2 = refused direct push to main. A hook crash prints why and
lets the push through (a broken hook must never trap work), and says so loudly.

Run by hand: python scripts/ci/prepush_fast.py --sha HEAD --ref refs/heads/land/x   (or --plan to list the steps)
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_prepush_fast.py'
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CI = os.path.join(ROOT, ".github", "workflows", "ci.yml")
ZERO = "0" * 40
STEP_TIMEOUT = 300
TEST_TIMEOUT = 120
# Steps of the check job before "Set up Node" that are not run here, with the reason (the self-test needs one).
LEFT_OUT = {
    "Push range (R-929)": "this script works out the same range itself",
}
# Lines dropped from a step: they need the network, or they cannot fail the step.
DROP = re.compile(r"\bgit fetch\b|\bpip install\b|\|\|\s*true\s*$|^\s*echo .*GITHUB_STEP_SUMMARY")


class Unknown(Exception):
    """A ${{ }} expression this script cannot fill: add it to expand()."""


# ---------------------------------------------------------------- reading ci.yml (pure apart from the file read)

def check_steps(path=CI):
    import yaml
    with open(path, encoding="utf-8") as f:
        doc = yaml.safe_load(f)
    return doc["jobs"]["check"]["steps"]


def check_steps_before_node(path=CI):
    out = []
    for s in check_steps(path):
        if s.get("name") == "Set up Node":
            break
        if s.get("run"):
            out.append(s)
    return out


def left_out(path=CI):
    """[(step name, why)] of run steps before Node that are not run here."""
    out = []
    for s in check_steps_before_node(path):
        if s["name"] in LEFT_OUT:
            out.append((s["name"], LEFT_OUT[s["name"]]))
        elif s.get("continue-on-error"):
            out.append((s["name"], "continue-on-error in ci.yml: it only warns, so it never blocks a push"))
    return out


def quick_steps(path=CI):
    """The steps run before push, in ci.yml order."""
    skip = {n for n, _ in left_out(path)}
    out, phase = [], "python"
    for s in check_steps(path):
        name = s.get("name", "")
        if name == "Set up Node":
            phase = "node"
            continue
        if name == "Install JS dependencies":
            break
        if not s.get("run") or name in skip:
            continue
        if phase == "node":
            if not re.fullmatch(r"\s*node scripts/ci/[\w.-]+\.m?js\s*", s["run"]):
                continue
            out.append(dict(s, needs="node"))
        else:
            out.append(dict(s, needs="python"))
    return out


EXPR = re.compile(r"\$\{\{\s*(.*?)\s*\}\}")


def expand(text, ctx):
    """Fill the ${{ }} expressions CI uses in the quick steps. PURE. Unknown = Unknown (the self-test catches a new
    one before it ever reaches a push)."""
    def one(m):
        e = m.group(1)
        if e == "github.sha":
            return ctx["sha"]
        if e == "github.ref":
            return ctx["ref"]
        if e in ("github.event.before", "steps.range.outputs.base || github.event.before", "steps.range.outputs.base"):
            return ctx["base"]
        raise Unknown(e)
    return EXPR.sub(one, text or "")


def script_for(step, sha, base, ref, summary, python):
    """The bash text for one step. PURE."""
    ctx = {"sha": sha, "base": base, "ref": ref}
    lines = []
    for k, v in (step.get("env") or {}).items():
        lines.append(f"export {k}='{expand(str(v), ctx)}'")
    lines.append(f"export GITHUB_STEP_SUMMARY='{summary}' GITHUB_SHA='{sha}' GITHUB_REF='{ref}'")
    lines.append("set -eo pipefail")  # GitHub's own bash flags for a run step
    body = expand(step["run"], ctx)
    for ln in body.splitlines():
        if DROP.search(ln):
            lines.append(re.match(r"\s*", ln).group(0) + ":  # dropped before push: " + ln.strip()[:60])
            continue
        lines.append(re.sub(r"(?<![\w/.-])python3(?=\s)", f'"{python}"', ln))
    return "\n".join(lines) + "\n"


# ---------------------------------------------------------------- pushes and tests alone (pure)

def parse_pushes(text):
    """git's pre-push stdin -> [{sha, ref, remote_sha}] for branch pushes that send a commit. PURE."""
    out = []
    for ln in (text or "").splitlines():
        p = ln.split()
        if len(p) != 4:
            continue
        _, sha, ref, rsha = p
        if sha == ZERO or not ref.startswith("refs/heads/"):
            continue
        out.append({"sha": sha, "ref": ref, "remote_sha": rsha})
    return out


def to_main(ref):
    return ref in ("refs/heads/main", "refs/heads/master")


# F406 part 1 (flaky-fence-honest-results, owner's yes 16 Dec 2026): an unexplained red (verdict UNKNOWN in the fault
# log on origin/main) older than 2 days stops pushes to main and land/ branches until a chat writes its verdict. A push
# that changes the fault log goes through (it settles the row), and so do the pushes land.py exempts from its owed-lock
# hold: release branches and red-main fixes ("Fixes red: <run>" on the tip).
FAULT_LOG = "docs/qa/test-faults.jsonl"


def unknown_hold(ref, main_rows, files, tip_message, today):
    """None, or the refusal line for this push. PURE."""
    import land
    import test_faults as tf
    branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
    if not (to_main(ref) or branch.startswith(land.LAND_PREFIX)):
        return None
    late = tf.overdue_unknowns(main_rows, today)
    if not late or FAULT_LOG in files or land.is_release_branch(branch) or land.FIXES_RED_RE.search(tip_message or ""):
        return None
    return f"Unexplained test reds: {', '.join(late)}. Write a verdict in docs/qa/test-faults.jsonl first."


def id_clash(ref, main_rows, pushed_rows, files):
    """None, or the refusal line when a push to land/ or main changes the fault log and its numbers clash with
    main's (machine-wait). PURE."""
    import land
    import test_faults as tf
    branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
    if not (to_main(ref) or branch.startswith(land.LAND_PREFIX)) or FAULT_LOG not in files:
        return None
    probs = tf.id_problems(pushed_rows, main_rows)
    if not probs:
        return None
    return (f"prepush_fast: the push of {ref} is stopped: the fault log's numbers clash with main's.\n  "
            + "\n  ".join(probs))


PY_TEST = re.compile(r"^scripts/(.*/)?test_[^/]+\.py$")
NODE_TEST = re.compile(r"^(deploy|scripts|apps/hq/test)/.*\.test\.mjs$")
VITEST = re.compile(r"^apps/(mobile|dashboard)/.*\.test\.tsx?$")


def alone_plan(files, has_node, has_modules):
    """Which new or changed test files run alone here: {"run": [{kind, file}], "left": [files land CI runs]}. PURE."""
    run, left, vitest = [], [], 0
    for f in files:
        if PY_TEST.match(f):
            run.append({"kind": "python", "file": f})
        elif NODE_TEST.match(f):
            (run.append({"kind": "node", "file": f}) if has_node and has_modules else left.append(f))
        elif VITEST.match(f):
            if has_node and has_modules and vitest == 0:
                run.append({"kind": "vitest", "file": f})
                vitest += 1
            else:
                left.append(f)
    return {"run": run, "left": left}


# ---------------------------------------------------------------- doing it

def git(*args, cwd=ROOT, timeout=60):
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       timeout=timeout)
    return r.stdout.strip() if r.returncode == 0 else ""


def find_bash():
    """git's own bash (never WSL's C:\\Windows\\System32\\bash.exe)."""
    if os.name != "nt":
        return shutil.which("bash") or "/bin/bash"
    ex = git("--exec-path").replace("/", os.sep)
    if ex:
        base = ex
        for _ in range(4):
            base = os.path.dirname(base)
            for cand in (os.path.join(base, "bin", "bash.exe"), os.path.join(base, "usr", "bin", "bash.exe")):
                if os.path.isfile(cand):
                    return cand
    return shutil.which("bash") or "bash"


def find_node():
    n = shutil.which("node")
    if n:
        return n
    cand = os.path.join(os.environ.get("LOCALAPPDATA", ""), "nodejs", "node.exe")
    return cand if os.path.isfile(cand) else ""


def posix(p):
    """A Windows path as git bash reads it."""
    if os.name == "nt" and re.match(r"^[A-Za-z]:", p):
        return "/" + p[0].lower() + p[2:].replace("\\", "/")
    return p


SLOW_S = 30
# R-997: a step that took over HEAVY_S seconds here last time is left to land CI on every push (owner rule: nothing
# heavy runs on this laptop). Code pushes go to land/<topic>, where a red stops only that branch. A skip does not
# refresh the time, so a heavy step stays skipped; a new step has no time yet and runs (and is measured) once.
HEAVY_S = 60
WORKERS = 4


# F406 part 3 (faster-check, R-1068): a step always runs before the push when the push changes a file it reads, whatever
# its time here, so a notes push never reaches main past the check that reads it (16 Dec 2026: a wrong fault-log row
# did, inside a step the laptop leaves to land CI). Keys are ci.yml step names (test_prepush_fast.py pins them).
READS = {
    "Test-fault log rows are valid (R-928)": ("docs/qa/test-faults.jsonl",),
    "Live claims match the store": ("docs/OWNER-INBOX.md", "docs/release/store-truth.json"),
    "No Gaps card check": ("docs/changes/",),
    "Stale-test guards (R-1050)": ("docs/qa/fixed-dates-allow.json",),
}
# Paperwork a quick step's own script names but whose change cannot turn that step red. With READS this covers every
# docs/ path those scripts name (test_prepush_fast.py checks it, so a new one is a choice: READS or here, with why).
NAMED_NOT_READ = {
    # ci_scope.py's READ_BY_CODE list: the guard reads the code that opens these files, not the files.
    "Build-check scope guard (R-887)": ("docs/",),
    # release.py writes and reads the landing pause file only while a release runs; this step runs its tests.
    "Release-speed scripts and the release-ready count (R-898)": ("docs/LAND-PAUSED.md",),
}
# A step that reads a changed file still runs whatever its time here, up to this many seconds; a slower one is left to
# land CI with a note, so a stuck step never holds a push for minutes (plan review B8).
READS_CAP_S = 120


def covers(paths, files):
    """PURE. True when one of `files` is one of `paths` (a path ending in / covers its whole folder)."""
    return any(f == r or (r.endswith("/") and f.startswith(r)) for f in files for r in paths)


def reads_changed(name, files):
    """PURE. True when `files` (the push's changed paths) holds a file the step `name` reads (READS)."""
    return covers(READS.get(name, ()), files)


def pick_steps(steps, times, paper, node, files=()):
    """(steps to run, [(name, why) skipped and printed], [names skipped for no node]). PURE."""
    todo, notes, no_node = [], [], []
    for s in steps:
        took = times.get(s["name"], 0)
        if s["needs"] == "node" and not node:
            no_node.append(f"{s['name']} (node not found)")
        elif reads_changed(s["name"], files) and took <= READS_CAP_S:
            todo.append(s)  # the push changes what it reads: never left to land CI for its time alone
        elif reads_changed(s["name"], files):
            notes.append((s["name"], f"left to land CI: it reads a file this push changes, but took {took:.0f} s here "
                                     f"last time (over {READS_CAP_S} s)"))
        elif took > HEAVY_S:
            notes.append((s["name"], f"left to land CI: took {took:.0f} s here last time"))
        elif paper and took > SLOW_S:
            notes.append((s["name"], "paperwork only; it reads no paperwork"))
        else:
            todo.append(s)
    return todo, notes, no_node


def times_path():
    return os.path.join(os.path.dirname(cache_path()), "prepush-times.json")


def load_times():
    try:
        with open(times_path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def paper_only(files):
    """Every changed file is paperwork no check reads (ci_scope.is_paper: its guard proves docs read by code are not
    paper), so a slow lint cannot change its answer. Quick steps still run (card check, fault-log check)."""
    sys.path.insert(0, HERE)
    import ci_scope
    return bool(files) and all(ci_scope.is_paper(f) for f in files)


def clean_env(node=""):
    """The environment for the checks: git sets GIT_DIR, GIT_INDEX_FILE and more for its hooks, and a check that makes
    its own little repo (test_release_speed, test_land) would then write into THIS repo's index. Drop them all."""
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith("GIT_")}
    env["PYTHONIOENCODING"] = "utf-8"
    if node:
        env["PATH"] = os.path.dirname(node) + os.pathsep + env.get("PATH", "")
    return env


def is_python_test(path, text):
    """test_faults.py is a tool, not a test: a python test file holds unittest or pytest tests."""
    return bool(re.search(r"^\s*(import (unittest|pytest)|from (unittest|pytest)\b)", text, re.M))


def run_capture(cmd, cwd, env, timeout):
    """(returncode, output) or (None, '') on timeout. On Windows a timeout kills the whole process tree (bash and the
    python it started), else the open pipes would keep the call waiting with no limit."""
    flags = subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0
    p = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                         encoding="utf-8", errors="replace", creationflags=flags, start_new_session=os.name != "nt")
    try:
        out, _ = p.communicate(timeout=timeout)
        return p.returncode, out or ""
    except subprocess.TimeoutExpired:
        if os.name == "nt":
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
        else:
            import signal
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except OSError:
                p.kill()
        try:
            p.communicate(timeout=10)
        except subprocess.TimeoutExpired:
            pass
        return None, ""


def run_steps(work, sha, base, ref, python, node, files=()):
    """Every quick step, WORKERS at a time (each is its own small python process). Steps that took over HEAVY_S
    seconds last time are left to land CI, and on a paperwork-only push steps over SLOW_S too (both named)."""
    from concurrent.futures import ThreadPoolExecutor
    problems, skipped = [], []
    bash = find_bash()
    times = load_times()
    paper = paper_only(list(files))
    fd, summary = tempfile.mkstemp(prefix="prepush-summary-", suffix=".md")
    os.close(fd)
    env = clean_env(node)
    todo, notes, no_node = pick_steps(quick_steps(os.path.join(work, ".github", "workflows", "ci.yml")), times,
                                      paper, node, list(files))
    skipped.extend(no_node)
    for name, why in notes:
        print(f"  skip        {name} ({why})", flush=True)

    def one(s):
        text = script_for(s, sha, base, ref, posix(summary), posix(python))
        t0 = time.time()
        rc, out = run_capture([bash, "-c", text], work, env, STEP_TIMEOUT)
        return s, (None if rc is None else (rc, out)), time.time() - t0

    try:
        with ThreadPoolExecutor(max_workers=WORKERS) as ex:
            for s, r, took in ex.map(one, todo):
                times[s["name"]] = round(took, 1)
                if r is None:
                    print(f"  RED {took:5.1f}s  {s['name']} (over {STEP_TIMEOUT} s)", flush=True)
                    problems.append(f"{s['name']}: took over {STEP_TIMEOUT} s on this laptop")
                    continue
                rc, out = r
                print(f"  {'ok ' if rc == 0 else 'RED'} {took:5.1f}s  {s['name']}", flush=True)
                if rc != 0:
                    tail = out.strip().splitlines()[-25:]
                    problems.append(f"{s['name']} (ci.yml would fail on it):\n      " + "\n      ".join(tail))
        try:
            with open(times_path(), "w", encoding="utf-8") as f:
                json.dump(times, f)
        except OSError:
            pass
    finally:
        try:
            os.remove(summary)
        except OSError:
            pass
    return problems, skipped


def run_alone(work, files, python, node):
    has_modules = os.path.isdir(os.path.join(work, "node_modules"))
    plan = alone_plan(files, bool(node), has_modules)
    problems = []
    env = clean_env(node)
    for t in plan["run"]:
        f = t["file"]
        if t["kind"] == "python":
            try:
                with open(os.path.join(work, f), encoding="utf-8", errors="replace") as fh:
                    if not is_python_test(f, fh.read()):
                        continue
            except OSError:
                continue
            cmd = [python, "-m", "unittest", "discover", "-s", os.path.dirname(f), "-p", os.path.basename(f)]
            cwd = work
        elif t["kind"] == "node":
            cmd, cwd = [node, "--test", f], work
        else:
            app = f.split("/")[1]
            cmd = [node, os.path.join(work, "node_modules", "vitest", "vitest.mjs"), "run",
                   f.split("/", 2)[2], "--no-file-parallelism"]
            cwd = os.path.join(work, "apps", app)
        rc, text = run_capture(cmd, cwd, env, TEST_TIMEOUT)
        ok = rc == 0
        out = text.strip().splitlines()[-20:] if rc is not None else [f"took over {TEST_TIMEOUT} s"]
        print(f"  {'ok ' if ok else 'RED'} alone  {f}", flush=True)
        if not ok:
            problems.append(f"new or changed test {f} fails on its own:\n      " + "\n      ".join(out))
    return problems, plan["left"]


def cache_path():
    common = git("rev-parse", "--git-common-dir")
    if common and not os.path.isabs(common):
        common = os.path.join(ROOT, common)
    return os.path.join(common or tempfile.gettempdir(), "prepush-clean.json")


def cache_key(sha, base, work, ref=""):
    tree = git("rev-parse", f"{sha}^{{tree}}")
    me = b""
    for p in (os.path.join(work, "scripts", "ci", "prepush_fast.py"), os.path.join(work, ".github", "workflows", "ci.yml")):
        try:
            with open(p, "rb") as f:
                me += f.read()
        except OSError:
            pass
    return hashlib.sha1((tree + base + ref).encode() + me).hexdigest()


def cached(key):
    try:
        with open(cache_path(), encoding="utf-8") as f:
            return key in json.load(f)
    except (OSError, ValueError):
        return False


def remember(key):
    try:
        with open(cache_path(), encoding="utf-8") as f:
            keys = json.load(f)
    except (OSError, ValueError):
        keys = []
    keys = ([key] + [k for k in keys if k != key])[:200]
    with open(cache_path(), "w", encoding="utf-8") as f:
        json.dump(keys, f)


def check_push(p, python, node, fetch=True):
    sha, ref = p["sha"], p["ref"]
    print(f"prepush_fast (R-993): {ref[len('refs/heads/'):]} at {sha[:12]}", flush=True)
    if fetch:
        try:
            subprocess.run(["git", "fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"],
                           cwd=ROOT, capture_output=True, timeout=20)
        except subprocess.TimeoutExpired:
            print("  (could not fetch main in 20 s: using the local copy of origin/main)")
    base = git("merge-base", "refs/remotes/origin/main", sha) or git("rev-parse", f"{sha}~1")
    if to_main(ref):
        dbase = p["remote_sha"] if p["remote_sha"] != ZERO else base
        r = subprocess.run([python, os.path.join(HERE, "land.py"), "direct-check", "--base", dbase, "--head", sha],
                           cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           env=clean_env())
        if r.returncode != 0:  # 2 = refused; anything else = it could not judge, so main is not risked either
            print((r.stdout + "\n" + r.stderr).strip()[-3000:])
            if r.returncode != 2:
                print("prepush_fast: the direct-to-main check could not run (above); the push to main is stopped. "
                      "Push to land/<topic> instead.")
            return 2
    files = [f for f in git("diff", "--name-only", "--diff-filter=AMR", f"{base}..{sha}").splitlines() if f]
    try:
        import test_faults as tf
        main_rows = tf.load(git("show", f"refs/remotes/origin/main:{FAULT_LOG}"))
        today = time.strftime("%Y-%m-%d", time.gmtime())
        hold = unknown_hold(ref, main_rows, files, git("log", "-1", "--format=%B", sha), today)
        if not hold and FAULT_LOG in files:  # machine-wait: a number main holds for another fault stops the push
            hold = id_clash(ref, main_rows, tf.load(git("show", f"{sha}:{FAULT_LOG}")), files)
    except ValueError as e:  # a broken fault log is the check job's to report; it never traps the push here
        hold = None
        print(f"  (could not read {FAULT_LOG} on origin/main: {e})")
    if hold:
        print(hold)
        return 1
    head = git("rev-parse", "HEAD")
    dirty = git("status", "--porcelain", "--untracked-files=no")
    work, tmp = ROOT, None
    if head != sha or dirty:
        tmp = tempfile.mkdtemp(prefix="prepush-")
        os.rmdir(tmp)
        if not git("worktree", "add", "--detach", "--quiet", tmp, sha) and not os.path.isdir(tmp):
            print("  could not make a clean copy of the pushed commit; checks skipped (land CI still runs them)")
            return 0
        work = tmp
    try:
        key = cache_key(sha, base, work, ref)
        problems, skipped = [], []
        if cached(key):
            print("  quick checks: already clean for this exact tree and range")
        else:
            problems, skipped = run_steps(work, sha, base, ref, python, node, files)
        aprob, left = run_alone(work, files, python, node)
        problems += aprob
        if skipped:
            print("  not run here (land CI runs them): " + "; ".join(skipped))
        if left:
            print("  new or changed tests not run alone here (land CI runs them before main moves): " + ", ".join(left))
        if problems:
            print("\nprepush_fast (R-993): the push is stopped; ci.yml would fail on these. Fix them, commit, push again:")
            print("\n".join(f"- {x}" for x in problems))
            return 1
        if not skipped:
            remember(key)
        print("prepush_fast (R-993): clean", flush=True)
        return 0
    finally:
        if tmp:
            git("worktree", "remove", "--force", tmp, timeout=120)


def python_with_yaml():
    try:
        import yaml  # noqa: F401
        return sys.executable
    except ImportError:
        return ""


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001 an old Python prints as before
        pass
    if "--plan" in argv:
        for s in quick_steps():
            print(f"{s['needs']:6} {s['name']}")
        for n, why in left_out():
            print(f"left   {n}: {why}")
        return 0
    python = python_with_yaml()
    if not python:
        print("prepush_fast (R-993): this Python has no pyyaml; run: python -m pip install pyyaml (the push is stopped)")
        return 1
    if "--sha" in argv:
        sha = git("rev-parse", argv[argv.index("--sha") + 1])
        ref = argv[argv.index("--ref") + 1] if "--ref" in argv else "refs/heads/land/manual"
        pushes = [{"sha": sha, "ref": ref, "remote_sha": ZERO}]
    else:
        pushes = parse_pushes(sys.stdin.read())
    node = find_node()
    worst = 0
    for p in pushes:
        worst = max(worst, check_push(p, python, node, fetch="--no-fetch" not in argv))
    return worst


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # noqa: BLE001 a broken hook must be seen, never trap the push
        print(f"prepush_fast (R-993) CRASHED, push allowed: {type(e).__name__}: {e}. Fix scripts/ci/prepush_fast.py.")
        sys.exit(0)
