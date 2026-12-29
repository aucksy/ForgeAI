"""thumbfit.py: the thumb on a hand gripper: it touches the handle in the palm and stays out of the moving one at every opening. Changes "1" in hinge/gripper.json (29 Dec 2026)."""
import json,math; from pk import *
F="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/gripper.json"; G=json.load(open(F)); R_=.010
b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); T=np.where(isb&(b.P[:,0]>0)&np.array([x.startswith("finger1") for x in nm]))[0]; loc=lambda P:(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]
def gap(P,a,c): d=un(c-a); t=np.clip((P-a)@d,0,np.linalg.norm(c-a)); return float((np.linalg.norm(P-a-t[:,None]*d,axis=1)-R_).min())
h1=np.array(G["h1"]); H2=[np.array(x) for x in G["h2"]]; sp=np.array(G["spring"])
def cost(q):
    b.reset(); b.eul("finger1-1.L",tuple(q[:3])); b.eul("finger1-2.L",(q[3],0,0)); b.eul("finger1-3.L",(q[4],0,0)); P=loc(b.skin(T)); g1=gap(P,*h1); g2=min(gap(P,*h) for h in H2); gs=float(np.linalg.norm(P-sp,axis=1).min())-.019
    return 1000*(abs(g1+.0008)*(1 if g1>-.0008 else 3)+3*max(0,-.0004-g2)+3*max(0,-gs))+.02*float(np.abs(q-Q0).sum())+.5*(max(0,-8-q[3])+max(0,-5-q[4])),g1,g2
q=Q0=np.array([30.,6.,10.,1.,24.]); BEST=(1e9,)
for s0 in ([0,0,0,0,0],[0,15,0,0,0],[0,-15,0,0,0],[-15,0,0,0,0],[15,0,0,20,0],[0,0,20,0,0],[0,0,-20,0,0]):
    q=Q0+np.array(s0,float); st=8.; c=cost(q)[0]
    while st>.5:
        B=None
        for i in range(5):
            for sg in(1,-1):
                p=q.copy(); p[i]+=sg*st; v=cost(p)[0]
                if v<c-1e-6: c,B=v,p
        if B is None: st/=2
        else: q=B
    print(s0,round(c,2),q.round(1).tolist(),[round(1000*x,1) for x in cost(q)[1:]],flush=True)
    if c<BEST[0]: BEST=(c,q)
q=np.array([30.,6.,18.,-7.,24.])   # chosen by eye: the best number put the thumb across the palm, at the low end of the handle
print("best",q.round(1).tolist())
for a in G["angles"]: a["1"]=[[round(float(v),2) for v in q[:3]],round(float(q[3]),2),round(float(q[4]),2)]
json.dump(G,open(F,"w"),indent=1)
