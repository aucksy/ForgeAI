"""legs.py <key> [check[=step]] [sketch] [yaws=a,b,..] [dry]: leg machines. The FEET (press) or the SHINS (extension) lead, the machine follows them. Writes specs/<key>.json (not with
"dry"), measures the clip with the cloud's own lines (bar_gaps.py legs_frame + legs_checks), draws legs/<key>.png. Drawing parts come from hinge.py and curls.py.
A RELATIVE = CH[key] = dict(base=..., only what differs). lean = trunk leans back (deg, minus), root = height of the hips' root, hand = (out, forward, up) of the hand from the hips' root in the trunk's frame,
 slant = handle's thumb end forward off upright (None = the one that keeps the wrist straightest), pole = where the elbow points (out, FORWARD, up; trunk's frame), neck = (neck, head) flexed forward.
 kind "press": way = degrees of the plate's line, knee = (start, end) bend, shin = degrees the shin is off square to the sole at the bottom (this sets how high the feet stand), feet = ankle from the middle; toes and knees follow from these.
 kind "extension": knee = (start, end) bend, thigh = degrees the thigh rises to the knee, pad = (roller's radius, half length, middle over the ankle joint), flex = toes pulled up (deg)."""
import sys,os,json,copy,time,re,math
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
CH={
 "leg_press":dict(name="Leg Press",kind="press",primary=["quads"],secondary=["glutes","adductors"],yaw=126,pitch=22,hipsin=.0025,root=.42,lean=-63,way=45,knee=(14,91),plateup=-.04,plateh=.56,shin=27,feet=.205,neck=(8,6),hand=(.30,.07,-.06),slant=None,pole=(.5,-.8,-.2),seat=50,unpainted=["glutes"],
   keys=[[0,"start"],[1.6,"end","smoother"],[1.8,"end"],[3.0,"start","smoother"]]),
 "leg_extension":dict(name="Leg Extension",kind="extension",primary=["quads"],secondary=[],yaw=50,pitch=20,root=.62,lean=-12,knee=(91,7.5),thigh=6,seat=5,pad=(.05,.21,.09),flex=8,neck=(6,6),hand=(.29,.09,-.07),slant=None,pole=(.45,-.85,-.2),
   keys=[[0,"start"],[1.0,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]),
}
def merged(k):
    c=CH[k]
    if "base" not in c: return copy.deepcopy(c)
    o=merged(c["base"])
    for a,v in c.items(): o[a]={**o[a],**v} if isinstance(v,dict) and isinstance(o.get(a),dict) else v
    return o
C=merged(KEY); [C.update({k:({**C[k],**v} if isinstance(v,dict) and isinstance(C.get(k),dict) else v) for k,v in json.loads(x[4:]).items()}) for x in sys.argv if x.startswith("try=")]; PRESS=C["kind"]=="press"
tb=json.load(open(WT+"specs/barbell_row.json")); env={**tb["env"],"FA_MIN_STROKE":"9","FA_LEG":"1","FA_HEM":"0.15",**C.get("env",{})}
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import inspect,pk,arc,bar_gaps as BG,muscle_map as MM; from pk import *
src=inspect.getsource(pk.pose); assert "range(40)" in src and "return b.skin(),I" in src; ns=dict(pk.__dict__); exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
n0=dict(pk.__dict__); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]   # solving needs no skin
FULL=False; ONE=False; j=lambda n:b.R[b.i[n]][:3,3]; HW=b.W[:,b.i["head"]].copy(); HZ=j("upperleg01.L")[2]-float(env["FA_HEM"])
def take(f,*names):
    t=open(HERE+"tools/"+f,encoding="utf8").read()
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",t,re.M|re.S)[0],globals())
take("curls.py","bighead","uptwist","depth"); take("hinge.py","painted")
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); r1=lambda v,n=4:[round(float(x),n) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]
HO=j("upperleg01.L")-R0; L1,L2=[np.linalg.norm(j(q)-j(p)) for p,q in(("upperleg01.L","lowerleg01.L"),("lowerleg01.L","foot.L"))]
eul=lambda Q:r1([math.degrees(v) for v in(math.atan2(Q[2,1],Q[2,2]),-math.asin(Q[2,0]),math.atan2(Q[1,0],Q[0,0]))],3)
ROT=[C["lean"],0,0]; RT=euler(ROT); ROOT=[0,0,C["root"]]; H=np.array(ROOT)+RT@HO; SOLE=.074; cs=lambda d:(math.cos(math.radians(d)),math.sin(math.radians(d)))
if PRESS:   # everything in the plane of hip, knee and foot; the toes point along that plane, so the knees stay over them
    c_,s_=cs(C["way"]); TV=np.array([0,-c_,s_]); UP=np.array([0,s_,c_]); a,f=math.radians(C["knee"][1]-C["shin"]),math.radians(C["shin"]); d=L1*math.sin(a)-L2*math.sin(f); dx=C["feet"]-H[0]; TOE=math.degrees(math.asin(dx/d)); du=math.sqrt(d*d-dx*dx)
    Dend=L1*math.cos(a)+L2*math.cos(f); k=math.radians(C["knee"][0]); Dst=math.sqrt(L1*L1+L2*L2+2*L1*L2*math.cos(k)-d*d); base=H+UP*du+[dx,0,0]; PR=euler((C["way"]-180,0,0)); Q=PR@euler((0,0,TOE)); FEET={n:{"at":r1(base+TV*D),"rot":eul(Q)} for n,D in(("start",Dst),("end",Dend))}
    KNEE=r1(H+Q@np.array([0,-2.,0])); print(f"toes {TOE:.1f} out, feet {d:.3f} above the hips' line, way {Dst-Dend:.3f}")
else:
    c_,s_=cs(C["thigh"]); KN=H+L1*np.array([0,-c_,s_]); el=[C["thigh"]-k for k in C["knee"]]; FEET={n:{"at":r1(KN+L2*np.array([0,-cs(e)[0],cs(e)[1]])),"rot":r1([-(e+90)-C["flex"],0,0],3),"pivot":r1(KN)} for n,e in zip(("start","end"),el)}; KNEE=r1(KN+[0,-.3,.8])
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":tb["grip_fit"],"props":{"bar":{"type":"side_grips","lead":True,"grip_x":C["hand"][0],"slant":0,"up":.062,"low":.084,"stem":C.get("stem",[0,0,-.1]),"r":R}},
 "camera":dict(tb["camera"],yaw=C["yaw"],pitch=C["pitch"]),"timing":{"fps":30,"keys":C["keys"]},"effort":{"start":0.0,"end":1.0},"check":{"move":C.get("move",KEY)},"leg_solver":"direct",**({"unpainted":C["unpainted"]} if "unpainted" in C else {}),
 "defaults":{"root":{"loc":r1(ROOT),"rot":ROT},"bones":{"clavicle.L":[0,0,0],"neck01":[C["neck"][0],0,0],"head":[C["neck"][1],0,0]},"knees":{"L":KNEE},"lever":{"at":[0,0,0],"pole":list(C["pole"])},"hands":{"L":{"lever":True,"axis":[0,0,1]}}},"poses":{n:{"feet":{"L":v}} for n,v in FEET.items()},"machine":{"parts":[]},"env":env}
BAR=S["props"]["bar"]; DF=S["defaults"]; K_=S["timing"]["keys"]; hw=np.array(ROOT)+RT@np.array([0,-C["hand"][1],C["hand"][2]]); DF["lever"]["at"]=r1([0,hw[1],hw[2]])
def foot_at(w):
    a,z=S["poses"]["start"]["feet"]["L"],S["poses"]["end"]["feet"]["L"]; rot=mix(a["rot"],z["rot"],w)
    if "pivot" not in a: return mix(a["at"],z["at"],w),rot
    p=np.array(a["pivot"]); u,v=(np.array(x["at"])-p for x in(a,z)); m,n=np.linalg.norm(u),np.linalg.norm(v); g=math.acos(u@v/m/n); o=(math.sin((1-w)*g)*u/m+math.sin(w*g)*v/n)/math.sin(g); return (p+o*(m+(n-m)*w)).tolist(),rot
def q_at(w): f,rot=foot_at(w); return dict(loc=DF["root"]["loc"],rot=DF["root"]["rot"],bones=DF["bones"],foot=f,frot=rot,knee=DF["knees"]["L"],bar=DF["lever"]["at"],gx=BAR["grip_x"],pole=DF["lever"]["pole"],axis=DF["hands"]["L"]["axis"])
pose(q_at(0)); T=torso()[0]
def slanted(a): BAR["slant"]=a; DF["hands"]["L"]["axis"]=r1(T.T@np.array(arc.grip_line(BAR)),5)
if C["slant"] is None:
    best=(99,0)
    for a in range(0,100,4): slanted(a); I=bones_only(q_at(0))[1]; best=min(best,(I["wrist"]+(50 if I["hand_mm"]>1 else 0),a))
    slanted(best[1])
else: slanted(C["slant"])
I=bones_only(q_at(0))[1]; print("arm: slant",BAR["slant"],{k:I[k] for k in("elbow","wrist","twist","hand_mm","axis_off","S","E")},"uptwist",round(uptwist()),"hand",DF["lever"]["at"])
part={}; side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]; SETS=BG.arm_sets(REST,b.F,np.where(isb,nm,"")); FOLD=BG.folds(REST,b.F,np.where(isb,nm,""))
# ---- the machine, built round the still body: each pad lies on the skin, IN = pressed in 3 mm
IN=.003; mean_=lambda v:np.array(v,float)
def tangent(A,B,lo,hi,nrm):   # the slope at which one flat pad touches both groups of skin points
    g=lambda a:float((A@nrm(a)).min()-(B@nrm(a)).min()); s0=g(lo)>0
    for _ in range(40): m=(lo+hi)/2; lo,hi=(m,hi) if (g(m)>0)==s0 else (lo,m)
    return (lo+hi)/2
def machine():
    PS=[bighead(pose(q_at(w))[0]) for w in(0,.5,1)]; P=PS[0]; J0=b.head; lowp,neck=J0("spine05"),J0("neck01"); d_=un(neck-lowp); al=(P-lowp)@d_/np.linalg.norm(neck-lowp); seated=part["trunk"]|part["leg"]; UL=part["leg"]&np.array([x.startswith("upperleg") for x in nm])
    # back: normal toward the body for a pad whose length runs a degrees back from upright
    nb=lambda a:np.array([0,-math.cos(math.radians(a)),math.sin(math.radians(a))]); near=np.abs(P[:,0])<.17
    n_in=-nb(-C["lean"])*C.get("hipsin",0)   # the hips go this much deeper into the pad than the upper back
    a=tangent(P[seated&near&(al<.25)&(al>-.3)],P[part["trunk"]&near&(al>.5)]+n_in,-C["lean"]-25,-C["lean"]+25,nb); n=nb(a); L_=np.array([0,math.sin(math.radians(a)),math.cos(math.radians(a))]); off=float((P[part["trunk"]&near&(al>.5)]@n).min())+IN   # face of the back pad: p@n = off
    ns=lambda e:np.array([0,math.sin(math.radians(e)),math.cos(math.radians(e))]); th=.07
    if "seat" in C: e=C["seat"]
    else: e=tangent(P[seated&near&(P[:,1]>H[1]-.12)],P[UL&(P[:,1]<KN[1]+.20)&(P[:,1]>KN[1]+.09)],-25,25,ns)
    m=ns(e); W_=np.array([0,-math.cos(math.radians(e)),math.sin(math.radians(e))]); os_=min(float((q[seated&((q-H)@W_<.30 if PRESS else (part["trunk"]|UL)&(q[:,1]>KN[1]+C.get("seatend",.099)))]@m).min()) for q in PS)+IN
    C0=np.array([0,*np.linalg.solve(np.array([n[1:],m[1:]]),[off,os_])])   # where both faces meet
    ls=C.get("seatlong",.26) if PRESS else float((KN+[0,C.get("seatend",.099),0]-C0)@W_)
    hd=part["head"]; na=nb(a-sum(C["neck"])*.9); oh=float((P[hd]@na).min())-.007; Lh=np.array([0,na[2],-na[1]]); ih=np.argmin(np.where(hd,P@na,9)); hc=np.array([0,*P[ih,1:]])
    lb=float((hc-C0)@L_)-.115
    box=lambda nme,s,at,mat="frame",**k:dict(name=nme,shape="box",size=[round(float(x),4) for x in s],at=r1(at) if not isinstance(at,dict) else at,mat=mat,**k); rod=lambda nme,r,A,B,mat="frame",**k:dict(name=nme,shape="rod",size=[r],a=A if isinstance(A,dict) else r1(A),b=B if isinstance(B,dict) else r1(B),mat=mat,check=False,**k)
    # a pad's box: its Z looks to the body, its Y runs along the pad
    rz=lambda v:[round(math.degrees(math.atan2(-v[1],v[2])),3),0,0]; ti=.03
    P_=[box("back pad",[.34,lb,th],C0+L_*lb/2-n*(th/2),"pad",rot=rz(n),role="back"),box("seat",[.36,ls,th],C0+W_*ls/2-m*(th/2),"pad",rot=rz(m),role="seat"),
        rod("head pad holder",.016,hc-na*(float(hc@na)-oh)-na*.055,hc-na*(float(hc@na)-oh)-na*.055-n*float((hc-na*(float(hc@na)-oh)-na*.055-(C0-n*(th+.03)))@n)),
        box("head pad",[.22,.19,.06],hc-na*(float(hc@na)-oh)-na*.03+Lh*.0,"pad",rot=rz(na),role="head")]
    bl=lb+.14; P_+=[box("back beam",[.07,bl,.05],C0+L_*(bl/2+.02)-n*(th+.026),rot=rz(n)),box("seat plate",[.24,ls-.05,.02],C0+W_*(ls/2)-m*(th+.011),rot=rz(m))]
    print(f"back pad {a:.1f} off upright, seat slope {e:.1f}, corner {r1(C0)}, seat long {ls:.3f}, back long {lb:.3f}"); fl=.03; bb=lambda t:C0+L_*t-n*(th+.05)
    st=np.array(arc.side_grips(BAR)[1][1])+DF["lever"]["at"]   # the lower end of the left handle's stem
    if PRESS:
        rx=C.get("rail",.345); ru=C.get("railup",-.24); A0=np.array(S["poses"]["start"]["feet"]["L"]["at"]); A1=np.array(S["poses"]["end"]["feet"]["L"]["at"]); sl=lambda s,u,x=0.:np.array([x,H[1],H[2]])+TV*s+UP*u; sA=float((A0-H)@TV); uA=float((A0-H)@UP)
        s0=(fl+.02-(H[2]+UP[2]*ru))/TV[2]; s1=sA+C.get("railend",.29); foot=lambda x,s,u:{"bone":"foot.L","off":r1(sl(s+sA,u,x)-A0)}   # s from the ankle along the way, u from the hips' line
        rp=[round(C["way"]-180,3),0,0]; uc=uA+C.get("plateup",.085); uD=uA+C.get("disc",-.13); f0,f1=sl(s0,ru),sl(s1,ru); yb=float(bb(lb)[1])-.02
        P_+=[box("foot plate",[.74,C.get("plateh",.42),.03],foot(0,SOLE+.015,uc),"iron",rot=rp,role="foot"),box("sled frame",[.05,uc+.12-ru,.045],foot(.22,SOLE+.055,(uc+.12+ru)/2),rot=rp,role="slide",mirror=True),box("sled cross piece",[.62,.06,.045],foot(0,SOLE+.055,ru+.075),rot=rp,role="slide"),
             box("slider",[.07,.06,.15],foot(rx,SOLE+.055,ru),"iron",rot=rp,role="slide",mirror=True),box("slider arm",[rx-.19,.05,.045],foot((rx+.22)/2,SOLE+.055,ru+.0),rot=rp,role="slide",mirror=True),
             rod("plate pin",.022,foot(.20,SOLE+.12,uD),foot(.52,SOLE+.12,uD),"chrome",role="load",mirror=True),box("pin holder",[.05,.10,.10],foot(.22,SOLE+.115,uD),rot=rp,role="slide",mirror=True)]
        P_+=[dict(name=f"weight plate {i+1}",shape="cyl",size=[r_,.04],at=foot(x_,SOLE+.12,uD),mat="iron",rot=[0,0,90],role="load",mirror=True) for i,(r_,x_) in enumerate(((.17,.41),(.17,.454)))]
        P_+=[rod("rail",.02,sl(s0,ru,rx),sl(s1,ru,rx),"chrome",role="rail",mirror=True),box("rail post",[.05,.06,f1[2]-.0],[rx,f1[1],f1[2]/2],mirror=True),box("top cross piece",[2*rx+.05,.05,.05],[0,f1[1],f1[2]+.0]),box("side floor beam",[.06,yb-f1[1]+.06,.05],[rx,(yb+f1[1])/2,fl-.003],mirror=True),box("front floor bar",[2*rx,.06,.05],[0,f1[1],fl-.003]),box("rear floor bar",[2*rx+.06,.07,.05],[0,yb,fl-.003]),
             box("back post",[.07,.07,bb(lb-.02)[2]],[0,yb,bb(lb-.02)[2]/2]),box("seat post",[.07,.07,float((C0-m*(th+.02)+W_*.05)[2])],[0,float((C0+W_*.05-m*(th+.02))[1]),float((C0-m*(th+.02)+W_*.05)[2])/2]),box("seat floor bar",[2*rx,.07,.05],[0,float((C0+W_*.05-m*(th+.02))[1]),fl-.003])]
        P_+=[rod("handle post",.014,st,[st[0],st[1],.05],mirror=True) if C.get("handlepost","floor")=="floor" else None,box("handle foot",[rx-st[0]+.06,.06,.05],[(rx+st[0])/2,st[1],fl-.003],mirror=True)]
    else:
        pr,ph,po=C["pad"]; t=1-po/L2; Pz=PS[0]; A=np.array(S["poses"]["start"]["feet"]["L"]["at"]); dn=un(A-KN); fr=np.array([0,dn[2],-dn[1]]); fr=fr if fr[1]<0 else -fr   # front of the shins
        c0=KN+dn*(L2-po); q=Pz[part["leg"]]; lo,hi=0,.25
        for _ in range(30): mid=(lo+hi)/2; g=(np.hypot(*((q-(c0+fr*mid))[:,1:]).T)-pr).min(); lo,hi=(lo,mid) if g>-IN else (mid,hi)
        sg=-1 if np.cross([1,0,0],dn)@fr<0 else 1; al_=lambda x,t_,d,:{"along":["lowerleg01.L","foot.L"],"t":round(t_,4),"hinge":[1,0,0],"d":round(sg*d,4),"off":[round(x-KN[0],4),0,0]}; X=C.get("arm",.285); hub=np.array([-X,KN[1],KN[2]]); yf=KN[1]+.17; zs=float((C0+W_*(ls-.12)-m*(th+.02))[2])-.03; yb=float(bb(.45)[1])
        P_+=[rod("round pad",pr,al_(-ph,t,hi),al_(ph,t,hi),"pad",role="shin"),rod("pad axle",.012,al_(-X,t,hi),al_(-ph,t,hi),"chrome",role="load"),rod("lever arm",.02,r1(hub),al_(-X,t+.02,hi),"frame",role="load"),
             dict(name="turning point",shape="cyl",size=[.045,.05],at=r1(hub),mat="iron",rot=[0,0,90],role="pivot"),rod("plate pin",.02,al_(-X,.62,hi*.62/t),al_(-X-.13,.62,hi*.62/t),"chrome",role="load")]
        P_+=[dict(name=f"weight plate {i+1}",shape="cyl",size=[.16,.04],at=al_(-X-.045-i*.044,.62,hi*.62/t),mat="iron",rot=[0,0,90],role="load") for i in range(2)]
        P_+=[box("seat beam",[.08,ls-.02,.05],[0,(C0[1]+C0[1]-ls)/2+.03,zs],rot=[0,0,0]),box("hub arm",[X+.02,.05,.05],[-(X)/2,yf,zs]),rod("hub holder",.02,[-X+.02,yf,zs],[-X+.02,KN[1],KN[2]],role="pivot"),box("front post",[.07,.07,zs],[0,yf,zs/2]),box("rear post",[.07,.07,float(bb(.45)[2])],[0,yb,float(bb(.45)[2])/2]),
             box("floor beam",[.08,yb-yf,.06],[0,(yb+yf)/2,.03]),box("front floor bar",[.62,.07,.05],[0,yf,.027]),box("rear floor bar",[.62,.07,.05],[0,yb,.027]),rod("handle post",.014,st,[st[0],st[1],zs],mirror=True),box("handle bar",[2*st[0]+.03,.04,.04],[0,st[1],zs])]
    return [p for p in P_ if p]
PARTS=S["machine"]["parts"]=machine()
for k,v in C.get("set",{}).items():
    o=S; *p,l=k.split("."); [o:=o[int(x) if x.isdigit() else x] for x in p]; o[l]=v
def pt(v):   # a moving point, as animate.py _Pd, from the pose that was set last
    if isinstance(v,list): return np.array(v,float)
    if "bone" in v: return b.head(v["bone"])+v["off"]
    e=[b.head(n) for n in v["along"]]; d=e[1]-e[0]; return e[0]+d*v["t"]+un(np.cross(v["hinge"],d))*v["d"]+v["off"]
def standing(sides=(1,-1)):   # the whole machine on this frame, as bar_check.py standing(); mirrored parts of the left side first
    o=[]
    for p in PARTS:
        for sx in(sides if p.get("mirror") else(1,)):
            if p["shape"]=="rod":
                a,z=pt(p["a"])*[sx,1,1],pt(p["b"])*[sx,1,1]; y=un(z-a); x=un(np.cross(y,[0,0,1.] if abs(y[2])<.9 else [1.,0,0])); M=np.eye(4); M[:3,:3]=np.stack([x,y,np.cross(x,y)],1); M[:3,3]=(a+z)/2; o.append((p["name"],p.get("role",""),"cyl",M,(p["size"][0],float(np.linalg.norm(z-a))),p["mat"]))
            else: r_=p.get("rot",(0,0,0)); o.append((p["name"],p.get("role",""),p["shape"],M4((r_[0],sx*r_[1],sx*r_[2]),pt(p["at"])*[sx,1,1]),p["size"],p["mat"]))
    return o
FLIP=np.diag([-1.,1,1])
def both(t):   # the kit measures the left half of the body only, so a part that stands on one side counts on the left as well
    o=[x[:5] for x in t]
    for nm_,ro,sh,M,s,_ in t:
        if M[0,3]<-.05: N=M.copy(); N[:3,:3]=FLIP@M[:3,:3]@FLIP; N[0,3]*=-1; o.append((nm_,ro,sh,N,s))
    return o
z0=REST[:,2]; CLOTH=LEG&isb&side|part["trunk"]; CLOTH&=(z0<1.103)&(z0>HZ); COFF=.0065+.016*np.clip((1.008-z0)/.27,0,1)**.8   # the shorts stand off the skin
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e_=int(round([k[0] for k in K_ if k[1]=="end"][0]*30)); fr=sorted({*range(0,n,stp),e_}); seen={}; rows=[]; skin=[]
    for f in fr:
        w=round(depth(f/30),6)
        if w not in seen:
            q=q_at(w); P,I=pose14(q); c=np.array(q["bar"]); h=b.head; J=dict(L=[h(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[c+[BAR["grip_x"],0,0]]); tw=uptwist(); P=bighead(P)
            r=BG.legs_frame(P,b.F,part,fg,FT,h("foot.L"),q["frot"],{"L":SETS},J,BAR,c,both(standing()),(h("spine05"),h("neck01")),(h("upperleg01.L"),h("lowerleg01.L")),FOLD)
            r.update(cloth=float((BG.handle_gap(P,c,BAR)-COFF)[CLOTH].min()),uptwist=tw,**{k:I[k] for k in("hand_mm","wrist","twist","ankle_mm","axis_off")}); G4=b.M[b.i["wrist.L"]]@G; r["axis_off"]=float(np.degrees(np.arccos(min(1,abs(G4[:3,0]@np.array(arc.grip_line(BAR))))))); seen[w]=(r,P[isb])
        rows.append(seen[w][0]); skin.append(seen[w][1])
    mx=lambda k:max(r[k] for r in rows)
    if stp==1: loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))
    else: jump=0.; print("coarse run: the check 'no jump' is not measured")
    T_={}; [T_.__setitem__(p1,round(T_.get(p1,0)+t1-t0,3)) for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]) if p0!=p1]
    ch=BG.legs_checks(rows,0,fr.index(e_),jump,T_["end"],T_["start"],S["check"]["move"])+[("hands on the handle (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off the handle (deg)",mx("axis_off"),mx("axis_off")<3),("fingers off the handle",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the handle",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",mx("wrist"),mx("wrist")<25),
      ("handle to the shorts",min(r["cloth"] for r in rows),min(r["cloth"] for r in rows)>.002),("KIT ONLY upper-arm twist",round(mx("uptwist")),max(abs(r["uptwist"]) for r in rows)<75),("KIT ONLY forearm twist",mx("twist"),max(abs(r["twist"]) for r in rows)<90),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
    for n_,v,ok in ch:
        if not ok or "all" in opt or stp==1: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    print(len(rows),"frames,",len(seen),"different;",sum(not c[2] for c in ch),"of",len(ch),"checks fail; nearest parts",{r["machine_part"] for r in rows},{r["frame_part"] for r in rows})
def scene(body,w):
    q=q_at(w); Q,col=body(bighead(pose(q)[0])); o=[(Q,col),((Q*[-1,1,1])[:,::-1],col)]+[(K.cyl(a,z,r,14),COL["rubber" if g else "chrome"]) for a,z,r,g in BG.handle_parts(q["bar"],BAR)]
    for _,_,sh,M,s,mat in standing():
        if sh=="box": o.append((K.box(s,M),COL[mat]))
        else: y=M[:3,1]*s[1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,s[0],28 if s[0]>.1 else 14),COL[mat]))
    return o
def sketch(out,yaws,px=520):
    S["secondary"]=[m for m in S["secondary"] if m not in C.get("unpainted",[])]; body=painted(2); p=S["camera"]["pitch"]; it=[scene(body,w) for w in((0,1) if yaws else(0,.5,1))]
    def fit(y,p,items):   # the clip's own frame: everything in the picture on every frame
        c,r,u=K.cam(y,p); V=np.concatenate([q.reshape(-1,3) for i in items for q,_ in i]); a,z=V@r,V@u; return r*(a.min()+a.max())/2+u*(z.min()+z.max())/2,max(np.ptp(a),np.ptp(z))/.9
    if yaws: rows=[np.hstack([K.draw(i,y,p,*fit(y,p,it),400) for y in yaws]) for i in it]
    else:
        y=S["camera"]["yaw"]; m,sp=fit(y,p,it); kn=np.array([0,H[1]-.05,H[2]+.25]) if PRESS else np.array([0,KN[1]+.05,KN[2]]); rows=[np.hstack([K.draw(i,y,p,m,sp,px) for i in it]),np.hstack([K.draw(i,90,4,*fit(90,4,it),px) for i in it]),np.hstack([K.draw(it[2],a,z,kn,1.25,px) for a,z in((y,p+10),(15,25),(90,60))])]; print("picture span",round(sp,2))
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"legs",exist_ok=True)
    if "dry" not in opt: open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"legs/{KEY}-yaws.png",[int(x) for x in opt["yaws"].split(",")])
    if "sketch" in opt: sketch(HERE+f"legs/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
