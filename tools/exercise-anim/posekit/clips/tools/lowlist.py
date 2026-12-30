"""lowlist.py <key> <u>: the lowest skin of each body part (which parts lie on the floor) (30 Dec 2026)."""
import sys,io,contextlib
A_=sys.argv; k_,u_=A_[1],float(A_[2]); sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
nm_=np.where(pk.isb,pk.nm,"").astype(str); P,I=FK.state(q_at(u_)); print("root",np.round(q_at(u_)["root"],3))
for g in ("pelvis","spine05","spine04","spine03","spine02","spine01","shoulder","upperarm","neck","head","upperleg"):
    i=np.where(np.char.startswith(nm_,g))[0]
    if len(i): j=i[np.argmin(P[i,2])]; print(g,P[j].round(3))
i=np.where(~pk.isb)[0]
if len(i): j=i[np.argmin(P[i,2])]; print("cloth",P[j].round(3))
print("all lowest",round(float(P[:,2].min()),3))
