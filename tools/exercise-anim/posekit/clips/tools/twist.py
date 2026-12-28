"""twist.py <key>..: how far each forearm is turned (biggest and smallest over the path), one line per clip; about -90..90 is natural"""
import sys,io,contextlib,subprocess
if len(sys.argv)>2 or (len(sys.argv)==2 and sys.argv[1].startswith("@")):
    ks=open(sys.argv[1][1:]).read().split() if sys.argv[1].startswith("@") else sys.argv[1:]
    for k in ks: subprocess.run([sys.executable,"twist.py",k])
    sys.exit()
import os; NT_=int(os.environ.get("NT","8")); KEY_=sys.argv[1]; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
try:
    with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
    r={"L":[],"R":[]}
    for i in range(NT_+1):
        _,I=FK.state(q_at(i/NT_),False)
        for s in "LR": r[s].append(round(float(I[s].get("twist",0))))
    print(KEY_,"L",min(r["L"]),max(r["L"]),"R",min(r["R"]),max(r["R"]),"LOOK" if max(map(abs,r["L"]+r["R"]))>105 else "",flush=True)
except BaseException as e: print(KEY_,"??",repr(e)[:80],flush=True)
if NT_>8: print([(round(i/NT_,3),v) for i,v in enumerate(r["L"]) if abs(v)>85])
