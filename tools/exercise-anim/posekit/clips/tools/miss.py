"""miss.py <key> [n]: how far the hands are from the place that the recipe gives them, at n places (28 Dec 2026)."""
import sys,io,contextlib
KEY_=sys.argv[1]; NB_=int(sys.argv[2]) if len(sys.argv)>2 else 20; sys.argv=["free.py",KEY_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
for i_ in range(NB_+1):
    q=q_at(i_/NB_); I=FK.state(q,False)[1]; print("u %.3f"%(i_/NB_),*[s+" %.1f mm"%(1000*np.linalg.norm(np.asarray(I[s]["hand"],float)*([-1,1,1] if s=="R" and I[s]["hand"][0]*q["hand."+s][0]<0 else [1,1,1])-q["hand."+s][:3]))+" elbow "+str(np.round(I[s]["elbow"],3)) for s in "LR"])
