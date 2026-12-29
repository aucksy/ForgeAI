"""thumbup.py: the flat hand (closedhand.json) with the thumb up against the side of a round weight that lies on the palm (waiter curl, 29 Dec 2026). Writes hinge/thumbup.json."""
import json,numpy as np,sys
from pk import *
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; d=json.load(open(HERE+"hinge/closedhand.json")); un=lambda v:v/np.linalg.norm(v)
n0=un(np.array(d["n"])); y0=un(np.array([0,1.,0])-n0*n0[1]); z0=np.cross(n0,y0); c=np.array(d["c"]); top=np.array([str(x) for x in nm]); on=lambda p:isb&np.array([x.startswith(p) and x.endswith(".L") for x in top])
I={q:on(f"finger1-{q}") for q in(1,2,3)}; PXC=float(sys.argv[1]) if len(sys.argv)>1 else .060; RH=float(sys.argv[2]) if len(sys.argv)>2 else .088
def skin(ang):
    b.reset(); W=np.linalg.inv(b.M[b.i["wrist.L"]])
    for f,v in ang.items():
        for j,e in enumerate(v,1): b.eul(f"finger{f}-{j}.L",e if isinstance(e,(list,tuple)) else (e,0,0))
    P=b.skin(); return P@W[:3,:3].T+W[:3,3]
A=json.loads(json.dumps(d["angles"])); P=skin(A); loc=lambda P,m:(lambda q:np.stack([q@n0,q@y0,q@z0],1))(P[m]-c); t=loc(P,I[3]).mean(0); sg=np.sign(t[2]); print("flat thumb tip: over the palm, along the fingers, outwards",t.round(3),"sign",sg)
a0=np.array([*A["1"][0],A["1"][1],A["1"][2]],float)
def f(a,full=False):
    P=skin({**A,"1":[[*map(float,a[:3])],float(a[3]),float(a[4])]}); Q={q:loc(P,I[q]) for q in I}; X=np.vstack([Q[2],Q[3]]); hi=(X[:,0]>.002)&(X[:,0]<.062); r=np.hypot(X[:,2]*sg+PXC,X[:,1]+OFF)-RH; tip=Q[3].mean(0); near=r[hi].min() if hi.any() else .05
    T3=Q[3]; r3=(np.hypot(T3[:,2]*sg+PXC,T3[:,1]+OFF)-RH).min(); X1=Q[1]; h1=X1[:,0]>.002; r1_=(np.hypot(X1[h1][:,2]*sg+PXC,X1[h1][:,1]+OFF)-RH).min() if h1.any() else 0
    e=(near*1000/1.5)**2+(r3*1000/2)**2+(max(0,-r1_-.002)*1000/2)**2+((tip[0]-.043)*1000/6)**2+sum(((x-y)/s)**2 for x,y,s in zip(a,a0,(45,45,45,25,25)))+(max(0,-a[3])/8)**2*0
    return (e,near,r3,r1_,tip) if full else e
OFF=float(sys.argv[3]) if len(sys.argv)>3 else 0.
rng=np.random.default_rng(1); best=(f(a0),a0)
for s,k in((40,160),(18,140),(7,120),(2.5,90)):
    for _ in range(k):
        a=best[1]+rng.normal(size=5)*s*np.array([1,1,1,.5,.5]); e=f(a)
        if e<best[0]: best=(e,a)
    print(s,round(best[0],1),best[1].round(1).tolist(),[np.round(x,4).tolist() for x in f(best[1],True)[1:]],flush=True)
d["angles"]["1"]=[[round(float(x),1) for x in best[1][:3]],round(float(best[1][3]),1),round(float(best[1][4]),1)]; json.dump(d,open(HERE+"hinge/thumbup.json","w")); print(d["angles"]["1"])
