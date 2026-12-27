"""hipfit_lying.py = hipfit.py for a body on its back (27 Dec 2026; single-arm bench press): skin from presses/lying.npy, result presses/hipfit_lying.json. hipfit.py [n]: the open hand flat on the side of the waist, "hands on the hips" (bodyweight lunge). Finds the hand's place in the root's frame, its line, its bend and the fingers' curl;
writes squats/hipfit.json. The hand is a fixed point of the trunk, so one fit serves the whole clip."""
import sys,json,time; from pk import *
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; NAME="bent" if "bent" in sys.argv else "sit" if "sit" in sys.argv else "lying"; rng=np.random.default_rng(1); WANT=int(sys.argv[1]) if len(sys.argv)>1 else 1500
C0=[.03,.095,0.]; AX0=[-.06744,.29604,.95279]; b.reset(); REST=b.P.copy()
SH=lambda z:np.where(z<1.103,.0085+.016*np.clip((1.008-z)/.17,0,1)**.8,0.)   # the shorts stand off the skin
TB_=(TR|(LEG&isb))&(REST[:,0]>(-.08 if "bent" in sys.argv else .03))&(REST[:,2]>.86)&(REST[:,2]<1.27); F=b.F[TB_[b.F].all(1)]
SIDE=REST[:,0]>0; HAND=FIN&isb&SIDE; grp={k:np.where(HAND&np.array([x.startswith(p) for x in nm]))[0] for k,p in dict(palm=("metacarpal",),f2=("finger2",),f3=("finger3",),f4=("finger4",),f5=("finger5",),thumb=("finger1",)).items()}; FORE=np.where(ARM&isb&SIDE&~FIN&np.array([x.startswith("lowerarm") for x in nm]))[0][::6]
def normals(P,F):
    v=P[F]; n=np.cross(v[:,2]-v[:,0],v[:,3]-v[:,1]); o=np.zeros_like(P)
    for k in range(4): np.add.at(o,F[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9)
Q=N=QB=NB=None   # QB, NB = the same skin at the bottom of the lunge (hipfit_bottom.npy: the pose in the frame of the root), where the raised thigh comes up to the fingers
def trunk(P):
    global Q,N
    n=normals(P,F); q=P+n*SH(REST[:,2])[:,None]; g=[(i/3,j/3) for i in range(3) for j in range(3)]; w=lambda A:np.concatenate([(1-u)*(1-v)*A[F[:,0]]+u*(1-v)*A[F[:,1]]+u*v*A[F[:,2]]+(1-u)*v*A[F[:,3]] for u,v in g]); Q,N=w(q),w(n)
def sd(X,low=False):
    Q,N=(QB,NB) if low else (globals()["Q"],globals()["N"])
    u=np.linalg.norm(Q-X.mean(0),axis=1); u=u<u.min()+.12; Q_,N_=Q[u],N[u]; d=np.linalg.norm(X[:,None]-Q_[None],axis=2); j=d.argmin(1); m=d[np.arange(len(X)),j]; h=((X-Q_[j])*N_[j]).sum(1); return np.where((h<0)&(m<.05),h,m)
def build(p):
    x,y,z,a,e,cock,c2,c3,c4,c5,k=p; HF.update(c=C0,axis=AX0,angles={"2":[c2,k*c2+8,8],"3":[c3,k*c3+8,8],"4":[c4,k*c4+8,8],"5":[c5,k*c5+8,8],"1":[[10,8,10],5,10]}); a,e=math.radians(a),math.radians(e)
    return dict(loc=R0.tolist(),rot=[0,0,0],bones={},foot=[.13,0,.074],frot=[0,0,8],knee=[.13,-1,.5],bar=[0,y,z],gx=x,pole=POLE,axis=(BASE.T@np.array([math.sin(e),math.cos(e)*math.sin(a),math.cos(e)*math.cos(a)])).tolist(),cock=cock,step=.6)
import pk; BASE=torso()[0].copy(); POLE=[.75,-.0,-.0]; POLE=[.8,-.6,0]
def solve(p): q=build(p); pk.G,pk.PHI=RP.grasp(); return pose(q)
def look(p):
    P,I=solve(p); I["bottom"]=[round(float(sd(P[i],True).min()),4) for i in grp.values()]; g={k:sd(P[i]) for k,i in grp.items()}; return P,I,{k:float(v.min()) for k,v in g.items()},float(np.mean(np.clip(g["palm"],0,.05))),float(sd(P[FORE]).min())
def cost(p):
    P,I,g,mean,fo=look(p); v=np.array(list(g.values())); low=np.array(I["bottom"]); deep=np.clip(-.0015-v,0,None).sum()+np.clip(-.0025-low,0,None).sum()+.1*np.clip(low-.004,0,None).sum(); far=np.clip(v[1:]-.002,0,None).sum()
    c=np.array(p[6:10]); return 60*deep+12*far+20*max(0,g["palm"]-.001)+8*mean+8*max(0,.02-fo)+.04*max(0,I["wrist"]-52)+.02*max(0,abs(I["twist"])-70)+.02*I["hand_mm"]+.02*np.clip(-3-c,0,None).sum()+.002*np.clip(c-35,0,None).sum()+.002*np.abs(np.diff(c)).sum()
if __name__=="__main__":
    T0=time.time(); P0=[0,0,.008,11,-6,0,-6,-8,24,8,0] if "up" in sys.argv else [0]*11; trunk(np.load(HERE+"presses/"+NAME+".npy")); QB,NB=Q,N; p=np.array(P0)+np.array(json.load(open(HERE+("presses/hipfit_"+NAME+".json" if "again" in sys.argv else "squats/hipfit.json")))["p"] if "more" in sys.argv or "again" in sys.argv else [.17,-.06,1.11,20.,0,20,8,8,8,8,.6]); s=np.array([.02,.03,.015,20,15,15,8,8,8,8,.3]); best=cost(p); print("first",round(best,3),{k:round(v,4) for k,v in look(p)[2].items()},look(p)[1])
    n=0; sc=.6
    while n<WANT and time.time()-T0<105:
        q=p+s*sc*rng.normal(size=11)*(rng.random(11)<.4); q[10]=np.clip(q[10],.2,1.2); c=cost(q); n+=1
        if c<best: best,p=c,q; sc=min(1.3,sc*1.25)
        else: sc=max(.03,sc*.985)
    P,I,g,mean,fo=look(p); print(n,"tries",round(time.time()-T0),"s cost",round(best,4),"\n p",p.round(3).tolist(),"\n",{k:round(v*1000,1) for k,v in g.items()},"hand from z",round(float(P[HAND][:,2].min()),3),"mm; palm mean",round(mean*1000,1),"forearm",round(fo*1000),I)
    q=build(p); json.dump(dict(p=p.tolist(),pole=POLE,at=[float(p[0]),*(np.array(q["bar"])[1:]-R0[1:]).tolist()],handle=(BASE@np.array(q["axis"])).tolist(),cock=float(p[5]),fit=dict(r=.016,angles=HF["angles"],c=C0,axis=AX0)),open(HERE+"presses/hipfit_"+NAME+".json","w"),indent=1)
    fc=lambda P:[athlete(P)]; Pz=lambda y,pt,c,sp:K.draw(fc(P),y,pt,np.array(c),sp,430); c=[.17,-.02,1.12]; K.cv2.imwrite(HERE+"presses/hipfit_"+NAME+".png",np.vstack([np.hstack([Pz(50,10,[0,0,1.2],1.1),Pz(0,5,[0,0,1.2],1.1),Pz(90,5,[0,0,1.2],1.1)]),np.hstack([Pz(50,10,c,.42),Pz(100,5,c,.42),Pz(170,10,c,.42)])]))
