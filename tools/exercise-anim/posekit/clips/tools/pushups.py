"""pushups.py <key> [check[=step]] [sketch] [yaws=yaw:pitch,..] [dry] [try={"gx":..}]: a push-up = the bench press turned round: the flat hands stand still, the straight body turns about the toes (or knees).
Writes specs/<key>.json (not with "dry"), measures with the cloud's own lines (bar_gaps.py push_frame + push_checks, table PUSHES), draws pushups/<key>.png.
A RELATIVE = CH[key] = dict(base=..., only what differs). gx = middle of the hand from the middle of the body; turn = fingers turned out (deg); over = shoulder joint behind the hand at the top (m);
 bend = elbow bend at the top; gap = chest over the floor or bench at the bottom (m); pole = where the elbow points (out, forward from the chest, up to the head; trunk's frame); blade = clavicle angles, each (top, bottom);
 pitch = heel up (top, bottom, deg); fx = foot from the middle; leg = knee bend; arch = trunk turned against the legs (deg); neck = neck, head; knees = dict(shin = deg the shins point up, foot = deg the foot is pointed): on the knees;
 hands / feet = "bench" (they stand on a bench that stands across, top = its height, edge = m from its near edge to the middle of the hand or to the ball of the foot);
 mat = m, thickness of a mat under the knees only (measured to its top);
 A diamond is close_grip_push_up with a smaller gx and a negative turn; a pike has a big arch; one leg needs its own "back" foot."""
import sys,os,json,copy,time,re,math,inspect
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
CH={
 "push_up":dict(name="Push-Up",move="push_up",primary=["chest"],secondary=["triceps","front_delts"],yaw=42,pitch=3,gx=.265,turn=6,over=.039,bend=11,gap=.035,pole=((1,-.15,-.3),(1,-.15,-.9)),blade=((6,0,0),(-8,0,0)),
   lift=(60,68),fx=.11,leg=4,arch=0,neck=(-4,-4),keys=[[0,"start"],[.1,"start"],[1.6,"end"],[1.75,"end"],[2.95,"start"],[3.0,"start"]]),
 "wide_push_up":dict(base="push_up",name="Wide Push-Up",move="wide_push_up",secondary=["front_delts","triceps"],gx=.42,turn=14,pole=((1,-.1,-.35),(1,-.1,-.35))),
 "close_grip_push_up":dict(base="push_up",name="Close-Grip Push-Up",move="close_push_up",primary=["triceps"],secondary=["chest","front_delts"],yaw=66,pitch=8,gap=.047,gx=.105,turn=14,pole=((.7,-.1,-1),(.42,-.1,-1)),env=dict(FA_TRI="1")),
 "diamond_push_up":dict(base="close_grip_push_up",name="Diamond Push-Up",move="diamond_push_up",gx=.1155,turn=-19,gap=.047,over=-.032,lift=(54,78),pole=((.7,-.1,-1),(.52,-.1,-1)),yaw=58,pitch=12),
 "knee_push_up":dict(base="push_up",name="Knee Push-Up",move="knee_push_up",gx=.225,gap=.047,arch=5.5,env=dict(FA_HEM=".19"),knees=dict(shin=35,foot=25),mat=.025),
 "decline_push_up":dict(base="push_up",name="Decline Push-Up",move="decline_push_up",secondary=["front_delts","triceps"],yaw=60,pitch=-3,feet="bench",long=.58,top=.24,edge=.10,neck=(-24,-25),gap=.063,gx=.305,over=.020,pole=((.8,-.15,-1),(1,-.15,-1)),lift=(40,90)),
 "deficit_push_up":dict(base="push_up",name="Deficit Push-Up",move="deficit_push_up",hands="blocks",top=.09,block=(.14,.25),gx=.34,gap=.0485,over=.0397,fwd=.01,pole=((1,-.15,-.55),(1,-.15,-1.08)),yaw=42,pitch=6),
 "incline_push_up":dict(base="push_up",name="Incline Push-Up",move="incline_push_up",hands="bench",top=.42,edge=.075,lift=(64,54)),
}
def merged(k): c=copy.deepcopy(CH[k]); return {**merged(c["base"]),**c} if "base" in c else c
C=merged(KEY); [C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]
env={"FA_TINT":"orange","FA_HULL_ON":"0","FA_FIBRE":".0011","FA_BORDER":".0026","FA_MIN_STROKE":"9","FA_EQ_STROKE":"5","FA_FRONT":"1","FA_FACE_LINE":"1",**C.get("env",{})}
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import pk,arc,bar_gaps as BG; from pk import *; import rowpose as RP
src=inspect.getsource(pk.pose); assert "range(40)" in src and "return b.skin(),I" in src; ns=dict(pk.__dict__); exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
n0=dict(pk.__dict__); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read()
for n in("bighead","uptwist","depth"): exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=PT.replace("hz=.988-.25","hz=.988-float(env.get('FA_HEM',.25))"); PT=re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); exec(re.sub(r"\+\[M\.fore_loops[^\n]*","",PT),globals())
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); r4=lambda v:[round(float(x),4) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]; j=lambda n:b.R[b.i[n]][:3,3]
FLAT=json.load(open(HERE+"hinge/flathand.json")); HF_={**RP.HF,**{k:FLAT[k] for k in("angles","c","axis")}}; o_=RP.HF; RP.HF=HF_; FIT=(*RP.grasp(),HF_); RP.HF=o_; b.reset()
gn=un(FIT[0][:3,:3].T@np.array(FLAT["n"])); u_=math.radians(C["turn"]); AX=np.array([-math.cos(u_),-math.sin(u_),0]); DN=np.array([0,0,-1.]); AIM=un(gn[1]*DN-gn[2]*np.cross(AX,DN))   # the grip frame's y when the palm looks straight down
HO=j("upperleg01.L")-R0; HS=j("upperarm01.L")-j("upperleg01.L"); L1,L2=[np.linalg.norm(j(q)-j(p)) for p,q in(("upperleg01.L","lowerleg01.L"),("lowerleg01.L","foot.L"))]; KN=C.get("knees"); K_=C["keys"]; NM=("start","end"); top_=C.get("top",0.); HZ=top_ if C.get("hands") else 0.; FZ=top_ if C.get("feet") else 0.
MAT=C.get("mat",0.); SKIN=isb; tops=np.where(isb,nm,"").astype(str); SETS={"L":BG.arm_sets(REST,b.F,tops)}
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":{k:HF_[k] for k in("r","angles","c","axis")},"props":{"hands":{"type":"free","lead":True}},"camera":{"yaw":C["yaw"],"pitch":C["pitch"],"lens":50,"fill":.9,"res":768,"still_res":1024,"samples":16},
 "timing":{"fps":30,"keys":K_},"effort":{"start":0.0,"end":1.0},"check":{"move":C["move"]},"leg_solver":"direct","defaults":{"bones":{"neck01":[C["neck"][0],0,0],"head":[C["neck"][1],0,0]},"hands":{"L":{"lever":True,"axis":[-1,0,0],"aim":r4(AIM)}}},"poses":{},"machine":{"parts":[]},"env":env}
AN=j("foot.L")-[j("foot.L")[0],-.158,.030]; AN[0]=0
def foot_(): 
    """the ball of the foot stays, the toes lie flat; or, on the knees: the shins stay"""
    if KN:
        a=math.radians(KN["shin"]); A=np.array(KP)+L2*np.array([0,math.cos(a),math.sin(a)]); p=90+KN["shin"]+KN["foot"]; f={"pivot":r4(A),"ankle":[0,0,0],"yaw":0,"knee":0,"knots":[[p,0.],[p,0.]],"toes":0}
    else: f={"pivot":r4([C["fx"],0,.030+FZ+PZ]),"ankle":r4(AN),"yaw":0,"knee":0,"knots":[[C["lift"][0],0.],[C["lift"][1],0.]],"toes":1}
    return f,{**f,"pivot":[-f["pivot"][0],*f["pivot"][1:]]}
KP=[float(HO[0]),0.,.06]; PZ=0.; DL=math.sqrt(L1*L1+L2*L2+2*L1*L2*math.cos(math.radians(C["leg"])))
def body_(th,u):
    """root place and lean when the body line rises th degrees from the feet (or knees) to the shoulders"""
    a=math.radians(th); f=arc.back_foot(S["hinge"]["front"],u); e=np.array(KP) if KN else np.array(f["at"]); t=90-th-math.degrees(math.atan2(-HS[1],HS[2]))+C["arch"]; X=euler((t,0,0)); H=e+(L1 if KN else DL)*np.array([0,-math.cos(a),math.sin(a)]); H[0]=HO[0]; return H-X@HO,t
def q_at(w,direct=None):
    h=arc.hinge(S["hinge"],w) if direct is None else None; loc,t,at=(h["loc"],h["rot"][0],h["at"]) if h else direct; f=arc.back_foot(S["hinge"]["front"],w); H=np.array(loc)+euler((t,0,0))@HO; bl=mix(*C["blade"],w)
    return dict(loc=[0,loc[1],loc[2]],rot=[t,0,0],bones={**S["defaults"]["bones"],"clavicle.L":bl},foot=f["at"],frot=f["rot"],toesL=f["toes"],knee=(H+S["hinge"]["knees"]).tolist(),bar=[0,at[1],at[2]],gx=C["gx"],pole=mix(*C["pole"],w),axis=AX,aim=S["defaults"]["hands"]["L"]["aim"],step=.6,fit=FIT)
def solve():
    global PZ
    S["hinge"]={"knees":[0 if KN else .03,0,-1]}; S["hinge"]["front"],S["hinge"]["back"]=foot_(); TOE=np.array([x.startswith("toe") for x in tops])&(REST[:,0]>0); hz=HZ-.0005; KS=np.array([x.startswith(("upperleg","lowerleg")) for x in tops])&(np.abs(REST[:,2]-.52)<.12); TR_=np.array([x.startswith(("spine","breast","root","pelvis","clavicle","shoulder")) for x in tops])&(REST[:,2]>1.2)
    TB=[]; Kz0=KP[2]
    def kset(th):
        if TB: KP[2]=float(np.interp(th,*zip(*TB))); S["hinge"]["front"],S["hinge"]["back"]=foot_()
    def go(th,u,y,f=pose): kset(th); lc,t=body_(th,u); return f(q_at(u,(lc,t,[0,y,hz])))
    if KN:   # the knee rolls: the skin under it changes with the thigh, so the joint stands higher or lower until the skin lies on the floor, for each angle of the body
        tb=[]
        for th in range(-10,56,5):
            for _ in range(3): KP[2]-=float(go(float(th),.5,-.8)[0][KS][:,2].min())-MAT+.002; S["hinge"]["front"],S["hinge"]["back"]=foot_()
            tb.append((float(th),KP[2]))
        TB.extend(tb); zk=Kz0
    for _ in range(0 if KN else 3):   # the toes come to lie on the floor
        P=go(15.,.5,-1.2)[0]
        if 1: PZ-=float(P[TOE][:,2].min())-FZ+.0005
        S["hinge"]["front"],S["hinge"]["back"]=foot_()
    lo,hi=-10.,60.; y=-1.2
    for _ in range(16):   # top: shoulders over the hands, arms nearly straight
        m=(lo+hi)/2
        for _ in range(2): y=go(m,0,y,bones_only)[1]["S"][1]-C["over"]
        I=go(m,0,y,bones_only)[1]; lo,hi=(m,hi) if I["elbow"]>C["bend"] and I["hand_mm"]<1 else (lo,m)
    a=lo; y=round(float(y),4); lo,hi=-25.,a
    for _ in range(11):   # bottom: chest over the floor
        m=(lo+hi)/2; P=go(m,1,y)[0]; g=P[TR_][:,2].min()-hz if not C.get("hands") else P[TR_][:,2].min() if C["hands"]=="blocks" else BG.box(P[TR_],*SEAT(y)).min(); lo,hi=(lo,m) if g>C["gap"] else (m,hi)
    z=hi; n=17 if KN else 9; kn=[]; lift=[]   # the body leaves the top slowly: with nearly straight arms the elbow moves much faster than the body
    for i in range(n):
        u=i/(n-1); th=a+(z-a)*(u+.5*u*(u-1))
        if KN: kset(th); lift.append(round(KP[2]-zk,5))
        lc,t=body_(th,u); kn.append([*r4(lc[1:]),round(float(t),3),y,round(hz,4),C["gx"],*r4(AX)])
    if KN:
        KP[2]=zk; S["hinge"]["front"],S["hinge"]["back"]=foot_()
        for k in("front","back"): S["hinge"][k]["knots"]=[[S["hinge"][k]["knots"][0][0],v] for v in lift]
    S["hinge"].update(knots=kn,knee=0)
    for i,k in enumerate(NM):
        S["poses"][k]={"hinge":{"u":float(i)},"lever":{"way":"line","at":[C["gx"],y,round(hz,4)],"pivot":[C["gx"],y,.4],"pole":list(C["pole"][i]),"handle":r4(AX)},"bones":{"clavicle.L":list(C["blade"][i])}}
        I=pose(q_at(i))[1]; print(k,"line",round((a,z)[i],1),{x:I[x] for x in("elbow","wrist","twist","knee","hand_mm","ankle_mm","S","E")},"uptwist",round(uptwist()))
    f=arc.back_foot(S["hinge"]["front"],0); S["defaults"]["feet"]={"L":{"at":r4(f["at"]),"rot":f["rot"]}}
    if C.get("hands") or C.get("feet"): S["machine"]["parts"]=bench(y)
    if MAT: S["machine"]["parts"]=[dict(name="mat",shape="box",size=[.66,.44,MAT],at=[0,.08,MAT/2],mat="frame",role="mat")]
def bench(y):
    """a flat bench that stands across: its near edge `edge` from the hands (hands on it) or from the ball of the foot (feet on it)"""
    if C.get("hands")=="blocks": return [dict(name="block",shape="box",size=r4([C["block"][0],C["block"][1],top_]),at=r4([C["gx"],y+C.get("fwd",-.02),top_/2]),mat="pad",role="seat",mirror=True)]
    e=y+C["edge"] if C.get("hands") else -C["edge"]; c=e-.145 if C.get("hands") else e+.145; l=C.get("long",1.02); bx=lambda n,s,a,m="frame",**k:dict(name=n,shape="box",size=r4(s),at=r4(a),mat=m,**k); z=top_-.0375
    return [bx("seat",[l,.29,.075],[0,c,z],"pad",role="seat"),bx("board",[l-.12,.18,.02],[0,c,z-.0475]),bx("beam",[l-.18,.07,.06],[0,c,.08]),bx("post",[.06,.06,z-.1675],[l/2-.13,c,(z+.0525)/2],mirror=True),bx("foot of the post",[.07,.36,.06],[l/2-.13,c,.03],mirror=True)]
def SEAT(y): p=bench(y)[0]; return M4((0,0,0),p["at"]),p["size"]
solve(); THINGS=[(p["name"],p.get("role",""),M4((0,0,0),np.array(p["at"])*[s_,1,1]),p["size"]) for p in S["machine"]["parts"] for s_ in((1,-1) if p.get("mirror") else(1,))]
HEM=.988-float(env.get("FA_HEM",.25)); z0=REST[:,2]; ARMS=np.array([x.startswith(("upperarm","lowerarm","wrist","finger","metacarpal")) for x in tops]); CLOTH=isb&~ARMS&(z0<1.103)&(z0>HEM); COFF=.0065+.016*np.clip((1.008-z0)/(1.008-HEM),0,1)**.8   # the shorts stand off the skin
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e_=int(round([k[0] for k in K_ if k[1]=="end"][0]*30))//stp; seen={}; rows=[]; skin=[]; H=b.head
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w not in seen:
            q=q_at(w); P,I=pose14(q); P=bighead(P); r=BG.push_frame(P,b.F,REST,tops,SETS,{"L":[H(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(q["bar"])+[q["gx"],0,0]]},{k:H(x) for k,x in dict(hip="upperleg01.L",knee="lowerleg01.L",ankle="foot.L",low="spine05",neck="neck01",head="head").items()},THINGS,C["move"])
            Ns=BG.normals(P,b.F); CL_=(P+Ns*COFF[:,None])[CLOTH]; r["cloth_low"]=float(CL_[:,2].min()); r.update(BG.push_mat(CL_,THINGS)); r.update(uptwist=uptwist(),wrist_L=I["wrist"],hand_mm=I["hand_mm"],ankle_mm=I["ankle_mm"],twist=I["twist"]); seen[w]=(r,P[isb])
        rows.append(seen[w][0]); skin.append(seen[w][1])
    mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))/stp**2; T_={}
    for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]):
        if p0!=p1: T_[p1]=round(T_.get(p1,0)+t1-t0,3)
    ch=BG.push_checks(rows,0,e_,jump,T_["end"],T_["start"],C["move"])+[("hands miss their place (mm)",mx("hand_mm"),mx("hand_mm")<1),("feet miss their place (mm)",mx("ankle_mm"),mx("ankle_mm")<2),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY upper-arm twist, least / most",(round(min(r["uptwist"] for r in rows)),round(mx("uptwist"))),max(abs(r["uptwist"]) for r in rows)<75),("KIT ONLY forearm twist, least, most, step",(min(r["twist"] for r in rows),mx("twist"),step("twist")),step("twist")<12)]
    os.makedirs(HERE+"pushups",exist_ok=True); fm=lambda v:round(v,5) if isinstance(v,float) else v; log=[f"CHECK {'PASS' if ok else 'FAIL'} {n_} = {fm(v)}" for n_,v,ok in ch]; open(HERE+f"pushups/{KEY}.log","w").write("\n".join(log)+"\n"); [print(x) for x in log if "FAIL" in x]; fr=[max(np.linalg.norm(z-2*y+x,axis=1)) for x,y,z in zip(loop,loop[1:],loop[2:])]; k_=int(np.argmax(fr)); i_=int(np.argmax(np.linalg.norm(loop[k_+2]-2*loop[k_+1]+loop[k_],axis=1))); print("biggest step change at frame",(k_+1)*stp,tops[SKIN][i_]); print(len(rows),"frames,",len(seen),"different;",sum(c[2] for c in ch),"of",len(ch),"checks pass")
def scene(body,w): P=bighead(pose(q_at(w))[0]); Q,col=body(P); return [(Q,col),((Q*[-1,1,1])[:,::-1],col)]+draw_parts(S["machine"]["parts"])
def sketch(out,yaws,px=560):
    body=painted(); y0=S["hinge"]["knots"][0][3]; end=(KP[1]+.35 if KN else .1); mid=np.array([0,(y0-.3+end)/2,.32+top_*.7]); wd=2.0+top_; ch=np.array([0,y0+.05,.3+HZ]); c=S["camera"]; crop=lambda im,k=.6:im[int(px*(1-k)/2):int(px*(1+k)/2)]
    if yaws: it=[scene(body,w) for w in(0,1)]; rows=[np.hstack([crop(K.draw(i,a,p,mid,wd,px)) for i in it]+[crop(K.draw(it[1],a,p,ch,1.1,px))]) for a,p in yaws]
    else: it=[scene(body,w) for w in(0,.5,1)]; rows=[np.hstack([crop(K.draw(i,c["yaw"],c["pitch"],mid,wd,px),.7) for i in it]),np.hstack([crop(K.draw(i,c["yaw"],c["pitch"],ch,1.1,px),.7) for i in it]),np.hstack([crop(K.draw(it[0],90,2,mid,wd,px)),crop(K.draw(it[2],90,2,mid,wd,px)),crop(K.draw(it[2],0,75,ch,1.4,px))])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}
    if "dry" not in opt: open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"pushups/{KEY}-yaws.png",[tuple(float(v) for v in x.split(":")) for x in opt["yaws"].split(",")],420)
    if "sketch" in opt: sketch(HERE+f"pushups/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
