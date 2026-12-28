"""wristlow.py <key> [n] [u0 u1]: wrist off straight L/R, elbow bend, and the lowest skin with its body part, at n places between u0 and u1 (28 Dec 2026)."""
import sys,io,contextlib
a_=sys.argv; KEY_=a_[1]; NB_=int(a_[2]) if len(a_)>2 else 20; U0,U1=(float(a_[3]),float(a_[4])) if len(a_)>4 else (0.,1.); sys.argv=["free.py",KEY_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
for i_ in range(NB_+1):
    u_=U0+(U1-U0)*i_/NB_; P,I=FK.state(q_at(u_)); X=np.where(isb[:,None],np.asarray(P),9.); j=int(np.argmin(X[:,2])); print("u %.3f"%u_,*["%s wrist %.0f elbow %.0f twist %.0f miss %.1f"%(s,I[s]["wrist_off"],I[s]["elbow_bend"],I[s]["twist"],I[s]["hand_mm"]) for s in "LR"],"low %.4f"%X[j,2],X[j].round(2).tolist(),[k for k in M_ if M_[k][j]][:2])
