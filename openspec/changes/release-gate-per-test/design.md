# Design: the release check counts each test's newest result (R-1069, F406 part 4)

## Context

The release check (scripts/ci/phone_gate.py, run by release-apk.yml and by `scripts/release.py`) asks, per phone
lane, for a base whole round and then for partial runs of what changed after it. Today (R-1050) the base must be the
newest whole round that was green on its FIRST try. Since 26 Nov only 6 of 22 default-phone rounds and 2 of 15
owner-phone rounds were (scratchpad data in proposal.md "Why"). So the base is often days old, the changes after it
often reach shared code (release_scope says "whole"), and the release waits for a new 3 to 4.5 hour round. Whole rounds
also stop a piece at its first red part (QA_FAILFAST, owner 11 Nov 2026), so a red round cannot say whether the later
parts of that piece pass; the T-13 path (R-885) then re-runs the failed part and every part after it.

Owner, 16 Dec 2026 (typed): "Everything should be optimized to take least amount of time during these cloud runs and
these testing without compromising the accuracy. So you have my permission to make changes to achieve this goal."

## Goals / Non-goals

Goals: after a red round, a release needs only the red parts again (about 30 to 60 minutes, up to about 2 hours when
the A..R chain is red), never a false green, and the same rule on the iPhone. Non-goals: the one fix list for iPhone,
panel and journeys tests (change 5); the AI explorer trial (own change, needs his key); any app or screen change.

## Decisions

| # | Decision | Why | Not chosen |
|---|---|---|---|
| D1 | Whole rounds stop using QA_FAILFAST (qa-device.yml no longer sets it). The red canary still cancels the round. | Every part runs, so a red round says which parts passed. A red piece now runs to its end instead of stopping early, so a red round can take as long as a green one (its longest piece, about 130 min); worst case a piece whose parts all fail twice takes about 260 min, under its 330 min limit (critic 8). | Keep fail fast and re-run "the failed part and every later part" (T-13): hours per red piece. |
| D2 | Base per phone = the newest FINISHED whole round on an ancestor (round_order: commit time, then run time), red, green or timed out. A cancelled round is never the base. Only a failed plan or build job (or no readable plan) makes a round say nothing; then the next older round is read (round_pieces, newest_round). | Newest code first. One odd piece must not drop a whole round's evidence (critic 4). | The qa-labels rows (critic 5: they name the Maestro folder, not the flow file, so they never map to parts). Parts read from "part X start" lines (written per test step too: false greens). |
| D3 | A piece that failed by itself on its first try, with a readable log, re-runs every part EXCEPT a part with its own green end line from upart() and no red one. upart() prints "PART <U> PASSED on its first try" (new line in run-device-qa.sh) or "FLAKY <U>:" when green, "PART <U> FAILED TWICE" or "NO RETRY <U>:" when red (piece_red_parts). Any other piece that did not pass (cancelled, timed out, no job, ran again, unreadable log) re-runs ALL its parts. | 78 of the 128 parts run through upart(); a runner check with no FAILED word still makes its u-part red, so a green end line is a real pass (critic 6). No green line = no proof: a crash halfway, a NO_RETRY part, a round older than this change (self-review 16). | "Began and no red end line" (false green after a crash). |
| D4 | A red or unknown A..R chain part re-runs the whole chain (one run from part A, about 128 min). | The runner runs the chain on one phone in order: parts after a red one ran on its broken state (critic 2). | Re-running only the red chain part. |
| D5 | A finished round that is not green but has no red piece (its report job failed: more than 2 start-state resets, or qa_shards check found a part that never ran) needs a whole round (round_red_parts returns None). | Only a whole round can tell (critic 1). | Reading "no red piece" as green. |
| D6 | Every cancelled round newer than the base adds the canary parts (qa_shards.CANARY) to the red parts. | A red canary cancels the round, and its own job may then also read "cancelled" (critic 3). | Skipping cancelled rounds (today). |
| D7 | The round's red parts not passed again on the release commit go to NIGHT_BLOCK (block every path), as R-1050's red nightlies did. The fix-me list's "reported, not required" rule no longer covers a round's red parts; change 5 brings it back per kind of test. | Owner R-1050 (2): "a red nightly blocks the next release until fixed". | |
| D8 | A partial run counts only for the parts it PROVED: the parts its name lists, plus the A..R chain parts the runner runs first (run-device-qa.sh: only=r runs A ... R), minus a part it logged "PART X SKIPPED (partial run)". Unreadable log = proves nothing. A protected part does not count from a run where it passed only on the runner's own retry ("FLAKY <U>:", critic 15). | Closes an old gap: R-1050 counted a partial run that skipped the asked part (a server function missing). | |
| D9 | The parts to re-run go into at most RERUN_RUNS = 3 partial runs per phone, side by side (pack_runs): every A..R chain part in one run, the rest longest first onto the run that ends first (qa_shards.PART_MINUTES). Over 240 min in one run = ask for a whole round instead. | Each partial run builds the app; the account runs 20 jobs at once and a whole round already takes 11. | One run per part (too many builds); one run per phone (slow). |
| D10 | The gate's report gives a phone's runs as "only1;only2"; release_preflight.py starts one run per item; other kinds ("fix-me list", "owner recheck", "re-check") start nothing. REPORT["missing"] names the blocked lanes (was the word "nightly", which release_preflight turned into a run with profile "nightly"). A lane whose newest round could not be read is "re-check" (critic 9). | One command starts everything the release needs, and nothing it does not. | |
| D11 | gate() waits while a blocked lane's partial runs are queued or running on the release commit (up to PHONE_WAIT_SECONDS, as R-898 waits for whole runs). | A tag pushed while the re-runs run must not give a red release job (critic 7). | |
| D12 | iPhone: base = newest finished iPhone whole run on an ancestor whose build passed and whose every group job ended. A red, cancelled, timed-out or re-run group re-runs ALL its names; they and their IOS_NEEDS partner need a trial green on its first try on the release commit. | Today any red iPhone round blocks until a new whole round is green; 40 of 85 iPhone rounds were red, many from 15-minute set-up failures, which now say nothing. Groups hold 1 to 5 names, so all of them is cheap and never misses a name that did not run (critic 11). | Verdict lines per name. |
| D13 | Journeys: base = newest finished journeys run on an ancestor; red, green only after a re-run, or changes that reach the journeys = a green journeys run on the release commit (as today). | Same rule, newest code first. | |
| D14 | Removed: the T-13 path (t13_cover and its helpers) and R-1050's plain-green base (nightly_base, need_from_reds). Kept helpers other scripts use (failed_lines, run_jobs, matrix_from_plan_log, piece_parts, REMOVED_RECORD). t13_ok_partial is renamed usable_partial (critic 14). | One rule instead of three. | |

## Critic answers

review.md holds the critic's 15 finds and one self-review find, each with the fix taken. Where each fix lives:
1 -> D5; 2 -> D4; 3 -> D6; 4 -> D2; 5, 6 and 16 -> D3; 7 -> D11; 8 -> D1; 9 -> D10; 10 -> task 4.4; 11 -> D12;
12 -> tasks name functions and tests, not line counts; 13 -> task 0.3; 14 -> D14; 15 -> D8.

## Impact map

| Journey or part | What touches it | Still works |
|---|---|---|
| Release (`scripts/release.py`, release-apk.yml "Phone test gate") | phone_gate.gate() order unchanged: owner recheck, then the R-1069 path (now with a wait), then cover() (a green whole run on the commit or a paperwork-only ancestor; R-375). | still works: a green whole round on the release commit is the newest round, so it is the base with nothing red (the Gate class tests keep passing). |
| `release_preflight.py --dispatch` | dispatch_plan splits "only1;only2"; unknown kinds start nothing. | still works: one partial or one whole run per phone as before when the report holds one item (test_dispatch_plan unchanged). |
| TestFlight upload (ios.yml upload job runs `phone_gate.py --ios`) | ios_gate rewritten. | still works: a plain-green newest iPhone run with no iPhone changes after it passes (test "the changes reach no iPhone flow"). |
| Nightly rounds (nightly.yml starts qa-device.yml whole rounds) | QA_FAILFAST no longer set; upart() prints one more log line per green u-part. | still works: the round report job, qa_shards check (shard-done.txt) and labels run as before; a piece now ends after its last part instead of after its first red one. qa_report.py reads only "PART X FAILED" lines, so the new PASSED line changes no report. |
| Every partial run (qa-device.yml with `only`) | the same new runner line. | still works: test_flow_tools.py and test_qa_shards.py pass with it. |
| Landing robot (land.py, change 2) and the build check (change 3) | none of their files change; land.py reads phone_gate.IOS_TRIAL_TITLE (unchanged). | still works: the edit scripts apply on main and on land/phones-before-landing (proved: test_phone_gate, test_land, test_nightly all OK there). |
| fix_me.py, red_flows.py | call pg.failed_lines, pg.job_log, pg.run_jobs (kept). | still works: test_fix_me.py, test_release_speed.py unchanged except one new test. |
| qa_dispatch.py message, qa-autostart.yml comment, qa_shards.py docstring | wording names R-1069 instead of T-13 and fail fast. | still works: words only. |
| test_qa_shards.py | asserted "QA_FAILFAST=" is in qa-device.yml. | still works: now asserts it is not (same commit, so no red run from a stale test). |

## Who sees what

| Who | Before | After |
|---|---|---|
| Aakash (owner) | A red round meant a new 3 to 4.5 hour round before a release. | A red round means up to 3 partial runs per phone (about 30 to 60 min; about 2 h when the A..R chain is red). He sees no new screen; the release chat reports the runs. |
| Claude chats running a release | "no whole run on main green on its first attempt covers this commit" | "round N on main is red in parts X; green partial runs on <sha> ... `only` = a; `only` = b fix it", and release_preflight starts them; the check waits while they run. |
| Members, gym owners, HQ | Nothing. | Nothing: no app, panel or server change. |

## Other side

| When this happens | The other side sees | How fast | How they are told |
|---|---|---|---|
| A whole round ends red | The release check names exactly its red parts | at the next release check | the check's summary and error line; release_preflight lists one line per run |
| A partial re-run goes green on the release commit | The release check counts those parts | as soon as it ends: the check waits for running re-runs (up to 5 h, polled every 2 min) | the summary "Phone test passed (R-1069)" |
| An iPhone whole run ends red | TestFlight upload names the trial to run | at the upload job | "::error::iPhone: no iPhone trial green on its first try on <sha> ran <names>: run ios.yml with `only` = ..." |

## The 6-point checklist (openspec/config.yaml)

1. Every state: no finished round (blocks, names it); plain green; red with a readable log (red pieces' parts with
   no green end line); red piece with an unreadable log, cancelled, timed out or re-run (all its parts); red chain
   part (whole chain); red only in its report job (whole round); a newer cancelled round (canary parts); plan or
   build failed (says nothing, next older round); newest round unreadable (blocks, "re-check", starts nothing);
   partial run that skipped a part (does not count for it); protected part green only after a retry (does not count).
2. The other side: see "Other side" above; members and gyms see nothing.
3. Each control's feedback: the release check's summary line, the wait line, release_preflight's lines, the
   ::error:: line.
4. Fresh data on retry: the check reads the runs on every call and on every pass of its wait (per-run caches _ANC,
   _SCOPE, _HEADS, _PROVED live one process; a re-run is a new run id).
5. Every platform: Android (both phones), journeys and iPhone in this change.
6. Words: no member words change.

## Risks

- A red piece with no green end lines (old rounds, the 50 parts outside upart()) re-runs whole (slower, never wrong).
- 3 partial runs per phone on both phones plus journeys can use about 18 jobs; the 20-job account limit queues the rest.
- run-device-qa.sh keeps its qa_failfast code (QA_FAILFAST unset = no effect); this change adds only one log line.
- A change to run-device-qa.sh reaches every phone part, so the first release after this change lands needs a
  whole round (the nightly round gives it).

## Appendix A: the exact files (tested)

These are the files the proof ran (scratch worktree of origin/main 5acd56c9f): the new code (new_block.py,
new_lane.py, new_ios.py), the tests (new_tests.py), and three edit scripts that apply every change to the repo. The
build writes each block to a scratch folder under the names given and runs the scripts (tasks.md section 1). Each
edit asserts its old text occurs exactly once, so a file changed since this plan stops the build with a clear error.

Proof, new code: test_phone_gate.py 68 OK; test_qa_shards.py 20 OK; test_release_speed.Preflight OK;
test_flow_tools.py, test_fix_me.py, test_qa_label.py OK. Old code with the new tests: test_phone_gate.py 1 failure +
30 errors. On land/phones-before-landing (change 2, a2efaa8a7) the scripts apply too and test_phone_gate.py,
test_qa_shards.py, test_release_speed.py, test_flow_tools.py, test_land.py and test_nightly.py pass.

### new_block.py (the R-1069 helpers, inserted into phone_gate.py)

```python
# ------------------------------------------------------------------ R-1069: each part's newest result (F406 part 4)
# Owner, 16 Dec 2026: "Everything should be optimized to take least amount of time during these cloud runs and these
# testing without compromising the accuracy." A phone lane starts from its NEWEST finished whole round on an ancestor,
# green or red (R-1050 took the newest round green on its first try: 8 of 37 rounds since 26 Nov, so it was often days
# old and the changes after it needed a whole new round). Whole rounds run every part to its end (qa-device.yml no
# longer sets QA_FAILFAST), so a u-part's own green end line in a red piece's log says it passed (piece_red_parts);
# every other part of a red piece, a red chain part's whole chain, and the canary after a cancelled round run again.
# Those parts, and the parts the changes since the round touch (release_scope), must pass in partial runs on the
# release commit, at most RERUN_RUNS side by side per phone; every other part counts from the round. Replaces the
# plain-green base, the reds-after-base loop and the T-13 path (R-885).
SKIPPED_NAME = re.compile(r"\[qa\] PART (\S+) SKIPPED \(partial run\)")
FLAKY_NAME = re.compile(r"\[qa\] FLAKY ([A-Za-z0-9_-]+):")
RERUN_RUNS = 3  # partial runs per phone at once: each builds the app, and the account runs 20 jobs at once
RUN_MINUTES_MAX = 240  # one re-run longer than this (a piece stops at 330 min) = a whole round is quicker
# Minutes per part, to pack the re-runs: qa_shards.PART_MINUTES; for the whole run's own parts the shard times (the
# A..R chain ~128 min over its 22 parts, run from part A; shard 2's seven parts ~57 min; W 16 min).
CHAIN_MINUTES = 128.0
OLD_MINUTES = {"w": 16.0, **{p: 57.0 / 7 for p in "br inv invf p0 m uh ur".split()}}
UNKNOWN_MINUTES = 10.0


def round_order(run):
    """PURE. Sort key, newest code first: the round's commit time, then when the round was made."""
    return ((run.get("head_commit") or {}).get("timestamp") or "", run.get("created_at") or "")


# run-device-qa.sh upart() ends every u-part with one line of its own: green "PART <U> PASSED on its first try"
# (R-1069) or "FLAKY <U>:", red "PART <U> FAILED TWICE" or "NO RETRY <U>:". A part with no green end did not pass:
# it crashed, or it is a NO_RETRY part, or it is not a u-part, or the round is older than R-1069 (critic 5, 6).
UPART_GREEN = re.compile(r"\[qa\] (?:PART ([A-Za-z0-9_-]+) PASSED on its first try|FLAKY ([A-Za-z0-9_-]+):)")
UPART_RED = re.compile(r"\[qa\] (?:PART ([A-Za-z0-9_-]+) FAILED TWICE|NO RETRY ([A-Za-z0-9_-]+):)")


def round_pieces(jobs, matrix):
    """PURE. (why the round says nothing, or None; {shard: (conclusion, ran again)}) from a finished whole round's
    latest jobs. Only a plan or build job that did not pass (or no readable plan) says nothing (critic 4). A piece
    with no job, or that ended another way, is "unknown": all its parts run again. 'ran again' = its latest job is a
    later attempt: its first try was red (plan review A8: red then green is never plain green)."""
    if not matrix:
        return "its plan job's log does not show the round's pieces", {}
    by = {j.get("name"): j for j in jobs}
    for name in ("plan", "build"):
        if (by.get(name) or {}).get("conclusion") != "success":
            return f"job {name} did not pass", {}
    out = {}
    for e in matrix:
        job = by.get(f"device-qa ({e.get('shard')})") or {}
        c = job.get("conclusion")
        out[e.get("shard")] = (c if c in ("success", "failure", "cancelled", "timed_out") else "unknown",
                               int(job.get("run_attempt") or 1) > 1)
    return None, out


def piece_red_parts(listed, concl, again, log):
    """PURE. The parts of one piece to run again. None when it passed on its first try. Else EVERY part of it, except
    a part with its own green end line and no red one, in a piece that failed by itself on its first try with a
    readable log. A runner check with no FAILED word still makes its u-part red, so a green end line is a real pass
    (critic 5, 6: the qa-labels rows cannot say this)."""
    held = {p.lower() for p in listed}
    if concl == "success" and not again:
        return set()
    if concl != "failure" or again or log is None:
        return held
    green = {(m.group(1) or m.group(2)).lower() for m in UPART_GREEN.finditer(log)}
    red = {(m.group(1) or m.group(2)).lower() for m in UPART_RED.finditer(log)}
    return held - (green - red)


def round_red_parts(run, pieces, matrix, logs):
    """PURE. The parts a finished round needs again, or None when only a whole round can tell (the round is not green
    but no piece is: its report job failed on more than 2 start-state resets or a part that never ran, critic 1).
    A red or unknown part of the A..R chain brings the whole chain (later chain parts ran on its broken state,
    critic 2)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    need = set()
    for e in matrix:
        c, again = pieces.get(e.get("shard"), ("unknown", False))
        need |= piece_red_parts(sorted(piece_parts(e)), c, again, logs.get(e.get("shard")))
    if not need and run.get("conclusion") != "success":
        return None
    if need & set(ftc.CHAIN):
        need |= set(ftc.CHAIN)
    return need


def newest_round(runs, sha, anc, read):
    """(base round or None, (pieces, matrix, logs) / None when plain green / the error text when it could not be
    read, the canary parts stopped rounds add, notes) for one phone lane. The base is the newest round (round_order)
    on an ancestor of `sha` that ended green, red or timed out and whose plan and build jobs passed. Every cancelled
    round newer than the base adds the canary parts (its red canary may have stopped it; critic 3). read(run) ->
    (jobs, matrix, {shard: log})."""
    import qa_shards
    notes, canary = [], set()
    for r in sorted(runs, key=round_order, reverse=True):
        c = r.get("conclusion")
        if r.get("status") != "completed" or c not in ("success", "cancelled") + RED_END:
            continue
        if not anc(r.get("head_sha"), sha):
            continue
        if c == "cancelled":
            canary |= set(qa_shards.CANARY.split())
            notes.append(f"round {r.get('id')} was cancelled: {qa_shards.CANARY} must pass again")
            continue
        if plain_green(r):
            return r, None, canary, notes
        try:
            jobs, matrix, logs = read(r)
        except Exception as e:  # noqa: BLE001 the newest round cannot be skipped unread: the gate blocks, naming it
            return r, f"{type(e).__name__}: {e}", canary, notes
        why, pieces = round_pieces(jobs, matrix)
        if why:
            notes.append(f"round {r.get('id')}: {why}")
            continue
        return r, (pieces, matrix, logs), canary, notes
    return None, None, canary, notes


def round_reader(run):
    """(jobs, matrix, {shard: log}) of a finished whole round: the logs of its pieces that did not pass."""
    jobs = run_jobs(run["id"])
    plan = next((j for j in jobs if j.get("name") == "plan"), None)
    matrix = matrix_from_plan_log(job_log(plan["id"])) if plan else None
    logs = {}
    for j in jobs:
        m = PIECE.match(j.get("name") or "")
        if m and (j.get("conclusion") != "success" or int(j.get("run_attempt") or 1) > 1):
            logs[m.group(1)] = job_log(j["id"])
    return jobs, matrix, logs


def ran_parts(named, log):
    """PURE. The parts a GREEN partial run proved: the parts its name lists, plus every A..R chain part the runner
    ran first for a named chain part that cannot start alone (run-device-qa.sh: only=r runs A ... R; the same lists as
    flows_to_check CHAIN / ALONE, checked equal by test_flow_tools.py), minus the parts it skipped ("[qa] PART BR
    SKIPPED (partial run)": a server function missing). An unreadable log (None), or a skipped name that is not one of
    those parts, proves nothing."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    if log is None:
        return set()
    out = {p.lower() for p in named}
    for p in list(out):
        if p in ftc.CHAIN and p not in ftc.ALONE:
            out |= set(ftc.CHAIN[:ftc.CHAIN.index(p)])
    for m in SKIPPED_NAME.finditer(log):
        s = m.group(1).lower().replace("-", "")
        if s not in out:
            return set()
        out.discard(s)
    return out


_PROVED = {}


def proved_parts(run):
    """(the parts a green partial run proved: ran_parts over its device-qa job logs; the parts that passed only on the
    runner's own second try: "FLAKY <U>:"), read once per run."""
    rid = run.get("id")
    if rid not in _PROVED:
        try:
            log = "".join(job_log(j["id"]) for j in run_jobs(rid) if (j.get("name") or "").startswith("device-qa"))
        except Exception as e:  # noqa: BLE001 an unreadable partial proves nothing
            say(f"could not read partial run {rid} ({e}); it proves nothing")
            log = None
        _PROVED[rid] = (ran_parts(partial_parts(run.get("display_title")), log),
                        {m.group(1).lower() for m in FLAKY_NAME.finditer(log or "")})
    return _PROVED[rid]


def pack_runs(parts, k=RERUN_RUNS):
    """PURE. The `only` lists that run these parts soonest, at most k side by side: every A..R chain part in ONE run
    (the runner runs the chain from part A up to the last one named), then every other part, longest first, onto the
    run that ends first. None when one run would take over RUN_MINUTES_MAX: a whole round is quicker then."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import qa_shards

    def minutes(p):
        return qa_shards.PART_MINUTES.get(p) or OLD_MINUTES.get(p) or UNKNOWN_MINUTES

    parts = sorted({p.lower() for p in parts}, key=_part_order)
    if not parts:
        return []
    runs = []  # [minutes, [parts]]
    chain = [p for p in parts if p in ftc.CHAIN]
    if chain:
        last = max(ftc.CHAIN.index(p) for p in chain)
        runs.append([CHAIN_MINUTES * (last + 1) / len(ftc.CHAIN), chain])
    for p in sorted((p for p in parts if p not in ftc.CHAIN), key=lambda p: (-minutes(p), _part_order(p))):
        if len(runs) < k:
            runs.append([minutes(p), [p]])
        else:
            low = min(runs, key=lambda r: r[0])
            low[0] += minutes(p)
            low[1].append(p)
    if max(r[0] for r in runs) > RUN_MINUTES_MAX:
        return None
    return [",".join(sorted(r[1], key=_part_order)) for r in runs]
```

### new_lane.py (journeys_lane, nightly_lane, nightly_path)

```python
def journeys_lane(sha):
    """R-1050, R-1069. The newest finished journeys run on an ancestor (round_order): green on its first try = the
    base. Red, green only after a re-run, or changes since it that reach the journeys = a green journeys run is needed
    on the release commit (or a paperwork-only commit just before it); a red one not fixed goes to NIGHT_BLOCK."""
    done = [r for r in lane_runs("journeys") if r.get("status") == "completed"
            and r.get("conclusion") in ("success",) + RED_END]
    base = next((r for r in sorted(done, key=round_order, reverse=True) if is_ancestor(r.get("head_sha"), sha)), None)
    if not base:
        return False, "journeys: no finished journeys run on main covers this commit"
    red = not plain_green(base)
    say(f"journeys: newest finished run {base['id']} on {base['head_sha'][:12]}: " + ("red" if red else "green"))
    sc = release_scope_of(base["head_sha"], sha)
    if not red and not sc["journeys"]:
        return True, base
    js = near(green_runs, sha, "journeys")
    if js:
        return True, js[0]
    if red:
        NIGHT_BLOCK.append(f"journeys: run {base['id']} on main is red; a green journeys run on {sha[:12]} fixes it")
    return False, "journeys: " + ("; ".join(sc["journeys"][:3]) or f"run {base['id']} is red") + ": run them on this commit"


def nightly_lane(sha, lane, fixme, cfg):
    """R-1050, R-1069. (True, run) when this lane covers the release commit, else (False, why). Red parts of the
    lane's newest finished round not passed again on the release commit go to NIGHT_BLOCK (they block every path).
    REPORT['partial'][lane] = the partial runs to start ("only1;only2", at most RERUN_RUNS), "" = a whole round."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import release_scope as rs
    if lane == "journeys":
        return journeys_lane(sha)
    base, info, canary, notes = newest_round(lane_runs(lane), sha, is_ancestor, round_reader)
    for n in notes[:6]:
        say(f"{lane}: passed over {n}")
    if not base:
        return False, f"{lane}: no finished whole round on main covers this commit"
    if isinstance(info, str):
        UNREAD.append(lane)
        NIGHT_BLOCK.append(f"{lane}: round {base['id']} ({base.get('html_url')}) on main could not be read ({info}); "
                           "run the release check again")
        return False, f"{lane}: round {base['id']} could not be read"
    pmap = ftc.part_map()
    red = set()
    if info:
        red = round_red_parts(base, *info)
    whole_round = red is None
    red = ((red or set()) | canary) - rs.RETIRED_PARTS
    known = set(ftc.expected_order())
    gone = sorted(p for p in red if known and p not in known)
    if gone:
        say(f"{lane}: red parts this commit no longer has (not needed): {', '.join(gone)}")
        red -= set(gone)
    say(f"{lane}: newest finished round {base['id']} on {base['head_sha'][:12]} ({base.get('html_url')}): "
        + ("red outside its pieces (its report job): only a whole round can tell" if whole_round else
           "red parts " + ",".join(sorted(red, key=_part_order)) if red else "nothing red"))
    sc = release_scope_of(base["head_sha"], sha)
    partials = near(green_partials, sha, lane)
    for p in partials:
        p["proved"], p["flaky"] = proved_parts(p)
    strict = protected_parts(pmap, cfg)
    touched_fixme = [f for f in sc["flows"] if f in fixme]
    want = set(sc["parts"]) | red | {p for f in touched_fixme for p in pmap.get(f, set())}
    left = covered_by(want, partials, strict)
    runs = None if sc["whole"] or whole_round else pack_runs(left)
    REPORT["partial"][lane] = ";".join(runs or [])
    todo = ("green partial runs on " + sha[:12] + f" (profile {lane}), side by side: "
            + "; ".join(f"`only` = {x}" for x in runs) if runs else f"a green whole round on {sha[:12]} (profile {lane})")
    red_left = covered_by(red, partials, strict)
    if whole_round:
        NIGHT_BLOCK.append(f"{lane}: round {base['id']} on main is red outside its pieces (its report job); {todo} "
                           "fixes it")
    elif red_left:
        why = (f"round {base['id']} on main is red in parts {','.join(red_left)}" if set(red_left) - canary else
               f"a newer round on main was cancelled, so its canary parts {','.join(red_left)} must pass again")
        NIGHT_BLOCK.append(f"{lane}: {why}; {todo} fix it")
    # G5 review: one retry then block is checked BEFORE anything can return (also when a whole run is needed).
    twice = protected_repeat(red_attempts(near(failed_partials, sha, lane), partials), cfg)
    if twice:
        NIGHT_BLOCK.append(f"{lane}: protected flow(s) red in two runs on {sha[:12]}: {', '.join(twice)}")
        return False, f"{lane}: protected flow(s) red twice on this commit: {', '.join(twice)}"
    if sc["whole"]:
        return False, f"{lane}: the changes since {base['head_sha'][:12]} need a whole run: " + "; ".join(sc["whole"][:4])
    if whole_round:
        return False, f"{lane}: round {base['id']} is red outside its pieces (its report job): a whole round is needed"
    if left:
        PARTIAL_NEEDED[lane] = (f"R-1069: run '{QA_WORKFLOW}' on {sha[:12]}: {todo} (the red parts of round "
                                f"{base['id']} and the parts the changes since {base['head_sha'][:12]} touch)")
        return False, f"{lane}: no green partial run on this commit ran {', '.join(left[:8])}"
    say(f"{lane}: the changes since {base['head_sha'][:12]} touch parts {', '.join(sorted(sc['parts'])) or 'none'}"
        f" (areas {', '.join(sc['areas']) or 'none'}; protected {', '.join(sc['protected']) or 'none'}); "
        + ("green partial runs on this commit ran them and the red parts" if want else "nothing to re-run"))
    return True, base


NIGHT_LANES = []  # the lanes that did not cover the release commit (the report names them: release_preflight starts
# their runs); a lane whose newest round could not be read is "re-check", which starts nothing (critic 9)
UNREAD = []


def nightly_path(sha):
    """R-1050. True when every nightly lane covers the release commit. Fills NIGHT_BLOCK / FIXME_BLOCK / NIGHT_LANES."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import fix_me
    import release_scope as rs
    NIGHT_BLOCK.clear()
    FIXME_BLOCK.clear()
    NIGHT_LANES.clear()
    UNREAD.clear()
    data = fix_me.load()
    for l in fix_me.report_lines(data, fix_me.today_ist()):
        say(l)
    FIXME_BLOCK.extend(fix_me.blockers(data, fix_me.today_ist()))
    cfg = rs.load_areas()
    fixme = fix_me.listed(data)
    ok = True
    for lane in NIGHTLY_LANES:
        good, what = nightly_lane(sha, lane, fixme, cfg)
        if not good:
            say(f"R-1050 path: {what}")
            NIGHT_LANES.append("re-check" if lane in UNREAD else lane)
            ok = False
    return ok and not NIGHT_BLOCK and not FIXME_BLOCK
```

### new_ios.py (the iPhone gate)

```python
def ios_gate(sha):
    """R-1050, R-1069, before TestFlight: the newest finished iPhone whole run (ios.yml) on an ancestor on main, red
    or green (was: green on its first try, and any red after it blocked: "fix it first"). Its red names, and every
    name the changes since it reach, need an iPhone trial green on its first try on the release commit (or a
    paperwork-only commit just before it); shared or native code needs a whole iPhone run there. Exit 0 = pass."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import nightly
    runs = []
    for page in range(1, LANE_PAGES + 1):
        got = api(f"/repos/{REPO}/actions/workflows/{nightly.IOS_WORKFLOW}/runs?branch=main&per_page=100&page={page}"
                  ).get("workflow_runs", [])
        runs += [r for r in got if nightly.lane_of(r) == "iphone"]
        if len(got) < 100:
            break
    base, red, notes = ios_round(runs, sha, is_ancestor, ios_reader)
    for n in notes[:6]:
        say(f"iPhone: passed over {n}")
    if not base:
        say(f"::error::iPhone: no finished iPhone whole run on main covers {sha[:12]}")
        return 1
    if isinstance(red, str):
        say(f"::error::iPhone: whole run {base['id']} on main could not be read ({red}); run the check again")
        return 1
    red = set(red) | {ftc.IOS_NEEDS[n] for n in red if n in ftc.IOS_NEEDS}
    say(f"iPhone: newest finished whole run {base['id']} on {base['head_sha'][:12]}: "
        + ("red names " + ", ".join(sorted(red)) if red else "nothing red"))
    # G5 review: no unchecked code to TestFlight. What changed after that run decides what must run again.
    heads = paperwork_heads(sha)
    sc = release_scope_of(base["head_sha"], sha)
    ok, why = ios_cover(sc, heads, runs, ios_trials(heads), red)
    say(("" if ok else "::error::") + why)
    return 0 if ok else 1


IOS_GROUP_LINE = re.compile(r"^([a-z0-9-]+) ,([A-Za-z0-9,_-]*),\s*$")
STAMP = re.compile(r"^\d{4}-\d\d-\d\dT[\d:.]+Z ")


def ios_groups_from_log(text):
    """PURE. {group: [names]} as the build job's "Check groups (R-963)" step printed them ("gym ,ios-gate-qr,...,")."""
    out = {}
    for raw in (text or "").splitlines():
        m = IOS_GROUP_LINE.match(STAMP.sub("", raw.strip()))
        if m:
            out[m.group(1)] = [n for n in m.group(2).split(",") if n]
    return out


def ios_round_red(jobs, groups, logs):
    """PURE. (why the run says nothing, or None; the names to run again) for a finished iPhone whole run. It says
    nothing when its build job did not pass (the 15-minute set-up failures) or a group has no job or ended another
    way. A group that did not pass, or ran again, needs ALL its names (1 to 5 names; critic 11: a name can miss its
    verdict line when an earlier step it leans on failed)."""
    by = {j.get("name"): j for j in jobs}
    if (by.get("build") or {}).get("conclusion") != "success":
        return "its build job did not pass", set()
    if not groups:
        return "its build job's log does not show the check groups", set()
    need = set()
    for g, names in groups.items():
        job = by.get(f"checks ({g})") or {}
        c = job.get("conclusion")
        if c not in ("success", "failure", "cancelled", "timed_out"):
            return f"group {g} " + (f"ended '{c}'" if c else "has no job"), set()
        again = int(job.get("run_attempt") or 1) > 1
        if c == "success" and not again:
            continue
        need |= set(names)  # critic 11: a name can fail to run without a verdict line, so the whole group
    return None, need


def ios_round(runs, sha, anc, read):
    """(base run or None, red names / the error text when it could not be read, notes): the newest iPhone whole run
    (round_order) on an ancestor of `sha` that ended green, red or timed out and says something (ios_round_red).
    read(run) -> (jobs, groups, {group: log})."""
    notes = []
    for r in sorted(runs, key=round_order, reverse=True):
        if r.get("status") != "completed" or r.get("conclusion") not in ("success",) + RED_END:
            continue
        if not anc(r.get("head_sha"), sha):
            continue
        if plain_green(r):
            return r, set(), notes
        try:
            jobs, groups, logs = read(r)
        except Exception as e:  # noqa: BLE001 the newest run cannot be skipped unread: the gate blocks, naming it
            return r, f"{type(e).__name__}: {e}", notes
        why, red = ios_round_red(jobs, groups, logs)
        if why:
            notes.append(f"run {r.get('id')}: {why}")
            continue
        return r, red, notes
    return None, set(), notes


def ios_reader(run):
    """(jobs, groups, {group: log}) of a finished iPhone whole run: the logs of its groups that did not pass."""
    jobs = run_jobs(run["id"])
    build = next((j for j in jobs if j.get("name") == "build"), None)
    groups = ios_groups_from_log(job_log(build["id"])) if build else {}
    logs = {}
    for j in jobs:
        m = re.match(r"^checks \((.+)\)$", j.get("name") or "")
        if m and j.get("conclusion") != "success":
            logs[m.group(1)] = job_log(j["id"])
    return jobs, groups, logs
```

### c4_pg_edit.py (applies every phone_gate.py edit: python c4_pg_edit.py <file> <file>)

```python
"""C4 (R-1069) proof helper: apply the planned phone_gate.py edits to a copy. Usage: c4_pg_edit.py <src> <dst>."""
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
src, dst = Path(sys.argv[1]), Path(sys.argv[2])
t = src.read_text(encoding="utf-8")


def sub1(old, new):
    global t
    n = t.count(old)
    assert n == 1, (n, old[:80])
    t = t.replace(old, new)


def remove_top(kind, name):
    """Remove one top-level def or constant (and only it) by name."""
    global t
    lines = t.split("\n")
    pat = re.compile(rf"^def {re.escape(name)}\(" if kind == "def" else rf"^{re.escape(name)} = ")
    idx = [i for i, ln in enumerate(lines) if pat.match(ln)]
    assert len(idx) == 1, (name, idx)
    i = idx[0]
    j = i + 1
    while j < len(lines) and (lines[j] == "" or lines[j].startswith((" ", "\t", ")", "}", "]"))):
        j += 1
    del lines[i:j]
    t = re.sub(r"\n{4,}", "\n\n\n", "\n".join(lines))


# 1. Header: T-13 is gone, R-1069 named.
sub1('''     T-13 (R-885, owner 4 Dec 2026: "I just don't want time wasted in incorrect test cases"): when no GREEN whole
     run covers the commit, a FAILED whole run on such an ancestor counts too, when it failed ONLY on flows the
     phone-test-only change after it fixed, and green partial runs on the release commit re-ran every red and
     cancelled piece of it (one partial per piece, all its parts, same phone, API 34, no env row, no part skipped).
     See t13_cover().
''', '''     (T-13, R-885, the red-round path here, was folded into R-1069 on 17 Dec 2026: see nightly_lane().)
''')
sub1('''Each phone passes when ONE of these is true:''',
     '''R-1069 (owner, 16 Dec 2026, F406 part 4) comes first: each phone lane starts from its NEWEST finished whole round
on an ancestor, green or red; its red parts and the parts the changes since it touch must pass in partial runs on
the release commit (nightly_lane). The paths below still count when that path does not apply.

Each phone passes when ONE of these is true:''')

# 1b. The R-1050 section's own note: its base rules became R-1069's.
sub1("""#   - per lane (default phone, owner phone, journeys) the base is the newest WHOLE run on main, green on its first
#     attempt (a run made green by "Re-run failed jobs" is red then green, never plain green), on an ancestor;
#   - every finished whole run of that lane on main after the base that is red needs, on the release commit, a green
#     partial run (same phone) of the parts of exactly its red flows (journeys: a green journeys run); flows on the
#     fix-me list outside the protected areas are reported, not required; an unreadable red run blocks;
""", """#   - (R-1069, 17 Dec 2026: the base per lane is now its NEWEST finished whole round, green or red, and its red
#     parts must pass again on the release commit: see the R-1069 section below. Flows on the fix-me list outside
#     the protected areas are still reported, not required.)
""")

# 2. The T-13 section keeps only the helpers the R-1069 path and other scripts use.
sub1("# ------------------------------------------------------------------ T-13 (R-885): finish a red round\n",
     "# ------------------------------------------------------------------ reading a whole round's pieces and logs\n")
for kind, name in (("const", "YAML_REF"), ("const", "SKIPPED_PART"), ("def", "t13_pieces"), ("def", "removed_flows"),
                   ("def", "removal_record"), ("def", "t13_failures"),
                   ("const", "FAILED_PART"), ("def", "t13_rerun_parts"), ("def", "t13_left"),
                   ("def", "failed_whole_runs"), ("def", "t13_cover"), ("def", "nightly_base"),
                   ("def", "need_from_reds"), ("def", "nightly_lane"), ("def", "nightly_path"), ("def", "ios_gate")):
    remove_top(kind, name)
sub1('''    """PURE. A partial run that may stand in for a piece: same API 34 phone as named, no env row, no skipped part."""''',
     '''    """PURE. A partial run that may count: same API 34 phone as named, no env row, no skipped part (R-1069 reads
    the skipped parts from its log instead: proved_parts)."""''')

# 3. covered_by counts what a partial run proved.
sub1('''            got = {p.lower() for p in partial_parts(r.get("display_title"))}
            ran |= got''',
     '''            # R-1069: the parts the run PROVED when the gate read its log (the chain parts the runner ran first,
            # minus a part it skipped), else the parts its name lists.
            got = {p.lower() for p in (r["proved"] if "proved" in r else partial_parts(r.get("display_title")))}
            ran |= got''')

# 4. The R-1069 path: new helpers, lanes, nightly_path and the iPhone gate, before failed_partials.
block = (HERE / "new_block.py").read_text(encoding="utf-8")
lane = (HERE / "new_lane.py").read_text(encoding="utf-8")
ios = (HERE / "new_ios.py").read_text(encoding="utf-8")
sub1("\n\ndef failed_partials(sha, kind):", "\n\n" + block + lane + "\n\n" + ios + "\n\ndef failed_partials(sha, kind):")

# 5. ios_cover: the base run's red names need a trial too.
sub1('''def ios_cover(sc, heads, whole_runs, trials):
    """PURE. (ok, why) for the iPhone. Shared or native code, a file off the map, or an iPhone flow no trial name
    runs (sc['ios_whole']) needs an iPhone whole run green on its first attempt on the release commit or a
    paperwork-only commit just before it; otherwise every trial name the changes reach (sc['ios']) needs a trial
    run green on its first attempt there."""''',
     '''def ios_cover(sc, heads, whole_runs, trials, red=()):
    """PURE. (ok, why) for the iPhone. Shared or native code, a file off the map, or an iPhone flow no trial name
    runs (sc['ios_whole']) needs an iPhone whole run green on its first attempt on the release commit or a
    paperwork-only commit just before it; otherwise every trial name the changes reach (sc['ios']) and every red name
    of the base run (`red`, R-1069) needs a trial run green on its first attempt there."""''')
sub1('''    left = sorted(set(sc.get("ios") or []) - ran)''', '''    want = set(sc.get("ios") or []) | set(red)
    left = sorted(want - ran)''')
sub1('''    return True, ("iPhone: trial runs on this commit ran " + ", ".join(sorted(sc.get("ios") or [])) if sc.get("ios")
                  else "iPhone: the changes reach no iPhone flow")''',
     '''    return True, ("iPhone: trial runs on this commit ran " + ", ".join(sorted(want)) if want
                  else "iPhone: the changes reach no iPhone flow")''')

# 6. gate(): the report names the lanes to run; the words say what passed.
sub1("    # R-1050: the nightly-green path first; a red nightly not fixed and the fix-me list's blockers stop every path.",
     "    # R-1050, R-1069: the newest-round path first; a red round not fixed and the fix-me list's blockers stop every\n"
     "    # path.")
sub1('''        summary(True, "Phone test **passed** (R-1050): the newest nightly whole runs (default phone, owner phone, "
                      "journeys) are green on an ancestor, and green partial runs on this commit ran every part the "
                      "changes after them touch. Build check passed too.")''',
     '''        summary(True, "Phone test **passed** (R-1069): the newest finished whole rounds (default phone, owner "
                      "phone) and journeys run on an ancestor count, and green partial runs on this commit ran their "
                      "red parts and every part the changes after them touch. Build check passed too.")''')
sub1('''            summary(False, "**Blocked.** The nightly-green path passed, but the build check did not pass on this commit.")''',
     '''            summary(False, "**Blocked.** The newest-round path passed, but the build check did not pass on this commit.")''')
sub1('''        REPORT["missing"] = ["nightly"]''',
     '''        # R-1069: name the lanes, so release_preflight starts their runs ("fix-me list" starts nothing: it needs a fix).
        REPORT["missing"] = list(NIGHT_LANES) + (["fix-me list"] if FIXME_BLOCK else [])''')
sub1('''            parts.append(f"Or (R-1050, nightly-green path): {v}.")''',
     '''            parts.append(f"Or (R-1069, newest-round path): {v}.")''')

# 7. cover(): the T-13 call is gone (its case is the R-1069 path's).
sub1('''            say(f"{kind}: no passing phone test on {cur[:12]} ({step} back)")
            if kind in PHONES:
                red = failed_whole_runs(cur, kind)
                if red:
                    found = t13_cover(cur, sha, kind, red[0])
                    if found:
                        return found
            continue''',
     '''            say(f"{kind}: no passing phone test on {cur[:12]} ({step} back)")
            continue''')

# 8. Critic 15: a protected part does not count from a partial run where it passed only on the runner's own retry.
sub1("""            if first_try(r):
                ran_first |= got""", """            if first_try(r):
                ran_first |= got - {p.lower() for p in r.get("flaky", ())}""")

# 9. Critic 7: the release waits for the red parts' partial runs, as R-898 waits for whole runs.
sub1("""    if nightly_path(sha):
        if not ci_ok(sha):""", """    passed = nightly_path(sha)
    deadline = time.time() + PHONE_WAIT_SECONDS
    while (not passed and NIGHT_BLOCK and not FIXME_BLOCK and time.time() < deadline
           and any(running_runs(sha, lane) for lane in NIGHT_LANES if lane in NIGHTLY_LANES)):
        say(f"R-1069: partial runs are still going on {sha[:12]}; looking again in {PHONE_POLL_SECONDS} s")
        time.sleep(PHONE_POLL_SECONDS)
        PARTIAL_NEEDED.clear()
        REPORT["partial"] = {}
        passed = nightly_path(sha)
    if passed:
        if not ci_ok(sha):""")

# 9b. The block message names the rule that now makes it.
sub1('''        msg = "R-1050: " + "; ".join(NIGHT_BLOCK + FIXME_BLOCK)''',
     '''        msg = "R-1069: " + "; ".join(NIGHT_BLOCK + FIXME_BLOCK)''')

# 10. Critic 14: no t13_ name is left.
assert t.count("t13_ok_partial") >= 2
t = t.replace("t13_ok_partial", "usable_partial")

assert "t13_cover" not in t and "nightly_base" not in t and "need_from_reds" not in t, "a removed name is still used"
dst.write_text(t, encoding="utf-8", newline="\n")
print("phone_gate.py edited:", len(src.read_text(encoding="utf-8").splitlines()), "->", len(t.splitlines()), "lines")
```

### new_tests.py (new test classes RoundParts and IosRound)

```python
class RoundParts(unittest.TestCase):
    """R-1069 (owner 16 Dec 2026): each part's newest result, read from the runner's own u-part end lines. Real round
    47228675128 (0.81.0): pieces 1 and 2 cancelled, piece 3 failed."""

    PIECE9 = {"shard": "9-uat-f", "parts": "none", "only": "", "extra": "u750 u702 u439 clip"}
    LOG9 = ("2026-12-16T01:00:00.1Z [qa] gate part U750 begins\n"
            "2026-12-16T01:20:00.1Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
            "2026-12-16T01:21:00.1Z [qa] gate part U702 begins\n"
            "2026-12-16T01:40:00.1Z [qa] FLAKY U702: failed on the first try, passed when the whole part ran again\n"
            "2026-12-16T01:41:00.1Z [qa] gate part U439 begins\n"
            "2026-12-16T01:44:00.1Z [qa] PART U439 PASSED on its first try\n"
            "2026-12-16T01:45:00.1Z [qa] gate part CLIP begins\n")

    def setUp(self):
        self.matrix = pg.matrix_from_plan_log(REAL_MATRIX_LINE)

    def test_the_runner_prints_the_green_end_line_the_gate_reads(self):
        import flows_to_check as ftc
        runner = (ftc.QA / "run-device-qa.sh").read_text(encoding="utf-8")
        self.assertIn('then log "PART $up PASSED on its first try"; UPART=""; status=$prev; return 0; fi', runner)
        self.assertIn('log "FLAKY $up: failed on the first try', runner)
        self.assertIn('log "PART $up FAILED TWICE', runner)
        self.assertIn('log "NO RETRY $up: the first try', runner)
        line = "2026-12-16T01:00:00.1Z [qa] PART U782B PASSED on its first try\n"
        self.assertEqual(pg.piece_red_parts(["u782b", "u750"], "failure", False, line), {"u750"})

    def test_round_pieces_of_the_real_round(self):
        why, pieces = pg.round_pieces(REAL_JOBS, self.matrix)
        self.assertIsNone(why)
        self.assertEqual(pieces["3-uat-a"], ("failure", False))
        self.assertEqual(pieces["1-history-routines"], ("cancelled", False))
        jobs = [j for j in REAL_JOBS if j["name"] != "device-qa (4-workout)"]
        self.assertEqual(pg.round_pieces(jobs, self.matrix)[1]["4-workout"], ("unknown", False), "critic 4")
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        self.assertIsNotNone(pg.round_pieces(bad, self.matrix)[0])
        self.assertIsNotNone(pg.round_pieces(REAL_JOBS, None)[0])

    def test_only_a_upart_with_its_own_green_end_counts(self):
        listed = sorted(pg.piece_parts(self.PIECE9))
        # u750 red end; u702 FLAKY = passed; u439 green end; clip began and the piece stopped (no end line): again.
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, self.LOG9), {"u750", "clip"})
        self.assertEqual(pg.piece_red_parts(listed, "success", False, ""), set())
        for concl, again, log in (("cancelled", False, self.LOG9), ("timed_out", False, self.LOG9),
                                  ("failure", True, self.LOG9), ("failure", False, None), ("success", True, "")):
            self.assertEqual(pg.piece_red_parts(listed, concl, again, log), set(listed), (concl, again))
        # A round older than R-1069 prints no green end line: every part of its red piece runs again.
        old = "[qa] gate part U439 begins\n[qa] gate part U702 begins\n[qa] PART U750 FAILED TWICE (x)\n"
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, old), set(listed))
        no_retry = "[qa] gate part U702 begins\n[qa] NO RETRY U702: the first try showed an APP BUG\n"
        self.assertEqual(pg.piece_red_parts(["u702"], "failure", False, no_retry), {"u702"})
        both = "[qa] PART U702 PASSED on its first try\n[qa] PART U702 FAILED TWICE (x)\n"
        self.assertEqual(pg.piece_red_parts(["u702"], "failure", False, both), {"u702"}, "a red end always wins")

    def test_a_red_chain_part_brings_the_whole_chain(self):
        _, pieces = pg.round_pieces(REAL_JOBS, self.matrix)
        need = pg.round_red_parts({"conclusion": "failure"}, pieces, self.matrix, {})
        self.assertTrue(set(SHARD1.split()) <= need and set(SHARD2.split()) <= need and set(SHARD3.split()) <= need)
        one = {e["shard"]: ("success", False) for e in self.matrix}
        one["1-history-routines"] = ("failure", False)
        need = pg.round_red_parts({"conclusion": "failure"}, one, self.matrix, {"1-history-routines": "x"})
        self.assertEqual(need, set(SHARD1.split()), "critic 2: k..r ran on j's broken state")

    def test_a_red_round_with_no_red_piece_needs_a_whole_round(self):
        green = {e["shard"]: ("success", False) for e in self.matrix}
        self.assertIsNone(pg.round_red_parts({"conclusion": "failure"}, green, self.matrix, {}), "critic 1")
        self.assertEqual(pg.round_red_parts({"conclusion": "success"}, green, self.matrix, {}), set())

    def test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary(self):
        def run(i, sha, ts, c="failure"):
            return {"id": i, "head_sha": sha, "conclusion": c, "run_attempt": 1, "status": "completed",
                    "head_commit": {"timestamp": ts}, "created_at": "2026-12-0%dT00:00:00Z" % i}
        old_green = run(1, "A", "2026-12-01T00:00:00Z", "success")
        red = run(2, "B", "2026-12-02T00:00:00Z")
        stopped = run(3, "C", "2026-12-03T00:00:00Z", "cancelled")
        late_on_old = run(4, "A", "2026-12-01T00:00:00Z")  # made last, but on older code
        read = lambda r: (REAL_JOBS, self.matrix, {})
        yes = lambda a, b: True
        base, info, canary, _ = pg.newest_round([old_green, red, stopped, late_on_old], "D", yes, read)
        self.assertEqual((base["id"], canary), (2, {"u444", "u401"}))
        self.assertEqual(pg.newest_round([old_green], "D", yes, read)[:3], (old_green, None, set()))
        self.assertEqual(pg.newest_round([old_green, red], "D", lambda a, b: a != "B", read)[0]["id"], 1)
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        base, _, _, notes = pg.newest_round([old_green, red], "D", yes, lambda r: (bad, self.matrix, {}))
        self.assertEqual(base["id"], 1)
        self.assertTrue(any("build" in n for n in notes))

        def broken(r):
            raise OSError("api down")

        base, info, _, _ = pg.newest_round([old_green, red], "D", yes, broken)
        self.assertEqual(base["id"], 2)
        self.assertIn("api down", info)

    def test_a_partial_run_proves_the_chain_it_ran_minus_what_it_skipped(self):
        self.assertEqual(pg.ran_parts({"c"}, ""), {"c"})  # C starts alone
        self.assertEqual(pg.ran_parts({"d"}, ""), {"a", "b", "c", "d"})  # D brings in A, B and C first
        self.assertEqual(pg.ran_parts({"br", "u750"}, "x [qa] PART BR SKIPPED (partial run): no server\n"), {"u750"})
        self.assertEqual(pg.ran_parts({"invf"}, "x [qa] PART INV-f SKIPPED (partial run): y\n"), set())
        self.assertEqual(pg.ran_parts({"u750"}, "x [qa] PART U9 SKIPPED (partial run): y\n"), set(), "unknown skip")
        self.assertEqual(pg.ran_parts({"u750"}, None), set(), "unreadable log")

    def test_covered_by_counts_what_a_run_proved_and_not_a_retry_for_strict_parts(self):
        r = {"display_title": partial("d", "default"), "proved": {"a", "b", "c", "d"}}
        self.assertEqual(pg.covered_by({"b", "d", "e"}, [r]), ["e"])
        r = {"display_title": partial("br,u750", "default"), "proved": {"u750"}}
        self.assertEqual(pg.covered_by({"br", "u750"}, [r]), ["br"])
        r = {"display_title": partial("u750", "default"), "proved": {"u750"}, "flaky": {"u750"}}
        self.assertEqual(pg.covered_by({"u750"}, [r], strict={"u750"}), ["u750"], "critic 15")
        self.assertEqual(pg.covered_by({"u750"}, [r]), [])

    def test_reruns_pack_into_at_most_three_runs_side_by_side(self):
        self.assertEqual(pg.pack_runs([]), [])
        self.assertEqual(pg.pack_runs(["j", "c", "u750"]), ["c,j", "u750"])
        runs = pg.pack_runs(["uatc", "u725", "u344", "u701", "u942", "w"])
        self.assertEqual(len(runs), 3)
        self.assertEqual(runs[0], "uatc")  # the longest part opens the first run
        self.assertEqual(sorted(p for r in runs for p in r.split(",")), sorted(["uatc", "u725", "u344", "u701", "u942", "w"]))
        big = ["uatc", "u725", "u344", "u788", "u792", "u366", "u952", "u673", "u576", "u782", "u194", "u454", "u891"]
        self.assertIsNone(pg.pack_runs(big, k=1), "one run over 240 min: a whole round instead")
        self.assertIsNotNone(pg.pack_runs(big), "three runs of ~116 min")


class IosRound(unittest.TestCase):
    """R-1069 on the iPhone: the newest finished whole run counts; its red names need a trial on the release."""

    LOG = ("2026-12-16T01:00:00.1234567Z launch ,ios-first-screens,ios-save-to-gallery,ios-rest-alert,\n"
           "2026-12-16T01:00:00.2234567Z gym ,ios-gate-qr,ios-share-r858,ios-r783-cards,ios-r862-help,ios-r878-camera,\n"
           "2026-12-16T01:00:00.3234567Z plus ,ios-r899-plus,\n")

    def jobs(self, **c):
        return [{"name": "build", "conclusion": "success"}] + [
            {"name": f"checks ({g})", "conclusion": c.get(g, "success")} for g in ("launch", "gym", "plus")]

    def test_groups_are_read_from_the_build_log(self):
        g = pg.ios_groups_from_log(self.LOG)
        self.assertEqual(sorted(g), ["gym", "launch", "plus"])
        self.assertEqual(g["plus"], ["ios-r899-plus"])

    def test_a_red_group_reruns_all_its_names(self):
        groups = pg.ios_groups_from_log(self.LOG)
        log = "2026-12-16T02:00:00.1Z - FAILED: ios-share-r858 (step share_r858), log maestro-r858.log\n"
        self.assertEqual(pg.ios_round_red(self.jobs(gym="failure"), groups, {"gym": log}), (None, set(groups["gym"])))
        self.assertEqual(pg.ios_round_red(self.jobs(gym="timed_out"), groups, {"gym": log})[1], set(groups["gym"]))
        jobs = self.jobs()
        jobs[2]["run_attempt"] = 2
        self.assertEqual(pg.ios_round_red(jobs, groups, {})[1], set(groups["gym"]))

    def test_a_failed_build_or_a_missing_group_says_nothing(self):
        groups = pg.ios_groups_from_log(self.LOG)
        jobs = self.jobs()
        jobs[0]["conclusion"] = "failure"
        self.assertIsNotNone(pg.ios_round_red(jobs, groups, {})[0])
        self.assertIsNotNone(pg.ios_round_red(self.jobs()[:2], groups, {})[0])
        self.assertIsNotNone(pg.ios_round_red(self.jobs(), {}, {})[0])

    def test_the_newest_complete_run_is_the_base(self):
        def run(i, ts, c):
            return {"id": i, "head_sha": "S%d" % i, "conclusion": c, "run_attempt": 1, "status": "completed",
                    "head_commit": {"timestamp": ts}}
        groups = pg.ios_groups_from_log(self.LOG)

        def read(r):
            if r["id"] == 3:  # the 15-minute set-up failure
                return [{"name": "build", "conclusion": "failure"}], {}, {}
            return self.jobs(gym="failure"), groups, {"gym": "- FAILED: ios-gate-qr (step gate_qr), log x\n"}

        runs = [run(1, "2026-12-01", "success"), run(2, "2026-12-02", "failure"), run(3, "2026-12-03", "failure")]
        base, red, notes = pg.ios_round(runs, "T", lambda a, b: True, read)
        self.assertEqual((base["id"], red), (2, set(groups["gym"])))
        self.assertTrue(any("build" in n for n in notes))
        self.assertEqual(pg.ios_round(runs[:1], "T", lambda a, b: True, read)[:2], (runs[0], set()))

    def test_red_names_need_a_green_first_try_trial(self):
        sc = {"ios_whole": [], "ios": []}
        t = {"display_title": "iPhone trial only=ios-gate-qr,ios-r783-cards", "status": "completed",
             "conclusion": "success", "run_attempt": 1}
        self.assertFalse(pg.ios_cover(sc, ["R"], [], [], {"ios-gate-qr"})[0])
        self.assertTrue(pg.ios_cover(sc, ["R"], [], [t], {"ios-gate-qr"})[0])
        self.assertFalse(pg.ios_cover(sc, ["R"], [], [dict(t, run_attempt=2)], {"ios-gate-qr"})[0])

    def test_ios_gate_asks_for_a_trial_of_the_red_group(self):
        names = ("api", "is_ancestor", "ios_reader", "paperwork_heads", "release_scope_of", "ios_trials", "say")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        said = []
        red = {"id": 2, "head_sha": "B", "conclusion": "failure", "run_attempt": 1, "status": "completed",
               "path": ".github/workflows/ios.yml", "display_title": "iPhone build (simulator)"}
        groups = pg.ios_groups_from_log(self.LOG)
        pg.api = lambda path: {"workflow_runs": [red]}
        pg.is_ancestor = lambda a, b: True
        pg.ios_reader = lambda r: (self.jobs(gym="failure"), groups, {"gym": "- FAILED: ios-r783-cards (step r783)\n"})
        pg.paperwork_heads = lambda sha: [sha]
        pg.release_scope_of = lambda base, sha: {"ios_whole": [], "ios": []}
        pg.ios_trials = lambda heads: []
        pg.say = said.append
        self.assertEqual(pg.ios_gate("R"), 1)
        gym = ",".join(sorted(groups["gym"]))
        self.assertTrue(any("`only` = " + gym in s for s in said), said)
        pg.ios_trials = lambda heads: [{"display_title": "iPhone trial only=" + gym,
                                        "status": "completed", "conclusion": "success", "run_attempt": 1}]
        self.assertEqual(pg.ios_gate("R"), 0)
```

### c4_test_edit.py (applies every test_phone_gate.py edit)

```python
"""C4 (R-1069) proof helper: apply the planned test_phone_gate.py edits to a copy. Usage: c4_test_edit.py <src> <dst>."""
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
src, dst = Path(sys.argv[1]), Path(sys.argv[2])
t = src.read_text(encoding="utf-8")


def sub1(old, new):
    global t
    n = t.count(old)
    assert n == 1, (n, old[:80])
    t = t.replace(old, new)


def block_end(lines, i, indent):
    j = i + 1
    while j < len(lines) and (lines[j].strip() == "" or len(lines[j]) - len(lines[j].lstrip()) > indent):
        j += 1
    return j


def remove_class(name):
    global t
    lines = t.split("\n")
    i = [k for k, ln in enumerate(lines) if ln.startswith(f"class {name}(")]
    assert len(i) == 1, name
    del lines[i[0]:block_end(lines, i[0], 0)]
    t = re.sub(r"\n{4,}", "\n\n\n", "\n".join(lines))


def remove_test(name):
    global t
    lines = t.split("\n")
    i = [k for k, ln in enumerate(lines) if ln.startswith(f"    def {name}(")]
    assert len(i) == 1, name
    j = block_end(lines, i[0], 4)
    while j > i[0] and lines[j - 1].strip() == "":
        j -= 1
    del lines[i[0]:j + 1 if j < len(lines) and lines[j].strip() == "" else j]
    t = "\n".join(lines)


# 1. T13Pure keeps its tests of the helpers R-1069 reads with; the T-13-only tests go with T-13.
sub1("class T13Pure(unittest.TestCase):", "class RoundLogs(unittest.TestCase):")
for n in ("test_a_deleted_flow_counts_as_reached_but_a_kept_one_does_not", "test_a_deleted_flow_not_on_record_explains_nothing",
          "test_only_the_removal_list_puts_a_deletion_on_record", "test_a_red_piece_reruns_only_the_failed_part_and_after",
          "test_the_real_run_is_red_only_in_pieces_1_2_3", "test_a_failed_build_or_a_missing_piece_is_not_eligible",
          "test_failures_must_be_on_changed_flows", "test_each_red_piece_needs_one_partial_with_all_its_parts",
          # NightlyPath: nightly_base and need_from_reds are gone (round_pieces / red_round_parts, RoundParts below).
          "test_base_is_the_newest_plain_green_ancestor_and_reds_after_it_are_listed", "test_a_rerun_green_is_never_plain_green",
          "test_cancelled_running_and_non_ancestor_runs_say_nothing",
          "test_red_fixme_flow_outside_protected_areas_is_reported_not_required",
          "test_a_red_flow_no_part_runs_can_never_be_covered", "test_large_text_parts_are_never_asked_for",
          # NightlyLane: the red-after-base cases become the newest-round cases below.
          "test_a_red_nightly_after_the_base_blocks_until_its_flows_rerun_green",
          "test_an_unreadable_red_nightly_blocks_naming_the_run"):
    remove_test(n)
remove_class("T13Gate")

# 2. NightlyLane fakes the new readers too.
sub1('''        saved = {n: getattr(pg, n) for n in ("lane_runs", "is_ancestor", "release_scope_of", "green_partials",
                                             "failed_partials", "run_red_flows", "say", "green_runs",
                                             "paperwork_heads")}''',
     '''        saved = {n: getattr(pg, n) for n in ("lane_runs", "is_ancestor", "release_scope_of", "green_partials",
                                             "failed_partials", "run_red_flows", "say", "green_runs",
                                             "paperwork_heads", "proved_parts", "round_reader", "run_jobs")}''')
sub1('''        pg.paperwork_heads = lambda sha: [sha]
        pg.say = lambda m: None
        pg.NIGHT_BLOCK.clear()''',
     '''        pg.paperwork_heads = lambda sha: [sha]
        pg.say = lambda m: None
        # R-1069: a partial proves the parts its name lists (and the chain parts the runner runs first); the newest
        # round is the real 0.81.0 round (piece 3 red, pieces 1 and 2 cancelled) with self.logs as its red pieces' logs.
        pg.proved_parts = lambda run: (pg.ran_parts(pg.partial_parts(run.get("display_title")), ""), set())
        self.logs = {}
        pg.round_reader = lambda run: (REAL_JOBS, pg.matrix_from_plan_log(REAL_MATRIX_LINE), self.logs)
        pg.run_jobs = lambda rid: []
        pg.UNREAD.clear()
        pg.NIGHT_BLOCK.clear()''')

lane_tests = '''
    def asked(self):
        return [r for r in pg.REPORT["partial"]["default"].split(";") if r]

    def test_a_red_round_needs_its_red_and_cancelled_pieces_again(self):
        import release_scope as rs
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure"), self.green(1)]
        self.logs = {"3-uat-a": REAL_FAILED_LOG}  # older than R-1069: no green end line, so all of piece 3 again
        ok, _ = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertTrue(any("round 2 on main is red" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        runs = self.asked()
        self.assertLessEqual(len(runs), 3)
        self.assertEqual({p for r in runs for p in r.split(",")},
                         (set(SHARD1.split()) | set(SHARD2.split()) | set(SHARD3.split()) | {"ulook"}) - rs.RETIRED_PARTS)
        self.assertNotIn("w", {p for r in runs for p in r.split(",")}, "piece 4 passed: it counts from the round")
        # Negative: the same partial runs on the release commit, green, clear it.
        pg.NIGHT_BLOCK.clear()
        self.green_partials = [{"id": 50 + i, "display_title": partial(r, "default")} for i, r in enumerate(runs)]
        self.assertTrue(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(pg.NIGHT_BLOCK, [])

    def test_only_the_red_part_of_a_failed_piece_runs_again(self):
        matrix = [{"shard": "0-canary", "parts": "", "only": "u444 u401", "extra": ""},
                  {"shard": "9-uat-f", "parts": "", "only": "", "extra": "u750 u702 u439"}]
        jobs = [{"name": "plan", "conclusion": "success"}, {"name": "build", "conclusion": "success"},
                {"name": "device-qa (0-canary)", "conclusion": "success"},
                {"name": "device-qa (9-uat-f)", "conclusion": "failure"}]
        log = ("[qa] PART U750 FAILED TWICE (the first try is kept in try1/)\\n[qa] PART U702 PASSED on its first try\\n"
               "[qa] FLAKY U439: failed on the first try, passed when the whole part ran again\\n")
        pg.round_reader = lambda run: (jobs, matrix, {"9-uat-f": log})
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure")]
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(sorted(self.asked()), ["u750", "ulook"])

    def test_a_round_red_only_in_its_report_job_needs_a_whole_round(self):
        jobs = [dict(j, conclusion="success") if j["name"].startswith("device-qa") else j for j in REAL_JOBS]
        pg.round_reader = lambda run: (jobs, pg.matrix_from_plan_log(REAL_MATRIX_LINE), {})
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure")]
        ok, why = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertIn("whole round", why)
        self.assertEqual(pg.REPORT["partial"]["default"], "")
        self.assertTrue(any("red outside its pieces" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)

    def test_a_cancelled_newer_round_asks_for_the_canary_again(self):
        self.lanes["default"] = [dict(self.green(3, "C"), conclusion="cancelled"), self.green(1)]
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(sorted(p for r in self.asked() for p in r.split(",")), ["u401", "u444", "ulook"])
        self.assertTrue(any("cancelled" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)

    def test_an_unreadable_newest_round_blocks_naming_it_and_starts_nothing(self):
        self.lanes["default"] = [dict(self.green(7, "C"), conclusion="failure"), self.green(1)]

        def broken(run):
            raise OSError("api down")

        pg.round_reader = broken
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertTrue(any("round 7" in b and "could not be read" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        self.assertEqual(pg.UNREAD, ["default"], "critic 9: the report says re-check, not a whole round")

    def test_journeys_lane_takes_the_newest_finished_run(self):
        self.lanes["journeys"] = [dict(self.green(2, "C"), conclusion="failure"), self.green(1)]
        self.assertFalse(pg.nightly_lane("D", "journeys", {}, self.cfg)[0])
        self.assertTrue(any("journeys: run 2" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        pg.green_runs = lambda sha, kind: [{"id": 9}] if kind == "journeys" else []
        self.assertTrue(pg.nightly_lane("D", "journeys", {}, self.cfg)[0])

    def fake_gate(self):
        names = ("ci_runs", "owner_recheck", "nightly_path", "summary", "running_runs", "ci_ok", "PHONE_POLL_SECONDS")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(lambda: [x.clear() for x in (pg.NIGHT_LANES, pg.NIGHT_BLOCK, pg.FIXME_BLOCK)])
        pg.ci_runs = lambda sha: [{"id": 1}]
        pg.owner_recheck = lambda sha: None
        pg.summary = lambda ok, headline: None
        pg.ci_ok = lambda sha: True
        pg.PHONE_POLL_SECONDS = 0

    def test_a_blocked_round_names_its_lanes_for_the_release_helper(self):
        self.fake_gate()

        def path(sha):
            pg.NIGHT_LANES[:] = ["default", "journeys"]
            pg.NIGHT_BLOCK[:] = ["default: red"]
            pg.FIXME_BLOCK[:] = ["fix-me: u750 listed 8 days"]
            return False

        pg.nightly_path = path
        self.assertEqual(pg.gate("B"), 1)
        self.assertEqual(pg.REPORT["missing"], ["default", "journeys", "fix-me list"])

    def test_the_release_waits_for_the_red_parts_partial_runs(self):
        self.fake_gate()
        calls = []

        def path(sha):
            calls.append(sha)
            pg.NIGHT_LANES[:] = [] if len(calls) == 3 else ["default"]
            pg.NIGHT_BLOCK[:] = [] if len(calls) == 3 else ["default: round 2 on main is red in parts u750"]
            return len(calls) == 3

        pg.nightly_path = path
        pg.running_runs = lambda sha, lane: [{"id": 7, "status": "in_progress"}] if lane == "default" else []
        self.assertEqual(pg.gate("B"), 0, "critic 7: it waits, as R-898 waits for whole runs")
        self.assertEqual(len(calls), 3)
        # Negative: nothing running = no wait, the gate blocks at once.
        calls.clear()
        pg.running_runs = lambda sha, lane: []
        self.assertEqual(pg.gate("B"), 1)
        self.assertEqual(len(calls), 1)
'''
sub1('''    def test_a_touched_fixme_flow_must_still_run(self):''', lane_tests.lstrip("\n") + '''
    def test_a_touched_fixme_flow_must_still_run(self):''')

# 3. The new classes go before G5Review.
sub1("class G5Review(unittest.TestCase):", (HERE / "new_tests.py").read_text(encoding="utf-8") + "class G5Review(unittest.TestCase):")
for gone in ("t13_", "nightly_base", "need_from_reds", "removed_flows", "removal_record", "failed_whole_runs"):
    assert gone not in t, gone
dst.write_text(t, encoding="utf-8", newline="\n")
print("test_phone_gate.py edited:", len(src.read_text(encoding="utf-8").splitlines()), "->", len(t.splitlines()), "lines")
```

### c4_rp_edit.py (release_preflight.py, test_release_speed.py, qa-device.yml, test_qa_shards.py, qa_dispatch.py, qa-autostart.yml, qa_shards.py, run-device-qa.sh: python c4_rp_edit.py <worktree>)

```python
"""C4 (R-1069) proof helper: release_preflight.py and its test, plus qa-device.yml. Usage: c4_rp_edit.py <repo root>."""
import sys
from pathlib import Path

root = Path(sys.argv[1])


def edit(rel, pairs):
    p = root / rel
    t = p.read_text(encoding="utf-8")
    for old, new in pairs:
        assert t.count(old) == 1, (rel, t.count(old), old[:70])
        t = t.replace(old, new)
    p.write_text(t, encoding="utf-8", newline="\n")
    print("edited", rel)


edit("scripts/ci/release_preflight.py", [
    ('''def dispatch_plan(report: dict) -> list[tuple]:
    """R-898. PURE. What to start for a phone-gate report: ("ci",), ("qa", only, profile), ("journeys",)."""
    out = []
    if report.get("ci") == "none":
        out.append(("ci",))
    for kind in report.get("missing") or []:
        if kind == "journeys":
            out.append(("journeys",))
        else:
            out.append(("qa", (report.get("partial") or {}).get(kind, ""), kind))
    return out''',
     '''PHONE_KINDS = ("default", "owner")


def partial_runs(report: dict, kind: str) -> list[str]:
    """PURE. R-1069: the partial runs one phone needs ("only1;only2": up to 3, side by side); [] = one whole run."""
    return [x for x in str((report.get("partial") or {}).get(kind) or "").split(";") if x]


def dispatch_plan(report: dict) -> list[tuple]:
    """R-898, R-1069. PURE. What to start for a phone-gate report: ("ci",), ("qa", only, profile) once per partial
    run (or once with only "" for a whole run), ("journeys",). Other kinds (the fix-me list, the owner recheck) need a
    fix, not a run: nothing starts for them."""
    out = []
    if report.get("ci") == "none":
        out.append(("ci",))
    for kind in report.get("missing") or []:
        if kind == "journeys":
            out.append(("journeys",))
        elif kind in PHONE_KINDS:
            out += [("qa", only, kind) for only in partial_runs(report, kind)] or [("qa", "", kind)]
    return out'''),
    ('''        else:
            parts = (report.get("partial") or {}).get(kind)
            out.append(f"phone run, profile {kind}: " + (f"a green partial run with only={parts}" if parts else
                                                          "a green whole run on API 34 covering this commit"))
    return out''',
     '''        elif kind in PHONE_KINDS:
            runs = partial_runs(report, kind)
            out += ([f"phone run, profile {kind}: a green partial run with only={only}" for only in runs] or
                    [f"phone run, profile {kind}: a green whole run on API 34 covering this commit"])
        else:
            out.append(f"{kind}: needs a fix first (the release check's summary says what)")
    return out'''),
])

edit("scripts/ci/test_release_speed.py", [
    ('''    def test_missing_lines_say_exactly_what(self):''',
     '''    def test_several_partial_runs_start_side_by_side(self):
        # R-1069: the gate asks for up to 3 partial runs per phone ("only1;only2"); a fix-me blocker starts nothing.
        rep = {"ci": "pass", "missing": ["default", "owner", "fix-me list"], "partial": {"default": "c,j;u750", "owner": ""}}
        self.assertEqual(rp.dispatch_plan(rep), [("qa", "c,j", "default"), ("qa", "u750", "default"), ("qa", "", "owner")])
        self.assertEqual(rp.missing_lines(rep), [
            "phone run, profile default: a green partial run with only=c,j",
            "phone run, profile default: a green partial run with only=u750",
            "phone run, profile owner: a green whole run on API 34 covering this commit",
            "fix-me list: needs a fix first (the release check's summary says what)"])

    def test_missing_lines_say_exactly_what(self):'''),
])

edit(".github/workflows/qa-device.yml", [
    ('''# Fail fast (R-884, 4 Dec 2026): a red canary cancels the whole round; a red part anywhere else stops only
# its own piece (the emulator stops before its next part, QA_FAILFAST) and the other shards run on.''',
     '''# Fail fast (R-884, 4 Dec 2026): a red canary cancels the whole round. R-1069 (17 Dec 2026, F406 part 4): a red
# part anywhere else no longer stops its piece (QA_FAILFAST is not set): every part runs to its end, so the release
# gate re-runs only the red parts (phone_gate.py), not every part after them. A red piece now runs to its end
# instead of stopping early, so a red round can take as long as a green one (its longest piece, about 130 min).'''),
    ('''      # now only a red canary does (its last step below); a red part stops only its own piece (QA_FAILFAST), so
      # the green shards keep their evidence and a test-only fix reruns just the red pieces (R-885). Last night''',
     '''      # now only a red canary does (its last step below); a red part stops nothing (R-1069: every part runs), so
      # the green shards keep their evidence and a test-only fix reruns just the red parts. Last night'''),
    ('''          script: QA_FAILFAST="${{ (inputs.only == '' || inputs.only == null) && '1' || '' }}" QA_ONLY=''',
     '''          script: QA_ONLY='''),
    ('''      # so the rest would fail too). A red part in any other piece stops only that piece (QA_FAILFAST); the
      # other shards run on, so a test-only fix reruns just the red pieces (R-885). A canary that is red only''',
     '''      # so the rest would fail too). A red part in any other piece stops nothing (R-1069); the other shards
      # run on, so a test-only fix reruns just the red parts. A canary that is red only'''),
])

edit("scripts/ci/test_qa_shards.py", [
    ('''        self.assertIn("QA_FAILFAST=", wf)''',
     '''        # R-1069 (17 Dec 2026): every part of a whole round runs to its end; the gate re-runs only the red parts.
        self.assertNotIn("QA_FAILFAST=", wf)'''),
])
edit("scripts/ci/qa_dispatch.py", [
    ("the release gate accepts that (R-375, T-13). ", "the release gate accepts that (R-375, R-1069). "),
])
edit(".github/workflows/qa-autostart.yml", [
    ("the gate's own tests (T-13 on the real 0.81.0 run)", "the gate's own tests (R-1069 on the real 0.81.0 round)"),
])
edit("scripts/ci/qa_shards.py", [
    ("(R-884: only the canary; another red piece stops only itself)",
     "(R-884: only the canary; R-1069: a red part elsewhere stops nothing)"),
])
edit("scripts/ci/test_qa_shards.py", [
    ("        # R-884: only a red canary stops the round; a red part elsewhere stops only its own piece.",
     "        # R-884, R-1069: only a red canary stops the round; a red part elsewhere stops nothing."),
])
# Self-review 16: a u-part that passes prints its own green end line, so the gate never reads "no red line" (a crash
# halfway, a NO_RETRY part, QA_RETRY=0) as a pass.
edit("apps/mobile/qa/run-device-qa.sh", [
    ('''  if [ "$status" = 0 ]; then UPART=""; status=$prev; return 0; fi''',
     '''  # R-1069: the release gate counts a u-part of a red piece only from this green end line (or FLAKY below)
  if [ "$status" = 0 ]; then log "PART $up PASSED on its first try"; UPART=""; status=$prev; return 0; fi'''),
])
```
