"""flowkit.py: the body for the recipe field "flow" (arc.flow, 27 Dec 2026), in plain numbers, the same steps as animate.py: left and right are free.
state(q) -> skin points, facts. q = {"root": [x,y,z, rx,ry,rz], "bone:<name>": [3], "foot.L": [ankle 3, turn 3, toes], "knee.L": direction 3, "hand.L": [middle of the hand 3, handle 3, elbow direction 3], "aim.L": [3], and the same with .R}.
hand.R, bone:*.R are given in LEFT-hand values (x mirrored), as the recipe has them. The right side is worked out as a left one on the mirrored body and turned over.
leg(...) and arm(...) turn joint angles into these numbers."""
import math,numpy as np
from pk import *
import pk
X_=np.diag([-1.,1,1]); deg=math.degrees; rad=math.radians; HFIT=[(G,PHI,HF)]; SKF=set()
CEN=[n for n in b.names if not n.endswith((".L",".R"))]; RI=[b.i[r_] for r_ in (n[:-2]+".R" for n in b.names if n.endswith(".L"))]
LEN=dict(thigh=float(np.linalg.norm(b.R[b.i["lowerleg01.L"]][:3,3]-b.R[b.i["upperleg01.L"]][:3,3])),shin=float(np.linalg.norm(b.R[b.i["foot.L"]][:3,3]-b.R[b.i["lowerleg01.L"]][:3,3])))
def mir(v): return [-v[0],*v[1:]]
def mrot(v): return [v[0],-v[1],-v[2]]
def trunk(q,flip=False):
    """root and bones of the middle and both collar bones; flip = the mirrored body (its left side is the right one)"""
    b.reset(); r=q["root"]; loc,rot=(mir(r[:3]),mrot(r[3:])) if flip else (r[:3],r[3:]); b.xf("root",rootX(loc,rot)); B={k[5:]:v for k,v in q.items() if k.startswith("bone:")}; L,R_=(".R",".L") if flip else (".L",".R")
    SKF.clear(); SKF.update(n[:-2]+".L" for n in B if n.startswith("finger") and n.endswith(L))   # fingers that move: their angles take the place of the fixed grip (28 Dec 2026)
    for n in b.names:   # parents first
        if n in B and not n.endswith((".L",".R")): b.eul(n,mrot(B[n]) if flip else B[n])
    for n,v in B.items():
        if n.endswith(L): b.eul(n[:-2]+".L",v)
        if n.endswith(R_): b.eul(n[:-2]+".R",mrot(v))
def frame_(): 
    s,r=b.head("upperarm01.L"),b.head("upperarm01.R"); x=un(s-r); up=b.head("neck01")-b.head("spine05"); z=un(up-x*(up@x)); return np.stack([x,np.cross(x,z),z],1),(s+r)/2
def leg_(f,kd):
    A=np.array(f[:3],float); H=b.head("upperleg01.L"); L1,L2=LEN["thigh"],LEN["shin"]; K_,An=bend(H,A,L1,L2,np.array(kd,float)); b.turn("upperleg01.L",swing(b.head("lowerleg01.L")-H,K_-H)); b.turn("lowerleg01.L",swing(b.head("foot.L")-K_,An-K_))
    b.turn("foot.L",euler(f[3:6])@FR0@b.M[b.i["foot.L"]][:3,:3].T); Z=euler((0,0,f[5]))@euler((f[3],0,0)); X=Z@euler((f[6],0,0))@Z.T
    if abs(f[6])>1e-6: [b.turn(f"toe{n}-1.L",X) for n in range(1,6)]
    return dict(hip=H,knee=K_,ankle=An,knee_bend=deg(math.acos(np.clip(un(K_-H)@un(An-K_),-1,1))),ankle_mm=float(np.linalg.norm(An-A))*1000)
ROLL=[0]   # recipe field "roll" (29 Dec 2026): that share of the turn of the upper arm about its own length sits in its lower half, as animate.py does it; the skin of the shoulder turns only with the rest
def roll_():
    if ROLL[0]:
        i=b.i["upperarm01.L"]; j=int(b.par[i]); m=(b.R[j][:3,:3].T@b.R[i][:3,:3]).T@(b.M[j][:3,:3].T@b.M[i][:3,:3]); t=(2*math.atan2(m[0,2]-m[2,0],1+np.trace(m))+math.pi)%(2*math.pi)-math.pi; al=un(b.M[i][:3,1]); s_=b.head("upperarm01.L"); b.turn("upperarm01.L",axang(al,-ROLL[0]*t),s_); b.turn("upperarm02.L",axang(al,ROLL[0]*t),s_)
def arm_(h,aim=None,step=.6):
    g_,phi,hf=HFIT[0]
    for f,v in hf["angles"].items():
        for j_,e in enumerate(v,1):
            if f"finger{f}-{j_}.L" not in SKF: b.eul(f"finger{f}-{j_}.L",e if isinstance(e,list) else (e,0,0))
    T,_=frame_(); S=b.head("upperarm01.L"); L1=np.linalg.norm(b.head("lowerarm01.L")-S); L2=np.linalg.norm(b.head("wrist.L")-b.head("lowerarm01.L")); g=np.array(h[:3],float); ax=un(np.array(h[3:6],float)); pv=T@np.array(h[6:9],float)
    off=un(S-g)*np.linalg.norm(g_[:3,3]); M0=b.M.copy(); Rx=euler((deg(-phi),0,0))
    for it in range(14):
        b.M=M0.copy(); E,Wr=bend(S,g+off,L1,L2,pv); b.turn("upperarm01.L",swing(b.head("lowerarm01.L")-S,E-S)); u=un(E-S); f=b.head("wrist.L")-E; f=un(f-u*(f@u)); fo=Wr-E; fo=fo-u*(fo@u); fo=un(fo) if np.linalg.norm(fo)>1e-6 else f
        b.turn("upperarm01.L",axang(u,math.atan2(np.cross(f,fo)@u,f@fo))); roll_(); b.turn("lowerarm01.L",swing(b.head("wrist.L")-E,Wr-E)); w=b.head("wrist.L")
        Gw=frame(ax,b.head("lowerarm01.L")-w)@Rx if aim is None else frame(ax,np.array(aim,float)); Wm=Gw@np.linalg.inv(g_[:3,:3]); rel=b.M[b.i["lowerarm02.L"]][:3,:3].T@Wm; rest=b.R[b.i["lowerarm02.L"]][:3,:3].T@b.R[b.i["wrist.L"]][:3,:3]; q_=rest.T@rel
        tw=(2*math.atan2(q_[0,2]-q_[2,0],1+np.trace(q_))+math.pi)%(2*math.pi)-math.pi; a_=un(b.tail("lowerarm02.L")-b.head("lowerarm02.L")); b.turn("lowerarm02.L",axang(a_,.85*tw)); b.turn("wrist.L",Wm@b.M[b.i["wrist.L"]][:3,:3].T,b.head("wrist.L")); err=g-(b.M[b.i["wrist.L"]]@g_)[:3,3]
        if np.linalg.norm(err)<2e-4: break
        off=off+err*step
    d=b.M[b.i["wrist.L"]][:3,:3].T@b.M[b.i["lowerarm02.L"]][:3,1]; d0=b.R[b.i["wrist.L"]][:3,:3].T@b.R[b.i["lowerarm02.L"]][:3,1]
    return dict(sh=S,elbow=E,wrist=w,hand=g-err,hand_mm=float(np.linalg.norm(err))*1000,elbow_bend=deg(math.acos(np.clip(un(E-S)@un(w-E),-1,1))),wrist_off=deg(math.acos(np.clip(d@d0,-1,1))),twist=deg(tw))
def side(q,s):
    flip=s=="R"; trunk(q,flip); o={}
    if "foot."+s in q: f=q["foot."+s]; o.update(leg_([*mir(f[:3]),*mrot(f[3:6]),f[6]] if flip else f,mir(q["knee."+s]) if flip else q["knee."+s]))
    if "hand."+s in q: o.update(arm_(q["hand."+s],q.get("aim."+s)))
    return o
BELLY=None
def state(q,skin=True):
    r=side(q,"R"); M2=b.M.copy(); l=side(q,"L")
    for a,z in LR: b.M[z]=FX@M2[a]@b.Ri[a]@FX@b.R[z]
    I={"L":l,"R":{k:(v*np.array([-1,1,1]) if isinstance(v,np.ndarray) else v) for k,v in r.items()}}; T,o=frame_(); I["T"],I["mid"]=T,o; I["low"],I["neck"],I["head"]=b.head("spine05"),b.head("neck01"),b.head("head")
    if skin and abs(q.get("belly",[0.])[0])>1e-9:   # the belly is drawn in, see arc.belly
        global BELLY
        if BELLY is None: import arc; BELLY=np.array([arc.belly(p) for p in b.P])[:,None]*[0,1.,.25]
        P0=b.P; b.P=P0+BELLY*q["belly"][0]; S_=b.skin(); b.P=P0; return S_,I
    return (b.skin() if skin else None),I
def unwrap(R3,near=None):
    """euler angles (x, y, z; Z@Y@X) of a turn, near the last ones"""
    y=math.asin(np.clip(-R3[2,0],-1,1)); x=math.atan2(R3[2,1],R3[2,2]); z=math.atan2(R3[1,0],R3[0,0]); c=[[deg(x),deg(y),deg(z)],[deg(x)+180,180-deg(y),deg(z)+180]]
    if near is None: near=[0,0,0]
    c=[[v+360*round((n-v)/360) for v,n in zip(k,near)] for k in c]; return min(c,key=lambda k:sum(abs(v-n) for v,n in zip(k,near)))
def leg(q,s,flex=0.,out=0.,turn=0.,knee=0.,ankle=0.,near=None,toes=0.):
    """joint angles -> foot and knee of side s on the body q["root"]: flex = thigh to the front of the trunk (deg), out = thigh to the side, turn = the knee points outward, knee = bend, ankle = foot pointed (+) from square to the shin.
    Returns foot (7 numbers) and knee direction, in world values of that side"""
    flip=s=="R"; trunk(q,flip); H=b.head("upperleg01.L"); B=euler(mrot(q["root"][3:]) if flip else q["root"][3:])@euler((0,-out,0))@euler((-flex,0,0))@euler((0,0,turn)); d=B@[0,0,-1.]; n=B@[0,-1.,0]
    K_=H+LEN["thigh"]*d; X=B@euler((knee,0,0)); A=K_+LEN["shin"]*(X@[0,0,-1.]); F=X@euler((ankle,0,0)); e=unwrap(F,(mrot(near) if flip else near) if near is not None else None); f=[*A,*e,toes]; kd=n*math.cos(rad(knee/2))+(-d)*0
    return ([*mir(f[:3]),*mrot(f[3:6]),toes],mir(kd.tolist())) if flip else ([float(x) for x in f],kd.tolist())
def arm(q,s,up=0.,fwd=0.,bend_=10.,pole=(0,1,0),reach=None):
    """a hand from angles in the trunk's frame: up = from hanging down, fwd = from straight out to the side toward the front; bend_ = elbow. Returns the middle of the hand in left-hand values"""
    flip=s=="R"; trunk(q,flip); T,_=frame_(); S=b.head("upperarm01.L"); L1=np.linalg.norm(b.head("lowerarm01.L")-S); L2=np.linalg.norm(b.head("wrist.L")-b.head("lowerarm01.L"))+float(np.linalg.norm(HFIT[0][0][:3,3])); r=math.sqrt(L1*L1+L2*L2+2*L1*L2*math.cos(rad(bend_)))
    v=np.array([math.sin(rad(up))*math.cos(rad(fwd)),math.sin(rad(up))*math.sin(rad(fwd)),-math.cos(rad(up))]); return (S+r*(T@v)).tolist()
if __name__=="__main__":   # the kit against pk.pose: a standing body with hanging hands
    q={"root":[0,0,.955,8,0,0],"bone:clavicle.L":[0,0,4],"bone:clavicle.R":[0,0,4],"foot.L":[.12,0,.074,0,0,8,0],"foot.R":[-.12,0,.074,0,0,-8,0],"knee.L":[.1,-1,0],"knee.R":[-.1,-1,0],"hand.L":[.30,-.1,.75,0,-1,0,.4,-.8,0],"hand.R":[.30,-.1,.75,0,-1,0,.4,-.8,0]}
    P,I=state(q); b.reset(); H=rootX(q["root"][:3],q["root"][3:]); trunk(q); hip=b.head("upperleg01.L"); q0=dict(loc=q["root"][:3],rot=q["root"][3:],bones={"clavicle.L":[0,0,4]},foot=q["foot.L"][:3],frot=q["foot.L"][3:6],knee=(hip+[.1,-1,0]).tolist(),bar=[0,-.1,.75],gx=.30,pole=[.4,-.8,0],axis_w=[0,-1,0],step=.6)
    P0,_=pk.pose(q0); print("biggest difference to pk.pose (mm)",round(float(np.linalg.norm(P-P0,axis=1)[isb].max())*1000,3),"mirror (mm)",round(float(abs(I["L"]["hand"]*[-1,1,1]-I["R"]["hand"]).max())*1000,3),{k:round(v,1) for k,v in I["L"].items() if not isinstance(v,np.ndarray)})
