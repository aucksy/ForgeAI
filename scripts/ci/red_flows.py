#!/usr/bin/env python3
"""Red test SLA (R-898 fix 7, owner 4 Dec 2026: "optimize everything").

29 of the 34 red phone runs before v0.81.0 were test faults, and some flows stayed red on main for days until a
release tripped on them. Once a day (.github/workflows/red-flows.yml; API reads only, no phones) this lists every
phone flow that has been red on main for more than 24 hours:

  - it reads the completed qa-device.yml and qa-journeys.yml runs on main of the last LOOKBACK_DAYS days;
  - a flow turns red at the first run whose failed job log has a "[qa] ... FAILED (<flow>.yaml ...)" line, and
    turns green again only at a later GREEN run that ran it (a green whole run, or a green partial run whose parts
    run that flow; journeys: a green journeys run);
  - red for more than SLA_HOURS = listed, oldest first, with the run that first showed it.

Writes the list to the run summary and to red-flows.json (uploaded as the "red-flows" artifact). The release
preflight (release_preflight.py) prints the newest list as a warning (preflight_warning).

Run: GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/name python3 scripts/ci/red_flows.py [--out red-flows.json]
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_release_speed.py'
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

SLA_HOURS = 24
LOOKBACK_DAYS = 7
MAX_RUNS = 60
YAML = re.compile(r"([A-Za-z0-9_.-]+\.yaml)")


def ts(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()


def red_flows(events, now, sla_hours=SLA_HOURS):
    """PURE. events: [{"time": epoch, "run": id, "url": str, "failed": {flow, ...}, "green": bool,
    "covers": callable(flow) -> bool}] for completed runs on main. Returns [{flow, since, run, url, hours}] of the
    flows red for more than sla_hours, oldest first. A flow is red from its first failure after its last green run
    that covered it."""
    red = {}
    for e in sorted(events, key=lambda e: e["time"]):
        if e["green"]:
            for f in [f for f in red if e["covers"](f)]:
                del red[f]
        for f in e["failed"]:
            red.setdefault(f, e)
    out = []
    for f, e in red.items():
        hours = (now - e["time"]) / 3600
        if hours > sla_hours:
            out.append({"flow": f, "since": datetime.fromtimestamp(e["time"], timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
                        "run": e["run"], "url": e.get("url", ""), "hours": round(hours, 1)})
    return sorted(out, key=lambda x: -x["hours"])


def lines_for(rows):
    """PURE. The summary / warning lines."""
    if not rows:
        return [f"No phone flow has been red on main for more than {SLA_HOURS} h."]
    return [f"{len(rows)} phone flow(s) red on main for more than {SLA_HOURS} h (fix the test or the app, or mark the "
            f"fault on its card):"] + [f"{r['flow']}: red since {r['since']} ({r['hours']} h), first in run {r['run']}"
                                       for r in rows]


def collect(pg, now):
    """Events from the GitHub API (pg = phone_gate, for api / job_log / failed_lines / part maps)."""
    import flows_to_check as ftc
    pmap = ftc.part_map()
    since = now - LOOKBACK_DAYS * 86400
    events = []
    for wf in (pg.QA_WORKFLOW, pg.JOURNEY_WORKFLOW):
        data = pg.api(f"/repos/{pg.REPO}/actions/workflows/{wf}/runs?branch=main&status=completed&per_page={MAX_RUNS}")
        for r in data.get("workflow_runs", []):
            t = ts(r["created_at"])
            if t < since or r.get("conclusion") not in ("success", "failure"):
                continue
            title = r.get("display_title") or ""
            journeys = pg.journey_run(title)
            green = r["conclusion"] == "success"
            if journeys:
                covers = (lambda f: f.startswith("xj")) if green else (lambda f: False)
            elif "(partial" in title:
                parts = pg.partial_parts(title)
                covers = (lambda f, parts=parts: bool(pmap.get(f, set()) & parts)) if parts else (lambda f: True)
            else:
                covers = lambda f: True  # noqa: E731 a green whole run ran every flow
            failed = set()
            if not green:
                for j in pg.run_jobs(r["id"]):
                    if j.get("conclusion") != "failure":
                        continue
                    try:
                        for line in pg.failed_lines(pg.job_log(j["id"])):
                            m = YAML.search(line)
                            if m:
                                failed.add(m.group(1))
                    except Exception as e:  # noqa: BLE001 one unreadable log never stops the list
                        print(f"could not read job {j['id']} of run {r['id']}: {e}")
            events.append({"time": t, "run": r["id"], "url": r.get("html_url", ""), "failed": failed,
                           "green": green, "covers": covers})
    return events


def preflight_warning(token, repo):
    """Lines from the newest red-flows artifact (empty when none). Used by release_preflight.py."""
    import phone_gate as pg
    pg.TOKEN, pg.REPO = token, repo
    arts = pg.api(f"/repos/{repo}/actions/artifacts?name=red-flows&per_page=1").get("artifacts", [])
    if not arts or arts[0].get("expired"):
        return ["no red-flow list yet (the daily red-flows.yml run makes one)"]
    raw = pg.api_bytes(arts[0]["archive_download_url"].replace(pg.API, ""))
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        data = json.loads(z.read("red-flows.json"))
    rows = data.get("rows", [])
    return [] if not rows else [f"(list of {data.get('made', '?')})"] + lines_for(rows)


def main(argv=None):
    import phone_gate as pg
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="red-flows.json")
    a = ap.parse_args(argv)
    now = time.time()
    rows = red_flows(collect(pg, now), now)
    out = lines_for(rows)
    print("\n".join(out))
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump({"made": datetime.fromtimestamp(now, timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), "rows": rows}, f,
                  indent=1)
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write("## Phone flows red on main for more than 24 h (R-898)\n\n" + "\n".join(
                ("- " + l if i else l) for i, l in enumerate(out)) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
