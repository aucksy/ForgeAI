# Design: phone tests before landing

Builds after flaky-fence-honest-results has landed on main (both changes touch ios.yml, and this robot reads the true
iPhone colours that change brings). Line numbers below are from origin/main at 69dedeb07; find each place by the
quoted text when lines moved.

## Decisions

1. **Which branches need phone tests.** A land/ branch needs them when its own diff (`git diff --name-only
   <merge-base> <head>`) has a path that starts with `apps/mobile/src/`, `apps/dashboard/src/`, `apps/mobile/qa/` or
   `.maestro/ios/`. Release branches (`land/release-*`, `is_release_branch`) never need them: the release round starts
   after the version bump lands (qa-autostart.yml, R-885) and the release check waits for it. Every other branch
   lands exactly as today.

2. **What runs (the plan).** The robot runs main's own `scripts/ci/flows_to_check.py --json --base <merge-base>
   --head <head>` inside a temporary git worktree of the branch head, with the environment variable `FLOWS_ROOT` set to
   that worktree, so the flows and app files it reads are the branch's. Output: `{"parts": [...], "broad": [...],
   "ios": [...], "journeys": [...]}`. From it, the items:
   - Android, two items `android-default` and `android-owner` (qa-device.yml, `api` 34, `profile` default or owner):
     a whole run when `broad` is not empty or `parts` has more than 12 entries (`WHOLE_OVER = 12`, the pre-flight's
     limit); a partial run with `only` = the parts joined by commas when `parts` has 1 to 12 entries; no Android item
     when `parts` is empty and `broad` is empty.
   - iPhone (ios.yml trials): the `ios` names minus `ios-store-shots` (it takes pictures, it tests nothing). `ios-r950`
     and `ios-r1014` each get their own item (ios.yml refuses them with other names: their test build differs); the
     other names form one item `ios` with `only` = the names joined by commas in flows_to_check's order.
   - Journeys: one item `journeys` (qa-journeys.yml) when `journeys` is not empty.
   - No item at all: the branch needs nothing and the phone verdict is `pass`.

3. **The change key.** `change_key(merge_base, head)` = the first 12 characters of the stable patch-id of `git diff
   -U0 <merge-base> <head> -- <code paths>`, where code paths are the branch's changed paths that are not paperwork
   (`ci_scope.is_paper`), not `*.md`, and not under `docs/` or `openspec/` (review A3). No context lines, so a clean
   rebase, an edit on main next to the branch's lines, and a push of the card, notes or ticked tasks keep the key and
   the runs already done. A new code push changes it, and the robot starts new runs. No code diff: no key, no items.

4. **Run names carry the key.** qa-device.yml, ios.yml and qa-journeys.yml get a new optional input `key` (empty by
   default). Their run-name ends with ` [land <key>]` when `key` is set, and is unchanged when it is empty, so every
   run started by hand, by the nightly or by qa-autostart keeps its name. The robot matches each item to runs on the
   branch by the exact title (`item["title"]`):
   - `Device QA (partial <only>, api 34, profile default) [land <key>]` (and `profile owner`)
   - `Device QA (Android emulator) [land <key>]` (whole, default) and `Device QA (owner phone, api 34) [land <key>]`
   - `iPhone trial only=<names> [land <key>]`
   - `Cross-role journeys (owner phone, api 34) [land <key>]`

5. **Result of one item** (`item_result(item, runs)`, PURE; runs = the branch's runs of that workflow with exactly
   that title): any run `completed` + `success` -> `pass`; else any run not `completed` -> `wait`; else any run whose
   conclusion is in `RED` (failure, timed_out, startup_failure) -> `fail` (the newest one is named); else
   cancelled or skipped runs: fewer than 2 -> `retry` (start it again), 2 or more -> `fail` ("cancelled twice"); no run
   -> `missing`. A cancelled run with a failed job (qa-device.yml cancels the whole run through the API when its canary
   is red) counts as red, not as a cancel (review B1; `failed_jobs`). A red run that its owner re-runs (`gh run rerun
   <id> --failed`, for a runner fault with no file change) is read again by its latest result; a pass on a re-run
   attempt is written in the robot log as FLAKY (review B3: the release check still needs its own first-try runs).

6. **Phone verdict** (`phones_verdict(results)`, PURE): any `fail` -> `fail`; every item `pass` (or no items) ->
   `pass`; else `wait`. Items that are `missing` or `retry` are started by the sweep.

7. **Where it acts in the robot.** `decide()` stays as it is. A new PURE `gate_phones(action, verdict)`: when the
   phone verdict is `fail` and the action is `land`, `rebase` or `rebase_land` -> `phones_red`; when it is `wait` and
   the action is `land` or `rebase_land` -> `phones_wait`; otherwise the action is unchanged (`rebase` still rebases
   while phone tests run). `state()` calls it after `decide()` and before the owed-lock hold. Two ways past the gate, each written in the robot
   log (review A4): a branch tip with a `Fixes red:` line (the same exception as the owed-lock hold), and a tip with a
   `Phones-skip: <reason>` line (at least 3 characters; for a change the phone tests cannot pass before it deploys,
   such as a new server function). Both start no phone run. A branch in `phones_wait` or `phones_red` for 24 hours is
   listed as stuck, like a red one. The phone state is
   worked out only when the build check verdict is `wait` or `pass`; for `none`, `fail` or `cancelled` the phone
   verdict is `none` and nothing changes.

8. **Starting runs.** In `sweep()`, before the action is carried out, for every branch with phone items to start
   (`missing` or `retry`), when the robot is not paused and the run is not a dry run: dispatch each item on the branch
   (`dispatch(workflow, branch, inputs)` with `key` set). Journeys start only when no qa-journeys.yml run anywhere is
   queued or in progress (they make test gyms on the live server; two at once collide), and at most one journeys start
   per sweep. Runs on the branch whose title has another key and that are not completed are cancelled
   (`POST /repos/{repo}/actions/runs/{id}/cancel`): they test old code.

9. **When the robot runs.** land.yml also starts on a push to `land/**` and when a run of "Device QA (Android
   emulator)", "iPhone build (simulator)" or "Cross-role journeys (phone + admin app + server)" completes on a land/
   branch, next to "CI". The 30-minute timer stays as the safety net. Its job time limit goes from 15 to 30 minutes,
   and a robot run works out new plans for 12 minutes at most (`PLAN_BUDGET_S`); a branch it did not reach waits for
   the next run (review B5).

10. **flows_to_check.py.** (a) `--json` prints the plan of decision 2. (b) `IOS_TRIAL` names all 21 trial names of
    ios.yml's check groups, each with its flow files (the table in tasks 2.2). (c) The iPhone Plus flows in
    `.maestro/ios/` are read like the flows in `apps/mobile/qa/`, and a changed `.maestro/ios/*.yaml` file reaches
    itself and every `.maestro/ios` flow that names it; these flows count only for the iPhone names, never in the
    report's `flows` (review B6: the release scope reads `flows`). (d) Flow names that start with `plus-` or `apple-`
    are not listed as unmapped. (e) `ios_list` adds `ios-share-r858` when it holds `ios-r862-help` and `ios-gate-qr`,
    the R-1060 rule ios.yml enforces (review A1). flow_scroll_lint.py reads `FLOWS_ROOT` for its root when it is set.

11. **The release check reads land runs correctly.** phone_gate.py's `IOS_TRIAL_TITLE` accepts the ` [land <key>]`
    ending, so the names it reads never include the key. Android titles already parse with an ending (their patterns
    search inside the title); a test pins it.

12. **No double pre-flight.** qa-autostart.yml's pre-flight step does not run when the landing robot started it
    (`inputs.live == 'true'`): the robot ran those parts on the branch before landing. A new step says so in the run
    summary. A direct emergency push of flow files still starts the pre-flight.

13. **One journeys run at a time, also for the nightly.** nightly.py checks for a running journeys run on every branch,
    not only on main, so the nightly never starts journeys next to a land branch's journeys run (review B4).

## Code for the builder (land.py and test_land.py, task 6.1a)

Answer to "Open from build" (17 Dec 2026, planning chat 934d14cf).

**What happened.** Both crashed robot runs (49934042187 at 23:41 UTC and 49934649778 at 23:45 UTC, 16 Dec) crashed
right after the line "land/r914-board: RED", on the next-oldest branch (the robot works oldest first), never on
land/phones-proof. 14 of the 15 waiting land/ branches were cut before main b1bb10472, so their own
`.github/workflows/qa-device.yml` has the inputs only, extra, api, profile and env, and no `key`. GitHub reads the
workflow file of the branch it starts, and it refuses (422) an input the file does not have. So every robot run
crashes on the first old branch that needs phone tests, and no land/ branch can land, not even this fix.

**The fix.** These four edits make GitHub's reason visible and keep one branch's failure its own: an old branch gets
one ::error:: line per robot run, its runs stay "missing", and it lands only after it is rebased onto main (the robot
does that itself when its action is "rebase"; a held or red branch waits for its owner, as today). Apply each block
exactly; each old text is found once.

**How it reaches main.** The robot crashes before it reaches any new branch, so it cannot land this fix. The fix goes
straight to main through the emergency door of docs/LANDING.md: its one commit carries the line `Direct to main
because: <reason>` (the pre-push hook and red_main_guard.py accept it; R-1043 and R-1007 used it). The pre-push hook
still runs the quick checks of ci.yml and test_land.py alone, and ci.yml runs on main after the push.

### 1. land.py `api()`: replace its last three lines

Old:

```python
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        return json.loads(raw) if raw else {}
```

New:

```python
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        # R-1067 task 6.2: GitHub's answer says WHY it refused (a 422 names the input or the ref)
        body = (e.read() or b"").decode("utf-8", "replace")[:500]
        print(f"::error::GitHub {e.code} on {req.get_method()} {path.split('?')[0]}: {body}", flush=True)
        e.msg = f"{e.msg}: {body}"
        raise
```

### 2. land.py: add this function right after `start_phones` (before the line `# ---...--- git and GitHub`)

```python
def start_phones_safely(st, lines, budget):
    """R-1067 task 6.2: start one branch's phone runs. An error is that branch's alone: said, never raised, so one
    branch whose phone start fails never stops the robot for every other land/ branch."""
    try:
        start_phones(st, lines, budget)
        return True
    except Exception as e:  # noqa: BLE001
        msg = f"{st['branch']}: the phone tests could not start ({type(e).__name__}: {e})"
        print("::error::" + msg, flush=True)
        say(lines, f"- **{msg}**; the robot goes on with the other branches")
        return False
```

### 3. land.py `sweep()`: replace two lines

Old:

```python
        if ph and ph["key"] and ph["items"] and not dry and not paused:
            start_phones(st, lines, budget)
```

New:

```python
        if ph and ph["key"] and ph["items"] and not dry and not paused:
            start_phones_safely(st, lines, budget)
```

No `continue`: the branch still gets its normal line ("phones_wait" with its phone list, or "wait"), and a rebase
still happens when main moved. A failed start leaves its runs "missing", so the branch waits and the next robot run
tries again (and prints GitHub's reason again). After 24 h of "phones_wait" it is on the robot's stuck list. The same
guard also covers a failed cancel of an old run (GitHub answers 409 when that run has already ended).

### 4. test_land.py: add this class right before `class PhoneGateAcceptsLandRuns`

```python
class OneBranchNeverStopsTheRobot(unittest.TestCase):
    """R-1067 task 6.2 (17 Dec 2026): GitHub refused a phone start with 422; the robot printed no reason and stopped
    for every land/ branch."""

    def test_a_github_refusal_names_its_reason(self):
        import io
        import urllib.error
        import urllib.request

        def refuse(req, timeout=30):
            raise urllib.error.HTTPError(req.full_url, 422, "Unprocessable Entity", {},
                                         io.BytesIO(b'{"message":"Unexpected inputs provided: key"}'))

        saved = urllib.request.urlopen
        self.addCleanup(setattr, urllib.request, "urlopen", saved)
        urllib.request.urlopen = refuse
        with self.assertRaises(urllib.error.HTTPError) as c:
            land.dispatch("qa-device.yml", "land/x", {"key": "k"})
        self.assertIn("Unexpected inputs provided", str(c.exception))

    def test_a_failed_phone_start_is_that_branchs_alone(self):
        import inspect
        import urllib.error

        def boom(st, lines, budget):
            raise urllib.error.HTTPError("u", 422, "Unprocessable Entity: no ref", {}, None)

        saved = land.start_phones
        self.addCleanup(setattr, land, "start_phones", saved)
        land.start_phones = boom
        lines = []
        self.assertFalse(land.start_phones_safely({"branch": "land/x"}, lines, {"journeys": False}))
        self.assertTrue(any("land/x: the phone tests could not start" in l for l in lines), lines)
        src = inspect.getsource(land.sweep)
        self.assertIn("start_phones_safely(st, lines, budget)", src)
        self.assertNotIn("            start_phones(st, lines, budget)", src)


```

## Source of truth and refresh

The plan comes from flows_to_check.py on main, run on the branch's files, every sweep (no stored copy). The results
come from GitHub's run list for the branch, every sweep. Nothing is cached between sweeps, so a new push, a re-run or a
cancelled run is seen at the next sweep (at once when its end starts the robot, at most 30 minutes by the timer).

## Android and iPhone

Android: both phone sizes (default 411 dp, font 1.0; owner 360 dp, font 1.3, Asia/Kolkata), API 34. iPhone: the
trials run on the small and the big iPhone simulator as ios.yml already does for each trial. The watches are not in
scope (no watch flow is chosen by flows_to_check.py).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| land.py `state()` and `sweep()` | every land/ branch | still works: a branch with no app or phone-test file lands after its build check as before, with no phone wait | scripts/ci/test_land.py class PhonesBeforeLanding; the robot log for land/phones-before-landing |
| land.py with `is_release_branch` | land/release-* during a release | still works: a release branch lands under the pause with no phone runs | scripts/ci/test_land.py |
| land.yml triggers and time limit | every robot run | still works: one robot at a time (group land), the timer still sweeps every 30 minutes | scripts/ci/test_flows_gate.py class PhonesBeforeLanding |
| qa-device.yml run-name and `key` | the release check (phone_gate.py), the nightly (qa_dispatch.py), qa-autostart's running-round check | still works: a run without `key` keeps its exact name, so the release check and the nightly read it as before | scripts/ci/test_flows_gate.py; a nightly run name after landing |
| ios.yml run-name and `key` | the release check (`IOS_TRIAL_TITLE`), the daily iPhone run | still works: a trial started by hand keeps its name and the release check reads its names as before | scripts/ci/test_phone_gate.py and test_flows_gate.py |
| qa-journeys.yml `key` | the nightly journeys, qa-autostart, the release check (`journey_run`) | still works: the nightly journeys run keeps the name "Cross-role journeys (owner phone, api 34)" | scripts/ci/test_flows_gate.py |
| flow_scroll_lint.py root | the scroll lint and flows_to_check.py in the build check | still works: with no FLOWS_ROOT the root is the repo, as before | scripts/ci/test_flows_gate.py |
| nightly.py journeys check | the nightly journeys start | still works: with no journeys run going anywhere, the nightly starts them as before | scripts/ci/test_nightly.py |
| flows_to_check.py IOS_TRIAL and .maestro/ios | the build check report, the R-895 check, phone_gate.py `parts_needed` | still works: the R-895 check and the release scope give the same result as before (the Plus flows never enter `flows`) | scripts/ci/test_flows_gate.py and scripts/ci/test_r874_test_guards.py |
| qa-autostart.yml pre-flight | flow files landed by the robot or pushed straight to main | still works: a version bump still starts the whole round on both phones and the journeys | scripts/ci/test_flows_gate.py; scripts/ci/test_qa_autostart.py |
| docs/system-map/features.json entries for land.yml and qa-autostart.yml | the system map and the OpenSpec archive check | still works: test_system_map.py passes and the map names both robots under their features | scripts/ci/test_system_map.py |

## Who sees what

| Role | What they see | What they can do |
|---|---|---|
| Owner | release rounds without reds from tests a change broke; nothing new on any screen | nothing new |
| Claude chat (branch owner) | in the robot log of its branch: the phone runs started, each one's state, PHONES RED with the run link | fix the app or the test and push; re-run a run that failed on a runner fault |
| Landing robot | the build check and every phone run of the branch's change key | start, wait, cancel old-key runs, land after all pass |
| Release check | land runs on the release commit with their names read correctly | as before |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A phone run of a branch goes red | the branch's owner chat | `**<branch>: PHONES RED** ...` with the item, run id and link | the land.yml run log and summary | at the robot run that the red run's end starts (minutes), at most 30 minutes |
| All phone runs of a branch pass | the branch's owner chat | `**<branch>: LANDED** ...` and the branch gone | the land.yml run log; `git ls-remote` shows the branch gone | the same |
| A new push changes the branch | the robot | the old-key runs cancelled, new runs started | the land.yml run log | at the robot run that the push starts (minutes) |

## Code for the builder (land.py, task 3.1)

Paste this block into `scripts/ci/land.py` right above the line `# ------------------------------------------------------------------------------------------------- git and GitHub`
(about line 297). Add `import urllib.parse` next to `import urllib.error`. `is_release_branch`, `RED`, `HERE`, `REPO`,
`api`, `git`, `dispatch` and `say` already exist in land.py.

```python
# ------------------------------------------------------------------------------------------------- phone tests (R-1067)
# The phone tests a land branch touches run on the branch before it lands (owner, 16 Dec 2026: "I just do not want to
# say that a cloud test run failed because of a faulty test ever again"). openspec/changes/phones-before-landing.
PHONE_DIRS = ("apps/mobile/src/", "apps/dashboard/src/", "apps/mobile/qa/", ".maestro/ios/")
WHOLE_OVER = 12  # more parts than this = a whole run on each phone (the pre-flight's limit in qa-autostart.yml)
QA_WF, IOS_WF, JOURNEYS_WF = "qa-device.yml", "ios.yml", "qa-journeys.yml"
IOS_ALONE = ("ios-r950", "ios-r1014")  # ios.yml refuses them with other names: their test build differs
IOS_SKIP = ("ios-store-shots",)  # App Store pictures: it tests nothing
LAND_KEY_RE = re.compile(r" \[land ([0-9a-f]{12})\]$")
PHONES_SKIP_RE = re.compile(r"(?im)^\s*Phones-skip:\s*(\S.{2,})$")
PLAN_BUDGET_S = 12 * 60  # a robot run works out new plans for 12 minutes at most; the rest wait for the next run


def needs_phones(branch, paths):
    """PURE. A land branch needs phone tests when its own diff touches app or phone-test files. Never a release
    branch: the release round on both phones starts after its version bump lands (qa-autostart.yml, R-885)."""
    return not is_release_branch(branch) and any(p.startswith(PHONE_DIRS) for p in paths)


def phone_items(plan, key):
    """PURE. The runs a branch needs, from flows_to_check.py --json: each with its workflow, inputs and exact title."""
    items = []
    parts, broad = plan.get("parts") or [], plan.get("broad") or []
    if broad or len(parts) > WHOLE_OVER:
        for prof, title in (("default", "Device QA (Android emulator)"), ("owner", "Device QA (owner phone, api 34)")):
            items.append({"id": f"android-{prof}", "workflow": QA_WF, "inputs": {"api": "34", "profile": prof, "key": key},
                          "title": f"{title} [land {key}]"})
    elif parts:
        only = ",".join(parts)
        for prof in ("default", "owner"):
            items.append({"id": f"android-{prof}", "workflow": QA_WF,
                          "inputs": {"only": only, "api": "34", "profile": prof, "key": key},
                          "title": f"Device QA (partial {only}, api 34, profile {prof}) [land {key}]"})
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


def item_result(item, runs, red_ids=()):
    """PURE. (result, run) of one phone item: pass | wait | fail | retry | missing. Only runs whose title is exactly
    the item's title count; the newest first. red_ids: cancelled runs with a failed job (a red canary) count as red."""
    mine = sorted((r for r in runs if r.get("display_title") == item["title"]),
                  key=lambda r: r.get("created_at") or "", reverse=True)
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
        return ("retry", mine[0]) if len(mine) < 2 else ("fail", mine[0])
    return "missing", None


def phones_verdict(results):
    """PURE. pass | wait | fail for all items (no items = pass)."""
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


def stale_runs(runs, key):
    """PURE. Runs of another change key still queued or running on the branch: they test an older push."""
    out = []
    for r in runs:
        m = LAND_KEY_RE.search(r.get("display_title") or "")
        if m and m.group(1) != key and r.get("status") != "completed":
            out.append(r)
    return out


def phone_line(ph):
    """PURE. One line for the robot log: each item's result and run."""
    bits = []
    for it in ph["items"]:
        res, run = ph["results"][it["id"]]
        flaky = res == "pass" and run and (run.get("run_attempt") or 1) > 1
        bits.append(f"{it['id']} {res}" + (f" (run {run['id']})" if run else "")
                    + (f" FLAKY: passed on re-run attempt {run['run_attempt']}" if flaky else ""))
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


def phone_plan(mb, head):
    """flows_to_check.py --json from main's own scripts, run on the branch's files (a temporary worktree of head)."""
    wt = os.path.join(os.environ.get("RUNNER_TEMP") or "/tmp", "land-plan-" + head[:12])
    git("worktree", "add", "--quiet", "--detach", wt, head)
    try:
        r = subprocess.run([sys.executable, os.path.join(HERE, "flows_to_check.py"), "--json", "--base", mb,
                            "--head", head], cwd=wt, env={**os.environ, "FLOWS_ROOT": wt}, capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=600)
        if r.returncode != 0 or not r.stdout.strip():
            raise RuntimeError(f"flows_to_check.py --json failed on {head[:12]}: {(r.stderr or '').strip()[-300:]}")
        return json.loads(r.stdout.strip().splitlines()[-1])
    finally:
        git("worktree", "remove", "--force", wt, check=False)


def branch_runs(branch, workflow):
    q = urllib.parse.quote(branch, safe="")
    return api(f"/repos/{REPO}/actions/workflows/{workflow}/runs?branch={q}&per_page=100").get("workflow_runs", [])


def phones_state(branch, head, main_sha, deadline=None):
    """The phone tests of one branch: key, items, each item's result, the verdict and the old-key runs to cancel."""
    none = {"key": None, "items": [], "results": {}, "verdict": "pass", "stale": []}
    mb = git("merge-base", main_sha, head, check=False)
    paths = git("diff", "--name-only", mb, head, check=False).splitlines() if mb else []
    if not mb or not needs_phones(branch, paths):
        return none
    tip = git("log", "-1", "--format=%B", head, check=False)
    skip = PHONES_SKIP_RE.search(tip)
    if FIXES_RED_RE.search(tip) or skip:
        return {**none, "skip": skip.group(1).strip() if skip else "the tip says Fixes red:"}
    key = change_key(mb, head)
    if not key:
        return none
    if deadline and time.time() > deadline:
        return {**none, "key": key, "verdict": "wait", "later": True}
    items = phone_items(phone_plan(mb, head), key)
    runs = {wf: branch_runs(branch, wf) for wf in (QA_WF, IOS_WF, JOURNEYS_WF)}
    red_ids = {r["id"] for rs in runs.values() for r in rs if r.get("conclusion") == "cancelled"
               and (r.get("display_title") or "").endswith(f"[land {key}]") and failed_jobs(r["id"])}
    results = {i["id"]: item_result(i, runs[i["workflow"]], red_ids) for i in items}
    stale = [r for rs in runs.values() for r in stale_runs(rs, key)]
    return {"key": key, "items": items, "results": results, "verdict": phones_verdict(results), "stale": stale}


def journeys_busy():
    rs = api(f"/repos/{REPO}/actions/workflows/{JOURNEYS_WF}/runs?per_page=30").get("workflow_runs", [])
    return any(r.get("status") != "completed" for r in rs)


def start_phones(st, lines, budget):
    """Cancel old-key runs, then start every missing or cancelled-once item; one journeys start per robot run."""
    ph, b = st["phones"], st["branch"]
    for r in ph["stale"]:
        api(f"/repos/{REPO}/actions/runs/{r['id']}/cancel", {})
        say(lines, f"  {b}: cancelled run {r['id']} ({r.get('display_title')}): it tests an older push")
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
```

## Code for the builder (land.py, tasks 3.2 and 3.3)

In `state()`, right after the `action = decide(...)` call (it ends with `retries=retries, head_age_s=age)`), add:

```python
    phones = None
    if v in ("wait", "pass") and action != "paused":
        phones = phones_state(branch, head, main_sha, deadline)
        action = gate_phones(action, phones["verdict"])
```

change the first line of `state()` from `def state(branch, head, main_sha, paused, now):` to
`def state(branch, head, main_sha, paused, now, deadline=None):`, and add `"phones": phones` to the dict that `state()`
returns.

In `sweep()`:
- right after `now = int(time.time())` add `budget = {"journeys": False}` and `deadline = time.time() + PLAN_BUDGET_S`,
  and change `states.append(state(b, head, main_sha, paused, now))` to
  `states.append(state(b, head, main_sha, paused, now, deadline))`;
- change `stuck = [s for s in states if s["action"] in ("red",) and s["age"] >= STUCK_AFTER_S]` to
  `stuck = [s for s in states if s["action"] in ("red", "phones_red", "phones_wait") and s["age"] >= STUCK_AFTER_S]`;
- as the first lines inside `for st in sorted(states, key=lambda s: -s["age"]):`, after `a, b = st["action"], st["branch"]`:

```python
        ph = st.get("phones")
        if ph and ph.get("skip"):
            say(lines, f"  {b}: phone tests skipped: {ph['skip']}")
        if ph and ph["key"] and ph["items"] and not dry and not paused:
            start_phones(st, lines, budget)
```

- change `if dry or a in ("wait", "paused", "held"):` to `if dry or a in ("wait", "paused", "held", "phones_wait"):`,
  and inside that block, before `say(...)`, add `if ph: extra += " " + phone_line(ph)`;
- after the `elif a == "red":` block add:

```python
            elif a == "phones_red":
                bad = [(it["id"], st["phones"]["results"][it["id"]][1]) for it in st["phones"]["items"]
                       if st["phones"]["results"][it["id"]][0] == "fail"]
                txt = "; ".join(f"{i}: run {r['id']} ({r.get('html_url', '')})"
                                + ("" if r.get("conclusion") in RED else ", cancelled twice") for i, r in bad)
                say(lines, f"- **{b}: PHONES RED** on {st['head'][:12]} (change key {st['phones']['key']}); main "
                           f"untouched, branch kept for its owner. {txt}. Fix the app or the test and push; a runner "
                           "fault with no file change: gh run rerun <id> --failed")
```

## Code for the builder (test_land.py, task 6.4b)

Planning answer 17 Dec 2026 (verify.md FAIL "Journeys busy"). Paste this block into scripts/ci/test_land.py right above the last two lines (`if __name__ == "__main__":` and `unittest.main()`). Proved by the planning chat on main 970d2d0f5: 3 tests OK; with the `if budget["journeys"] or journeys_busy():` line made `if False:`, 2 of them fail.

```python
from unittest import mock  # noqa: E402 (test_land.py imports mock only inside functions)


def _jb_st(b):
    return {"branch": b, "phones": {"stale": [], "results": {"journeys": ("missing", "")},
            "items": [{"id": "journeys", "workflow": "qa-journeys.yml", "inputs": {}, "title": "journeys"}]}}


class JourneysBusy(unittest.TestCase):
    """R-1067 scenario "Journeys busy" (verify.md FAIL, planning answer 17 Dec 2026)."""

    def test_a_running_journeys_run_makes_the_branch_wait(self):
        disp, lines = mock.Mock(), []
        with mock.patch.object(land, "journeys_busy", lambda: True), mock.patch.object(land, "dispatch", disp):
            land.start_phones(_jb_st("land/a"), lines, {"journeys": False})
        disp.assert_not_called()
        self.assertTrue(any("land/a: journeys wait" in l for l in lines), lines)

    def test_two_branches_in_one_robot_run_start_the_journeys_once(self):
        disp, lines, budget = mock.Mock(), [], {"journeys": False}
        with mock.patch.object(land, "journeys_busy", lambda: False), mock.patch.object(land, "dispatch", disp):
            land.start_phones(_jb_st("land/a"), lines, budget)
            land.start_phones(_jb_st("land/b"), lines, budget)
        self.assertEqual(disp.call_count, 1)
        self.assertEqual(disp.call_args[0][1], "land/a")
        self.assertTrue(any("land/b: journeys wait" in l for l in lines), lines)

    def test_a_later_robot_run_starts_them_once_none_is_running(self):
        disp, lines = mock.Mock(), []
        with mock.patch.object(land, "journeys_busy", lambda: False), mock.patch.object(land, "dispatch", disp):
            land.start_phones(_jb_st("land/b"), lines, {"journeys": False})
        disp.assert_called_once()
        self.assertEqual(disp.call_args[0][1], "land/b")
```
