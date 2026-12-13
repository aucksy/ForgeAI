#!/usr/bin/env python3
"""The fix-me list of flaky phone tests (R-1050, owner 13 Dec 2026, plan part C).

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
MAX_AGE_DAYS = 7
GREEN_NIGHTS_TO_LEAVE = 5
RED_NIGHTS_BLOCK = 2
PROTECTED_REPEAT_DAYS = 7
PROTECTED_REPEAT_BLOCK = 2
YAML_REF = re.compile(r"([A-Za-z0-9_.-]+\.yaml)")
CLOUD = "CLOUD MACHINE"
EMPTY = {"_about": "Flaky phone-test flows (R-1050). Written by scripts/ci/fix_me.py from finished qa-device runs; "
                   "read by scripts/ci/phone_gate.py. Do not edit by hand except to remove a fixed entry.",
         "entries": [], "protected_reds": [], "nights": []}

sys.path.insert(0, HERE)


# ---------------------------------------------------------------- pure

def blank():
    return json.loads(json.dumps(EMPTY))


def flow_of(text):
    """PURE. The flow file a failure line or a flaky row names ('uat-a2.yaml: ...' -> 'uat-a2.yaml'), or None."""
    m = YAML_REF.search(text or "")
    return m.group(1) if m else None


def days_between(a, b):
    try:
        return (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days
    except (TypeError, ValueError):
        return 0


def add_flaky(data, flow, part, run, date, sha, cfg, why=""):
    """PURE (mutates data). Red then green on the same commit. Returns 'protected', 'added' or 'updated'."""
    import release_scope as rs
    key = flow or f"part {part}"
    if rs.is_protected_flow(key if flow else "", cfg):
        reds = data.setdefault("protected_reds", [])
        if any(r["flow"] == key and r["run"] == run and r.get("green_after") for r in reds):
            return "protected"
        reds.append(
            {"flow": key, "part": part, "date": date, "run": run, "sha": sha, "green_after": True, "why": why[:200]})
        return "protected"
    for e in data.setdefault("entries", []):
        if e["flow"] == key:
            if run not in e["runs"]:
                e["runs"].append(run)
            e["last_seen"] = date
            return "updated"
    data["entries"].append({"flow": key, "part": part, "area": rs.flow_area(key, cfg), "first_seen": date,
                            "last_seen": date, "runs": [run], "sha": sha, "why": why[:200], "green_nights": 0,
                            "red_nights": 0})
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
    for e in list(data.get("entries", [])):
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


def blockers(data, today):
    """PURE. Why the list blocks a release (empty = it does not)."""
    out = []
    for e in data.get("entries", []):
        age = days_between(e.get("first_seen"), today)
        if age > MAX_AGE_DAYS:
            out.append(f"fix-me {e['flow']} has been flaky for {age} days (more than {MAX_AGE_DAYS}): fix the test")
        if e.get("red_nights", 0) >= RED_NIGHTS_BLOCK:
            out.append(f"fix-me {e['flow']} was red {e['red_nights']} nights in a row: treat it as a real bug")
    by = {}
    for r in data.get("protected_reds", []):
        if r.get("green_after") and 0 <= days_between(r.get("date"), today) <= PROTECTED_REPEAT_DAYS:
            by.setdefault(r["flow"], []).append(r["run"])
    for f, runs in sorted(by.items()):
        if len(runs) >= PROTECTED_REPEAT_BLOCK:
            out.append(f"protected flow {f} was red then green {len(runs)} times in {PROTECTED_REPEAT_DAYS} days "
                       f"(runs {', '.join(str(r) for r in runs[:5])}): find the cause before releasing")
    return out


def listed(data):
    """PURE. flow -> entry for the fix-me flows (protected flows are never here)."""
    return {e["flow"]: e for e in data.get("entries", [])}


def report_lines(data, today):
    out = []
    es = data.get("entries", [])
    if es:
        out.append(f"Fix-me list ({len(es)} flaky flow(s); they do not block, they still run every night):")
        for e in es:
            out.append(f"  {e['flow']} (part {e.get('part') or '?'}, area {e.get('area') or 'none'}, since "
                       f"{e.get('first_seen')}, runs {', '.join(str(r) for r in e.get('runs', [])[:4])}, green nights "
                       f"{e.get('green_nights', 0)}/{GREEN_NIGHTS_TO_LEAVE})")
    else:
        out.append("Fix-me list: empty.")
    for b in blockers(data, today):
        out.append("BLOCKS: " + b)
    return out


def flaky_events(labels, prev_rows=None):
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
    return uniq


def red_rows_flows(rows):
    """PURE. The red flows of a run's labels rows (not the machine's own faults)."""
    out = set()
    for r in rows or []:
        if r.get("label") == CLOUD:
            continue
        f = flow_of(r.get("flow")) or flow_of(r.get("why"))
        if f:
            out.add(f)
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
    return qa_label.labels_of_run(pg.REPO, run_id, pg.TOKEN)


def attempt_red_rows(pg, run_id, attempt):
    """The red flows of an earlier attempt of a run, read from its failed piece logs."""
    jobs = pg.api(f"/repos/{pg.REPO}/actions/runs/{run_id}/attempts/{attempt}/jobs?per_page=100").get("jobs", [])
    rows = []
    for j in jobs:
        if not (j.get("name") or "").startswith("device-qa") or j.get("conclusion") != "failure":
            continue
        for line in pg.failed_lines(pg.job_log(j["id"])):
            if "(try 1)" in line:
                continue
            rows.append({"label": "", "flow": flow_of(line) or "", "why": line})
    return rows


def record(run_id, path=LIST_PATH):
    """Read a finished qa-device run and update the list. Returns plain lines for the log."""
    import release_scope as rs
    pg = _gh()
    cfg = rs.load_areas()
    run = pg.api(f"/repos/{pg.REPO}/actions/runs/{run_id}")
    data = load(path)
    date = (run.get("created_at") or today_ist())[:10]
    sha = run.get("head_sha", "")
    lab = labels(pg, run_id) or {}
    said = []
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
            ol = labels(pg, o["id"]) or {}
            for r in ol.get("rows", []):
                f = flow_of(r.get("flow")) or flow_of(r.get("why"))
                if f and (ran is None or (pmap.get(f, set()) & ran)):
                    prev.append(r)
    for flow, part, why in flaky_events(lab, prev):
        said.append(f"{flow or part}: {add_flaky(data, flow, part, run_id, date, sha, cfg, why)}")
    for r in lab.get("rows", []):
        f = flow_of(r.get("flow")) or flow_of(r.get("why"))
        if f and r.get("label") != CLOUD and add_protected_red(data, f, None, run_id, date, sha, cfg):
            said.append(f"{f}: protected first-try red kept")
    if run.get("status") == "completed" and run.get("conclusion") in ("success", "failure") and is_nightly_whole(run):
        reds = red_rows_flows(lab.get("rows", [])) if run.get("conclusion") == "failure" else set()
        import flows_to_check as ftc
        import nightly
        gone = night(data, run_id, date, reds, nightly.lane_of(run) or "default", ran_parts(pg, run_id), ftc.part_map())
        said.append(f"nightly {run_id}: {len(reds)} red flow(s); left the list after 5 green nights: {', '.join(gone) or 'none'}")
    save(data, path)
    return said


def main(argv=None):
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
        return 0
    data = load(a.file)
    lines = report_lines(data, today_ist())
    print("\n".join(lines))
    if a.cmd == "check":
        return 1 if blockers(data, today_ist()) else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
