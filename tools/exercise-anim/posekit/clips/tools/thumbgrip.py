"""thumbgrip.py: hand gripper: turn the thumb so that it lies ON the handles and does not go into them, at every opening the film uses (0 to 1.05) (30 Dec 2026). Writes the new thumb into hinge/gripper.json."""
import json,math; from pk import *
F="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/gripper.json"; G=json.load(open(F)); R_=.010
b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); T=np.where(isb&(b.P[:,0]>0)&np.array([x.startswith("finger1") for x in nm]))[0]; loc=lambda P:(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]
h1=np.array(G["h1"]); H2=[np.array([[np.interp(w,G["w"],[v[j][i] for v in G["h2"]]) for i in range(3)] for j in(0,1)]) for w in(0,.3,.6,.9,1.05)]
top=lambda h:np.stack([np.array(G["spring"]),h[0]]); gap=lambda P,a,c,r:float((np.linalg.norm(P-a-np.clip((P-a)@((c-a)/np.linalg.norm(c-a)),0,np.linalg.norm(c-a))[:,None]*((c-a)/np.linalg.norm(c-a)),axis=1)-r).min())
def put(q): b.reset(); b.eul("finger1-1.L",tuple(q[:3])); b.eul("finger1-2.L",(q[3],0,0)); b.eul("finger1-3.L",(q[4],0,0)); return loc(b.skin(T))
q0=np.array([*G["angles"][0]["1"][0],*G["angles"][0]["1"][1:]],float)
def cost(q,tell=False):
    P=put(q); g1=gap(P,*h1,R_); g2=[gap(P,*h,R_) for h in H2]; gs=[gap(P,*top(h),.0045) for h in(h1,*H2)]
    if tell: print("thumb",[round(v,1) for v in q],"to handle 1 %.1f mm, to handle 2"%(g1*1000),[round(v*1000,1) for v in g2],"to the thin arms",[round(v*1000,1) for v in gs])
    return 1000*(4*max(0,-.0006-g1)+sum(4*max(0,-.0006-v) for v in g2)+sum(4*max(0,.0005-v) for v in gs)+1.0*abs(min(g1,*g2)-0.))+.06*float(np.abs(q-q0).sum())+2*max(0,-5-q[3])+2*max(0,-5-q[4])
cost(q0,True); B=None
for s in ([0]*5,[0,20,0,0,0],[0,-20,0,0,0],[-20,0,0,0,0],[20,0,0,0,0],[0,0,20,0,0],[0,0,-20,0,0],[-15,15,15,10,0],[-15,-15,-15,10,0]):
    q=q0+np.array(s,float); st=8.; c=cost(q)
    while st>.4:
        best=None
        for i in range(5):
            for sg in(1,-1):
                p=q.copy(); p[i]+=sg*st; v=cost(p)
                if v<c-1e-6: c,best=v,p
        if best is None: st/=2
        else: q=best
    if B is None or c<B[0]: B=(c,q)
cost(B[1],True); print("cost",round(B[0],2)); t=[[round(float(v),1) for v in B[1][:3]],round(float(B[1][3]),1),round(float(B[1][4]),1)]
for a in G["angles"]: a["1"]=t
json.dump(G,open(F,"w"),indent=1)
