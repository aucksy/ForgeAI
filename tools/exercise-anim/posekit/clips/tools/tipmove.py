"""tipmove.py <key> [n]: how far the skin of each toe bone moves from its first place (m): a foot that rolls over toes that stand still moves the ball, not the tips"""
import sys,io,contextlib
KEY_=sys.argv[1]; NB_=int(sys.argv[2]) if len(sys.argv)>2 else 7; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
nm=top[isb]; R0={}; mx={}
for i in range(NB_+1):
    P=np.asarray(FK.state(q_at(i/NB_))[0])[isb]
    for b_ in sorted({n for n in nm if n.startswith("toe") and n.endswith(".L")}|{"foot.L"}):
        c=P[nm==b_].mean(0); R0.setdefault(b_,c); mx[b_]=max(mx.get(b_,(0,0)),(float(np.linalg.norm(c-R0[b_])),i))
for b_,v in mx.items(): print(b_,"%.4f at %d"%v)
