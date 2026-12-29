"""The flat hand with the fingers side by side (29 Dec 2026): flathand.json, only the first joints of the fingers 2, 4, 5 turn in the palm plane until the fingers touch. Writes hinge/closedhand.json (same form)."""
import json,numpy as np
from pk import *
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; d=json.load(open(HERE+"hinge/flathand.json")); n=np.array(d["n"]); ax=np.array(d["axis"]); ax=ax-n*(ax@n); ax/=np.linalg.norm(ax)
top=np.array([str(x) for x in nm]); on=lambda p:isb&np.array([x.startswith(p) and x.endswith(".L") for x in top]); I={(k,q):on(f"finger{k}-{q}") for k in "12345" for q in(1,2,3)}
def skin(ang):
    b.reset(); W=np.linalg.inv(b.M[b.i["wrist.L"]])
    for f,v in ang.items():
        for j,e in enumerate(v,1): b.eul(f"finger{f}-{j}.L",e if isinstance(e,(list,tuple)) else (e,0,0))
    P=b.skin(); return P@W[:3,:3].T+W[:3,3]
A=json.loads(json.dumps(d["angles"])); D=float(np.array(d["c"])@n); ang=lambda V:{**A,**{k:[[A[k][0],*V[k]],*A[k][1:]] for k in V}}
lat=lambda P,k,q:float((P[I[k,q]]@ax).mean()); wid=lambda P,k,q:float(np.ptp(P[I[k,q]]@ax)); low=lambda P,k,q:float((P[I[k,q]]@n).max()-D)
V={k:[0.,0.] for k in "245"}; P=skin(A); print("before: tips across (mm)",{k:round(lat(P,k,3)*1000) for k in "2345"},"base",{k:round(lat(P,k,1)*1000) for k in "2345"},"width",{k:round(wid(P,k,2)*1000) for k in "2345"})
def res(V):
    P=skin(ang(V)); r={}
    for k,ref,sg in(("2","3",1),("4","3",-1),("5","4",-1)):
        g=[(lat(P,k,q)-lat(P,ref,q))*sg-(wid(P,k,q)+wid(P,ref,q))/2*.90 for q in(2,3)]; r[k]=np.array([g[0]*1000,g[1]*1000,.6*(low(P,k,3)-low(P0,k,3))*1000])
    return r
P0=skin(A)
for _ in range(14):
    r=res(V); J={k:np.zeros((3,2)) for k in V}
    for q in(0,1):
        for k in V: V2={a:list(v) for a,v in V.items()}; V2[k][q]+=2; J[k][:,q]=(res(V2)[k]-r[k])/2
    for k in V: s=np.linalg.lstsq(np.vstack([J[k],np.eye(2)*.05]),np.r_[-r[k],-.05*np.array(V[k])],rcond=None)[0]; V[k]=np.clip(np.array(V[k])+.7*s,-30,30).tolist()
P=skin(ang(V)); print("after",{k:round(lat(P,k,3)*1000) for k in "2345"},{k:[round(x,1) for x in v] for k,v in V.items()},"left",{k:v.round(1).tolist() for k,v in res(V).items()},"over the plane",{k:[round(low(P,k,q)*1000,1) for q in(1,2,3)] for k in "2345"})
d["angles"]={k:[[round(float(y),1) for y in x] if isinstance(x,list) else x for x in v] for k,v in ang(V).items()}; json.dump(d,open(HERE+"hinge/closedhand.json","w")); print(d["angles"])
