"""pts.py <key> <point> ...: where a point is on every measured frame (laptop)."""
import sys,io,contextlib
k,*pt=sys.argv[1:]; sys.argv=["free.py",k,"dry","check=10"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
for p in pt:
    n,s=p.split("."); O=[]
    for q in QS[::max(1,len(QS)//8)]:
        FK.trunk(q,s=="R"); d=FK.side(q,s); v=np.array(d[n] if n in d else points(q)[p],float); O.append(np.round(v,4).tolist())
    print(p,O)
