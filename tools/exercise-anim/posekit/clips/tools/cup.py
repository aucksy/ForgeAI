"""cup.py: the open hands of the goblet squat, fitted to the underside of the TOP plate of an upright dumbbell (26 Dec 2026).
The left hand of the rest pose is laid under the plate (tilt = the palm turned in toward the handle: thumb side higher, little finger under the plate, yaw = fingers outward, pitch = fingers up), pushed up until the palm
touches, then every finger joint closes until its skin touches the plate; the thumb is searched. Writes squats/cupfit.json: angles, c, axis as in "grip_fit"
(c = palm point under the plate, axis = little finger -> index finger), and where that point and axis stand in the dumbbell's own frame (Z = up along the handle)."""
import sys,json,math,itertools; from pk import *; import importlib.util as U
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; sp=U.spec_from_file_location("bg","D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/pipeline/forgeanim/bar_gaps.py"); BG=U.module_from_spec(sp); sp.loader.exec_module(BG)
DM=np.eye(4); DM[:3,:3]=np.array([[0,1,0],[0,0,1],[1,0,0.]]).T   # the prop's X (handle) stands up
DM[:3,:3]=np.stack([[0,0,1.],[1,0,0],[0,1,0]],1)
sd=lambda P:BG.weight(P,DM); OV=.0012; C_=np.array([0,-.262,1.300]); S=np.array([.205,-.019,1.462])
b.reset(); on=lambda *p:np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(p) for x in nm]))[0]; fing={k:[on(f"finger{k}-{j}") for j in(1,2,3)] for k in range(1,6)}; palm=on("wrist","metacarpal"); allh=np.r_[palm,np.concatenate([np.concatenate(v) for v in fing.values()])]
wr=b.head("wrist.L"); kn={k:b.head(f"finger{k}-1.L") for k in(2,3,4,5)}; hd=un((kn[3]+kn[4])/2-wr); ax=kn[2]-kn[5]; ax=un(ax-hd*(ax@hd)); n=np.cross(hd,ax); t0=b.tail("finger3-3.L"); b.eul("finger3-1.L",(60,0,0)); n=n if (b.tail("finger3-3.L")-t0)@n>0 else -n; b.reset()
PC=wr+hd*.055; H0=np.stack([hd,ax,n],1); FD=un(b.head("lowerarm01.L")-wr); RW=b.R[b.i["wrist.L"]][:3,:3]; L1=L2=.2729
def place(tilt,yaw,pitch,x,y,drop=0):
    """hand frame in the dumbbell's frame: fingers, little->index, palm normal"""
    t,w,p=(math.radians(v) for v in(tilt,yaw,pitch)); f=np.array([math.sin(w)*math.cos(p),-math.cos(w)*math.cos(p),math.sin(p)]); up=np.array([0,0,1.]); u=un(up-f*(up@f)); inn=np.cross(u,f) if np.cross(u,f)[0]<0 else -np.cross(u,f); N=un(u*math.cos(t)+inn*math.sin(t)); a=np.cross(N,f)*(1 if np.linalg.det(H0)>0 else -1); a=a if np.linalg.det(np.stack([f,a,N],1)@H0.T)>0 else -a   # a real left hand, never its mirror image
    Rh=np.stack([f,a,N],1)@H0.T; X=np.array([x,y,0.])
    return Rh,X,N
def mv(P,Rh,X): return (P-PC)@Rh.T+X
def fit(par,full=False):
    b.reset(); Rh,X,N=place(*par); Q=mv(b.skin(palm),Rh,X); drop=par[5]; lo,hi=-.05,.12
    for _ in range(26): m=(lo+hi)/2; lo,hi=(m,hi) if sd(Q+[0,0,m]).min()>-OV else (lo,m)
    X=X+[0,0,lo-drop]; o={}; g={}
    for k in(2,3,4,5):
        o[k]=[]
        for j in(1,2,3):
            bn=f"finger{k}-{j}.L"; idx=np.concatenate(fing[k][j-1:]) ; keep=b.M.copy(); best=None; bm=-9.
            for a in np.arange((-28,-4,-4)[j-1],(48,56,40)[j-1],4 if not full else 1):
                b.M=keep.copy(); b.eul(bn,(a,0,0)); m=sd(mv(b.skin(np.concatenate(fing[k][j-1:j])),Rh,X)).min()
                if m<-OV and best is not None and bm>=-OV: break
                if best is None or m>bm or m>=-OV: best,bm=a,m
            if bm>.0015: best=14.   # nothing to touch: the joint stays softly bent
            b.M=keep.copy(); b.eul(bn,(best,0,0)); o[k].append(float(best))
        g[k]=[round(float(sd(mv(b.skin(i),Rh,X)).min())*1000,1) for i in fing[k]]
    W=mv(wr,Rh,X)+C_; d=S-W; D=np.linalg.norm(d); arm=None
    if D<.54:
        u=d/D; h=math.sqrt(L1*L1-D*D/4); e1=un(np.array([0,0,-1.])+u*u[2]); e2=np.cross(u,e1); arm=[]
        for q in range(-80,81,10):
            E=(S+W)/2+h*(e1*math.cos(math.radians(q))+e2*math.sin(math.radians(q))); f=un(E-W); w=math.degrees(math.acos(np.clip(f@(Rh@FD),-1,1))); arm.append((w,q,E.round(3).tolist()))
        arm=min((r for r in arm if .2<r[2][0]<.34 and r[2][1]>-.24),default=None)
    return Rh,X,o,g,arm,W
def score(p,full=False):
    r=fit(p,full); Rh,X,o,g,arm,W=r
    if arm is None: return 999,r
    cross=max(0,.003-float(mv(b.skin(allh),Rh,X)[:,0].min()))*1000   # each hand stays on its own side
    return max(0,max(min(v) for v in g.values()))*3+max(0,-min(min(v) for v in g.values())-1.3)*6+max(0,arm[0]-42)*.35+sum(max(0,-v[0]-12)*.15 for v in o.values())+sum(abs(o[k][i]-o[k+1][i]) for k in(2,3,4) for i in(0,1,2))*.03+cross*.8+sum(min(20,max(0,v[2]-1))*.25 for v in g.values())+sum(max(0,-v[0]-5)*.2 for v in o.values()),r
def settle(r):
    """each finger on its own: the three angles at which all its joints lie nearest to the plate and none is deeper than OV"""
    Rh,X,o,g,*_=r
    for k in(2,3,4,5):
        b.reset(); K0=b.M.copy(); best=None; idx=np.concatenate(fing[k]); cut=np.cumsum([len(i) for i in fing[k]])[:2]
        def cost(a):
            b.M=K0.copy(); [b.eul(f"finger{k}-{j}.L",(v,0,0)) for j,v in enumerate(a,1)]; v=[float(d.min()) for d in np.split(sd(mv(b.skin(idx),Rh,X)),cut)]
            return sum(max(0,-x-OV) for x in v)*3000+min(1.5,max(0,min(v)*1000))*40+sum(min(15,max(0,x*1000)) for x in v)*.6+sum(max(0,-x-3) for x in a)+max(0,a[2]-45)*.3+abs(a[0]-18)*.05,v
        for a in itertools.product(range(-8,45,5),range(-4,50,6),range(0,50,7)):
            c,v=cost(a)
            if best is None or c<best[0]: best=(c,a,v)
        for st in(3,1.5,.7):
            for _ in range(3):
                for d in itertools.product((-st,0,st),repeat=3):
                    a=tuple(x+y for x,y in zip(best[1],d)); c,v=cost(a)
                    if c<best[0]: best=(c,a,v)
        o[k]=[round(float(x),1) for x in best[1]]; g[k]=[round(x*1000,1) for x in best[2]]
def thumb(p,r,n1=1500):
    Rh,X,o,*_=r; b.reset()
    for k,v in o.items():
        for j,e in enumerate(v,1): b.eul(f"finger{k}-{j}.L",(e,0,0))
    T=np.concatenate(fing[1]); F2=b.skin(np.concatenate(fing[2]+[on("metacarpal1","metacarpal2")])); K0=b.M.copy(); rng=np.random.default_rng(1); lo,hi=np.array([-40,-60,-60,-5,-5.]),np.array([60,60,60,60,60.]); t1=len(fing[1][0]); hub=np.array([0,0,.05])
    def cost(x):
        b.M=K0.copy(); b.eul("finger1-1.L",x[:3]); b.eul("finger1-2.L",(x[3],0,0)); b.eul("finger1-3.L",(x[4],0,0)); Q=b.skin(T); d=sd(mv(Q,Rh,X)); fd=np.linalg.norm(Q[t1:,None]-F2[None],axis=2).min(); tip=mv(b.tail("finger1-3.L"),Rh,X)
        return max(0,-d.min()-.0012)*600+max(0,d.min()+.0005)*200+max(0,d[t1:].min()+.0005)*120+max(0,.004-fd)*300+max(0,.02-abs(tip[0])-.0)*0+(max(0,.012-tip[0]))*60+np.abs(x).sum()*.0025,(d.min()*1000,d[t1:].min()*1000,fd*1000,tip.round(3).tolist())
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
    rng=np.random.default_rng(int(sys.argv[1]) if len(sys.argv)>1 else 0); top=[]
    for p0 in([float(v) for v in sys.argv[2].split(",")],) if len(sys.argv)>2 else ((55,0,20,.085,-.01,.002),(40,-10,10,.07,-.01,.002),(65,5,40,.092,0.,.002)):
        p=np.array(p0,float); q=score(p)[0]; s=np.array([10,10,10,.010,.012,.004])
        for t in range(75 if len(sys.argv)<3 else 0):
            y=p+rng.normal(0,1,6)*s; y[5]=np.clip(y[5],0,.02); y[3]=max(.045,y[3]); y[4]=np.clip(y[4],-.04,.04); qy=score(y)[0]
            if qy<q: p,q=y,qy
            elif t%15==14: s*=.75
        top.append((q,p)); print(round(q,2),p.round(3).tolist())
    q,p=min(top,key=lambda r:r[0]); p=p.round(3); q,r=score(p,True); settle(r); Rh,X,o,g,arm,W=r; print("palm",round(float(sd(mv((b.reset(),b.skin(palm))[1],Rh,X)).min())*1000,1)); print("fine",round(q,2),p.tolist(),o,g,"wrist, elbow",arm,"wrist at",W.round(3).tolist()); x,c=thumb(p,r); print("thumb",x.round(1).tolist(),c)
    o[1]=[[float(v) for v in x[:3].round(1)],float(x[3].round(1)),float(x[4].round(1))]; b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); N=place(*p)[2]
    json.dump({"fit":{"r":.0165,"angles":o,"c":(Wi@np.r_[PC,1])[:3].round(5).tolist(),"axis":(Wi[:3,:3]@ax).round(5).tolist()},"point":X.round(5).tolist(),"rot":Rh.round(6).tolist(),"axis":(Rh@ax).round(5).tolist(),"par":p.tolist()},open(HERE+"squats/cupfit.json","w"),indent=1)
