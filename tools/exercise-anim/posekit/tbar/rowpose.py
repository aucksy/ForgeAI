"""The recipe's pose in plain numbers, the same steps as forgeanim/animate.py (left side solved, right side mirrored)."""
import json,math,os,numpy as np
from body import Body,euler,axang,swing
HERE=os.path.dirname(os.path.abspath(__file__)); HF=json.load(open(HERE+"/handfit.json"))
b=Body(); BV=np.unique(b.F); W0=b.W; nm=np.array(b.names)[W0.argmax(1)]
un=lambda v:v/np.linalg.norm(v)
def bend(A,B,L1,L2,pole):
    d=B-A; D=np.linalg.norm(d); u=d/D; r=min(D,(L1+L2)*.9995); a=(L1*L1+r*r-L2*L2)/(2*r); h=math.sqrt(max(0,L1*L1-a*a)); p=pole-u*(pole@u)
    return A+u*a+un(p)*h, A+u*r
def frame(x,yh): y=un(yh-x*(yh@x)); return np.stack([x,y,np.cross(x,y)],1)
def grasp():
    """fist centre and frame in the wrist bone's space (G) and the straight-wrist angle, as rig.measure_grip"""
    b.reset(); Wr=b.M[b.i["wrist.L"]].copy(); c=(Wr@np.r_[HF["c"],1])[:3]; a=un(Wr[:3,:3]@np.array(HF["axis"]))
    G=np.eye(4); G[:3,:3]=frame(a,Wr[:3,3]-c); G[:3,3]=c; G=np.linalg.inv(Wr)@G
    d=np.linalg.inv((Wr@G)[:3,:3])@(b.head("lowerarm01.L")-Wr[:3,3]); return G,math.atan2(d[2],d[1])
G,PHI=grasp()
def torso():
    s=b.head("upperarm01.L"); o=s*[0,1,1]; x=np.array([1.,0,0]); up=b.head("neck01")-b.head("spine05"); z=un(up-x*(up@x)); return np.stack([x,np.cross(x,z),z],1),o
class Lever:
    def __init__(s,p): s.p=p
    def mat(s,deg):
        a=math.radians(deg);c,q=math.cos(a),math.sin(a); M=np.eye(4); M[:3,:3]=[[-1,0,0],[0,-c,q],[0,q,c]]; M[:3,3]=s.p["pivot"]; return M
    def grip(s,deg): return (s.mat(deg)@np.r_[-s.p["grip_x"],s.p["grip"],1])[:3]
def pose(spec,q,tilt=0.):
    """q: dict(deg, pole, clav (3), neck (x), head (x), tilt)"""
    b.reset(); r=spec["root"]; k=b.i["root"]; R0=b.R[k][:3,3]; X=np.eye(4); X[:3,:3]=euler(r["rot"]); X[:3,3]=np.array(r["loc"])-X[:3,:3]@R0; b.xf("root",X)
    for n,e in(("neck01",(q.get("neck",0),0,0)),("head",(q.get("head",0),0,0)),("clavicle.L",q.get("clav",(0,0,0)))): b.eul(n,e)
    for f,v in HF["angles"].items():
        for j,e in enumerate(v,1): b.eul(f"finger{f}-{j}.L",e if isinstance(e,list) else (e,0,0))
    # leg
    A=np.array(spec["foot"]["at"]); H=b.head("upperleg01.L"); L1=np.linalg.norm(b.head("lowerleg01.L")-H); L2=np.linalg.norm(b.head("foot.L")-b.head("lowerleg01.L"))
    K,An=bend(H,A,L1,L2,np.array(spec["knee"])-H); F0=b.R[b.i["foot.L"]][:3,:3]
    b.turn("upperleg01.L",swing(b.head("lowerleg01.L")-H,K-H)); b.turn("lowerleg01.L",swing(b.head("foot.L")-K,An-K))
    Rf=euler(spec["foot"]["rot"])@F0; b.turn("foot.L",Rf@b.M[b.i["foot.L"]][:3,:3].T)
    # arm
    T,_=torso(); S=b.head("upperarm01.L"); L1=np.linalg.norm(b.head("lowerarm01.L")-S); L2=np.linalg.norm(b.head("wrist.L")-b.head("lowerarm01.L"))
    g=Lever(spec["lever"]).grip(q["deg"]); pv=T@np.array(q["pole"]); off=un(S-g)*np.linalg.norm(G[:3,3]); M0=b.M.copy()
    tl=math.radians(q.get("tilt",0)); Rz=np.array([[math.cos(tl),-math.sin(tl),0],[math.sin(tl),math.cos(tl),0],[0,0,1]]); ph=-PHI; Rx=np.array([[1,0,0],[0,math.cos(ph),-math.sin(ph)],[0,math.sin(ph),math.cos(ph)]])
    for it in range(25):
        b.M=M0.copy(); E,Wr=bend(S,g+off,L1,L2,pv)
        b.turn("upperarm01.L",swing(b.head("lowerarm01.L")-S,E-S)); u=un(E-S); f=b.head("wrist.L")-E; f=un(f-u*(f@u)); fo=Wr-E; fo=un(fo-u*(fo@u))
        b.turn("upperarm01.L",axang(u,math.atan2(np.cross(f,fo)@u,f@fo))); b.turn("lowerarm01.L",swing(b.head("wrist.L")-E,Wr-E))
        w=b.head("wrist.L"); Gw=np.eye(4); Gw[:3,:3]=frame(un(T@np.array(spec["axis"],float)),b.head("lowerarm01.L")-w)@Rz@Rx; Wm=Gw[:3,:3]@np.linalg.inv(G[:3,:3])
        rel=b.M[b.i["lowerarm02.L"]][:3,:3].T@Wm; rest=b.R[b.i["lowerarm02.L"]][:3,:3].T@b.R[b.i["wrist.L"]][:3,:3]; q_=rest.T@rel
        tw=2*math.atan2(q_[0,2]-q_[2,0],1+np.trace(q_)); ax=un(b.tail("lowerarm02.L")-b.head("lowerarm02.L")); b.turn("lowerarm02.L",axang(ax,.85*tw)); b.turn("wrist.L",Wm@b.M[b.i["wrist.L"]][:3,:3].T,b.head("wrist.L"))
        real=(b.M[b.i["wrist.L"]]@G)[:3,3]; err=g-real
        if np.linalg.norm(err)<2e-4: break
        off=off+err
    d=b.M[b.i["wrist.L"]][:3,:3].T@b.M[b.i["lowerarm02.L"]][:3,1]; d0=b.R[b.i["wrist.L"]][:3,:3].T@b.R[b.i["lowerarm02.L"]][:3,1]
    U=un(E-S); el=math.degrees(math.acos(np.clip(U@un(w-E),-1,1)))
    info=dict(err=round(float(np.linalg.norm(err)),4),elbow=round(el,1),wrist=round(math.degrees(math.acos(np.clip(d@d0,-1,1))),1),flare=round(math.degrees(math.atan2(U[0],math.hypot(U@T[:,1],U@T[:,2]))),1),knee=round(math.degrees(math.acos(np.clip(un(K-H)@un(An-K),-1,1))),1),reach=round(float(np.linalg.norm(A-H)),3),S=S.round(3).tolist(),E=E.round(3).tolist(),grip=g.round(3).tolist(),handT=((g-S)@T).round(3).tolist(),ankle=An.round(3).tolist(),twist=round(math.degrees(tw)))
    P=b.skin(); return P,info
MIR=None
def full(P):
    """body skin with the left half mirrored to the right: quads (n,4,3) and which faces they are"""
    f=b.F; left=(b.P[f][:,:,0].mean(1)>=-1e-6); q=P[f[left]].copy(); q[np.abs(b.P[f[left]][:,:,0])<1e-4,0]=0; m=q*[-1,1,1]; return np.concatenate([q,m[:,::-1]]),np.concatenate([f[left],f[left][:,::-1]])
