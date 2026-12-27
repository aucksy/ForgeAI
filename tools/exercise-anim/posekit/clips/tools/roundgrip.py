"""roundgrip.py [yaw,along]: a closed hand round the HEAD of a dumbbell (a thick round, radius RC, half width HW), palm on its back and top, fingers over it (27 Dec 2026, dumbbell hip thrust).
yaw = degrees the hand lies across the round, along = middle of the round from the wrist along the hand (m). Every finger joint closes until its skin touches; the thumb is searched. Writes hipthrust/headgrip.json, form of "grip_fit"."""
import sys,json,math,itertools; from pk import *
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; RC,HW=.056,.0525; OV=.001
b.reset(); on=lambda *p:np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(p) for x in nm]))[0]; fing={k:[on(f"finger{k}-{j}") for j in(1,2,3)] for k in range(1,6)}; palm=on("wrist","metacarpal")
wr=b.head("wrist.L"); kn={k:b.head(f"finger{k}-1.L") for k in(2,3,4,5)}; hd=un((kn[3]+kn[4])/2-wr); ax=kn[2]-kn[5]; ax=un(ax-hd*(ax@hd)); n=np.cross(hd,ax); t0=b.tail("finger3-3.L"); b.eul("finger3-1.L",(60,0,0)); n=n if (b.tail("finger3-3.L")-t0)@n>0 else -n; b.reset()
def fit(yaw,al,say=True):
    y=math.radians(yaw); A=un(ax*math.cos(y)+hd*math.sin(y)); mid=wr+hd*al; b.reset(); Pp=b.skin(palm)
    def sd(P,C): Q=P-C; t=Q@A; r=np.linalg.norm(Q-np.outer(t,A),axis=1)-RC; e=np.abs(t)-HW; return np.where((r>0)&(e>0),np.hypot(r,e),np.maximum(r,e))
    lo,hi=0,.2
    for _ in range(26): m=(lo+hi)/2; lo,hi=(m,hi) if sd(Pp,mid+n*m).min()<-OV else (lo,m)
    C=mid+n*hi; o={}; g={}
    for k in(2,3,4,5):
        b.reset(); K0=b.M.copy(); best=None; idx=np.concatenate(fing[k]); cut=np.cumsum([len(i) for i in fing[k]])[:2]
        def cost(a):
            b.M=K0.copy(); [b.eul(f"finger{k}-{j}.L",(v,0,0)) for j,v in enumerate(a,1)]; v=[float(d.min()) for d in np.split(sd(b.skin(idx),C),cut)]
            return sum(max(0,-x-OV) for x in v)*3000+sum(min(15,max(0,x*1000)) for x in v)*1.+sum(max(0,-x-3) for x in a)+max(0,a[2]-45)*.3,v
        for a in itertools.product(range(-8,60,6),range(-4,66,6),range(0,50,7)):
            c,v=cost(a)
            if best is None or c<best[0]: best=(c,a,v)
        for st in(3,1.5,.7):
            for _ in range(3):
                for d in itertools.product((-st,0,st),repeat=3):
                    a=tuple(x+z for x,z in zip(best[1],d)); c,v=cost(a)
                    if c<best[0]: best=(c,a,v)
        o[k]=[round(float(x),1) for x in best[1]]; g[k]=[round(x*1000,1) for x in best[2]]
    if say: print(yaw,al,"depth",round(hi,4),o,g,flush=True)
    return A,C,o,g,sd
def thumb(A,C,o,sd,n1=1200):
    b.reset(); [b.eul(f"finger{k}-{j}.L",(e,0,0)) for k,v in o.items() for j,e in enumerate(v,1)]
    T=np.concatenate(fing[1]); F2=b.skin(np.concatenate(fing[2]+[on("metacarpal1","metacarpal2")])); K0=b.M.copy(); rng=np.random.default_rng(1); lo,hi=np.array([-40,-60,-60,-5,-5.]),np.array([60,60,60,50,50.]); t1=len(fing[1][0]); t2=t1+len(fing[1][1])
    def cost(x):
        b.M=K0.copy(); b.eul("finger1-1.L",x[:3]); b.eul("finger1-2.L",(x[3],0,0)); b.eul("finger1-3.L",(x[4],0,0)); Q=b.skin(T); d=sd(Q,C); fd=np.linalg.norm(Q[t1:,None]-F2[None],axis=2).min()
        return max(0,-d.min()-OV)*900+max(0,d[t1:t2].min())*100+max(0,d[t2:].min())*200+max(0,.004-fd)*300+np.abs(x).sum()*.0025,(round(d.min()*1000,1),round(d[t2:].min()*1000,1),round(fd*1000,1))
    Xs=rng.uniform(lo,hi,(n1,5)); Xs[0]=0; q=[cost(x)[0] for x in Xs]; best=None
    for i in np.argsort(q)[:4]:
        x,qx=Xs[i].copy(),q[i]; s=10.
        for t in range(220):
            y=np.clip(x+rng.normal(0,s,5),lo,hi); qy=cost(y)[0]
            if qy<qx: x,qx=y,qy
            elif t%20==19: s*=.75
        if best is None or qx<best[0]: best=(qx,x)
    return best[1],cost(best[1])
if __name__=="__main__":
    yaw,al=[float(v) for v in sys.argv[1].split(",")]; A,C,o,g,sd=fit(yaw,al); x,c=thumb(A,C,o,sd); print("thumb",x.round(1).tolist(),c)
    o[1]=[[float(v) for v in x[:3].round(1)],float(x[3].round(1)),float(x[4].round(1))]; b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]])
    json.dump({"r":RC,"angles":o,"c":(Wi@np.r_[C,1])[:3].round(5).tolist(),"axis":(Wi[:3,:3]@A).round(5).tolist(),"yaw":yaw,"along":al},open(HERE+"hipthrust/headgrip.json","w"),indent=1)
