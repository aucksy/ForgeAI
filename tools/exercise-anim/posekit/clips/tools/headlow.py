"""headlow.py <key> <u> ..: lowest skin of the head (m over the floor) and the bend of the neck (30 Dec 2026, turkish_get_up)."""
import sys,io,contextlib
A_=sys.argv; k_,us_=A_[1],[float(x) for x in A_[2:]]; sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
nm_=np.where(pk.isb,pk.nm,"").astype(str); H_=np.char.startswith(nm_,"head"); S_=np.char.startswith(nm_,"spine0")
for u in us_:
    P,I=FK.state(q_at(u)); i=np.where(H_)[0]; j=i[np.argmin(P[i,2])]; print("u %.3f head lowest %.3f at"%(u,P[j,2]),P[j].round(3),"back lowest %.3f"%P[S_][:,2].min())
