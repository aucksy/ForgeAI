#!/usr/bin/env python3
"""The fix-me list of flaky tests (R-1050, owner 13 Dec 2026, plan part C; one list per kind: R-1075, 17 Dec 2026).

R-1075 (openspec/changes/fixlist-per-kind): every entry and protected red has a "kind": android (the phone tests,
qa-device.yml; a row with no kind is android), iphone (the iPhone flows, ios.yml) or panel (the admin panel tests,
ci.yml). Each release check reads only its own kind: the Android release (phone_gate.py) android, the TestFlight
upload (phone_gate.py --ios) iphone, the admin panel deploy (deploy_gate.py panel) panel. A flaky panel test never
blocks the app release. iPhone and panel runs are read on main only, by `sweep` (fix-me.yml, every 2 hours):
  iphone  a "FLAKY <flow>" line of a group job (the second-try wrapper). A protected flow (release_areas.json, as on
          Android) goes to protected_reds (red then green twice in 7 days blocks TestFlight); any other to entries.
  panel   a "FLAKY <file> > <title>" line of a job that ran the admin journeys (playwright_flaky.py). Only
          unprotected panel tests get a second try, so it always goes to entries.
  An iPhone or panel entry leaves after 5 days with a green run that ran it (its iPhone group, or every admin
  journeys job, passed on its first attempt) after its last FLAKY run; older than 7 days it blocks its own check.

A flow that is red and then green on the SAME commit (the runner's own second try, qa-out/flaky.jsonl; a later run on
that commit; or a run made green by "Re-run failed jobs") is flaky. This file keeps docs/qa/fix-me.json:

  entries         flaky flows OUTSIDE the protected areas. They no longer block the release gate; the gate PRINTS
                  them (reported, not hidden). They still run every night. Rules (plan review A7):
                    - a fix-me flow the release's changes touch still runs at release and must pass at least once
                      in two tries (phone_gate.py asks for it);
                    - an entry older than 7 days blocks the release (fix the test);
                    - red two nights in a row = a real bug: it blocks;
                    - 5 green nights in a row: the entry leaves the list.
  protected_reds  every first-try failure of a PROTECTED flow (money, login, member data, workout logging,
                  notifications, watch sync, app upgrade, or a flow with no area: scripts/ci/release_areas.json).
                  Protected flows never go on the fix-me list (owner answer 3: one retry on a fresh phone, then
                  block). Red-then-green twice in 7 days blocks (plan review A8).

  python3 scripts/ci/fix_me.py record --run ID [--api]      add what the finished qa-device run shows (CI: fix-me.yml)
  python3 scripts/ci/fix_me.py backfill --since YYYY-MM-DD   record every finished run since that day, oldest first
  python3 scripts/ci/fix_me.py sweep [--since YYYY-MM-DD]    record the iPhone and panel runs on main not read yet
                                                             (default: the last 3 days; CI: fix-me.yml every 2 h)
  python3 scripts/ci/fix_me.py report                        the list and what blocks, as plain lines
  python3 scripts/ci/fix_me.py check                         exit 1 when something on the list blocks a release
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_fix_me.py'
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
LIST_PATH = os.path.join(ROOT, "docs", "qa", "fix-me.json")
QA_DIR = os.path.join(ROOT, "apps", "mobile", "qa")
MAX_AGE_DAYS = 7
GREEN_NIGHTS_TO_LEAVE = 5
RED_NIGHTS_BLOCK = 2
PROTECTED_REPEAT_DAYS = 7
PROTECTED_REPEAT_BLOCK = 2
YAML_REF = re.compile(r"([A-Za-z0-9_.-]+\.yaml)")
LEAD_NAME = re.compile(r"^\s*([A-Za-z0-9_.-]+):")
CLOUD = "CLOUD MACHINE"
EMPTY = {"_about": "Flaky tests by kind (R-1050, R-1075): android (phone tests, qa-device.yml), iphone (ios.yml) and "
                   "panel (admin panel tests, ci.yml). Written by scripts/ci/fix_me.py; read by "
                   "scripts/ci/phone_gate.py (android; --ios: iphone) and scripts/ci/deploy_gate.py panel (panel). "
                   "Do not edit by hand except to remove a fixed entry.",
         "entries": [], "protected_reds": [], "nights": [], "read": {}}

sys.path.insert(0, HERE)


# ---------------------------------------------------------------- pure

def blank():
    return json.loads(json.dumps(EMPTY))


def flow_of(text):
    """PURE. The flow file a failure line or a flaky row names ('uat-a2.yaml: ...' -> 'uat-a2.yaml'), or None."""
    m = YAML_REF.search(text or "")
    return m.group(1) if m else None


def flow_named(text, field=""):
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


def days_between(a, b):
    try:
        return (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days
    except (TypeError, ValueError):
        return 0


def add_flaky(data, flow, part, run, date, sha, cfg, why="", red_run=None, kind="android", group=None, at=""):
    """PURE (mutates data). Red then green on the same commit. Returns 'protected', 'added' or 'updated'.
    red_run: the earlier run that was red, when it is not `run` itself. One red run counts once, however many green
    runs on its commit read it again (R-1070 critic find 5).
    R-1075: kind android (default), iphone or panel; a row matches only rows of its own kind. Android and iPhone
    flows are protected by the same area map (release_areas.json); a panel test with a second try never is
    (Playwright's "protected" project never retries). An iPhone or panel entry keeps its group (iPhone), the start
    time of its last FLAKY run (`at`) and the days it ran green since (green_dates); a new FLAKY clears them."""
    import release_scope as rs
    key = flow or f"part {part}"
    red = red_run or run
    if kind != "panel" and rs.is_protected_flow(key if flow else "", cfg):
        reds = data.setdefault("protected_reds", [])
        if any(kind_of(r) == kind and r["flow"] == key and (r.get("red_run") or r["run"]) == red
               and r.get("green_after") for r in reds):
            return "protected"
        reds.append({"kind": kind, "flow": key, "part": part, "date": date, "run": run, "red_run": red, "sha": sha,
                     "green_after": True, "why": why[:200]})
        return "protected"
    for e in data.setdefault("entries", []):
        if kind_of(e) == kind and e["flow"] == key:
            if run not in e["runs"]:
                e["runs"].append(run)
                if kind != "android":  # a new FLAKY run clears the green days; the same run read again does not
                    e["green_dates"] = []
                    e["last_flaky_at"] = max(e.get("last_flaky_at") or "", at)
            e["last_seen"] = date
            return "updated"
    e = {"kind": kind, "flow": key, "part": part, "area": None if kind == "panel" else rs.flow_area(key, cfg),
         "first_seen": date, "last_seen": date, "runs": [run], "sha": sha, "why": why[:200]}
    if kind == "android":
        e.update(green_nights=0, red_nights=0)
    else:
        e.update(group=group, green_dates=[], last_flaky_at=at)
    data["entries"].append(e)
    return "added"


def add_protected_red(data, flow, part, run, date, sha, cfg):
    """PURE (mutates). A first-try failure of a protected flow that stayed red (plan review A8: every one is kept)."""
    import release_scope as rs
    if not rs.is_protected_flow(flow or "", cfg):
        return False
    reds = data.setdefault("protected_reds", [])
    if any(r["flow"] == flow and r["run"] == run for r in reds):
        return False
    reds.append({"flow": flow, "part": part, "date": date, "run": run, "sha": sha, "green_after": False})
    return True


def night(data, run, date, red_flows, lane="default", ran=None, pmap=None):
    """PURE (mutates). One finished nightly whole run of one lane (default / owner / journeys).
    G5 review: red nights are counted PER LANE (two red owner nights block; one default + one owner do not add up),
    and a night counts as green for a flow only when its part really ran that night (`ran`: the parts the run's logs
    show starting). A part fail-fast skipped is neither green nor red; ran=None (logs unreadable) = no green night."""
    nights = data.setdefault("nights", [])
    if run in nights:
        return []
    nights.append(run)
    del nights[:-40]
    ran = None if ran is None else {p.lower() for p in ran}
    gone = []
    for e in [x for x in data.get("entries", []) if kind_of(x) == "android"]:  # R-1075: phone nights count phone rows
        lanes = e.setdefault("lane_red", {})
        parts = {p.lower() for p in (pmap or {}).get(e["flow"], set())} | ({e["part"].lower()} if e.get("part") else set())
        if e["flow"] in red_flows:
            lanes[lane] = lanes.get(lane, 0) + 1
            e["green_nights"] = 0
        elif ran is not None and parts & ran:
            lanes[lane] = 0
            e["green_nights"] = e.get("green_nights", 0) + 1
            if e["green_nights"] >= GREEN_NIGHTS_TO_LEAVE:
                data["entries"].remove(e)
                gone.append(e["flow"])
        e["red_nights"] = max(list(lanes.values()) or [0])
    return gone


PART_START = re.compile(r"\[qa\] (?:gate )?part ([A-Za-z0-9_-]+) (?:start|begins)")


def parts_started(text):
    """PURE. The parts a piece log shows starting ('[qa] part u917 start', '[qa] gate part g1 begins')."""
    return {m.lower() for m in PART_START.findall(text or "")}


def ran_parts(pg, run_id):
    """The parts a whole run really started (every device-qa piece log), or None when a log cannot be read."""
    try:
        jobs = pg.api(f"/repos/{pg.REPO}/actions/runs/{run_id}/jobs?per_page=100").get("jobs", [])
        out = set()
        for j in jobs:
            if (j.get("name") or "").startswith("device-qa") and j.get("conclusion") in ("success", "failure"):
                out |= parts_started(pg.job_log(j["id"]))
        return out
    except Exception:  # noqa: BLE001 unreadable = no green night
        return None


def blockers(data, today, kind=None):
    """PURE. Why the list blocks a release (empty = it does not). R-1075: kind = only that kind's entries and
    protected reds (each release check reads its own kind); None = every kind (fix_me.py check)."""
    out = []
    for e in data.get("entries", []):
        k = kind_of(e)
        if kind and k != kind:
            continue
        age = days_between(e.get("first_seen"), today)
        if age > MAX_AGE_DAYS:
            out.append(f"fix-me {LABEL.get(k, k + ' ')}{e['flow']} has been flaky for {age} days (more than "
                       f"{MAX_AGE_DAYS}): fix the test")
        if e.get("red_nights", 0) >= RED_NIGHTS_BLOCK:
            out.append(f"fix-me {e['flow']} was red {e['red_nights']} nights in a row: treat it as a real bug")
    by = {}
    for r in data.get("protected_reds", []):
        k = kind_of(r)
        if kind and k != kind:
            continue
        if r.get("green_after") and 0 <= days_between(r.get("date"), today) <= PROTECTED_REPEAT_DAYS:
            by.setdefault((k, r["flow"]), []).append(r["run"])
    for (k, f), runs in sorted(by.items()):
        if len(runs) >= PROTECTED_REPEAT_BLOCK:
            out.append(f"protected {LABEL.get(k, k + ' ')}flow {f} was red then green {len(runs)} times in "
                       f"{PROTECTED_REPEAT_DAYS} days "
                       f"(runs {', '.join(str(r) for r in runs[:5])}): find the cause before releasing")
    return out


def listed(data, kind="android"):
    """PURE. flow -> entry for the fix-me flows of one kind (protected flows are never here). R-1075: the Android
    release asks for android only."""
    return {e["flow"]: e for e in data.get("entries", []) if kind_of(e) == kind}


def report_lines(data, today, kind=None):
    """PURE. The list and what blocks, as plain lines. R-1075: kind = that kind only; None = every kind. For iPhone
    and panel it also shows the protected reds of the last 7 days and the runs the sweep could not read."""
    out = []
    for k in ([kind] if kind else KINDS):
        es = [e for e in data.get("entries", []) if kind_of(e) == k]
        name = f" ({LABEL[k].strip()})" if LABEL[k] else ""
        if es:
            out.append(f"Fix-me list{name} ({len(es)} {NOUN[k]}; {HEAD[k]}):")
        for e in es:
            if k == "android":
                out.append(f"  {e['flow']} (part {e.get('part') or '?'}, area {e.get('area') or 'none'}, since "
                           f"{e.get('first_seen')}, runs {', '.join(str(r) for r in e.get('runs', [])[:4])}, green "
                           f"nights {e.get('green_nights', 0)}/{GREEN_NIGHTS_TO_LEAVE})")
            else:
                out.append(f"  {e['flow']} (" + (f"group {e['group']}, " if e.get("group") else "")
                           + f"since {e.get('first_seen')}, runs {', '.join(str(r) for r in e.get('runs', [])[:4])}, "
                           f"green days {len(e.get('green_dates') or [])}/{GREEN_DAYS_TO_LEAVE})")
        if k == "android":
            continue
        reds = {}
        for r in data.get("protected_reds", []):
            if kind_of(r) == k and r.get("green_after") and 0 <= days_between(r.get("date"), today) <= PROTECTED_REPEAT_DAYS:
                reds.setdefault(r["flow"], []).append(r["run"])
        if reds:
            out.append(f"Protected {LABEL[k].strip()} flows red then green in the last {PROTECTED_REPEAT_DAYS} days "
                       f"({PROTECTED_REPEAT_BLOCK} times blocks):")
            for f, runs in sorted(reds.items()):
                out.append(f"  {f}: {len(runs)} time(s), runs {', '.join(str(x) for x in runs[:4])}")
        unread = (data.get("unread") or {}).get(k) or {}
        if unread:
            out.append(f"Not read{name}: {len(unread)} run(s) the sweep could not read; read them again with "
                       "fix_me.py sweep --since <their day>:")
            for key, why in sorted(unread.items()):
                out.append(f"  run {key}: {why}")
    if not out:
        out.append(f"Fix-me list ({LABEL[kind].strip()}): empty." if kind and LABEL.get(kind) else "Fix-me list: empty.")
    for b in blockers(data, today, kind):
        out.append("BLOCKS: " + b)
    return out


def flaky_events(labels, prev_rows=None):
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
    return uniq


def red_rows_flows(rows, all_named=True):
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
    return out


def is_nightly_whole(run):
    """PURE. A finished whole run of qa-device.yml on main, API 34, no env row (the nightly lanes)."""
    import nightly
    return run.get("head_branch") == "main" and nightly.lane_of(run) in ("default", "owner")


# ---------------------------------------------------------------- files and GitHub

def load(path=LIST_PATH):
    try:
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = blank()
    for k, v in EMPTY.items():
        d.setdefault(k, json.loads(json.dumps(v)))
    return d


def save(data, path=LIST_PATH):
    data["_about"] = EMPTY["_about"]  # R-1075: the file says which kinds it holds and who reads each
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
        f.write("\n")


def today_ist():
    return (dt.datetime.utcnow() + dt.timedelta(hours=5, minutes=30)).date().isoformat()


def _gh():
    import phone_gate as pg
    if not pg.TOKEN or not pg.REPO:
        raise SystemExit("ERROR: GITHUB_TOKEN and GITHUB_REPOSITORY are needed")
    return pg


def labels(pg, run_id):
    import qa_label
    return qa_label.labels_of_run(pg.REPO, run_id, pg.TOKEN, strict=True)


def attempt_red_rows(pg, run_id, attempt):
    """The red flows of an earlier attempt of a run, read from its failed piece logs. A piece the cloud machine broke
    (qa_label labels its job CLOUD MACHINE: the test the cloud-fault re-run uses) is left out: a machine fault never
    counts against a flow (R-884; R-1070 critic find 6)."""
    import qa_label
    jobs = pg.api(f"/repos/{pg.REPO}/actions/runs/{run_id}/attempts/{attempt}/jobs?per_page=100").get("jobs", [])
    rows = []
    for j in jobs:
        if not (j.get("name") or "").startswith("device-qa") or j.get("conclusion") != "failure":
            continue
        log = pg.job_log(j["id"])
        if qa_label.label_job(j, log).get("label") == CLOUD:
            continue
        for line in pg.failed_lines(log):
            if "(try 1)" in line:
                continue
            rows.append({"label": "", "flow": flow_of(line) or "", "why": line})
    return rows


def record(run_id, path=LIST_PATH):
    """Read a finished run and update the list. Returns plain lines for the log. R-1075: an iPhone run (ios.yml)
    or a build check (ci.yml) goes to record_other (main only); a phone-test run (qa-device.yml) is read here."""
    import release_scope as rs
    pg = _gh()
    cfg = rs.load_areas()
    run = pg.api(f"/repos/{pg.REPO}/actions/runs/{run_id}")
    kind = run_kind(run)
    if kind != "android":
        return record_other(pg, run, kind, cfg, path)
    data = load(path)
    date = (run.get("created_at") or today_ist())[:10]
    sha = run.get("head_sha", "")
    lab = labels(pg, run_id)
    said = [f"labels of run {run_id}: {len(lab.get('rows', []))} red row(s), {len(lab.get('flaky', []))} second-try "
            "pass(es)" if lab else f"run {run_id} has no qa-labels (its report job did not run, or they expired)"]
    lab = lab or {}
    prev = []
    attempt = int(run.get("run_attempt") or 1)
    if run.get("conclusion") == "success" and attempt > 1:
        # Plan review A8: green only after "Re-run failed jobs" = red then green, never plain green.
        for a in range(1, attempt):
            prev += attempt_red_rows(pg, run_id, a)
    if run.get("conclusion") == "success":
        # A green run after a red run of the same parts on the same commit: the red flows were flaky.
        ran = None if "(partial" not in (run.get("display_title") or "") else pg.partial_parts(run.get("display_title"))
        olds = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.QA_WORKFLOW}/runs?head_sha={sha}&per_page=50")
        import flows_to_check as ftc
        pmap = ftc.part_map()
        for o in olds.get("workflow_runs", []):
            if o.get("id") == run.get("id") or o.get("conclusion") != "failure" or o.get("created_at", "") > run.get("created_at", ""):
                continue
            if ("(owner phone" in (o.get("display_title") or "") or "profile owner" in (o.get("display_title") or "")) != \
                    ("(owner phone" in (run.get("display_title") or "") or "profile owner" in (run.get("display_title") or "")):
                continue
            try:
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
        said.append(f"{flow or part}: {add_flaky(data, flow, part, run_id, date, sha, cfg, why, red)}")
    for r in lab.get("rows", []):
        f = row_flow(r)
        if f and r.get("label") != CLOUD and add_protected_red(data, f, None, run_id, date, sha, cfg):
            said.append(f"{f}: protected first-try red kept")
    if run.get("status") == "completed" and run.get("conclusion") in ("success", "failure") and is_nightly_whole(run):
        reds = red_rows_flows(lab.get("rows", []), all_named=False) if run.get("conclusion") == "failure" else set()
        # R-1070 critic find 4: a red night whose red rows are not all named (or not readable) proves no flow green.
        known = run.get("conclusion") != "failure" or (bool(lab) and red_rows_flows(lab.get("rows", [])) is not None)
        import flows_to_check as ftc
        import nightly
        gone = night(data, run_id, date, reds, nightly.lane_of(run) or "default",
                     ran_parts(pg, run_id) if known else None, ftc.part_map())
        said.append(f"nightly {run_id}: {len(reds)} red flow(s)" + ("" if known else ", and red rows that name no flow "
                    "(no green nights from this run)") + f"; left the list after 5 green nights: {', '.join(gone) or 'none'}")
    save(data, path)
    return said


def backfill(since, path=LIST_PATH):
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


# ---------------------------------------------------------------- R-1075: one list, three kinds (fixlist-per-kind)
# Owner, 16 Dec 2026: "I just do not want to say that a cloud test run failed because of a faulty test ever again".
# Each entry and protected red has a kind; each release check reads only its own (blockers(kind), report_lines(kind)).
# The iPhone and panel runs are read on main and land/ branches, by `sweep` (fix-me.yml, every 2 hours): GitHub raises
# no workflow_run event for a run the workflow key started, and the robot's iPhone trials run only on land/ branches.

KINDS = ("android", "iphone", "panel")
LABEL = {"android": "", "iphone": "iPhone ", "panel": "admin panel "}
NOUN = {"android": "flaky flow(s)", "iphone": "flaky flow(s)", "panel": "flaky test(s)"}
HEAD = {"android": "they do not block, they still run every night",
        "iphone": "they block TestFlight only when older than 7 days; protected iPhone flows are never listed here",
        "panel": "they block a panel deploy only when older than 7 days; they never block the app release"}
WORKFLOW_KIND = {"qa-device.yml": "android", "ios.yml": "iphone", "ci.yml": "panel"}
IOS_WORKFLOW = "ios.yml"
CI_WORKFLOW = "ci.yml"
GREEN_DAYS_TO_LEAVE = 5
SWEEP_DAYS = 3
# At most this many runs of each kind per sweep, oldest first (the rest the next sweep): a sweep stays far inside its
# 20-minute job limit (69 runs took 7.5 minutes on a laptop, 17 Dec 2026) and pushes what it read (critic C7).
SWEEP_MAX = 60
# The first day the sweep reads: ios.yml printed no second-try lines before 16 Dec 2026 23:05 IST (17:35 UTC), so
# an older iPhone run cannot be read (run 49818635680: no verdict count). The query day is a UTC day.
SWEEP_FIRST_DAY = "2026-12-17"
READ_KEEP = 1000
# Said under every iPhone or panel block (critic A2: the stop line needs a way out).
FIX_STEPS = ("What to do: fix the test. When the fix is on main, delete its row from docs/qa/fix-me.json on main in a "
             "commit that names the fix (or wait for 5 green days), then run this check again.")
STAMP = re.compile(r"^\d{4}-\d\d-\d\dT[\d:.]+Z ")
# ios.yml's second-try wrapper: `echo "FLAKY $name"` (name = the flow file without .yaml); the group's verdict prints
# those lines again and, when every flow passed, "Every flow ran and passed (second tries: N FLAKY lines)".
IOS_FLAKY = re.compile(r"^FLAKY ([A-Za-z0-9_.-]+)$")
IOS_SECOND_TRIES = re.compile(r"^Every flow ran and passed \(second tries: (\d+) FLAKY lines\)$")
# ci.yml: the job that runs this step runs the admin journeys; playwright_flaky.py prints in the same job
# "::warning::FLAKY <file> > <title> passed on its second try" (in the log "##[warning]FLAKY ...") and the count.
PANEL_STEP = "Admin journeys (phone, real forms)"
PANEL_FLAKY = re.compile(r"##\[warning\]FLAKY (.+) passed on its second try$")
PANEL_COUNT = re.compile(r"^Panel tests that passed on the second try: (\d+)$")


def kind_of(item):
    """PURE. The kind of an entry or a protected red: android when it has none (every row written before R-1075)."""
    return item.get("kind") or "android"


def list_problems(data, cfg):
    """PURE. Why a fix-me list breaks the R-1075 rules (empty = valid). Design D2: an android or iphone entry is never
    a protected flow (those go to protected_reds). Design D3: a panel entry is keyed "<file> > <title>" and is never
    judged by the phone area map (a panel test name matches no area, which the map reads as protected), and a panel
    test never goes to protected_reds (Playwright's protected project has no second try)."""
    import release_scope as rs
    out = []
    for e in data.get("entries", []):
        k = kind_of(e)
        if k not in KINDS:
            out.append(f"entry {e.get('flow')!r} has an unknown kind {k!r}")
        elif k == "panel":
            if " > " not in (e.get("flow") or ""):
                out.append(f"panel entry {e.get('flow')!r} is not keyed '<file> > <title>'")
        elif rs.is_protected_flow(e.get("flow") or "", cfg):
            out.append(f"{k} entry {e.get('flow')!r} is a protected flow (it belongs in protected_reds)")
    for r in data.get("protected_reds", []):
        if kind_of(r) not in KINDS or kind_of(r) == "panel":
            out.append(f"protected red {r.get('flow')!r} has kind {kind_of(r)!r} (only android or iphone)")
    return out


def run_kind(run):
    """PURE. The kind a finished run records: android (qa-device.yml), iphone (ios.yml), panel (ci.yml); None for any
    other workflow. A run with no workflow path is android (before R-1075 only phone-test runs were recorded)."""
    name = (run.get("path") or "").rsplit("/", 1)[-1]
    return WORKFLOW_KIND.get(name) if name else "android"


def branch_read(run):
    """PURE. True for a run the iPhone and panel lists read: on main or a land/ branch (the robot tests there the exact
    commit that lands, and its iPhone trials run only there); never a pull request, preview/ or any other branch."""
    b = run.get("head_branch") or ""
    return run.get("event") != "pull_request" and (b == "main" or b.startswith("land/"))


def run_key(run):
    """PURE. "<run id>.<try>": a run re-run with "Re-run failed jobs" is read again for its new FLAKY lines."""
    return f"{run.get('id')}.{run.get('run_attempt') or 1}"


def green_run(data, kind, date, at, ran_green):
    """PURE (mutates). One finished iPhone or panel run on main: each entry of `kind` that ran green in it
    (ran_green(entry)) and was not flaky in it gets `date` as a green day, but only when the run started (`at`) after
    the entry's last FLAKY run. GREEN_DAYS_TO_LEAVE green days: the entry leaves. Returns the flows that left."""
    gone = []
    for e in [x for x in data.get("entries", []) if kind_of(x) == kind]:
        if not ran_green(e) or at <= (e.get("last_flaky_at") or ""):
            continue
        days = e.setdefault("green_dates", [])
        if date not in days:
            days.append(date)
        if len(days) >= GREEN_DAYS_TO_LEAVE:
            data["entries"].remove(e)
            gone.append(e["flow"])
    return gone


def ios_flaky_names(log):
    """PURE. The flows a group job's log printed as "FLAKY <name>" (ios.yml's second-try wrapper), once each."""
    out = []
    for raw in (log or "").splitlines():
        m = IOS_FLAKY.match(STAMP.sub("", raw.strip()))
        if m and m.group(1) not in out:
            out.append(m.group(1))
    return out


def ios_second_tries(log):
    """PURE. N of the verdict line "Every flow ran and passed (second tries: N FLAKY lines)", or None."""
    for raw in (log or "").splitlines():
        m = IOS_SECOND_TRIES.match(STAMP.sub("", raw.strip()))
        if m:
            return int(m.group(1))
    return None


def panel_step(job):
    """PURE. The conclusion of a job's admin journeys step; None when the job has no such step."""
    for s in job.get("steps") or []:
        if s.get("name") == PANEL_STEP:
            return s.get("conclusion")
    return None


def panel_flaky_tests(log):
    """PURE. (the tests a job's log names as FLAKY, once each; how many FLAKY lines it has; the count line's N or
    None) for one job that ran the admin journeys."""
    keys, lines, count = [], 0, None
    for raw in (log or "").splitlines():
        line = STAMP.sub("", raw.strip())
        m = PANEL_FLAKY.search(line)
        if m:
            lines += 1
            if m.group(1) not in keys:
                keys.append(m.group(1))
        c = PANEL_COUNT.match(line)
        if c:
            count = int(c.group(1))
    return keys, lines, count


def job_text(pg, job, rid):
    """The log of one job; a log it cannot read raises RuntimeError naming the run (never "nothing was flaky")."""
    try:
        return pg.job_log(job["id"])
    except Exception as e:  # noqa: BLE001 R-1070 lesson: a reader that cannot read must say so
        raise RuntimeError(f"could not read the log of job '{job.get('name')}' of run {rid}: {type(e).__name__}: {e}")


def ios_record(pg, run, jobs, data, cfg):
    """One finished iPhone run on main (whole run or trial). Each "FLAKY <name>" of a group job is recorded as kind
    iphone (protected by the same area map as Android: protected_reds, else entries). Each entry whose group passed on
    its first attempt in this run, with no FLAKY for it, gets a green day. Returns plain lines."""
    import flows_to_check as ftc
    rid, at, sha = run["id"], run.get("created_at") or "", run.get("head_sha", "")
    date = at[:10] or today_ist()
    by = {j.get("name"): j for j in jobs}
    build = by.get("build") or {}
    if build.get("conclusion") != "success":
        return [f"iPhone run {rid}: its build job did not pass, so no flow ran"]
    groups = pg.ios_groups_from_log(job_text(pg, build, rid))
    if not groups:
        raise RuntimeError(f"iPhone run {rid}: its build job's log shows no check groups (the 'Check groups' lines)")
    said, ok = [], set()
    for g, names in groups.items():
        j = by.get(f"checks ({g})") or {}
        c = j.get("conclusion")
        if c not in ("success", "failure", "cancelled", "timed_out"):
            said.append(f"iPhone run {rid}: group {g} " + (f"ended '{c}'" if c else "has no job") + ": not read")
            continue
        if c in ("cancelled", "timed_out") and not j.get("steps"):
            # No Mac took the job (run 49818635680, 16 Dec 2026: 4 of 5 groups): it has no log and ran no flow.
            said.append(f"iPhone run {rid}: group {g} was {c} before it started (no log): not read")
            continue
        log = job_text(pg, j, rid)
        flaky = ios_flaky_names(log)
        if c == "success":
            n = ios_second_tries(log)
            if n is None or n != len(flaky):
                raise RuntimeError(f"iPhone run {rid}: group {g} passed, but its verdict line says {n} second tries "
                                   f"and its log shows {len(flaky)} FLAKY name(s): the reader no longer fits ios.yml")
            if int(j.get("run_attempt") or 1) == 1:
                ok.add(g)
        for name in flaky:
            flow = name + ".yaml"
            what = add_flaky(data, flow, ftc.ios_trial_name(flow), rid, date, sha, cfg, f"FLAKY {name} (group {g})",
                             None, "iphone", g, at)
            said.append(f"iPhone {flow}: {what}")

    def ran_green(e):
        part = e.get("part")
        g = next((x for x, ns in groups.items() if part in ns), None) if part else e.get("group")
        return g in ok

    gone = green_run(data, "iphone", date, at, ran_green)
    said.append(f"iPhone run {rid}: groups green on their first try: {', '.join(sorted(ok)) or 'none'}; left the "
                f"list after {GREEN_DAYS_TO_LEAVE} green days: {', '.join(gone) or 'none'}")
    return said


def panel_record(pg, run, jobs, data, cfg):
    """One finished build check (ci.yml) on main. Each FLAKY panel test of a job that ran the admin journeys is recorded
    as kind panel. When every such job's admin journeys passed on its first attempt, every other panel entry gets a
    green day. A light run (no admin journeys) is read and changes nothing. Returns plain lines."""
    rid, at, sha = run["id"], run.get("created_at") or "", run.get("head_sha", "")
    date = at[:10] or today_ist()
    pj = [j for j in jobs if panel_step(j) is not None]
    ran = [j for j in pj if panel_step(j) in ("success", "failure")]
    if not ran:
        return [f"build check {rid}: no admin journeys ran to the end (a light run, or they were cancelled)"]
    said, flaky = [], []
    for j in ran:
        keys, lines, count = panel_flaky_tests(job_text(pg, j, rid))
        if count is None:
            if panel_step(j) == "success":
                raise RuntimeError(f"build check {rid}: job '{j.get('name')}' passed its admin journeys but printed no "
                                   "'Panel tests that passed on the second try' line: the reader no longer fits ci.yml")
            said.append(f"build check {rid}: job '{j.get('name')}' has no panel report (its admin journeys failed "
                        "before the report)")
        elif count != lines:
            raise RuntimeError(f"build check {rid}: job '{j.get('name')}' says {count} second-try pass(es) but its log "
                               f"shows {lines} FLAKY line(s): the reader no longer fits playwright_flaky.py")
        flaky += [k for k in keys if k not in flaky]
    for k in flaky:
        what = add_flaky(data, k, None, rid, date, sha, cfg, "FLAKY " + k, None, "panel", None, at)
        said.append(f"panel {k}: {what}")
    green = len(ran) == len(pj) and all(panel_step(j) == "success" and int(j.get("run_attempt") or 1) == 1 for j in pj)
    gone = green_run(data, "panel", date, at, lambda e: True) if green else []
    said.append(f"build check {rid}: admin journeys " + ("green on their first try" if green else
                "not all green on their first try (no green day)") + f" in {len(ran)} job(s); left the list after "
                f"{GREEN_DAYS_TO_LEAVE} green days: {', '.join(gone) or 'none'}")
    return said


def record_other(pg, run, kind, cfg, path=LIST_PATH):
    """R-1075. Record one finished iPhone run (kind iphone) or build check (kind panel) on main, once (data['read']).
    Raises RuntimeError naming the run when it cannot read what it needs: nothing is saved, and the next sweep reads
    the run again."""
    rid = run.get("id")
    if kind is None:
        return [f"run {rid} ({run.get('path') or '?'}) is not a phone, iPhone or build-check run: nothing recorded"]
    if not branch_read(run):
        return [f"{kind} run {rid} is on {run.get('head_branch')} ({run.get('event')}): the iPhone and panel lists read "
                "main and land/ branches only"]
    if run.get("status") != "completed":
        return [f"{kind} run {rid} has not finished: nothing recorded"]
    data = load(path)
    key = run_key(run)
    read = data.setdefault("read", {}).setdefault(kind, [])
    if key in read:
        return [f"{kind} run {key}: already read"]
    try:
        jobs = pg.run_jobs(rid)
        said = (ios_record if kind == "iphone" else panel_record)(pg, run, jobs, data, cfg)
    except RuntimeError:
        raise
    except Exception as e:  # noqa: BLE001 a read that failed names the run; never "nothing was flaky"
        raise RuntimeError(f"could not read {kind} run {rid}: {type(e).__name__}: {e}")
    data["read"][kind] = (read + [key])[-READ_KEEP:]
    (data.get("unread") or {}).get(kind, {}).pop(key, None)
    save(data, path)
    return said


def sweep(since, path=LIST_PATH, must=None):
    """R-1075: record every finished iPhone run (ios.yml) and build check (ci.yml) on main or a land/ branch created
    since `since` (YYYY-MM-DD, never before SWEEP_FIRST_DAY) that the list has not read yet (per run and try), oldest
    first. A run it cannot read is named, kept under "unread" (every report shows it) and tried again by the next
    sweep. fix-me.yml runs it every 2 hours. landing-train H: `must` = the iPhone run whose end started this sweep;
    it is read first (fetched when the finished list does not hold it yet) and the sweep says whether it was
    recorded ("could not read ..." when not: the job ends red)."""
    import release_scope as rs
    pg = _gh()
    cfg = rs.load_areas()
    said = []
    since = max(since, SWEEP_FIRST_DAY)
    told = None
    for kind, wf in (("iphone", IOS_WORKFLOW), ("panel", CI_WORKFLOW)):
        runs, page = [], 1
        while True:
            d = pg.api(f"/repos/{pg.REPO}/actions/workflows/{wf}/runs?status=completed"
                       f"&created=%3E%3D{since}&per_page=100&page={page}")
            got = d.get("workflow_runs", [])
            runs += [r for r in got if branch_read(r)]
            if len(got) < 100:
                break
            page += 1
        if kind == "iphone" and must is not None and not any(r.get("id") == must for r in runs):
            # phone_gate.api takes only the path; it keeps no memo
            told = pg.api(f"/repos/{pg.REPO}/actions/runs/{must}")
            if told.get("status") == "completed" and branch_read(told):
                runs.append(told)
        read = set(load(path).get("read", {}).get(kind, []))
        todo = sorted((r for r in runs if run_key(r) not in read),
                      key=lambda r: (r.get("id") != must, r.get("created_at") or ""))
        said.append(f"{kind}: {len(runs)} finished run(s) on main and land/ branches since {since}; {len(todo)} not "
                    "read yet" + (f"; reading the oldest {SWEEP_MAX} now" if len(todo) > SWEEP_MAX else ""))
        todo = todo[:SWEEP_MAX]
        for r in todo:
            try:
                said += record_other(pg, r, kind, cfg, path)
            except RuntimeError as e:
                data = load(path)
                data.setdefault("unread", {}).setdefault(kind, {})[run_key(r)] = str(e)[:200]
                save(data, path)
                said.append(f"could not read {kind} run {r.get('id')}: nothing recorded for it ({e})")
    if must is not None:
        if any(k.startswith(f"{must}.") for k in load(path).get("read", {}).get("iphone", [])):
            said.append(f"iPhone run {must}: recorded")
        elif told is not None and not branch_read(told):
            said.append(f"iPhone run {must} is on {told.get('head_branch')}: the list reads only main and land/ "
                        "branches")
        else:
            said.append(f"could not read iphone run {must}: it was not recorded (not finished or not readable); the "
                        "next sweep tries again")
    return said


def days_ago(n):
    return (dt.date.fromisoformat(today_ist()) - dt.timedelta(days=n)).isoformat()


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["record", "backfill", "sweep", "report", "check"])
    ap.add_argument("--run")
    ap.add_argument("--since")
    ap.add_argument("--file", default=LIST_PATH)
    a = ap.parse_args(argv)
    if a.cmd in ("record", "backfill", "sweep"):
        if a.cmd != "sweep" and not (a.run if a.cmd == "record" else a.since):
            raise SystemExit("record needs --run, backfill needs --since")
        # R-1070 (critic find 1): a read that failed ends the job red and names the run; never a quiet green.
        try:
            lines = (record(int(a.run), a.file) if a.cmd == "record" else backfill(a.since, a.file)
                     if a.cmd == "backfill" else sweep(a.since or days_ago(SWEEP_DAYS), a.file,
                                                       must=int(a.run) if a.run else None))
        except RuntimeError as e:
            print(f"::error::{e}. Nothing was recorded; run this job again when GitHub answers.")
            return 2
        for l in lines:
            print(l)
        bad = [l for l in lines if l.startswith("could not read")]
        for l in bad:
            print("::error::" + l)
        return 3 if bad else 0
    data = load(a.file)
    lines = report_lines(data, today_ist())
    print("\n".join(lines))
    if a.cmd == "check":
        return 1 if blockers(data, today_ist()) else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
