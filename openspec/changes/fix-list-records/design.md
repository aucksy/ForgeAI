# Design: the fix list really records flaky tests (R-1070, F406 part 5)

## Context

`scripts/ci/fix_me.py record` (fix-me.yml, after every finished qa-device run) reads the run's qa-labels artifact
through `qa_label.labels_of_run`. That calls `qa_label.api(url, raw=True)`, which opens the artifact address with
`urllib.request.urlopen`. GitHub answers with a redirect to its file store; urllib sends the same headers on, the
GitHub key included, and the file store answers 401. labels_of_run catches the error and returns None; record() reads
None as "no rows, nothing flaky". So docs/qa/fix-me.json has had 0 entries and 0 protected reds since 13 Dec 2026,
while protected tests passed only on their second try (proposal.md "Why"). `phone_gate.api_bytes` already follows
the redirect by hand without the key; qa_label never did.

The same `qa_label.api` reads job logs (`qa_label.job_log`) for the report job (pieces that left no labels.json) and
for the cloud-fault re-run (qa-cloud-retry.yml, R-884 T-05). Its recent summaries label red jobs with "no error line in
the log", a strong sign it read empty logs too (suspected, not measured job by job).

Further gaps the reader hid (the critic's review, review.md):
- fix_me named flows with `flow_of`, which needs ".yaml" in the text. The runner's flaky row says
  "uat-rel-r1023-c-offline: UNKNOWN: ..." and qa_label rows say flow "real-workout-w3-line", so most flows were not
  found and their area was unknown.
- The runner's flaky row takes the LAST WHY line of the whole shard, which can be an earlier part's flow.
- qa_label writes a row for an information-only check (where "info-w3l1f") that never fails a run.
- fix-me.yml pipes the record through `tee` without pipefail, so a failed record ends the job green; its concurrency
  group cancels a waiting record when a third run arrives.
- test_qa_label.py runs only inside phone runs, never before landing.

## Goals / Non-goals

Goals: the fix list reads every run's labels; each flaky or red test is named by its own flow file; a read failure
ends the job red; no run's record is lost; the runs missed from 13 to 17 Dec are recorded once. Non-goals: other kinds
of tests (iPhone, admin panel: change 6); the release check's code (phone_gate.py, unchanged).

## Decisions

| # | Decision | Why | Not chosen |
|---|---|---|---|
| D1 | `qa_label.api` opens every address through `_OPENER`, built with `_KeyStaysOnGitHub`, a redirect handler that removes the Authorization header when the redirect goes to another host. labels_of_run counts a cut download (http.client.HTTPException) as a read error and reads the newest qa-labels when a re-run run has two. | Proven: with the key the file store answers 401, without it 200; the patched reader read run 49652586959's labels (17 Dec). One class fixes every reader that uses qa_label.api. Critic 9, 14. | Rewriting every caller onto phone_gate.api_bytes: more files, and phone_gate.py is rewritten by change 4. |
| D2 | `labels_of_run(repo, run_id, token, strict=False)`. Strict: 3 tries 10 s apart, then RuntimeError("could not read the qa-labels of run N: ..."). None only when the run has no qa-labels artifact or it expired. fix_me reads strictly. `fix_me.py main` prints "::error::" and returns 2 when the run's own labels cannot be read (nothing saved), 3 when the run is saved but an older red run on its commit could not be read (that run is named and skipped). fix-me.yml runs the step with `set -o pipefail`, keeps the code (`\|\| rc=$?`), pushes what was saved, then ends with it. Other callers keep strict=False (run_red_flows already blocks on None; the report's 7-day list skips a run). | A check that cannot read its input must never pass quietly (gap type CHECKER-READS-NOTHING). Without pipefail the job stayed green (critic 1); one bad older run must not stop this run's record (critic 13). | A warning line only (nobody reads green job logs). Honouring GitHub's rate-limit wait: the red job names the run; it is re-run by hand. |
| D3 | fix_me names flows with `flow_named(text, field)`: a "<name>.yaml" in the text, else the runner's WHY form "<name>: ...", else the row's flow field, when apps/mobile/qa/<name>.yaml exists; `row_flow(row)` for qa-labels rows, which gives no flow for an information-only check (`is_info`: where starts with "info-") or a job-level row (it has "job": labelled from a whole log, its WHY line may be an earlier flow). | The real texts (run 49652586959) carry no ".yaml"; the file check stops a word like "check" from becoming a flow; an info check never fails a run (critic 2, 15). | Changing qa_label to write ".yaml" (old artifacts would still lack it). |
| D3b | The runner's upart() counts the WHY lines before a part's first try and writes the flaky row's "first" only from the lines after; a part that failed without a WHY line writes an empty "first", which the list keeps as "part X" (protected). | Critic 3: the shard's last WHY line can be an earlier part's flow, which could move a protected flake onto the list under another name. | The critic's check "the flow's part map holds this part": 168 of 519 flows have no part in part_map (loops such as uat-rel-r482-$fl.yaml), so correct names would be dropped. |
| D3c | `red_rows_flows(rows, all_named=True)` returns None when a red row (not CLOUD, not info) names no flow (a crash the scan found, a shell check, a timed-out or cancelled piece). The release check then blocks naming the run, as it does today. record() counts with all_named=False and gives no green night from a red nightly whose rows are not all named or not readable. | Critic 4: dropping unnamed rows would let a red nightly with an app crash pass when another row named a fix-me flow. Own find: a red night with unreadable labels gave every listed flow whose part ran a green night. | A "?row" marker set: it changes test_phone_gate.py, which change 4 rewrites. |
| D4 | Back-fill, once, after landing: `fix_me.py backfill --since 2026-12-13` records every finished run since 13 Dec, oldest first (record() is safe to repeat: runs, flows and nights are kept once), and the list is committed to main (task 3.2). Dry run on the real runs (17 Dec 03:02 to 03:09 IST, read-only, into a scratch file): 72 finished runs since 13 Dec, every one with readable results, none unreadable; 77 protected reds kept (10 red then green, 67 red on the first try only); 0 unprotected flaky tests (the list's entries stay empty); 10 nights added; one block: uat-rel-r482-d-swap.yaml red then green twice on 13 Dec (runs 49088208127 and 49112342583), which blocks a release until 20 Dec and clears by itself on 21 Dec. Run 49051917125 printed the task 1.4 lines. | His R-1050 rule was agreed on 13 Dec; skipping the missed results would waive it, and that is his call, not a plan's (critic 10). qa-labels live 14 days, so the runs can still be read. | No back-fill (the first plan): its reason ("nobody can re-check") was false. |
| D5 | record() prints what it read for every run: "labels of run N: x red row(s), y second-try pass(es)", or "run N has no qa-labels (...)". | The job's summary shows that the reader works, run by run. | |
| D6 | What starts to work once labels and logs can be read, all as already agreed: the fix-me list and its blocks (R-1050); the release check's red-flow reader (phone_gate.run_red_flows, R-1050 path until change 4); its "protected flow red in two runs on the release commit" block, which could not trigger while each unreadable run counted as a different "?run N" (owner answer 3: one retry, then block); the run summary's 7-day fix list (T-04, summary only, never red); the report job's labels for pieces with no labels.json; the cloud-fault re-run of runs whose every red job is the cloud machine (T-05), for phone, iPhone and journeys runs, once per run (an iPhone re-run takes a Mac slot). | They all read through qa_label.api; none changes its rule (critic 7, 17). | |
| D7 | fix-me.yml has no concurrency group; it tries 5 pushes, with a random 5 to 24 s wait after a refused push, each time reading main again and recording again. | GitHub keeps one waiting run per group and cancels the older one, so a third run finishing during a record lost its record (critic 8). A record is safe to repeat. | Keeping the group and sweeping for missed runs later: slower and more code. |
| D8 | A protected red-then-green row keeps `red_run` (the run that was red); one red run is kept once, however many green runs on its commit read it. | Critic 5: two green partial runs re-reading one red run counted twice and blocked. | |
| D9 | `attempt_red_rows` leaves out a job qa_label.label_job labels CLOUD MACHINE, the test the cloud-fault re-run itself uses. | R-884: a machine fault never counts against the app (critic 6). | |
| D10 | ci.yml runs test_qa_label.py right after test_fix_me.py, so the pre-push check and the landing robot run it too. | Critic 11: it ran only inside phone runs. | |

## Impact map

| Journey or part | What touches it | Still works |
|---|---|---|
| fix-me.yml after every qa-device run | fix_me.record reads labels strictly and names flows; pipefail; no concurrency group | still works: a run with no qa-labels (cancelled before the report job) prints "has no qa-labels" and the job stays green (test_a_run_with_no_labels_says_so_and_records_nothing). |
| Release check, Android (phone_gate.py, R-1050 path on main; change 4 later) | reads the list (fix_me.blockers), red flows (run_red_flows via red_rows_flows) and earlier attempts (attempt_red_rows) | still works: phone_gate.py unchanged; a red run whose rows are not all named still blocks naming the run (test_phone_gate.py 73 OK unchanged). |
| Phone runner, every u-part (run-device-qa.sh upart) | one count before the first try, one changed "first" line | still works: the green path only adds the count; `bash -n` passes; test_the_runner_names_only_this_parts_first_try runs the real function. |
| qa-device.yml report job ("Why the round failed") | qa_label report: job logs of pieces with no labels.json, the 7-day fix list | still works: the step ends with `\|\| echo`, so it never turns the round red; a cut download is now a skipped run, not a crash. |
| Cloud-fault re-run (qa-cloud-retry.yml, T-05) | qa_label.cloud_retry labels red jobs from their logs | still works: re-runs failed jobs once only when every red job is the cloud machine (should_rerun, unchanged; its tests pass). |
| CI check job (ci.yml) and the pre-push check | one more test line (about 1 s) | still works: change 3's ci.yml edit script, run on this ci.yml on 17 Dec, still applies and keeps the line. |
| Change 4 (release-gate-per-test, not built yet) | its one runner edit is the "PART X PASSED" line of upart(), which this change does not touch | still works: that line is still found once (checked 17 Dec); no edit text in qa_label.py, fix_me.py or their tests. |
| Changes 1 and 2 (land branches) | no shared files (checked 17 Dec on land/flaky-fence and land/phones-before-landing) | still works. |

## Who sees what

| Who | Before | After |
|---|---|---|
| Aakash (owner) | Nothing: the list was empty and no release was ever blocked by it. | A release can be blocked by his 13 Dec rule (a protected test flaky twice in 7 days; a listed test older than 7 days; a protected test red in two runs on the release commit), with a line naming the test and its runs. After the back-fill, the 13 to 17 Dec results count too. |
| Claude chats (release, test fixes) | fix-me summary: "Fix-me list: empty." | The list's real entries and blocks; each fix-me job says what it read, and turns red naming a run it could not read. |
| Members, gym owners, HQ | Nothing. | Nothing: no app, panel or server change. |

## Other side

| When this happens | The other side sees | How fast | How they are told |
|---|---|---|---|
| A phone run ends with a second-try pass | The fix list keeps it (protected_reds or entries) | when fix-me.yml ends, minutes after the run | the fix-me job's summary; docs/qa/fix-me.json on main |
| The labels of a run cannot be read | The fix-me job turns red, naming the run; the list is unchanged | when fix-me.yml ends | "::error" line in the job; the red job in Actions |
| An older red run on the commit cannot be read | The green run is saved; the job turns red naming the older run | when fix-me.yml ends | "::error::could not read the qa-labels of older red run N" |
| A protected test passes only on its second try twice in 7 days | The release check blocks | at the next release check | "protected flow X was red then green 2 times in 7 days (runs ...): find the cause before releasing" |
| A run's every red job is the cloud machine | The run's failed jobs run once more by themselves | minutes after the run | the cloud-fault re-run's summary |

## The 6-point checklist (openspec/config.yaml)

1. Every state: labels read (rows and flaky kept); no artifact (prints so, green); expired (same); unreadable
   (3 tries, then red naming the run); cut download (a read error); two artifacts (newest); an older run unreadable
   (saved, red); flaky text with a flow file, without one, or naming no real file; info row; job-level row; unnamed
   red row; a part with no WHY line.
2. The other side: see "Other side".
3. Each control's feedback: the fix-me job's summary lines and its red state; the release check's block line.
4. Fresh data on retry: each fix-me try reads main fresh (`git reset --hard origin/main`) and the run's own artifact;
   strict reads retry 3 times; a refused push records again.
5. Every platform: Android phone tests here; iPhone and panel in change 6.
6. Words: no member words change.

## Risks

- A short GitHub outage during fix-me.yml now turns that job red (after 3 tries). Re-running the job fixes it; a red
  job never leaves a half-written list.
- Blocks start: the first release after this lands, and the back-fill, may block on a protected test that was flaky
  twice in 7 days. That is the agreed rule; the block names the test.
- The cloud-fault re-run starts re-running cloud-machine reds (once per run), as designed in R-884; its machine-fault
  jobs never count against a flow (D9).

## Appendix A: the exact files (tested)

The proof ran on a scratch worktree of origin/main (f956b73a4): c5_edit.py applies every edit; the two test blocks
are inserted by it. Proof: test_qa_label.py 33 OK, test_fix_me.py 41 OK, test_phone_gate.py 73 OK (unchanged), and
`bash -n` on the runner passes. Old code with the new tests: 18 fail (6 failures and 12 errors across
test_qa_label.py and test_fix_me.py). Change 3's ci.yml edit script (faster-check design.md, task 1.1), run on the
edited ci.yml, still applies and keeps the new line. Live replay (read-only, scratch file): `fix_me.py backfill
--since 2026-12-13` (D4), which printed for run 49051917125 "labels of run 49051917125: 4 red row(s), 1 second-try
pass(es)" and "uat-rel-r439-b-same-set.yaml: protected"; the old code keeps nothing from that run.

### c5_edit.py (applies every edit: python c5_edit.py <repo root> tests, then code)

```python
"""C5 (R-1070): apply the planned edits of fix-list-records. Usage: c5_edit.py <repo root> tests|code
(tests = the two test files only, to see them red first; code = qa_label.py, fix_me.py, the runner's upart(),
ci.yml and fix-me.yml)."""
import re
import sys
from pathlib import Path

root, part = Path(sys.argv[1]), sys.argv[2]
assert part in ("tests", "code"), "the second word is tests or code"
HERE = Path(__file__).parent


def edit(rel, pairs):
    p = root / rel
    t = p.read_text(encoding="utf-8")
    for old, new in pairs:
        assert t.count(old) == 1, (rel, t.count(old), old[:70])
        t = t.replace(old, new)
    p.write_text(t, encoding="utf-8", newline="\n")
    print("edited", rel)


# 1. qa_label.py: the GitHub key never follows a redirect to another host; a strict read never returns "nothing";
#    a broken download is a read error; the newest qa-labels of a re-run run is read.
if part == "code":
  edit("scripts/ci/qa_label.py", [
    ('''import glob
import io
''', '''import glob
import http.client
import io
'''),
    ('''import subprocess
import sys
import urllib.error
import urllib.request
''', '''import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
'''),
    ('''def api(path, token, method="GET", raw=False):
    url = path if path.startswith("http") else "https://api.github.com" + path
    req = urllib.request.Request(url, method=method, headers={
        "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "qa-label"})
    with urllib.request.urlopen(req, timeout=60) as r:''',
     '''class _KeyStaysOnGitHub(urllib.request.HTTPRedirectHandler):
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


def api(path, token, method="GET", raw=False):
    url = path if path.startswith("http") else "https://api.github.com" + path
    req = urllib.request.Request(url, method=method, headers={
        "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "qa-label"})
    with _OPENER.open(req, timeout=60) as r:'''),
    ('''def labels_of_run(repo, run_id, token):
    try:
        arts = api("/repos/%s/actions/runs/%s/artifacts?name=qa-labels" % (repo, run_id), token).get("artifacts", [])
        if not arts or arts[0].get("expired"):
            return None
        z = zipfile.ZipFile(io.BytesIO(api(arts[0]["archive_download_url"], token, raw=True)))
        return json.loads(z.read(LABELS_JSON).decode("utf-8"))
    except (urllib.error.URLError, OSError, KeyError, ValueError, zipfile.BadZipFile):
        return None''',
     '''def labels_of_run(repo, run_id, token, strict=False):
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
    return None'''),
])

# 2. fix_me.py: name the flow the way the runner and qa_label write it (never an info-only check or a job-level
#    row); read the labels strictly; one red run counts once; a cloud-broken piece never counts; an unnamed red row
#    keeps the run's red flows unknown; say what was read; end red when something could not be read; back-fill.
if part == "code":
  edit("scripts/ci/fix_me.py", [
    ('''  python3 scripts/ci/fix_me.py report                        the list and what blocks, as plain lines''',
     '''  python3 scripts/ci/fix_me.py backfill --since YYYY-MM-DD   record every finished run since that day, oldest first
  python3 scripts/ci/fix_me.py report                        the list and what blocks, as plain lines'''),
    ('''LIST_PATH = os.path.join(ROOT, "docs", "qa", "fix-me.json")''',
     '''LIST_PATH = os.path.join(ROOT, "docs", "qa", "fix-me.json")
QA_DIR = os.path.join(ROOT, "apps", "mobile", "qa")'''),
    ('''YAML_REF = re.compile(r"([A-Za-z0-9_.-]+\\.yaml)")''',
     '''YAML_REF = re.compile(r"([A-Za-z0-9_.-]+\\.yaml)")
LEAD_NAME = re.compile(r"^\\s*([A-Za-z0-9_.-]+):")'''),
    ('''def days_between(a, b):''',
     '''def flow_named(text, field=""):
    """The flow file a failure text names: a "<name>.yaml" in it; else the runner's WHY form "<name>: ..." (the
    'first' of a flaky.jsonl row), else `field` (a qa-labels row's flow, written without ".yaml"), when
    apps/mobile/qa/<name>.yaml exists. None otherwise. R-1070: flow_of alone found no flow in most rows, so a
    flaky flow's area was never known."""
    f = flow_of(text)
    if f:
        return f
    m = LEAD_NAME.match(text or "")
    for name in ([m.group(1)] if m else []) + ([field] if field else []):
        name = name[:-5] if name.endswith(".yaml") else name
        if name and os.path.isfile(os.path.join(QA_DIR, name + ".yaml")):
            return name + ".yaml"
    return None


def is_info(row):
    """PURE. An information-only check's row (where = info-<name>, R-688 L1F): such a check never fails a run."""
    return (row.get("where") or "").startswith("info-")


def row_flow(row):
    """The flow file of one qa-labels row (its flow field, its why line), or None. Never for an information-only
    check (it never fails a run), nor for a job-level row (a piece with no labels.json, labelled from its whole log:
    its WHY line may be an earlier flow that passed on its retry) (R-1070 critic finds 2 and 15)."""
    if is_info(row) or "job" in row:
        return None
    return flow_of(row.get("flow")) or flow_named(row.get("why") or "", row.get("flow") or "")


def days_between(a, b):'''),
    ('''def add_flaky(data, flow, part, run, date, sha, cfg, why=""):
    """PURE (mutates data). Red then green on the same commit. Returns 'protected', 'added' or 'updated'."""
    import release_scope as rs
    key = flow or f"part {part}"
    if rs.is_protected_flow(key if flow else "", cfg):
        reds = data.setdefault("protected_reds", [])
        if any(r["flow"] == key and r["run"] == run and r.get("green_after") for r in reds):
            return "protected"
        reds.append(
            {"flow": key, "part": part, "date": date, "run": run, "sha": sha, "green_after": True, "why": why[:200]})''',
     '''def add_flaky(data, flow, part, run, date, sha, cfg, why="", red_run=None):
    """PURE (mutates data). Red then green on the same commit. Returns 'protected', 'added' or 'updated'.
    red_run: the earlier run that was red, when it is not `run` itself. One red run counts once, however many green
    runs on its commit read it again (R-1070 critic find 5)."""
    import release_scope as rs
    key = flow or f"part {part}"
    red = red_run or run
    if rs.is_protected_flow(key if flow else "", cfg):
        reds = data.setdefault("protected_reds", [])
        if any(r["flow"] == key and (r.get("red_run") or r["run"]) == red and r.get("green_after") for r in reds):
            return "protected"
        reds.append({"flow": key, "part": part, "date": date, "run": run, "red_run": red, "sha": sha,
                     "green_after": True, "why": why[:200]})'''),
    ('''def flaky_events(labels, prev_rows=None):
    """PURE. [(flow, part, why)] that were red then green, from a finished run's labels.json ('flaky': the runner's own
    second try) and, for a run made green by 'Re-run failed jobs', the earlier attempt's red rows (CLOUD rows are the
    machine, not the test, and are left out)."""
    out = []
    for f in (labels or {}).get("flaky", []):
        out.append((flow_of(f.get("first")), f.get("part"), f.get("first") or ""))
    for r in prev_rows or []:
        if r.get("label") == CLOUD:
            continue
        fl = flow_of(r.get("flow")) or flow_of(r.get("why")) or ((r.get("flow") or "") + ".yaml" if r.get("flow") else None)
        out.append((fl, None, r.get("why") or ""))
    seen, uniq = set(), []
    for e in out:
        if (e[0], e[1]) not in seen:
            seen.add((e[0], e[1]))
            uniq.append(e)
    return uniq''',
     '''def flaky_events(labels, prev_rows=None):
    """PURE. [(flow, part, why, red_run)] that were red then green, from a finished run's labels.json ('flaky': the
    runner's own second try; red_run None = this run) and the red rows of an earlier attempt or an earlier run on the
    commit (red_run = that run). CLOUD rows are the machine, not the test, and information-only checks never fail a
    run: both are left out."""
    out = []
    for f in (labels or {}).get("flaky", []):
        out.append((flow_named(f.get("first") or ""), f.get("part"), f.get("first") or "", None))
    for r in prev_rows or []:
        if r.get("label") == CLOUD or is_info(r):
            continue
        fl = row_flow(r) or ((r.get("flow") or "") + ".yaml" if r.get("flow") else None)
        out.append((fl, None, r.get("why") or "", r.get("red_run")))
    seen, uniq = set(), []
    for e in out:
        if (e[0], e[1], e[3]) not in seen:
            seen.add((e[0], e[1], e[3]))
            uniq.append(e)
    return uniq'''),
    ('''def red_rows_flows(rows):
    """PURE. The red flows of a run's labels rows (not the machine's own faults)."""
    out = set()
    for r in rows or []:
        if r.get("label") == CLOUD:
            continue
        f = flow_of(r.get("flow")) or flow_of(r.get("why"))
        if f:
            out.add(f)
    return out''',
     '''def red_rows_flows(rows, all_named=True):
    """PURE. The red flows of a run's labels rows (not the machine's own faults, not information-only checks).
    None when a red row names no flow file (a crash the scan found, a shell check, a timed-out or cancelled piece):
    the run's red flows are then not known, so the release check blocks naming the run, as it did while the labels
    could not be read (R-1070 critic find 4). all_named=False: the named flows only."""
    out = set()
    for r in rows or []:
        if r.get("label") == CLOUD or is_info(r):
            continue
        f = row_flow(r)
        if f:
            out.add(f)
        elif all_named:
            return None
    return out'''),
    ('''    import qa_label
    return qa_label.labels_of_run(pg.REPO, run_id, pg.TOKEN)''',
     '''    import qa_label
    return qa_label.labels_of_run(pg.REPO, run_id, pg.TOKEN, strict=True)'''),
    ('''def attempt_red_rows(pg, run_id, attempt):
    """The red flows of an earlier attempt of a run, read from its failed piece logs."""''',
     '''def attempt_red_rows(pg, run_id, attempt):
    """The red flows of an earlier attempt of a run, read from its failed piece logs. A piece the cloud machine broke
    (qa_label labels its job CLOUD MACHINE: the test the cloud-fault re-run uses) is left out: a machine fault never
    counts against a flow (R-884; R-1070 critic find 6)."""
    import qa_label'''),
    ('''        for line in pg.failed_lines(pg.job_log(j["id"])):''',
     '''        log = pg.job_log(j["id"])
        if qa_label.label_job(j, log).get("label") == CLOUD:
            continue
        for line in pg.failed_lines(log):'''),
    ('''    lab = labels(pg, run_id) or {}
    said = []''',
     '''    lab = labels(pg, run_id)
    said = [f"labels of run {run_id}: {len(lab.get('rows', []))} red row(s), {len(lab.get('flaky', []))} second-try "
            "pass(es)" if lab else f"run {run_id} has no qa-labels (its report job did not run, or they expired)"]
    lab = lab or {}'''),
    ('''            ol = labels(pg, o["id"]) or {}
            for r in ol.get("rows", []):
                f = flow_of(r.get("flow")) or flow_of(r.get("why"))
                if f and (ran is None or (pmap.get(f, set()) & ran)):
                    prev.append(r)
    for flow, part, why in flaky_events(lab, prev):
        said.append(f"{flow or part}: {add_flaky(data, flow, part, run_id, date, sha, cfg, why)}")''',
     '''            try:
                ol = labels(pg, o["id"]) or {}
            except RuntimeError as e:
                said.append(f"could not read the qa-labels of older red run {o['id']}: its red flows were not "
                            f"counted ({e})")
                continue
            for r in ol.get("rows", []):
                f = row_flow(r)
                if f and (ran is None or (pmap.get(f, set()) & ran)):
                    prev.append(dict(r, red_run=o["id"]))
    for flow, part, why, red in flaky_events(lab, prev):
        said.append(f"{flow or part}: {add_flaky(data, flow, part, run_id, date, sha, cfg, why, red)}")'''),
    ('''    for r in lab.get("rows", []):
        f = flow_of(r.get("flow")) or flow_of(r.get("why"))
        if f and r.get("label") != CLOUD''',
     '''    for r in lab.get("rows", []):
        f = row_flow(r)
        if f and r.get("label") != CLOUD'''),
    ('''        reds = red_rows_flows(lab.get("rows", [])) if run.get("conclusion") == "failure" else set()''',
     '''        reds = red_rows_flows(lab.get("rows", []), all_named=False) if run.get("conclusion") == "failure" else set()
        # R-1070 critic find 4: a red night whose red rows are not all named (or not readable) proves no flow green.
        known = run.get("conclusion") != "failure" or (bool(lab) and red_rows_flows(lab.get("rows", [])) is not None)'''),
    ('''        gone = night(data, run_id, date, reds, nightly.lane_of(run) or "default", ran_parts(pg, run_id), ftc.part_map())
        said.append(f"nightly {run_id}: {len(reds)} red flow(s); left the list after 5 green nights: {', '.join(gone) or 'none'}")''',
     '''        gone = night(data, run_id, date, reds, nightly.lane_of(run) or "default",
                     ran_parts(pg, run_id) if known else None, ftc.part_map())
        said.append(f"nightly {run_id}: {len(reds)} red flow(s)" + ("" if known else ", and red rows that name no flow "
                    "(no green nights from this run)") + f"; left the list after 5 green nights: {', '.join(gone) or 'none'}")'''),
    ('''def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["record", "report", "check"])
    ap.add_argument("--run")
    ap.add_argument("--file", default=LIST_PATH)
    a = ap.parse_args(argv)
    if a.cmd == "record":
        if not a.run:
            raise SystemExit("record needs --run")
        for l in record(int(a.run), a.file):
            print(l)
        return 0''',
     '''def backfill(since, path=LIST_PATH):
    """R-1070: record every finished (green or red) phone-test run since `since` (YYYY-MM-DD), oldest first. record()
    is safe to run twice on a run (runs, flows and nights are kept once), so this adds only what the broken download
    missed from 13 to 17 Dec 2026."""
    pg = _gh()
    runs, page = [], 1
    while True:
        d = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.QA_WORKFLOW}/runs?status=completed"
                   f"&created=%3E%3D{since}&per_page=100&page={page}")
        got = d.get("workflow_runs", [])
        runs += [r for r in got if r.get("conclusion") in ("success", "failure")]
        if len(got) < 100:
            break
        page += 1
    said = [f"back-fill since {since}: {len(runs)} finished run(s)"]
    for r in sorted(runs, key=lambda r: r.get("created_at") or ""):
        try:
            said += record(r["id"], path)
        except RuntimeError as e:
            said.append(f"could not read the qa-labels of run {r['id']}: nothing recorded for it ({e})")
    return said


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["record", "backfill", "report", "check"])
    ap.add_argument("--run")
    ap.add_argument("--since")
    ap.add_argument("--file", default=LIST_PATH)
    a = ap.parse_args(argv)
    if a.cmd in ("record", "backfill"):
        if not (a.run if a.cmd == "record" else a.since):
            raise SystemExit("record needs --run, backfill needs --since")
        # R-1070 (critic find 1): a read that failed ends the job red and names the run; never a quiet green.
        try:
            lines = record(int(a.run), a.file) if a.cmd == "record" else backfill(a.since, a.file)
        except RuntimeError as e:
            print(f"::error::{e}. Nothing was recorded; run this job again when GitHub answers.")
            return 2
        for l in lines:
            print(l)
        bad = [l for l in lines if l.startswith("could not read")]
        for l in bad:
            print("::error::" + l)
        return 3 if bad else 0'''),
])

# 3. The runner: a flaky part's "first" is a WHY line of THIS part's first try, never an earlier part's (critic 3).
if part == "code":
  edit("apps/mobile/qa/run-device-qa.sh", [
    ('''  local n="$1" fn="${2:-part_$1}" up prev first f
''', '''  local n="$1" fn="${2:-part_$1}" up prev first f w0
'''),
    ('''  phone_snapshot
  "$fn"
''', '''  phone_snapshot
  # R-1070: count the WHY lines before the first try, so "first" below is this part's own (or empty: part X)
  w0=$(grep -c "\\[qa\\] WHY " "$OUT/timeline.txt" 2>/dev/null); w0=${w0:-0}
  "$fn"
'''),
    ('''  first=$(grep "\\[qa\\] WHY " "$OUT/timeline.txt" 2>/dev/null | tail -1 | sed 's/^\\[qa\\] WHY //' | cut -c1-300)''',
     '''  first=$(grep "\\[qa\\] WHY " "$OUT/timeline.txt" 2>/dev/null | tail -n +$((w0 + 1)) | tail -1 | sed 's/^\\[qa\\] WHY //' | cut -c1-300)'''),
  ])

# 4. ci.yml: the qa_label tests run on every push, before landing (critic find 11). Placed after the fix-me test
#    line wherever that line is (before or after faster-check splits the check job).
if part == "code":
  p = root / ".github/workflows/ci.yml"
  t = p.read_text(encoding="utf-8")
  m = re.findall(r"(?m)^( *)python3 -m unittest discover -s scripts/ci -p 'test_fix_me\.py'.*\n", t)
  assert len(m) == 1 and "test_qa_label.py" not in t, "one fix-me test line, no qa_label test yet"
  line = re.search(r"(?m)^ *python3 -m unittest discover -s scripts/ci -p 'test_fix_me\.py'.*\n", t).group(0)
  ind = m[0]
  t = t.replace(line, line + ind + "# R-1070: the qa-labels reader the fix-me list stands on (downloads, the strict read).\n"
                + ind + "python3 -m unittest discover -s scripts/ci -p 'test_qa_label.py'\n")
  p.write_text(t, encoding="utf-8", newline="\n")
  print("edited .github/workflows/ci.yml")

# 5. fix-me.yml: the job ends red when the record failed (pipefail), after it saved what it could; no concurrency
#    group (GitHub keeps one waiting run per group and cancels the older one) (critic finds 1 and 8).
if part == "code":
  edit(".github/workflows/fix-me.yml", [
    ('''concurrency:
  group: fix-me-list
  cancel-in-progress: false

''', '''# R-1070 (critic find 8): no concurrency group. GitHub keeps only ONE waiting run per group, so a third phone run that
# finished while one was recording cancelled the waiting one and its record was lost. Two jobs at once are safe: each
# reads main fresh, and a push that lost the race reads main again and records again (a record is safe to repeat).

'''),
    ('''        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          for i in 1 2 3; do
            git fetch -q origin main && git reset -q --hard origin/main
            python3 scripts/ci/fix_me.py record --run "$RUN_ID" | tee -a "$GITHUB_STEP_SUMMARY"
            python3 scripts/ci/fix_me.py report >> "$GITHUB_STEP_SUMMARY" || true
            git diff --quiet -- docs/qa/fix-me.json && exit 0
            git add docs/qa/fix-me.json
            git commit -q -m "R-1050: fix-me list after run $RUN_ID"
            if git push -q origin HEAD:main; then exit 0; fi
          done
          echo "::error::Could not push the fix-me list after 3 tries."
          exit 1''',
     '''        run: |
          # R-1070 (critic find 1): without pipefail, "record | tee" ended green even when the record failed.
          set -o pipefail
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          for i in 1 2 3 4 5; do
            git fetch -q origin main && git reset -q --hard origin/main
            # rc 0 = recorded; 2 = this run's labels could not be read (nothing saved); 3 = saved, but an older red
            # run could not be read. The list is pushed first, then the job ends with rc: a lost record is never quiet.
            rc=0
            python3 scripts/ci/fix_me.py record --run "$RUN_ID" | tee -a "$GITHUB_STEP_SUMMARY" || rc=$?
            python3 scripts/ci/fix_me.py report >> "$GITHUB_STEP_SUMMARY" || true
            git diff --quiet -- docs/qa/fix-me.json && exit $rc
            git add docs/qa/fix-me.json
            git commit -q -m "R-1050: fix-me list after run $RUN_ID"
            if git push -q origin HEAD:main; then exit $rc; fi
            sleep $((RANDOM % 20 + 5))
          done
          echo "::error::Could not push the fix-me list after 5 tries."
          exit 1'''),
  ])

# 6. The tests.
if part == "tests":
  edit("scripts/ci/test_qa_label.py", [
    ('''class CloudMachine(unittest.TestCase):''',
     (HERE / "new_qa_label_tests.py").read_text(encoding="utf-8").rstrip("\n") + "\n\n\n" + '''class CloudMachine(unittest.TestCase):'''),
  ])
  edit("scripts/ci/test_fix_me.py", [
    ('''class ReleaseScope(unittest.TestCase):''',
     (HERE / "new_fix_me_tests.py").read_text(encoding="utf-8").rstrip("\n") + "\n\n\n" + '''class ReleaseScope(unittest.TestCase):'''),
])
```

### new_qa_label_tests.py (the new test class for scripts/ci/test_qa_label.py)

```python
class KeyStaysOnGitHub(unittest.TestCase):
    """R-1070 (F406 part 5): GitHub sends a download on to its file store; the key must not go there (it answers
    401, and the fix-me list stayed empty from 13 to 17 Dec 2026)."""

    def req(self):
        import urllib.request
        return urllib.request.Request("https://api.github.com/repos/o/r/actions/artifacts/1/zip",
                                      headers={"Authorization": "Bearer t", "User-Agent": "qa-label"})

    def test_the_key_never_follows_a_redirect_to_another_host(self):
        h = qa_label._KeyStaysOnGitHub()
        new = h.redirect_request(self.req(), None, 302, "Found", {},
                                 "https://productionresultssa13.blob.core.windows.net/a?sig=1")
        self.assertFalse(new.has_header("Authorization"))
        self.assertEqual(new.get_header("User-agent"), "qa-label")
        same = h.redirect_request(self.req(), None, 302, "Found", {}, "https://api.github.com/repos/o/r/other")
        self.assertEqual(same.get_header("Authorization"), "Bearer t")

    def test_api_downloads_through_that_handler(self):
        import inspect
        self.assertTrue(any(isinstance(h, qa_label._KeyStaysOnGitHub) for h in qa_label._OPENER.handlers))
        self.assertIn("_OPENER.open(", inspect.getsource(qa_label.api))

    def fake_api(self, fail):
        saved = (qa_label.api, qa_label.time.sleep)
        self.addCleanup(lambda: (setattr(qa_label, "api", saved[0]), setattr(qa_label.time, "sleep", saved[1])))
        qa_label.time.sleep = lambda s: None
        tries = []

        def api(path, token, method="GET", raw=False):
            if raw:
                tries.append(path)
                raise fail(path)
            return {"artifacts": [
                {"archive_download_url": "https://api.github.com/old", "created_at": "2026-12-15T01:00:00Z",
                 "expired": False},
                {"archive_download_url": "https://api.github.com/new", "created_at": "2026-12-15T03:00:00Z",
                 "expired": False}]}

        qa_label.api = api
        return tries

    def test_a_strict_read_never_returns_nothing(self):
        import urllib.error
        tries = self.fake_api(lambda p: urllib.error.HTTPError(p, 401, "Unauthorized", {}, None))
        self.assertIsNone(qa_label.labels_of_run("o/r", 1, "t"))
        with self.assertRaises(RuntimeError) as c:
            qa_label.labels_of_run("o/r", 1, "t", strict=True)
        self.assertIn("could not read the qa-labels of run 1", str(c.exception))
        self.assertEqual(len(tries), 1 + 3)
        qa_label.api = lambda path, token, method="GET", raw=False: {"artifacts": []}
        self.assertIsNone(qa_label.labels_of_run("o/r", 1, "t", strict=True), "no report job ran: nothing to read")

    def test_a_broken_download_is_a_read_error_and_the_newest_labels_are_read(self):
        # critic finds 9 and 14: a cut download (IncompleteRead) is not a crash; a re-run run's newest labels win
        import http.client
        tries = self.fake_api(lambda p: http.client.IncompleteRead(b""))
        self.assertIsNone(qa_label.labels_of_run("o/r", 1, "t"))
        self.assertEqual(tries, ["https://api.github.com/new"])
        with self.assertRaises(RuntimeError) as c:
            qa_label.labels_of_run("o/r", 1, "t", strict=True)
        self.assertIn("IncompleteRead", str(c.exception))
```

### new_fix_me_tests.py (the new test class for scripts/ci/test_fix_me.py)

```python
REAL_LABELS = {  # run 49652586959 (15 Dec 2026, default phone, green): its qa-labels as the report job saved them
    "rows": [
        {"flow": "real-workout-w3-line", "wanted": "${LINE}", "start_state": False, "where": "info-w3l1f",
         "label": "UNKNOWN", "why": "wanted text '${LINE}': not on the saved screen (no after-failure look); the "
                                    "screen shows nothing readable", "shard": "4-workout"},
        {"label": "UNKNOWN", "flow": "check", "why": "PART U1023 FAILED (flows uatr1023a-c3)", "shard": "7-uat-d"}],
    "flaky": [{"part": "u1023", "first": "uat-rel-r1023-c-offline: UNKNOWN: wanted id 'join-quiet': not on the saved "
                                         "screen, nor after scrolling; the screen shows 'No internet. Try again when "
                                         "you're on...', 'Try again', 'Not your gym? Other ways to start'",
               "shard": "7-uat-d"}],
    "resets": 1}
NAMED = {"label": "UNKNOWN", "flow": "uat-a2", "where": "part-ua2", "why": "wanted id 'x': not on the saved screen"}


class RealLabels(unittest.TestCase):
    """R-1070 (F406 part 5): the fix-me list reads flows the way the runner and qa_label really write them."""

    def setUp(self):
        # critic find 12: the flow files these tests name sit in a folder of their own, not the live flow folder
        d = tempfile.mkdtemp()
        for n in ("uat-rel-r1023-c-offline", "real-workout-w3-line", "uat-a2"):
            open(os.path.join(d, n + ".yaml"), "w").close()
        saved = getattr(fm, "QA_DIR", None)
        self.addCleanup(lambda: setattr(fm, "QA_DIR", saved))
        fm.QA_DIR = d

    def test_flow_named_reads_the_runner_and_label_forms(self):
        self.assertEqual(fm.flow_named(REAL_LABELS["flaky"][0]["first"]), "uat-rel-r1023-c-offline.yaml")
        self.assertIsNone(fm.flow_of(REAL_LABELS["flaky"][0]["first"]), "the old reader found no flow here")
        self.assertEqual(fm.flow_named("PART UA2 FAILED (uat-a2.yaml: part-ua2.log)"), "uat-a2.yaml")
        self.assertEqual(fm.row_flow(NAMED), "uat-a2.yaml")
        self.assertIsNone(fm.row_flow(REAL_LABELS["rows"][1]), "'check' is not a flow file")
        self.assertIsNone(fm.flow_named("no-such-flow-xyz: red"))

    def test_information_only_checks_are_never_red_flows(self):
        # critic find 2: info-w3l1f "never fails the run", so it is never a red flow, a flake or a protected red
        info = REAL_LABELS["rows"][0]
        self.assertIsNone(fm.row_flow(info))
        self.assertEqual(fm.red_rows_flows([info]), set())
        self.assertEqual(fm.flaky_events({}, [dict(info, red_run=7)]), [])

    def test_a_red_row_that_names_no_flow_keeps_the_red_flows_unknown(self):
        # critic finds 4 and 15: a crash, a shell check or a job-level row may hide any flow: the release blocks
        crash = {"label": "APP BUG", "flow": "", "why": "the app crashed (the run's crash scan)"}
        job = {"label": "UNKNOWN", "flow": "uat-a2", "why": "an earlier WHY line", "job": "device-qa (7-uat-d)"}
        self.assertEqual(fm.red_rows_flows([NAMED]), {"uat-a2.yaml"})
        self.assertIsNone(fm.red_rows_flows([NAMED, crash]))
        self.assertIsNone(fm.red_rows_flows([NAMED, REAL_LABELS["rows"][1]]))
        self.assertIsNone(fm.red_rows_flows([job]), "a job-level row may name an earlier flow")
        self.assertEqual(fm.red_rows_flows([NAMED, crash], all_named=False), {"uat-a2.yaml"})

    def test_a_real_second_try_pass_is_kept(self):
        ev = fm.flaky_events(REAL_LABELS)
        self.assertEqual([(f, p) for f, p, _, _ in ev], [("uat-rel-r1023-c-offline.yaml", "u1023")])
        d = fm.blank()
        self.assertEqual(fm.add_flaky(d, ev[0][0], ev[0][1], 49652586959, "2026-12-15", "abc", CFG, ev[0][2]),
                         "protected")  # area login: protected, so it goes to protected_reds, never the list
        self.assertEqual(d["protected_reds"][0]["flow"], "uat-rel-r1023-c-offline.yaml")

    def test_one_red_run_is_counted_once(self):
        # critic find 5: two green runs on the commit both read red run 20 again: one red, not two
        d = fm.blank()
        for green in (21, 22):
            fm.add_flaky(d, PAY, None, green, "2026-12-15", "s", CFG, "red", 20)
        self.assertEqual(len(d["protected_reds"]), 1)
        self.assertEqual(fm.blockers(d, "2026-12-15"), [])
        fm.add_flaky(d, PAY, None, 22, "2026-12-15", "s", CFG, "red", 23)
        self.assertEqual(len(fm.blockers(d, "2026-12-15")), 1, "two red runs, then green: it blocks")

    def test_a_cloud_broken_piece_never_counts_against_a_flow(self):
        # critic find 6 (R-884): the piece the cloud-fault re-run ran again was the machine, not brand-theme
        import phone_gate
        logs = {1: "[qa] PART BR FAILED (brand-theme.yaml: the phone went away)\nerror: device offline\n",
                2: "[qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log)\n"}
        step = [{"name": "Set up job", "conclusion": "success"}, {"name": "Run the phone tests", "conclusion": "failure"}]

        class Pg:
            REPO = "o/r"
            failed_lines = staticmethod(phone_gate.failed_lines)
            job_log = staticmethod(lambda i: logs[i])

            @staticmethod
            def api(path):
                return {"jobs": [{"id": i, "name": f"device-qa ({i})", "conclusion": "failure", "steps": step}
                                 for i in (1, 2)]}

        self.assertEqual([r["flow"] for r in fm.attempt_red_rows(Pg, 9, 1)], ["uat-a2.yaml"])

    def fake_run(self, labels, olds=(), **over):
        run = dict({"id": 5, "conclusion": "success", "run_attempt": 1, "status": "completed", "head_sha": "abc",
                    "created_at": "2026-12-15T21:32:21Z", "display_title": "Device QA (Android emulator)",
                    "head_branch": "land/x", "path": ".github/workflows/qa-device.yml"}, **over)

        class Pg:
            REPO, TOKEN, QA_WORKFLOW = "o/r", "t", "qa-device.yml"
            job_log = staticmethod(lambda i: "[qa] part ulook start")

            @staticmethod
            def api(path):
                if "head_sha=" in path:
                    return {"workflow_runs": list(olds)}
                if path.endswith("/jobs?per_page=100"):
                    return {"jobs": [{"id": 1, "name": "device-qa (1-core)", "conclusion": "failure"}]}
                return run

            @staticmethod
            def partial_parts(title):
                return []

        saved = (fm._gh, fm.labels)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "labels", saved[1])))
        fm._gh = lambda: Pg
        fm.labels = labels
        return os.path.join(tempfile.mkdtemp(), "fix-me.json")

    def main_out(self, argv):
        import contextlib
        import io
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rc = fm.main(argv)
        return rc, out.getvalue()

    def test_record_keeps_what_the_labels_show_and_says_what_it_read(self):
        path = self.fake_run(lambda pg, rid: REAL_LABELS)
        said = fm.record(5, path)
        self.assertIn("labels of run 5: 2 red row(s), 1 second-try pass(es)", said)
        self.assertIn("uat-rel-r1023-c-offline.yaml: protected", said)
        self.assertEqual(fm.load(path)["protected_reds"][0]["flow"], "uat-rel-r1023-c-offline.yaml")

    def test_a_run_with_no_labels_says_so_and_records_nothing(self):
        path = self.fake_run(lambda pg, rid: None)
        said = fm.record(5, path)
        self.assertIn("run 5 has no qa-labels (its report job did not run, or they expired)", said)
        d = fm.load(path)
        self.assertEqual((d["entries"], d["protected_reds"]), ([], []))

    def test_a_read_that_failed_ends_the_job_red_and_names_the_run(self):
        # critic find 1: the job must END RED (fix-me.yml keeps the exit code through "| tee"), nothing written
        def broken(pg, rid):
            raise RuntimeError(f"could not read the qa-labels of run {rid}: HTTPError: 401")

        path = self.fake_run(broken)
        rc, out = self.main_out(["record", "--run", "5", "--file", path])
        self.assertEqual(rc, 2)
        self.assertIn("::error::could not read the qa-labels of run 5", out)
        self.assertFalse(os.path.exists(path), "nothing is written from a run it could not read")

    def test_an_older_red_run_it_cannot_read_is_named_and_the_rest_is_kept(self):
        # critic find 13: one bad older run neither hides nor blocks the record of this run
        def lab(pg, rid):
            if rid == 4:
                raise RuntimeError("could not read the qa-labels of run 4: HTTPError: 500")
            return REAL_LABELS

        path = self.fake_run(lab, olds=[{"id": 4, "conclusion": "failure", "created_at": "2026-12-15T20:00:00Z",
                                         "display_title": "Device QA (Android emulator)"}])
        rc, out = self.main_out(["record", "--run", "5", "--file", path])
        self.assertEqual(rc, 3)
        self.assertIn("::error::could not read the qa-labels of older red run 4", out)
        self.assertEqual(fm.load(path)["protected_reds"][0]["flow"], "uat-rel-r1023-c-offline.yaml")

    def test_a_red_night_with_an_unnamed_red_row_gives_no_green_night(self):
        # critic find 4: the crash may be the listed flow's own failure, so that night proves nothing green
        lab = {"rows": [{"label": "APP BUG", "flow": "", "why": "the app crashed (the run's crash scan)"}], "flaky": []}
        path = self.fake_run(lambda pg, rid: lab, conclusion="failure", head_branch="main")
        d = fm.blank()
        fm.add_flaky(d, LOOK, "ulook", 1, "2026-12-15", "s", CFG)
        d["entries"][0]["green_nights"] = 2
        fm.save(d, path)
        said = fm.record(5, path)
        self.assertTrue(any("red rows that name no flow (no green nights from this run)" in l for l in said), said)
        self.assertEqual(fm.load(path)["entries"][0]["green_nights"], 2)

    def test_backfill_records_every_finished_run_oldest_first(self):
        # critic find 10: the runs the broken download missed (13-17 Dec 2026) are recorded once, oldest first
        runs = [{"id": 3, "conclusion": "success", "created_at": "2026-12-14T01:00:00Z"},
                {"id": 1, "conclusion": "failure", "created_at": "2026-12-13T01:00:00Z"},
                {"id": 2, "conclusion": "cancelled", "created_at": "2026-12-13T05:00:00Z"}]

        class Pg:
            REPO, TOKEN, QA_WORKFLOW = "o/r", "t", "qa-device.yml"
            api = staticmethod(lambda path: {"workflow_runs": runs})

        saved = (fm._gh, fm.record)
        self.addCleanup(lambda: (setattr(fm, "_gh", saved[0]), setattr(fm, "record", saved[1])))
        fm._gh = lambda: Pg
        seen = []

        def rec(rid, path):
            seen.append(rid)
            if rid == 3:
                raise RuntimeError("could not read the qa-labels of run 3: HTTPError: 500")
            return [f"recorded {rid}"]

        fm.record = rec
        said = fm.backfill("2026-12-13", "x.json")
        self.assertEqual(seen, [1, 3])
        self.assertIn("recorded 1", said)
        self.assertTrue(any(l.startswith("could not read the qa-labels of run 3") for l in said), said)

    def test_the_runner_names_only_this_parts_first_try(self):
        # critic find 3: a part that fails on a shell check writes no WHY line; its "first" was an earlier part's
        import json
        import shutil
        import subprocess
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("no bash on this machine (CI has it)")
        sh = open(os.path.join(fm.ROOT, "apps", "mobile", "qa", "run-device-qa.sh"), encoding="utf-8").read()
        i = sh.index("\nupart() {")
        fn = sh[i: sh.index("\n}\n", i) + 3]
        out = tempfile.mkdtemp().replace("\\", "/")
        script = ('OUT="$1"; PY="$2"; status=0; NO_RETRY=""\n'
                  'python3() { "$PY" "$@"; }\n'
                  'log() { echo "[qa] $*" >> "$OUT/timeline.txt"; }\n'
                  'phone_snapshot() { :; }; phone_restore() { :; }\n'
                  'part_a() { [ -f "$OUT/a1" ] || { touch "$OUT/a1"; status=1; }; }\n'
                  'part_b() { [ -f "$OUT/b1" ] || { touch "$OUT/b1"; log "WHY uat-b-own: UNKNOWN: its own red"; '
                  'status=1; }; }\n' + fn +
                  'log "WHY uat-earlier: UNKNOWN: an earlier part, green on its retry"\n'
                  'upart a part_a\nupart b part_b\n')
        subprocess.run([bash, "-c", script, "x", out, sys.executable.replace("\\", "/")], check=True, timeout=60)
        rows = [json.loads(l) for l in open(os.path.join(out, "flaky.jsonl"), encoding="utf-8")]
        self.assertEqual([(r["part"], r["first"]) for r in rows],
                         [("a", ""), ("b", "uat-b-own: UNKNOWN: its own red")])

    def test_the_fix_me_job_ends_red_when_a_record_fails_and_never_drops_a_run(self):
        # critic findings 1, 8 and 11: the exit code survives "| tee"; no concurrency group; qa_label tests in CI
        import shutil
        import subprocess
        wf = open(os.path.join(fm.ROOT, ".github", "workflows", "fix-me.yml"), encoding="utf-8").read()
        run = wf[wf.index("- name: Record the run on the fix-me list"):]
        self.assertLess(run.index("set -o pipefail"), run.index("fix_me.py record"))
        self.assertIn("exit $rc", run)
        self.assertNotIn("\nconcurrency:", wf, "GitHub keeps one waiting run per group: a third run's record was lost")
        line = next(l.strip() for l in run.splitlines() if "fix_me.py record" in l)
        self.assertTrue(line.endswith("|| rc=$?"), line)
        bash = shutil.which("bash")
        if bash:  # GitHub's default step shell is "bash -e": the record's exit code 2 must reach rc
            probe = ('set -o pipefail\npython3() { return 2; }\nGITHUB_STEP_SUMMARY=/dev/null; RUN_ID=5; rc=0\n'
                     + line + '\necho "rc=$rc"\n')
            r = subprocess.run([bash, "-e", "-c", probe], capture_output=True, text=True, timeout=30)
            self.assertIn("rc=2", r.stdout, r.stderr)
        ci = open(os.path.join(fm.ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8").read()
        self.assertIn("-p 'test_qa_label.py'", ci, "the qa-labels reader's tests run on every push, before landing")
```
