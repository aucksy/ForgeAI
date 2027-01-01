#!/usr/bin/env python3
"""The quick checks in the cloud instead of on the laptop (F614; owner, 24 Dec 2026: "if you do believe the quick
cloud checks will be faster, go ahead ... if you can decrease the load on the laptop, I'm happy").

Why: on 24 Dec 2026 the checks before a push took 4 to 25 minutes on the full laptop, one push at a time for five
chats; the same checks take about a minute on a cloud machine. R-993 put them before the push because a fault of
seconds was found only inside the whole round. That stays: a commit is still checked BEFORE it goes to land/.

  1. python scripts/ci/quick_check.py <topic>      pushes HEAD to check/<topic> (and nowhere else; with --to try, build
     or lab: check/try/<topic> and so on, because a few checks are stricter there than for land/). The laptop hook
     checks only that the branch is not behind main (behind_main.py); no phone, no Mac, no build starts.
  2. .github/workflows/quick-check.yml runs `prepush_fast.py --cloud <topic>` there: the laptop's own check_push(),
     as for a push to land/<topic> (or try/, build/, lab/), but strict (a crash, a time-out or an unknown range is red). When it is clean it
     prints a note with the commit and the base it was checked on.
     Beside it, on a second machine, run all unit tests of the member app when the change can touch them (29 Dec 2026);
     the run is green only when both are.
  3. This prints PASS and the push command, or what failed. It never pushes to land/ itself: the chat types that push,
     so every laptop guard that reads push commands still sees it.
  4. On that push the hook (prepush_fast.check_push) asks missing_proof(): only a green newest quick check of this exact
     commit on this exact base, made for this kind of branch, skips the local steps. Red, cancelled, running, another
     commit, an old base, another kind, no internet, no gh: the checks run on the laptop, as before. A push to main or a release branch never uses it.

THE REPOSITORY IS PUBLIC, and so is check/. A fix that must stay secret until it is live does not go here.

Run it in the background (it only sleeps between looks). Exit 0 = PASS, 1 = red, 2 = not pushed, 3 = no answer.
    python scripts/ci/quick_check.py <topic> [--to land|try|build|lab] [--then ci.yml,wear-build.yml]
        --then (TF-526): on a PASS, and only then, start these big checks on the same commit. On 28 Dec 2026 a big
        check of 18 minutes was started by hand before the quick answer was read, and went red on five small rules.
    python scripts/ci/quick_check.py --report [YYYY-MM-DD]      minutes of each upload of a day, laptop and cloud
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_quick_check.py'
"""
from __future__ import annotations

import json
import os
import re
import shutil
import statistics
import subprocess
import sys
import time
from datetime import datetime

REPO = "aucksy/ForgeAI"
WORKFLOW = ".github/workflows/quick-check.yml"
JOB = "quick"
CHECK = "check/"
HEADS = "refs/heads/"
TARGETS = ("land/", "try/", "build/", "lab/")
TITLE = "quick-check proof"
NOTE = re.compile(r"^sha=([0-9a-f]{40}) base=([0-9a-f]{40})$")
TOPIC = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]*$")
NEVER = "the unchanged browser tests, the member app's unit tests in other time zones, the phone tests and the builds"
GIVE_UP = 27 * 60  # seconds without an answer: longer than the job's own limit (25 minutes)
BROWSER_TEST = re.compile(r"^apps/dashboard/(e2e/[A-Za-z0-9._-]+\.spec\.(?:mjs|ts))$")
BIG = ("ci.yml", "wear-build.yml")  # what --then may start: no phone round, no Mac, no build that is sent out
BROWSER_MAX = 5  # changed browser test files that run on their own
HELP_TEXTS = "deploy/panel/helpArticles.js"
HELP_COUNT = """const [f, t] = process.argv.slice(1); const { readFileSync } = await import('node:fs');
const { pathToFileURL } = await import('node:url'); const { ALL_HELP_ARTICLES: A } = await import(pathToFileURL(f).href);
const limit = (n) => Number(readFileSync(t, 'utf8').match(new RegExp('const ' + n + ' = ([0-9]+);'))[1]);
const words = (s) => s.trim().split(/\\s+/).filter(Boolean).length;
console.log(JSON.stringify({ chars: A.reduce((n, a) => n + a.text.length, 0), max: limit('MAX_TOTAL_CHARS'),
  long: A.filter((a) => words(a.text) > limit('MAX_WORDS')).map((a) => a.id) }));"""
LOG = os.environ.get("MU_UPLOAD_LOG") or "D:/Brain/Projects/mettleup-manager/upload-log.jsonl"


# ---------------------------------------------------------------- the proof (read by the hook)

def may_use_proof(ref):
    """PURE. Which pushes may skip the local steps on a green quick check. Never main, never a release branch."""
    if not ref.startswith(HEADS):
        return False
    branch = ref[len(HEADS):]
    return branch.startswith(TARGETS) and not branch.startswith("land/release")


def check_branch(to, topic):
    """PURE. The check/ branch for a push to <to><topic>."""
    return CHECK + ("" if to == "land/" else to) + topic


def pushed_as(branch):
    """PURE. The branch that a check/ branch stands for: check/x -> land/x, check/lab/x -> lab/x; None = no check/ branch,
    or a release (never checked for a skip)."""
    if not branch.startswith(CHECK):
        return None
    topic = branch[len(CHECK):]
    target = topic if topic.startswith(TARGETS[1:]) else "land/" + topic
    return target if may_use_proof(HEADS + target) else None


def kind_of(branch):
    """PURE. 'land/', 'try/', 'build/', 'lab/' or None. A check for one kind is no proof for another: for land/ the check
    only lists the journeys that a change reaches (the landing robot runs them); for the others it is red on them."""
    return next((t for t in TARGETS if (branch or "").startswith(t)), None)


def proof_note(sha, base):
    return f"::notice title={TITLE}::sha={sha} base={base}"


def gh_path():
    """gh, also when the hook's PATH does not hold it."""
    found = shutil.which("gh")
    if found:
        return found
    cand = os.path.join(os.environ.get("ProgramFiles", ""), "GitHub CLI", "gh.exe")
    return cand if os.path.isfile(cand) else "gh"


def gh_text(path, timeout=20):
    def ask(*more):
        return subprocess.run([gh_path(), "api", *more, path], capture_output=True, text=True, encoding="utf-8",
                              errors="replace", timeout=timeout)
    r = ask()
    if r.returncode != 0 and "escape sequences" in r.stderr:  # a log with coloured text (vitest); failed_part cuts them
        r = ask("--allow-escape-sequences")
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout).strip()[-200:] or f"gh error {r.returncode}")
    return r.stdout


def gh(path):
    return json.loads(gh_text(path))


def newest_run(sha, kind, get=gh):
    """The newest quick check of exactly this commit for this kind of branch, or None."""
    runs = get(f"repos/{REPO}/actions/runs?head_sha={sha}&per_page=100")["workflow_runs"]
    mine = [r for r in runs
            if r.get("head_sha") == sha and r.get("event") == "push"
            and str(r.get("path") or "").split("@")[0] == WORKFLOW
            and kind and kind_of(pushed_as(str(r.get("head_branch") or ""))) == kind
            and (r.get("head_repository") or {}).get("full_name") == REPO]
    return max(mine, key=lambda r: (r["created_at"], r["id"]), default=None)


def run_jobs(run, get=gh):
    return get(f"repos/{REPO}/actions/runs/{run['id']}/jobs?per_page=100")["jobs"]


def quick_job(run, get=gh):
    return next((j for j in run_jobs(run, get) if j.get("name") == JOB), None)


def missing_proof(sha, base, kind, get=gh):
    """(None, run id) when a green quick check proves this commit on this base for this kind of branch, else (why not,
    None). Never raises: whatever goes wrong here means the checks run on the laptop."""
    try:
        run = newest_run(sha, kind, get)
        if run is None:
            return f"no quick check of this commit for {kind}", None
        if run.get("status") != "completed":
            return f"quick check {run['id']} still runs", None
        if run.get("conclusion") != "success":
            return f"quick check {run['id']} is {run.get('conclusion')}", None
        job = quick_job(run, get)
        if job is None or job.get("conclusion") != "success":
            return f"quick check {run['id']} has no green '{JOB}' job", None
        notes = [NOTE.match(str(a.get("message") or "").strip())
                 for a in get(f"repos/{REPO}/check-runs/{job['id']}/annotations?per_page=100")
                 if a.get("title") == TITLE]
        proofs = [m.groups() for m in notes if m]
        if (sha, base) in proofs:
            return None, run["id"]
        if any(s == sha for s, _ in proofs):
            return f"quick check {run['id']} started from another point of main", None
        return f"quick check {run['id']} left no proof for this commit", None
    except Exception as e:  # noqa: BLE001 no answer is never a yes
        return f"GitHub gave no answer ({type(e).__name__}: {str(e)[:120]})", None


# ---------------------------------------------------------------- the upload log (this laptop only)

def log_row(**row):
    """One line in the upload log. Only where the log's folder exists; it never stops a push."""
    try:
        if os.path.isdir(os.path.dirname(LOG)):
            with open(LOG, "a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps(row) + "\n")
    except OSError:
        pass


def uploads(rows, up_at):
    """PURE. [(branch, minutes, 'laptop'|'cloud', 'up'|'refused')] from log rows, oldest first. A cloud upload starts at
    the first check/ push of its commit. up_at(row) = when GitHub had it (seconds), or None: then the end of the checks."""
    first = {}
    for r in rows:
        if r["branch"].startswith(CHECK):
            first[r["sha"]] = min(r["start"], first.get(r["sha"], r["start"]))
    out = []
    for r in sorted(rows, key=lambda r: r["start"]):
        if r["branch"].startswith(CHECK) and r["result"] == "clean":
            continue  # half an upload: its second push is the row that counts
        start = first.get(r["sha"], r["start"]) if r["where"] == "cloud" else r["start"]
        end = (up_at(r) if r["result"] == "clean" else None) or r["end"]
        out.append((r["branch"], round((end - start) / 60, 1), r["where"],
                    "up" if r["result"] == "clean" else "refused"))
    return out


def arrived(row, get=gh):
    """When GitHub had this push: the start of its first run on that branch, or None (a branch that starts nothing)."""
    try:
        runs = get(f"repos/{REPO}/actions/runs?head_sha={row['sha']}&per_page=100")["workflow_runs"]
        t = [datetime.fromisoformat(r["created_at"].replace("Z", "+00:00")).timestamp() for r in runs
             if r.get("head_branch") == row["branch"] and r.get("event") == "push"]
        return min((x for x in t if x >= row["start"]), default=None)
    except Exception:  # noqa: BLE001
        return None


def report(day):
    try:
        with open(LOG, encoding="utf-8") as f:
            rows = [json.loads(ln) for ln in f if ln.strip()]
    except OSError:
        rows = []
    rows = [r for r in rows if time.strftime("%Y-%m-%d", time.localtime(r["start"])) == day]
    out = uploads(rows, arrived)
    print("| Branch | Minutes | Checked on | Result |\n|---|---|---|---|")
    for b, m, w, res in out:
        print(f"| {b} | {m} | {w} | {res} |")
    for w in ("laptop", "cloud"):
        ups = [m for _, m, x, res in out if x == w and res == "up"]
        refused = sum(1 for _, _, x, res in out if x == w and res == "refused")
        print(f"{w}: {len(ups)} up"
              + (f", middle {statistics.median(ups)} minutes, longest {max(ups)}" if ups else "")
              + f"; {refused} refused")
    return 0


# ---------------------------------------------------------------- the command

def git(*args):
    r = subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"git {args[0]}: {r.stderr.strip()[-300:]}")
    return r.stdout.strip()


def failed_part(log):
    """PURE. The parts of the job's log that name the faults (the times in front of each line and the colours are cut):
    the end of each red step before the quick checks (the gym panel's), then the faults of the quick checks."""
    log = re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", log)
    lines = [re.sub(r"^\ufeff?\d{4}-\d\d-\d\dT[\d:.]+Z ", "", ln) for ln in log.splitlines()]
    at = next((i for i, ln in enumerate(lines) if "the push is stopped" in ln or "CRASHED" in ln), None)
    steps, start = [], 0
    for i, ln in enumerate(lines[:at]):
        if ln.startswith("##[error]Process completed"):
            steps += lines[max(start, i - 40):i + 1]
            start = i + 1
    if at is not None:
        # Not the first "##[error]": GitHub writes a step's own "::error::" line like that too, and it names a fault.
        end = next((i for i in range(at, len(lines)) if lines[i].startswith("##[error]Process completed")), len(lines))
        more = [f"({end - at - 120} more lines are in the run's log)"] if end - at > 120 else []
        return "\n".join(steps + lines[at:end][:120] + more)
    if steps:
        return "\n".join(steps)
    err = next((i for i, ln in enumerate(lines) if ln.startswith("##[error]")), len(lines))
    return "\n".join(lines[max(0, err - 30):err + 1])


def browser_tests(files):
    """PURE. (the changed browser test files that run alone, the ones over the limit), as paths inside apps/dashboard.
    27 Dec 2026, asked by the Admin chat: 5 whole runs of 20 to 35 minutes went red on a new test that never ran alone."""
    mine = [m.group(1) for m in map(BROWSER_TEST.match, files) if m]
    return mine[:BROWSER_MAX], mine[BROWSER_MAX:]


def not_run(steps, files=()):
    """PURE. What a quick check did not test, in one text: the parts it never runs, and the ones this change skipped."""
    skipped = [s["name"] for s in steps or [] if s.get("conclusion") == "skipped" and "(" in s.get("name", "")
               and s["name"].startswith(("Typecheck", "Unit tests"))]
    left = browser_tests(files)[1]
    return ((f"NOT RUN, and changed by you: {', '.join(left)}. Run them alone before the big check.\n" if left else "")
            + f"NOT RUN here: {NEVER}. The big check runs them (a push to build/ or land/)."
            + (f"\nSkipped, because no file of that part changed: {', '.join(skipped)}." if skipped else ""))


def help_fault(got):
    """PURE. Why these help texts would turn the panel server's tests red, or "" when they fit."""
    out = []
    if got["chars"] >= got["max"]:
        out.append(f"all help texts together have {got['chars']:,} letters; the limit is fewer than {got['max']:,}")
    if got["long"]:
        out.append(f"too many words in: {', '.join(got['long'])}")
    return "; ".join(out)


def help_texts(root="."):
    """The length of the help texts in this folder, counted by the file itself; None when this laptop cannot count.
    30 Dec 2026 (TF-614): a join brought the texts of two branches to one letter too many, and a cloud check went red."""
    node = shutil.which("node") or os.path.join(os.environ.get("LOCALAPPDATA", ""), "nodejs", "node.exe")
    text = os.path.join(root, *HELP_TEXTS.split("/"))
    try:
        r = subprocess.run([node, "--input-type=module", "-e", HELP_COUNT, text, text.replace(".js", ".test.mjs")],
                           capture_output=True, text=True, encoding="utf-8", timeout=60)
        return json.loads(r.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def wait(sha, kind, get=gh, sleep=time.sleep, now=time.time):
    """The finished run of this commit, or None after GIVE_UP seconds. A lost connection is asked again."""
    end = now() + GIVE_UP
    while now() < end:
        try:
            run = newest_run(sha, kind, get)
            if run and run.get("status") == "completed":
                return run
        except Exception as e:  # noqa: BLE001
            print(f"  (GitHub gave no answer, I ask again: {type(e).__name__})", flush=True)
        sleep(10)
    return None


def text_tests(root, base):
    """The new unit tests that read our code as text, when more came than went (changed_words_guard.py, 7 seconds); None
    when this laptop cannot tell. 31 Dec 2026 (TF-624): a cloud check of 7 minutes went red on this rule alone."""
    try:
        from pathlib import Path
        import changed_words_guard
        return changed_words_guard.run_readers(Path(root), base)
    except Exception:  # noqa: BLE001 the cloud asks the same rule again
        return None


# The rules that the laptop asks with the start commit of the change. Without --base each one looks at half of it.
BASE_RULES = (("the taps of the phone tests", "tap_lint.py"), ("the cards and the commit names", "card_check.py"),
              ("the checks of the phone tests", "flow_weaken.py"),  # TF-665: a check became a search, red in the cloud after 18 minutes
              ("the names in the panel's browser tests", "e2e_names.py"))  # TF-667: no type check looks at them


def base_rule(root, base, script):
    """What one quick rule finds in this change ([] = nothing); None when this laptop cannot tell. 31 Dec 2026 (TF-633,
    TF-634): two cloud checks of 10 minutes went red on a rule that takes 10 seconds to 2 minutes here."""
    try:
        out = subprocess.run([sys.executable, f"scripts/ci/{script}", "--base", base], cwd=root, capture_output=True,
                             encoding="utf-8", errors="replace", timeout=180)
    except (OSError, subprocess.SubprocessError):
        return None
    if out.returncode == 0:
        return []
    found = [m.group(1) for m in map(re.compile(r"(?:::error::|- |(?=\S+\.yaml:\d+: ))(.+)").match, (out.stdout + out.stderr).splitlines()) if m]
    return found or None


def start_big(names, branch, sha, get=gh, start=None):
    """The big checks after a PASS (TF-526). A run started by hand takes the newest commit of the branch, so the branch
    must still stand on the commit that passed. (None, names) when all have started, else (why not, those that did)."""
    start = start or (lambda n: subprocess.run([gh_path(), "workflow", "run", n, "-R", REPO, "--ref", branch]).returncode)
    try:
        now = get(f"repos/{REPO}/git/ref/heads/{branch}")["object"]["sha"]
    except Exception as e:  # noqa: BLE001 no answer is never a yes
        return f"GitHub gave no answer ({type(e).__name__})", []
    if now != sha:
        return f"{branch} has moved to {now[:9]}, which has no quick check yet", []
    done = []
    for n in names:
        if start(n) != 0:
            return f"{n} did not start", done
        done.append(n)
    return None, done


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass
    if argv[:1] == ["--report"]:
        return report(argv[1] if len(argv) > 1 else time.strftime("%Y-%m-%d"))
    to = "land/"
    if "--to" in argv:
        i = argv.index("--to")
        to = (argv[i + 1] if i + 1 < len(argv) else "").rstrip("/") + "/"
        del argv[i:i + 2]
    then = []
    if "--then" in argv:
        i = argv.index("--then")
        then = (argv[i + 1] if i + 1 < len(argv) else "").split(",")
        del argv[i:i + 2]
        if not set(then) <= set(BIG):
            print(f"--then takes only {' and '.join(BIG)} (with a comma between them)")
            return 2
    if len(argv) != 1 or not TOPIC.match(argv[0]) or argv[0].startswith("release") or to not in TARGETS:
        print("usage: python scripts/ci/quick_check.py <topic> [--to land|try|build|lab] [--then ci.yml,wear-build.yml]   (never a release)")
        return 2
    topic = argv[0]
    branch = check_branch(to, topic)
    if "/" in topic or topic + "/" in TARGETS:  # land/land/x would pass the laptop guards that read a change's name
        print(f"{topic!r} is no name for this: one short name without a slash, and not land, try, build or lab (use --to)")
        return 2
    sha = git("rev-parse", "HEAD")
    root, base = git("rev-parse", "--show-toplevel"), git("merge-base", "refs/remotes/origin/main", sha)
    for what, script in BASE_RULES:
        found = base_rule(root, base, script)
        if found is None:
            print(f"NOTE: {what} were not looked at here; the cloud looks at them.")
        elif found:
            print(f"NOT PUSHED, {what}: " + " | ".join(found) + ". Repair, commit, run this again.")
            return 2
    readers = text_tests(root, base)
    if readers is None:
        print("NOTE: the new tests were not looked at here; the cloud looks for tests that read our code as text.")
    elif readers:
        print(f"NOT PUSHED: more tests read our code as text than before: {', '.join(readers)}. Call the code or draw "
              "the page (apps/mobile/test/helpers/draw.ts), commit, run this again.")
        return 2
    if git("status", "--porcelain", "--untracked-files=no"):
        print("NOTE: this folder has changes that are not committed; only the commit is checked.")
    if HELP_TEXTS in git("diff", "--name-only", f"{git('merge-base', 'refs/remotes/origin/main', sha)}..{sha}").splitlines():
        got = help_texts(git("rev-parse", "--show-toplevel"))
        if got is None:
            print("NOTE: the help texts were not counted here (no answer from node); the cloud counts them.")
        elif help_fault(got):
            print(f"NOT PUSHED: {help_fault(got)}. Make {HELP_TEXTS} shorter, commit, run this again.")
            return 2
    print(f"Quick check of {sha[:9]} on {branch} (public, like every branch of this repository)", flush=True)
    start = time.time()
    # --no-thin: git's search for old objects took 385 of 407 seconds (docs/LANDING.md).
    # The + is for this branch only: a repaired commit replaces the one before. The hook runs (never --no-verify).
    if subprocess.run(["git", "push", "--no-thin", "origin", f"+{sha}:{HEADS}{branch}"]).returncode != 0:
        print("NOT PUSHED: the reason is above.")
        return 2
    print(f"  up after {time.time() - start:.0f} s; I look for the answer every 10 s", flush=True)
    run = wait(sha, to)
    took = (time.time() - start) / 60
    if run is None:
        print(f"NO ANSWER after {took:.0f} minutes. Push as before: the checks then run on the laptop.")
        return 3
    if run.get("conclusion") == "success":
        why, _ = missing_proof(sha, git("merge-base", "refs/remotes/origin/main", sha), to)
        print(f"PASS in {took:.1f} minutes (run {run['id']}). Now push, with nothing changed:\n"
              f"  git push --no-thin origin {sha}:{HEADS}{to}{topic}")
        files = git("diff", "--name-only", "--diff-filter=AMR", f"{git('merge-base', 'refs/remotes/origin/main', sha)}..{sha}").splitlines()
        try:
            print(not_run([s for j in run_jobs(run) for s in j.get("steps") or []], files))
        except Exception:  # noqa: BLE001 without an answer it still says what never runs here
            print(not_run(None, files))
        if why:
            print(f"NOTE: that push will still run the checks on the laptop: {why}.")
        if then:
            why, done = start_big(then, branch, sha)
            print(f"STARTED on {branch}: {', '.join(done) or 'nothing'}." + (f" STOPPED: {why}." if why else ""))
            return 3 if why else 0
        return 0
    log_row(start=start, end=time.time(), branch=branch, sha=sha, where="cloud", result="refused")
    if then:
        print(f"NOT STARTED, because the quick check is not green: {', '.join(then)}.")
    print(f"RED after {took:.1f} minutes: {run.get('conclusion')} (run {run['id']}). Repair, commit, run this again. "
          f"Not a fault of your change (a lost connection)? gh run rerun {run['id']}, then run this again.")
    try:
        for j in run_jobs(run):
            if j.get("conclusion") not in ("success", "skipped"):
                print(failed_part(gh_text(f"repos/{REPO}/actions/jobs/{j['id']}/logs", 60)))
    except Exception as e:  # noqa: BLE001
        print(f"  (its log cannot be read: {type(e).__name__}); gh run view {run['id']} --log-failed")
    return 1


if __name__ == "__main__":
    sys.exit(main())
