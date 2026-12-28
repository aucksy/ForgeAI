"""active.py: which GitHub runs are waiting or working now, with the number of their jobs."""
import sys; sys.argv=["run.py","none"]
src=open("run.py",encoding="utf8").read().split("def pack(")[0]; exec(src)
for st in("in_progress","queued"):
    for r in api(f"actions/runs?status={st}&per_page=30")["workflow_runs"]:
        try: j=api(f"actions/runs/{r['id']}/jobs?per_page=100"); s={}; [s.__setitem__(x["status"],s.get(x["status"],0)+1) for x in j["jobs"]]
        except Exception as e: s=str(e)[:60]
        print(st,r["id"],r["name"][:34],r["head_branch"][:40],r["created_at"],s)
