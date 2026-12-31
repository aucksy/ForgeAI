"""hipthrust.py <key> [check[=step]] [sketch] [yaws=yaw:pitch,..] [dry] [try={"gx":..}]: hip lifts, face up: the feet stand still, the trunk turns about the shoulders on the floor or about the edge of a bench.
Writes specs/<key>.json (not with "dry"), measures with the cloud's own lines (bar_gaps.py thrust_frame + thrust_checks, table THRUSTS), draws hipthrust/<key>.png.
A RELATIVE = CH[key] = dict(base=..., only what differs). fx, toe = foot from the middle (m), toes out (deg); shin = shins at the top off upright (deg, + = knee toward the toes); open = hip at the top (deg, + = still bent);
 low = skin of the hips over the floor at the bottom (m); neck = (neck01, head) at the bottom and at the top on a bench (on the floor both are worked out: the head lies still, `face` = deg the chin comes to the chest);
 bench = height of its top (m), edge = place of its edge on the back (height on the standing body); gx = middle of the hand from the middle of the body; reach = flat hands: least elbow bend on the way (deg);
 blade = clavicle angles, bottom and top (third number: + = shoulder up to the ear);
 load "db" = one dumbbell across the hips, pad = (radius of its heads, half length), a closed hand round each head (tools/roundgrip.py -> hipthrust/headgrip.json), inner = where a head begins; load "bar": pad = (radius, half length) of the soft pad, sink = m it is pressed in, plate = radius, tilt = deg the bar lies nearer to the thigh than half-way (bottom, top); pole = where the elbow points (out, forward from the chest, up to the head); hips = empty hands lie on the belly just over the hips and ride with them: at = middle of the hand (out, height on the standing body), palm and fingers = their directions on the standing body (fingers may be a pair: bottom, top); one = the right leg is free: free = deg it hangs under the line of the trunk (bottom, top)."""
import sys,os,json,copy,time,re,math,inspect
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
G_=dict(primary=["glutes"],secondary=["hamstrings"],fx=.165,toe=8,shin=-4,open=3,keys=[[0,"start"],[.1,"start"],[1.15,"end"],[1.65,"end"],[3.15,"start"],[3.2,"start"]])
CH={
 "glute_bridge":dict(G_,name="Glute Bridge",move="bridge",yaw=66,pitch=3,low=.007,face=6,gx=.405,turn=0,reach=5.5,blade=((9,0,5),(8,0,-5)),pole=((.90,-.44,0),(.84,-.545,0))),
 "barbell_hip_thrust":dict(G_,name="Barbell Hip Thrust",move="thrust",yaw=76,pitch=7,low=.065,bench=.355,edge=1.30,neck=((4,4),(16,14)),load="bar",pad=(.045,.17),sink=.012,plate=.115,tilt=(8,-4),gx=.29,pole=((1,-.4,-.3),(1,-.4,-.3))),
 "smith_machine_hip_thrust":dict(base="barbell_hip_thrust",name="Smith Machine Hip Thrust",yaw=74,pitch=10,rail=-.325),   # the bar goes straight up; smith.py adds the frame
 "barbell_glute_bridge":dict(base="glute_bridge",name="Barbell Glute Bridge",move="bridge_bar",load="bar",pad=(.045,.17),sink=.012,plate=.16,tilt=(0,-4),gx=.29,pole=((1,-.5,-.2),(1,-.5,-.2))),
 "single_leg_glute_bridge":dict(base="glute_bridge",name="Single-Leg Glute Bridge",move="bridge_one",one=True,low=.016,free=(10,0)),
 "single_leg_hip_thrust":dict(base="barbell_hip_thrust",name="Single-Leg Hip Thrust",move="thrust_one",load=None,turn=0,one=True,yaw=66,pitch=3,free=(66,0),hips=dict(at=(.13,1.19),palm=(-.35,.94,0),fingers=(-1,0,-.15)),pole=((1,-.4,-.3),(1,-.4,-.3))),
 "dumbbell_hip_thrust":dict(base="barbell_hip_thrust",name="Dumbbell Hip Thrust",move="thrust_db",load="db",turn=0,yaw=57,pitch=6,pad=(.056,.20),inner=.095,sink=0,gx=.1475,pole=((1,-.4,-.3),(1,-.4,-.3))),
}
def merged(k): c=copy.deepcopy(CH[k]); return {**merged(c["base"]),**c} if "base" in c else c
C=merged(KEY); [C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]; LOAD=C.get("load"); DB=LOAD=="db"; BARB=LOAD=="bar"; BENCH=C.get("bench"); ONE=bool(C.get("one"))
env={"FA_TINT":"orange","FA_HULL_ON":"0","FA_FIBRE":".0011","FA_BORDER":".0026","FA_MIN_STROKE":"9","FA_EQ_STROKE":"5","FA_LEG":"1","FA_HAM":"1","FA_HEM":"0.15",**({"FA_ONE_SIDE":"L"} if ONE else {}),**C.get("env",{})}
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import pk,arc,bar_gaps as BG,muscle_map as MM; from pk import *; import rowpose as RP
src=inspect.getsource(pk.pose); assert "range(40)" in src and "return b.skin(),I" in src; ns=dict(pk.__dict__); exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
n0=dict(pk.__dict__); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read(); HI=open(HERE+"tools/hinge.py",encoding="utf8").read()
for n in("bighead","uptwist","depth"): exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
HZ=.988-float(env["FA_HEM"]); FULL=ONE; pa_=re.search(r"^def painted\(.*?(?=^\S)",HI,re.M|re.S)[0]; w_="np.array([232,230,228.]),col) if ONE"; assert w_ in pa_; exec(pa_.replace(w_,"np.where(short[:,None],np.array([75,80,90.]),np.array([232,230,228.])),col) if ONE"),globals())   # the resting half of the shorts is plain cloth
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); r4=lambda v:[round(float(x),4) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]; j=lambda n:b.R[b.i[n]][:3,3].copy()
if not BARB:
    FLAT=json.load(open(HERE+"hinge/flathand.json")); HF_={**RP.HF,**{k:FLAT[k] for k in("angles","c","axis")}}; o_=RP.HF; RP.HF=HF_; FIT=(*RP.grasp(),HF_); RP.HF=o_; b.reset()
    gn=un(FIT[0][:3,:3].T@np.array(FLAT["n"])); u_=math.radians(C["turn"]); AX=np.array([-math.cos(u_),-math.sin(u_),0]); DN=np.array([0,0,-1.]); AIM=un(gn[1]*DN-gn[2]*np.cross(AX,DN)); HP=C.get("hips")
    if HP: pl=un(np.array(HP["palm"],float)); F_=HP["fingers"]; F_=F_ if isinstance(F_[0],(list,tuple)) else (F_,F_); fi=lambda w:(lambda v:un(v-pl*(v@pl)))(np.array(mix(*F_,w))); HX=lambda w:np.cross(pl,fi(w)); HA=lambda w:un(gn[1]*pl-gn[2]*fi(w)); C["gx"]=HP["at"][0]   # the grip frame's y when the palm looks straight down
else: HP=None; HF_=RP.HF; FIT=(RP.G,RP.PHI,HF_)
if DB: HG=json.load(open(HERE+"hipthrust/headgrip.json")); HF_={k:HG[k] for k in("r","angles","c","axis")}; o_=RP.HF; RP.HF=HF_; FIT=(*RP.grasp(),HF_); RP.HF=o_; b.reset()   # the hand follows the forearm, the wrist stays straight
HO=j("upperleg01.L")-R0; K_=C["keys"]; NM=("start","end"); tops=np.where(isb,nm,"").astype(str); SETS={"L":BG.arm_sets(REST,b.F,tops)}; on=lambda *p:np.array([x.startswith(p) for x in tops])
ARMS=on("upperarm","lowerarm","wrist","finger","metacarpal"); z0=REST[:,2]; CLOTH=isb&~ARMS&(z0<1.103)&(z0>HZ); COFF=.0065+.016*np.clip((1.008-z0)/(1.008-HZ),0,1)**.8   # the shorts stand off the skin
TRUNK=on("spine","breast","root","pelvis","clavicle","shoulder"); BACK=TRUNK&(z0>1.36)&(REST[:,1]>.05); HIPS=TRUNK&(z0<1.06); SCALP=on("head","neck","jaw","eye","tongue","oris","risorius","levator","orbic","tempor","special")&(z0>1.66); LEGS=on("upperleg","lowerleg")
yb=lambda s:float(REST[TRUNK&(np.abs(z0-s)<.012)&(np.abs(REST[:,0])<.15)][:,1].max())
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":{k:HF_[k] for k in("r","angles","c","axis")},"props":{"hands":{"type":"free","lead":True}},"camera":{"yaw":C["yaw"],"pitch":C["pitch"],"lens":50,"fill":.9,"res":768,"still_res":1024,"samples":16},
 "timing":{"fps":30,"keys":K_},"effort":{"start":0.0,"end":1.0},"check":{"move":C["move"]},"leg_solver":"direct","defaults":{"bones":{"clavicle.L":[0,0,0]},"feet":{"L":{"at":[C["fx"],0,.074],"rot":[0,0,C["toe"]]}},"hands":{"L":{"lever":True,"axis":[-1,0,0]}}},"poses":{},"hinge":{"knee":0,"knees":[.10,0,1]},"machine":{"parts":[]},"env":env}
if BARB: S["props"]={"bar":{"type":"barbell","lead":True,"grip_x":C["gx"],"shaft":C.get("shaft",1.06),"sleeve":.2,"shaft_r":R,"plates":[C["plate"]],"plate_t":.045,"pad":list(C["pad"])}}; BAR=S["props"]["bar"]
elif DB: BAR=dict(pad=list(C["pad"]),plates=[C["pad"][0]],inner=C["inner"])
else: S["defaults"]["hands"]["L"]["aim"]=r4(AIM); BAR=None
if DB: S["check"]["db"]=BAR   # bar_check.py measures the dumbbell with it
CY=0.                                  # y of the bench's edge, or of the skin of the head on the floor
def bones_(w): N=S["nk"]; B_=C.get("blade",((0,0,0),(0,0,0))); return {"clavicle.L":mix(*B_,w),"neck01":[N[0][0]+(N[1][0]-N[0][0])*w,0,0],"head":[N[0][1]+(N[1][1]-N[0][1])*w,0,0]}
def q_raw(loc,t,w,bar,gx=None):
    H=np.array(loc)+euler((t,0,0))@HO; f=S["defaults"]["feet"]["L"]; q=dict(loc=[0,loc[1],loc[2]],rot=[t,0,0],bones=bones_(w),foot=f["at"],frot=f["rot"],knee=(H+S["hinge"]["knees"]).tolist(),bar=[0,bar[1],bar[2]],gx=C["gx"],pole=mix(*C["pole"],w),step=.6,fit=FIT)
    if HP: X=euler((t,0,0)); A_=S.get("aims"); q.update(axis=X@HX(w),aim=mix(*A_,w) if A_ else X@HA(w))   # the recipe has the aim at both ends only
    elif not LOAD: q.update(axis=AX,aim=S["defaults"]["hands"]["L"]["aim"])
    if ONE:
        bk=arc.back_foot(S["hinge"]["back"],w) if "back" in S["hinge"] else dict(at=[-f["at"][0],f["at"][1],f["at"][2]],rot=[0,0,0],toes=0); q["right"]={**bk,"knee_at":H*[-1,1,1]+np.array(S["hinge"]["knees"])*[-1,1,1]}
    return q
def q_at(w):
    h=arc.hinge(S["hinge"],w); q=q_raw(h["loc"],h["rot"][0],w,h["at"])
    if HP: q["axis"]=un(np.array(h["handle"],float)); q["gx"]=h["at"][0]
    return q
def hiphands(kn,n):
    """empty hands on the hips: one place on the pelvis, as near as the shorts allow on the whole way"""
    S["aims"]=[r4(euler((kn[i][1],0,0))@HA(-i)) for i in(0,-1)]; hand=on("wrist","metacarpal","finger")&(REST[:,0]>0); h=np.array([0,yb(HP["at"][1])-.33,HP["at"][1]])-R0; pin=lambda i,h:np.array(kn[i][0])+euler((kn[i][1],0,0))@h
    for _ in range(5):
        g=[]
        for i in(0,4,8,16):
            P=pose(q_raw(kn[i][0],kn[i][1],i/(n-1),pin(i,h)))[0]; N=BG.normals(P,b.F); Q=np.where(CLOTH[:,None],P+N*COFF[:,None],P); g.append(BG.small_gap(Q,N,np.where(hand)[0],b.F[(TRUNK&(z0<1.4))[b.F].all(1)]))
        h=h+pl*[0,1,0]*(min(g)-.0)/pl[1]*.9
    print("hands on the hips, gap to the cloth (mm)",[round(x*1000,1) for x in g]); return [[a,t_,pin(i,h)] for i,(a,t_,_) in enumerate(kn)]
FARBAR=[0,-.4,.3]
def rootpos(t,w):
    """the trunk leans t: where the root is, so that the upper back lies on the floor and the head stays, or the back lies on the edge of the bench"""
    X=euler((t,0,0))
    if BENCH:
        p0=np.array([0,yb(C["edge"]),C["edge"]]); loc=np.array([0,CY,BENCH])-X@(p0-R0); n=X@np.array([0,-1.,0])   # n = out of the back's surface, to the front
        for _ in range(2): P=bighead(pose(q_raw(loc,t,w,loc+X@[0,-.2,0]))[0]); g=float(BG.box(P[TRUNK],*SEAT()).min()); loc=loc+n*(-.004-g)
        return loc
    loc=np.array([0,-.6,.1])
    for _ in range(1): P=bighead(pose(q_raw(loc,t,w,FARBAR))[0]); loc=loc+[0,CY-float(P[SCALP][:,1].mean()),-.001-float(P[BACK][:,2].min())]
    return loc
def headfit(t0,t1):
    """neck and head at both ends: the head keeps one direction, its skin (with 6 mm hair under it) on the floor"""
    if BENCH: S["nk"]=[list(map(float,x)) for x in C["neck"]]; return
    N=[]
    for t in(t0,t1):
        tot=-90+C["face"]-t; a=tot/2
        for _ in range(5):
            r=[]
            for a_ in(a,a+2): S["nk"]=[[a_,tot-a_]]*2; P=bighead(pose(q_raw([0,-.6,.1],t,0,FARBAR))[0]); r.append(float(P[SCALP][:,2].min()-P[BACK][:,2].min())-.007)
            a-=float(np.clip(r[0]*2/(r[1]-r[0]) if abs(r[1]-r[0])>1e-6 else 0,-15,15))
        N.append([round(a,2),round(tot-a,2)])
    S["nk"]=N
def hipline(loc,t): X=euler((t,0,0)); H=loc+X@HO; n1=loc+X@(j("neck01")-R0); lo=loc+X@(j("spine05")-R0); return H,n1,lo
def openang(q):
    I=bones_only(q)[1]; H,n1,lo=hipline(np.array(q["loc"]),q["rot"][0]); r=lambda v:np.array(v)*[0,1,1]; up=un(r(n1-lo)); fr=np.cross([1.,0,0],up); sh=r(n1)-up*.107-fr*.008; v1=un(r(H)-sh); f1=np.cross([1.,0,0],-v1); K=np.array(I["kneeP"]); v2=un(r(K-H)); sk=r(K-np.array(q["foot"]))
    return math.degrees(math.atan2(v2@f1,v2@v1)),math.degrees(math.atan2(-sk[1],sk[2]))
def barpos(loc,t,P,u):
    """rail = the bar's place (y) on a Smith machine: the tilt is found that puts it there"""
    if "rail" not in C: return barpos_(loc,t,P,C["tilt"][0]+(C["tilt"][1]-C["tilt"][0])*u)
    lo,hi=-15.,30.
    for _ in range(14): m=(lo+hi)/2; H,d,f=barpos_(loc,t,P,m); lo,hi=(m,hi) if (H+d*f)[1]>C["rail"] else (lo,m)
    print("tilt",round(u,2),round(m,1),"y",round(float((H+d*f)[1]),4)); return H,d,f
def barpos_(loc,t,P,tilt):
    """the pad lies in the fold of the hips: on the line half-way between trunk and thigh, pressed `sink` into the cloth"""
    H=np.array(b.head("upperleg01.L"))*[0,1,1]; Kn=np.array(b.head("lowerleg01.L"))*[0,1,1]; X=euler((t,0,0)); up=X@[0,0,1.]; th=un(Kn-H); fr=X@[0,-1.,0]
    e=un(up-th); m=np.cross(e,[1.,0,0]); m=m if m@fr>0 else -m; a=math.radians(tilt); m=m*math.cos(a)-e*math.sin(a)   # tilt: + = nearer to the thigh than to the belly
    Ns=BG.normals(P,b.F); Q=np.where(CLOTH[:,None],P+Ns*COFF[:,None],P); Q=Q[(TRUNK|LEGS)&(np.abs(P[:,0])<C["pad"][1])]; r=C["pad"][0]-C["sink"]; lo,hi=.05,.6
    s=np.linspace(.6,.05,111)
    for s_ in s:
        c=H+m*s_; g=np.hypot(Q[:,1]-c[1],Q[:,2]-c[2]).min()-r
        if g<0: lo=s_; hi=s_+.005; break
    for _ in range(12):
        c=(lo+hi)/2; g=np.hypot(*(Q-(H+m*c))[:,1:].T).min()-r; lo,hi=(c,hi) if g<0 else (lo,c)
    return H,m,lo
def SEAT(): p=bench()[0]; return M4((0,0,0),p["at"]),p["size"]
def bench():
    """our own flat bench that stands across: the upper back lies on its near edge"""
    l,w=1.02,.29; c=CY+w/2; bx=lambda n,s,a,m="frame",**k:dict(name=n,shape="box",size=r4(s),at=r4(a),mat=m,**k); z=BENCH-.0375
    return [bx("seat",[l,w,.075],[0,c,z],"pad",role="seat"),bx("board",[l-.12,.18,.02],[0,c,z-.0475]),bx("beam",[l-.18,.07,.06],[0,c+.03,.08]),bx("post",[.06,.06,z-.1675],[l/2-.13,c+.03,(z+.0525)/2],mirror=True),bx("foot of the post",[.07,w-.04,.06],[l/2-.13,c+.02,.03],mirror=True)]
hw_=C["pad"][1] if DB else 0; hr_=C["pad"][0] if DB else 0; hi_=C.get("inner",0); DBP=[("dumbbell handle",.016,2*hi_+.02,0,"chrome"),("dumbbell head",hr_,hw_-hi_,(hw_+hi_)/2,"iron"),("dumbbell head",hr_,hw_-hi_,-(hw_+hi_)/2,"iron")]
def solve():
    f=S["defaults"]["feet"]["L"]; P=b.P; b.reset(); t0,t1=(-90.,-115.) if not BENCH else (-32.,-92.); S["nk"]=[[0,0],[0,0]]; f["at"]=[C["fx"],-1.0,.074]
    for _ in range(2):   # the top: hips straight, shins upright
        headfit(t0,t1); x=np.array([t1,f["at"][1] if _ else (-1.35 if not BENCH else -.75)])
        for _k in range(5):
            def F(x): f["at"][1]=float(x[1]); return np.array(openang(q_raw(rootpos(float(x[0]),1.),float(x[0]),1.,FARBAR)))-[C["open"],C["shin"]]
            r=F(x)
            if np.abs(r).max()<.15: break
            J=np.stack([(F(x+d)-r)/d.sum() for d in(np.array([1.,0]),np.array([0,.01]))],1); x=x-np.clip(np.linalg.solve(J,r),[-12,-.3],[12,.3])
        t1=float(x[0]); f["at"][1]=round(float(x[1]),4); lo,hi=(-100.,-80.) if not BENCH else (-60.,-8.)
        for _k in range(9):   # the bottom: hips just over the floor; less lean back = hips lower
            t0=(lo+hi)/2; P=pose(q_raw(rootpos(t0,0.),t0,0.,FARBAR))[0]; g=float(P[HIPS][:,2].min()); lo,hi=(t0,hi) if g>C["low"] else (lo,t0)
    headfit(t0,t1); n=17; kn=[]
    if ONE:
        L=np.linalg.norm(j("lowerleg01.L")-j("upperleg01.L"))+np.linalg.norm(j("foot.L")-j("lowerleg01.L"))-.0025; fk=[]; yw=-4.
        for i in range(n):
            u=i/(n-1); t=t0+(t1-t0)*u; H=(rootpos(t,u)+euler((t,0,0))@HO)*[-1,1,1]; a=math.radians(-90-t+C["free"][0]*(1-u)+C["free"][1]*u); A=H+L*np.array([-.02,-math.cos(a),math.sin(a)]); fk.append((A,math.degrees(a)))
        p0=fk[0][0]; S["hinge"]["back"]={"pivot":r4(p0),"ankle":[0,0,0],"yaw":yw,"knee":0,"toes":0,"knots":[[round(-90+a+C.get("point",25),3),round(float(A[2]-p0[2]),4),round(float(A[1]-p0[1]),4)] for A,a in fk]}
    for i in range(n):
        u=i/(n-1); t=t0+(t1-t0)*u; loc=rootpos(t,u); bar=FARBAR
        if LOAD: P=pose(q_raw(loc,t,u,loc+euler((t,0,0))@[0,-.2,.05]))[0]; bar=barpos(loc,t,P,u)
        kn.append([loc,t,bar if LOAD else np.array(bar)])
    if LOAD:   # one smooth way: the skin points give a bar that trembles
        x=np.linspace(0,1,n); far=np.array([k[2][2] for k in kn]); fit=np.polyval(np.polyfit(x,far,4),x); print('bar smoothed, most (mm)',round(float(np.abs(fit-far).max())*1000,1)); kn=[[a,t_,H_+m_*float(d_)] for (a,t_,(H_,m_,_)),d_ in zip(kn,fit)]
        if "rail" in C: [k[2].__setitem__(1,C["rail"]) for k in kn]
    if DB: pass
    elif HP: kn=hiphands(kn,n)
    elif not LOAD:   # flat hands beside the body
        lo,hi=-1.3,-.4; IJ=(0,4,8,12,16)   # as far toward the feet as `reach` allows on every part of the way
        for _ in range(12):
            hy=(lo+hi)/2; e=[bones_only(q_raw(kn[i][0],kn[i][1],i/(n-1),[0,hy,-.0005]))[1]["elbow"] for i in IJ]; lo,hi=(lo,hy) if min(e)>C["reach"] else (hy,hi)
        hy=hi
        kn=[[a,t_,np.array([0,hy,-.0005])] for a,t_,_ in kn]
    S["hinge"]["knots"]=[[*r4(a[1:]),round(float(t_),3),*r4(c[1:])]+([] if BARB else [C["gx"],*r4(euler((t_,0,0))@HX(i_/(n-1)) if HP else AX)]) for i_,(a,t_,c) in enumerate(kn)]
    for i,k in enumerate(NM):
        S["poses"][k]={"hinge":{"u":float(i)},"lever":{"pole":list(C["pole"][i])},"bones":{x:[round(z,2) for z in v] for x,v in bones_(float(i)).items()}}
        if not BARB: at=[C["gx"],*r4(kn[-i][2][1:])]; ax=r4(euler((kn[-i][1],0,0))@HX(i)) if HP else r4(AX); S["poses"][k]["lever"]={"way":"line","at":at,"pivot":[*at[:2],.4],"pole":list(C["pole"][i]),"handle":ax}
        if HP: S["poses"][k]["hands"]={"L":{"lever":True,"axis":ax,"aim":S["aims"][i]}}
        I=pose(q_at(i))[1]; print(k,"lean",round((t0,t1)[i],1),"neck",S["nk"][i],{x:I[x] for x in("elbow","wrist","twist","knee","hand_mm","ankle_mm","S","E","hip","kneeP")},"bar",r4(q_at(i)["bar"]))
    if BENCH: S["machine"]["parts"]+=bench()
    if DB: S["machine"]["parts"]+=[dict(name=n_,shape="cyl",size=[r_,l_],at={"prop":"hands","loc":[x_,0,0]},rot=[0,0,90],mat=m_,role="dumbbell",check=False) for n_,r_,l_,x_,m_ in DBP]
    if BARB: S["machine"]["parts"].append(dict(name="soft pad on the bar",shape="cyl",size=[C["pad"][0],2*C["pad"][1]],at={"prop":"bar","loc":[0,0,0]},rot=[0,0,90],mat="pad",role="bar pad",check=False))
solve(); S.pop("nk_",None); NK=S["nk"]; THINGS=[(p["name"],p.get("role",""),M4((0,0,0),np.array(p["at"])*[s_,1,1]),p["size"]) for p in S["machine"]["parts"] if isinstance(p["at"],list) for s_ in((1,-1) if p.get("mirror") else(1,))]
FING={}; [FING.setdefault(tops[i][6],[]).append(i) for i in np.where(on("finger")&(REST[:,0]>0))[0]]; lf=REST[:,0]>=-1e-6; PART=dict(hand=on("wrist","metacarpal","finger")&lf,arm=on("upperarm","lowerarm")&lf,leg=on("upperleg","lowerleg","foot","toe"),trunk=TRUNK,head=SCALP|on("head","neck"))
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e_=int(round([k[0] for k in K_ if k[1]=="end"][0]*30))//stp; seen={}; rows=[]; skin=[]; H=b.head
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w not in seen:
            q=q_at(w); P,I=pose14(q); P=bighead(P); J={"L":[H(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(q["bar"])+[q["gx"],0,0]]}; pts={k:H(x) for k,x in dict(hip="upperleg01.L",knee="lowerleg01.L",ankle="foot.L",hip_R="upperleg01.R",knee_R="lowerleg01.R",ankle_R="foot.R",low="spine05",neck="neck01",head="head").items()}
            r=BG.thrust_frame(P,b.F,REST,tops,SETS,J,pts,THINGS,C["move"],BAR,q["bar"] if LOAD else None)
            if BARB: r.update({k:v for k,v in BG.frame(P,PART,FING,q["bar"],BAR,[],[]).items() if k not in("bar_rack","rack_part")})
            Ns=BG.normals(P,b.F); CL_=(P+Ns*COFF[:,None])[CLOTH]; r["cloth_low"]=float(CL_[:,2].min())
            if BENCH: r["cloth_bench"]=float(BG.box(CL_,*SEAT()).min())
            r.update(uptwist=uptwist(),wr=I["wrist"],hand_mm=I["hand_mm"],ankle_mm=max(I["ankle_mm"],I.get("ankle_R_mm",0)),twist=I["twist"],axis_off=I["axis_off"]); seen[w]=(r,P[isb])
        rows.append(seen[w][0]); skin.append(seen[w][1])
    mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; fr=[np.linalg.norm(z-2*y+x,axis=1) for x,y,z in zip(loop,loop[1:],loop[2:])]; jump=max(float(x.max()) for x in fr)/stp**2; T_={}
    for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]):
        if p0!=p1: T_[p1]=round(T_.get(p1,0)+t1-t0,3)
    ch=BG.thrust_checks(rows,0,e_,jump,T_["end"],T_["start"],C["move"])+[("hands miss their place (mm)",mx("hand_mm"),mx("hand_mm")<1),("feet miss their places (mm)",mx("ankle_mm"),mx("ankle_mm")<2),("wrist off straight (deg)",mx("wr"),mx("wr")<BG.WRISTS.get(C["move"],25)),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY upper-arm twist, most",round(max(abs(r["uptwist"]) for r in rows)),max(abs(r["uptwist"]) for r in rows)<75),("KIT ONLY forearm twist, step",step("twist"),step("twist")<12)]
    if BARB: ch=[("fingers and thumb off the bar, worst (m)",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the bar, worst (m)",mx("finger_in"),mx("finger_in")<.004)]+ch
    fm=lambda v:round(v,5) if isinstance(v,float) else v; log=[f"CHECK {'PASS' if ok else 'FAIL'} {n_} = {fm(v)}" for n_,v,ok in ch]; open(HERE+f"hipthrust/{KEY}.log","w").write("\n".join(log)+"\n"); [print(x) for x in log if "FAIL" in x]; k_=int(np.argmax([x.max() for x in fr])); print("biggest step change at frame",(k_+1)*stp,tops[isb][int(fr[k_].argmax())]); print(len(rows),"frames,",len(seen),"different;",sum(c[2] for c in ch),"of",len(ch),"checks pass")
def bar_(c):
    c=np.array(c); X=np.array([1.,0,0]); h=BAR["shaft"]/2; o=[(K.cyl(c-X*h,c+X*h,R,16),COL["chrome"]),(K.cyl(c-X*C["pad"][1],c+X*C["pad"][1],C["pad"][0],24),COL["pad"])]
    for s in(1,-1): o+=[(K.cyl(c+X*s*h,c+X*s*(h+.03),.04,16),COL["chrome"]),(K.cyl(c+X*s*(h+.035),c+X*s*(h+.08),BAR["plates"][0],36),COL["iron"]),(K.cyl(c+X*s*(h+.03),c+X*s*(h+.03+BAR["sleeve"]),.025,12),COL["chrome"])]
    return o
def scene(body,w): q=q_at(w); Q,col=body(bighead(pose(q)[0])); return ([(Q,col)] if ONE else [(Q,col),((Q*[-1,1,1])[:,::-1],col)])+draw_parts([p for p in S["machine"]["parts"] if isinstance(p["at"],list)])+(bar_(q["bar"]) if BARB else [(K.cyl(np.array([x_-l_/2,*q["bar"][1:]]),np.array([x_+l_/2,*q["bar"][1:]]),r_,28),COL[m_]) for _,r_,l_,x_,m_ in DBP] if DB else [])
def sketch(out,yaws,px=560):
    body=painted(); fy=S["defaults"]["feet"]["L"]["at"][1]; hy=q_at(1)["loc"][1]; mid=np.array([0,(fy-.2+.25)/2,.30 if not BENCH else .42]); wd=1.95 if not LOAD else 2.1; mid,wd=(mid+[0,-.32,.05],2.6) if ONE else (mid,wd); c=S["camera"]; crop=lambda im,k=.62:im[int(px*(1-k)/2):int(px*(1+k)/2)]; nr=np.array([0,hy,.3+.12*bool(BENCH)])
    if yaws: it=[scene(body,w) for w in(0,.5,1)]; rows=[np.hstack([crop(K.draw(i,a,p,mid,wd,px),.62) for i in it]) for a,p in yaws]
    else: it=[scene(body,w) for w in(0,.5,1)]; rows=[np.hstack([crop(K.draw(i,c["yaw"],c["pitch"],mid,wd,px),.7) for i in it]),np.hstack([crop(K.draw(i,c["yaw"],c["pitch"],nr,1.0,px),.8) for i in it]),np.hstack([crop(K.draw(it[0],90,2,mid,wd,px)),crop(K.draw(it[2],90,2,mid,wd,px)),crop(K.draw(it[2],0,70,mid,wd,px),.62)])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}
    if "dry" not in opt: open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps({k:v for k,v in S.items() if k not in("nk","aims")},indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"hipthrust/{KEY}-yaws.png",[tuple(float(v) for v in x.split(":")) for x in opt["yaws"].split(",")],420)
    if "sketch" in opt: sketch(HERE+f"hipthrust/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
