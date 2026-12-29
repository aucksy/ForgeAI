"""Pose kit: the recipe's pose in plain numbers for a BAR that leads and hands that follow it (same steps as animate.py).
Uses the T-bar project's body.py (athlete) and handfit.json (approved closed hand on a 16 mm radius bar)."""
import sys,math,json,numpy as np
TB="D:/Brain/Projects/mettleup-exercise-clips/tbar-chest-supported/tools"; sys.path.insert(0,TB)
import rowpose as RP, sketch as K
from rowpose import b,BV,nm,bend,frame,torso,full,un,HF,G,PHI
from body import euler,axang,swing
R=HF["r"]; R0=b.R[b.i["root"]][:3,3].copy(); FR0=b.R[b.i["foot.L"]][:3,:3].copy()
def rootX(loc,rot): X=np.eye(4); X[:3,:3]=euler(rot); X[:3,3]=np.array(loc,float)-X[:3,:3]@R0; return X
LR=[(b.i[n],b.i[n[:-2]+".R"]) for n in b.names if n.endswith(".L")]; FX=np.diag([-1.,1,1,1])
OCB=[None]   # the other collar bone (as a left one) when it does not move like this one: the body frame then tilts, as animate.py torso_frame does it (27 Dec 2026)
def torso():
    if OCB[0] is None: return RP.torso()
    s=b.head("upperarm01.L"); c,a=b.i["clavicle.L"],b.i["upperarm01.L"]; M0=b.M.copy(); d=b.desc(c); b.M[d]=b.M[b.par[c]]@b.Ri[b.par[c]]@b.R[d]; b.eul("clavicle.L",OCB[0]); r=b.head("upperarm01.L")*[-1,1,1]; b.M=M0
    x=un(s-r); up=b.head("neck01")-b.head("spine05"); z=un(up-x*(up@x)); return np.stack([x,np.cross(x,z),z],1),(s+r)/2
def rest_pole(pole):
    """elbow direction of the resting hand (given in the level body frame) in the tilted frame of the cloud; call it right after a pose of the working arm"""
    X=np.diag([-1.,1,1]); return [round(float(v),4) for v in (X@torso()[0]@X).T@RP.torso()[0]@np.array(pole,float)]
def other_side():
    """the right side = the left one in the mirror. Without it the skin on the middle line (crotch, seat) still hung on the right thigh of the rest pose:
    up to 10 mm off the cloud's skin at the seat (25 Dec 2026)"""
    for l,r in LR: b.M[r]=FX@b.M[l]@b.Ri[l]@FX@b.R[r]
def right_leg(q):
    """a split stance: the right leg gets its own pose in place of the mirrored one, the same lines as animate.py. q = arc.back_foot() + "knee": the knee point"""
    d=b.desc(b.i["upperleg01.R"]); p=b.i["pelvis.R"]; b.M[d]=b.M[p]@b.Ri[p]@b.R[d]; H=b.head("upperleg01.R"); L1=np.linalg.norm(b.head("lowerleg01.R")-H); L2=np.linalg.norm(b.head("foot.R")-b.head("lowerleg01.R")); A=np.array(q["at"],float)
    Kn,An=bend(H,A,L1,L2,np.array(q["knee_at"])-H); b.turn("upperleg01.R",swing(b.head("lowerleg01.R")-H,Kn-H)); b.turn("lowerleg01.R",swing(b.head("foot.R")-Kn,An-Kn)); i=b.i["foot.R"]
    b.turn("foot.R",euler(q["rot"])@b.R[i][:3,:3]@b.M[i][:3,:3].T); Z=euler((0,0,q["rot"][2]))@euler((q["rot"][0],0,0)); X=Z@euler((q["toes"],0,0))@Z.T
    for n in range(1,6): b.turn(f"toe{n}-1.R",X)
    return dict(knee_R=round(math.degrees(math.acos(np.clip(un(Kn-H)@un(An-Kn),-1,1))),1),ankle_R_mm=round(float(np.linalg.norm(An-A))*1000,2))
def pose(q):
    """q: loc, rot, bones{name:euler}, foot, frot, knee, bar (world centre), gx, pole (torso), tilt; fit = (G, PHI, HF) of another hand; aim = the hand keeps this direction in the room (then axis is a direction of the room too, push-ups); right_arm = the right arm's own values, as if it were a left arm (one side on a bench)"""
    G,PHI,HF=q["fit"] if "fit" in q else [globals()[k] for k in("G","PHI","HF")]
    b.reset(); b.xf("root",rootX(q["loc"],q["rot"])); bn=q["bones"]; OCB[0]=q.get("oc")
    for n in sorted(bn,key=lambda n:b.i[n]): b.eul(n,bn[n])
    for f,v in HF["angles"].items():
        for j,e in enumerate(v,1): b.eul(f"finger{f}-{j}.L",e if isinstance(e,list) else (e,0,0))
    A=np.array(q["foot"],float); H=b.head("upperleg01.L"); L1=np.linalg.norm(b.head("lowerleg01.L")-H); L2=np.linalg.norm(b.head("foot.L")-b.head("lowerleg01.L"))
    Kn,An=bend(H,A,L1,L2,np.array(q["knee"])-H); b.turn("upperleg01.L",swing(b.head("lowerleg01.L")-H,Kn-H)); b.turn("lowerleg01.L",swing(b.head("foot.L")-Kn,An-Kn))
    b.turn("foot.L",euler(q["frot"])@FR0@b.M[b.i["foot.L"]][:3,:3].T)
    if "toesL" in q:   # a lunge: the left foot steps
        Z=euler((0,0,q["frot"][2]))@euler((q["frot"][0],0,0)); X=Z@euler((q["toesL"],0,0))@Z.T
        for n in range(1,6): b.turn(f"toe{n}-1.L",X)
    T,_=torso(); S=b.head("upperarm01.L"); L1=np.linalg.norm(b.head("lowerarm01.L")-S); L2=np.linalg.norm(b.head("wrist.L")-b.head("lowerarm01.L"))
    g=np.array(q["bar"],float)+[q["gx"],0,0]; pv=T@np.array(q["pole"],float); off=un(S-g)*np.linalg.norm(G[:3,3]); M0=b.M.copy()
    tl=math.radians(q.get("tilt",0)); Rz=euler((0,0,math.degrees(tl))); Rx=euler((math.degrees(-PHI)+q.get("cock",0),0,0))
    for it in range(40):
        b.M=M0.copy(); E,Wr=bend(S,g+off,L1,L2,pv)
        b.turn("upperarm01.L",swing(b.head("lowerarm01.L")-S,E-S)); u=un(E-S); f=b.head("wrist.L")-E; f=un(f-u*(f@u)); fo=Wr-E; fo=un(fo-u*(fo@u))
        b.turn("upperarm01.L",axang(u,math.atan2(np.cross(f,fo)@u,f@fo))); b.turn("lowerarm01.L",swing(b.head("wrist.L")-E,Wr-E))
        w=b.head("wrist.L"); Gw=frame(un(np.array(q["axis_w"],float)) if "axis_w" in q else un(T@np.array(q.get("axis",(-1.,0,0)),float)),b.head("lowerarm01.L")-w)@Rz@Rx if "aim" not in q else frame(un(np.array(q["axis"],float)),np.array(q["aim"],float))@Rz; Wm=Gw@np.linalg.inv(G[:3,:3])
        rel=b.M[b.i["lowerarm02.L"]][:3,:3].T@Wm; rest=b.R[b.i["lowerarm02.L"]][:3,:3].T@b.R[b.i["wrist.L"]][:3,:3]; q_=rest.T@rel
        tw=(2*math.atan2(q_[0,2]-q_[2,0],1+np.trace(q_))+math.pi)%(2*math.pi)-math.pi; ax=un(b.tail("lowerarm02.L")-b.head("lowerarm02.L")); b.turn("lowerarm02.L",axang(ax,.85*tw)); b.turn("wrist.L",Wm@b.M[b.i["wrist.L"]][:3,:3].T,b.head("wrist.L"))
        W4=b.M[b.i["wrist.L"]]@G; err=g-W4[:3,3]
        if np.linalg.norm(err)<2e-4: break
        off=off+err*q.get("step",1.)
    d=b.M[b.i["wrist.L"]][:3,:3].T@b.M[b.i["lowerarm02.L"]][:3,1]; d0=b.R[b.i["wrist.L"]][:3,:3].T@b.R[b.i["lowerarm02.L"]][:3,1]; U=un(E-S); F=un(w-E); dg=lambda x:round(math.degrees(math.acos(np.clip(x,-1,1))),1)
    I=dict(hand_mm=round(float(np.linalg.norm(err))*1000,2),axis_off=dg(abs(W4[0,0])),elbow=dg(U@F),wrist=dg(d@d0),
      from_side=dg(U@-T[:,2]),fore_off_vertical=dg(abs(F[2])),knee=dg(un(Kn-H)@un(An-Kn)),twist=round(math.degrees(tw)),S=S.round(3).tolist(),E=E.round(3).tolist(),hip=H.round(3).tolist(),kneeP=Kn.round(3).tolist(),ankle_mm=round(float(np.linalg.norm(An-A))*1000,1))
    other_side()
    if "right_arm" in q:   # worked out as a left arm on the same body, then turned over
        M0=b.M.copy(); I2=pose({**{k:v for k,v in q.items() if k not in("right","right_arm","M")},**q["right_arm"],**({"oc":bn.get("clavicle.L",(0,0,0))} if "oc" in q else {})})[1]; OCB[0]=q.get("oc"); M2=b.M; b.M=M0; d=set(b.desc(b.i["clavicle.L"]))
        for l,r in LR:
            if l in d: b.M[r]=FX@M2[l]@b.Ri[l]@FX@b.R[r]
        I.update({k+"_R":I2[k] for k in("hand_mm","elbow","wrist","twist")})
    if "right" in q: I.update(right_leg(q["right"]))
    return b.skin(),I
ARM=np.array([x.startswith(("upperarm","lowerarm","wrist","finger","metacarpal")) for x in nm]); FIN=np.array([x.startswith(("wrist","finger","metacarpal")) for x in nm]); isb=np.zeros(len(nm),bool); isb[BV]=True
HEAD=np.array([x.startswith(("head","neck","jaw","eye","tongue","oris","risorius","levator","orbic","tempor","special")) for x in nm]); LEG=np.array([x.startswith(("upperleg","lowerleg","foot","toe")) for x in nm]); FOOT=np.array([x.startswith(("foot","toe")) for x in nm])
TR=isb&~ARM&~HEAD&~LEG
def bargap(P,bar,mask,x=1.1):
    """distance of the skin to the bar's surface (+ = free), smallest, and where"""
    Q=P[mask]; Q=Q[np.abs(Q[:,0])<x]; d=np.hypot(Q[:,1]-bar[1],Q[:,2]-bar[2])-R; i=d.argmin(); return round(float(d[i])*1000,1),Q[i].round(3).tolist()
def boxgap(P,mask,size,at,rot=(0,0,0)):
    Q=np.abs((P[mask]-np.array(at))@euler(rot))-np.array(size)/2; d=np.linalg.norm(np.maximum(Q,0),axis=1)+np.minimum(Q.max(1),0); return round(float(d.min())*1000,1)
def cylgap(P,mask,c,r,x0,x1):
    Q=P[mask]; a=np.maximum(x0-np.abs(Q[:,0]),np.abs(Q[:,0])-x1); d=np.hypot(Q[:,1]-c[1],Q[:,2]-c[2])-r; return round(float(np.where((a>0)&(d>0),np.hypot(a,d),np.maximum(a,d)).min())*1000,1)
COL=dict(frame=(205,210,216),pad=(70,75,84),chrome=(180,186,194),iron=(80,86,95),rubber=(50,54,60),water=(217,237,248),waterline=(90,174,216))
def M4(rot,p): M=np.eye(4); M[:3,:3]=euler(rot); M[:3,3]=p; return M
def barbell(c,r=.225,shaft=1.31):
    c=np.array(c); X=np.array([1.,0,0]); o=[(K.cyl(c-X*shaft/2,c+X*shaft/2,R,16),COL["chrome"])]
    for s in(1,-1):
        o+=[(K.cyl(c+X*s*(shaft/2+.0),c+X*s*(shaft/2+.03),.04,16),COL["chrome"]),(K.cyl(c+X*s*(shaft/2+.035),c+X*s*(shaft/2+.08),r,36),COL["iron"]),(K.cyl(c+X*s*(shaft/2+.03),c+X*s*(shaft/2+.45),.025,12),COL["chrome"])]
    return o
def draw_parts(parts):
    o=[]
    for p in parts:
        for s in((1,-1) if p.get("mirror") else (1,)):
            if "a" in p: o.append((K.cyl(np.array(p["a"])*[s,1,1],np.array(p["b"])*[s,1,1],p["size"][0],16),COL[p["mat"]])); continue
            if p["shape"]=="strap":   # one smooth belt: size = thickness, rows, points; frame = origin, end of y, end of z (29 Dec 2026)
                o_,y_,z_=(np.array(v,float) for v in p["frame"]); y_,z_=y_-o_,z_-o_; x_=np.cross(y_,z_); x_/=np.linalg.norm(x_); n_=int(p["size"][1]); q_=np.array(p["size"][2:],float).reshape(-1,3); q_=(o_+q_[:,:1]*x_+q_[:,1:2]*y_+q_[:,2:]*z_).reshape(n_,-1,3); c_=q_.shape[1]
                o.append((np.array([[q_[i,j],q_[i,j+1],q_[i+1,j+1],q_[i+1,j]] for i in range(n_-1) for j in range(c_-1)]),COL[p["mat"]])); continue
            r=p.get("rot",(0,0,0)); M=M4((r[0],s*r[1],s*r[2]),np.array(p["at"],float)*[s,1,1])
            if p["shape"]=="ball":
                r=p["size"][0]; g=lambda i,k:M[:3,3]+r*np.array([math.sin(math.pi*k/12)*math.cos(math.pi*i/12),math.sin(math.pi*k/12)*math.sin(math.pi*i/12),math.cos(math.pi*k/12)]); o.append((np.array([[g(i,k),g(i,k+1),g(i+1,k+1),g(i+1,k)] for i in range(24) for k in range(12)]),COL[p["mat"]])); continue
            if p["shape"]=="water":   # the pool behind a swimmer: size = thickness, depth, y0, z0, y1, z1, .. (29 Dec 2026)
                z=p["size"]; low=z[1]; T_=[(z[i],z[i+1]) for i in range(2,len(z),2)]; B_=[(y,h-low) if low>0 else (y,-low) for y,h in T_]; o.append((np.array([[M[:3,3]+[0,*T_[i]],M[:3,3]+[0,*T_[i+1]],M[:3,3]+[0,*B_[i+1]],M[:3,3]+[0,*B_[i]]] for i in range(len(T_)-1)]),COL[p["mat"]])); continue
            if p["shape"]=="box" and len(p["size"])==5:   # a pad with a cut-out for the chest
                import bar_gaps as BG_
                for c_,s_ in BG_.notched(p["size"]): m_=M.copy(); m_[:3,3]=M[:3,:3]@np.array(c_)+M[:3,3]; o.append((K.box(s_,m_),COL[p["mat"]]))
                continue
            if p["shape"]=="box": o.append((K.box(p["size"],M),COL[p["mat"]]))
            else: y=M[:3,1]*p["size"][1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,p["size"][0],20),COL[p["mat"]]))
    return o
BODY=(232,230,228); PAINT=None
def athlete(P):
    q,fc=full(P)
    if PAINT is not None: return PAINT(P)
    d=np.isin(nm[fc[:,0]],[n for n in b.names if n.startswith(("root","pelvis"))]) ; col=np.where(d[:,None],np.array([95.,100,108]),np.array(BODY,float)); return q,col
def sheet(out,rows,center,span,px=460): K.cv2.imwrite(out,np.vstack([np.hstack([K.draw(it,y,p,np.array(center,float),span,px) for it in its]) for (y,p),its in rows]))
