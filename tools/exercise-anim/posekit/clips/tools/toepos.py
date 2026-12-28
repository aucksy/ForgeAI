import sys,io,contextlib
KEY_=sys.argv[1]; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
for u in (0,.25,.5,.75,1):
    q=q_at(u); FK.state(q,False); FK.trunk(q); FK.leg_(q["foot.L"],q["knee.L"]); print(u,"toe",[round(float(x),4) for x in b.head("toe2-1.L")],"foot",[round(float(x),3) for x in q["foot.L"]])
