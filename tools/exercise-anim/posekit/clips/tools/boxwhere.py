"""boxwhere.py <key> <part name> [n]: when (u) and where the skin is deepest inside a still box."""
import sys,io,contextlib
KEY_,PN_=sys.argv[1:3]; NB_=int(sys.argv[3]) if len(sys.argv)>3 else 12; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
B_=[p for p in CH[KEY_]["machine"] if p["name"]==PN_][0]; c_,h_=np.array(B_["at"],float),np.array(B_["size"],float)/2; a_=math.radians(B_.get("rot",[0])[0]); Rx=np.array([[1,0,0],[0,math.cos(a_),-math.sin(a_)],[0,math.sin(a_),math.cos(a_)]])
for i_ in range(NB_+1):
    q=q_at(i_/NB_); P,I=FK.state(q); P=np.asarray(P)[isb]; L_=(P-c_)@Rx; d=(h_-abs(L_)).min(1); j=int(np.argmax(d))
    ins=(abs(L_[:,0])<h_[0])&(abs(L_[:,1])<h_[1]); print("under the top %.4f"%float((h_[2]-L_[ins,2]).max()),np.round(P[ins][int(np.argmin(L_[ins,2]))],3).tolist(),end=" | "); print("u %.3f deep %.4f at"%(i_/NB_,d[j]),np.round(P[j],3).tolist(),"skin point",j,top[isb][j])
