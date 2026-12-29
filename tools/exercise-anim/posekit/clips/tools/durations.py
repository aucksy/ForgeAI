"""python -X utf8 durations.py : how many cloud minutes each film took in our earlier runs -> ../film_minutes.json (newest run counts). Groups of films with the same length end together."""
import sys, json, re, datetime as dt
from concurrent.futures import ThreadPoolExecutor
sys.argv = ["run.py", "none"]; exec(open("run.py", encoding="utf8").read())
D = {}; R_ = []
for p in (1, 2, 3, 4):
    x = api(f"actions/workflows/exercise-clips.yml/runs?branch=lab/tbar-machine&per_page=100&page={p}")["workflow_runs"]; R_ += x
    if len(x) < 100: break
R_ = [r for r in R_ if r["conclusion"] == "success" and (dt.datetime.fromisoformat(r["updated_at"][:-1]) - dt.datetime.fromisoformat(r["created_at"][:-1])).total_seconds() > 480]
def jobs(r): return r["created_at"], [j for p in (1, 2) for j in api(f"actions/runs/{r['id']}/jobs?per_page=100&page={p}")["jobs"]]
for t, J in sorted(ThreadPoolExecutor(6).map(jobs, R_), key=lambda x: x[0]):
    for j in J:
        m = re.match(r"render \((\w+)\)", j["name"])
        if not m or j["conclusion"] != "success": continue
        s = sum((dt.datetime.fromisoformat(x["completed_at"][:19]) - dt.datetime.fromisoformat(x["started_at"][:19])).total_seconds() for x in j["steps"] if x["name"].startswith("Render ") and x["conclusion"] == "success") / 60
        if s > 6: D[m[1]] = round(s, 1)
json.dump(D, open("../film_minutes.json", "w"), indent=0); print(len(R_), "runs,", len(D), "films", min(D.values()), max(D.values()))
