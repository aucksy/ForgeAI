"""accept.py <dir>/<id> [...]: a passed cloud pose test becomes the recipe: its log must say 0 fails (or have no checks of its own: Smith and hip thrust, they are measured in Blender), its recipe goes to A/specs, its command to accepted.json (run it again = the same recipe)."""
import sys,glob,json,re,os
A="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"; H="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; F=H+"tools/accepted.json"; acc=json.load(open(F)) if os.path.exists(F) else {}
jobs={j["id"]:j for f in glob.glob(H+"jobs/*.json") for j in json.load(open(f,encoding="utf8"))}
for x in sys.argv[1:]:
    d,i=x.split("/"); t=open(H+f"{d}/{i}/log.txt",encoding="utf8",errors="replace").read(); m=re.findall(r"(\d+) of \d+ checks fail",t); p=re.findall(r"(\d+) of (\d+) checks pass",t)
    if "CHECK FAIL" in t or "EXIT" in t and "FULL" not in t or any(int(v) for v in m) or any(a!=b for a,b in p): print("NOT PASSED",x); continue
    js=[f for f in glob.glob(H+f"{d}/{i}/*.json") if os.path.exists(A+os.path.basename(f)) or True]; run=next((json.load(open(H+f"jobs/{f}.json",encoding="utf8")) for f in (d[:-3],) if os.path.exists(H+f"jobs/{f}.json")),[]); j=next((q for q in run if q["id"]==i),jobs.get(i)); key=j["run"][-1][1]
    f=[q for q in js if os.path.basename(q)==key+".json"]
    if not f: print("NO RECIPE",x,[os.path.basename(q) for q in js]); continue
    s=open(f[0],encoding="utf8").read(); json.loads(s); open(A+key+".json","w",encoding="utf8",newline="\n").write(s); acc[key]={"from":x,"run":j["run"],"checks":(m or [q[0] for q in p] or ["in Blender"])[-1]+" fails" if m else "no own checks"}; print("ok",key,acc[key]["checks"])
json.dump(acc,open(F,"w",encoding="utf8"),indent=0,sort_keys=True); print(len(acc),"accepted")
