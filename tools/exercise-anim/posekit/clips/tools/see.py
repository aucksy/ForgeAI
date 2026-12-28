"""see.py <key> <u> [...]: joints and the numbers of the feet and hands at place u (0..1) of a clip, for writing the next clip from it."""
import sys,io,contextlib
k=sys.argv[1]; us=[float(x) for x in sys.argv[2:]]; sys.argv=["free.py",k,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
for u in us:
    q=q_at(u); P,I=FK.state(q); r=lambda v:np.round(np.asarray(v,float),3).tolist(); print("u",u,"root",r(q["root"]))
    for s in "LR": print("  ",s,{n:r(v) for n,v in I[s].items() if isinstance(v,np.ndarray)},"foot",r(q["foot."+s]),"knee dir",r(q["knee."+s]),*(["hand",r(q["hand."+s])] if "hand."+s in q else []))
