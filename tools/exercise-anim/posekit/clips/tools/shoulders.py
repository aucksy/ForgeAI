"""shoulders.py <key> [check[=step]] [sketch] [yaws=a,b,..] [dry]: standing raises and presses. Writes specs/<key>.json (not with "dry"), measures the clip with the cloud's own lines
(bar_gaps.py curl_frame + shoulder_checks), draws shoulders/<key>.png. The drawing parts come from curls.py.
A RELATIVE = CH[key] = dict(base=..., only what differs). Per pose, left arm, in degrees:
  arm / fore = (up from hanging straight down, forward from straight out to the side) of the upper arm / the forearm; handle = where the thumb end of the dumbbell points (made square to the forearm);
  or hand = (up, forward) = the hand's direction seen from the shoulder joint, bend = degrees of elbow bend, pole = where the elbow points (left, back +, up);
  bar: fwd = bar in front of the shoulder joint (m), up = over it (m) or bend = degrees of elbow bend (height solved), pole = where the elbow points; gx = hand from the middle;
  bones = clavicle ([0,0,+] lifts the shoulder), neck01 / head ([-,0,0] = back); way = "swing" round the shoulder joint or "line" (+ bow [x,y,z] = middle of the way off the line);
  at = (x from the middle, forward, up) of the hand from the shoulder joint's height and depth (dumbbells); hang=True with bend: the bar hangs under the shoulder;
  roll = share of the upper arm's turn that its lower half takes (presses .9; keeps the front shoulder in front);
  post=dict(at,pole,handle) with one=True: the right hand stays on a post (mirrored values, as if it were the left hand);
  other="waist" with one=True: the empty right hand rests on the hip (squats/hipfit.json) and that side stays white (27 Dec 2026);
  one=True: only the left hand has a dumbbell; set = {"dotted.path": value} for the rest (timing, camera, root, feet)."""
import sys,os,json,copy,time,re
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
cl=lambda z:{"clavicle.L":[0,0,z]}
NEW={"leg_solver":"direct"}; BAR15={**NEW,"props.bar.plates":[.15],"props.bar.shaft":.96,"props.bar.plate_t":.04}
CH={
 "lateral_raise":dict(name="Lateral Raise",kind="db",move="lateral",way="swing",primary=["side_delts"],secondary=["traps"],yaw=30,pitch=20,
   start=dict(hand=(14,45),bend=14,pole=(.35,.9,0),handle=(0,-1,0),bones=cl(0)),end=dict(hand=(90,18),bend=14,pole=(0,.95,.3),handle=(0,-1,0),bones=cl(7))),
 "dumbbell_front_raise":dict(base="lateral_raise",name="Dumbbell Front Raise",move="front",primary=["front_delts"],secondary=["chest"],
   yaw=22,pitch=24,start=dict(hand=(22,95),bend=12,pole=(.8,.6,0),handle=(-1,0,0)),end=dict(hand=(88,92),bend=10,pole=(.9,0,-.4),handle=(-1,0,0),bones=cl(5))),
 "standing_dumbbell_shoulder_press":dict(name="Standing Dumbbell Shoulder Press",kind="db",move="press",way="line",roll=.9,bow=[.1,-.08,0],primary=["front_delts"],secondary=["side_delts","triceps"],env={"FA_CAP":"1","FA_MIN_STROKE":"9"},yaw=10,pitch=10,
   start=dict(arm=(54,40),fore=(180,0),handle=(-1,0,0),bones=cl(5)),end=dict(hand=(177,0),bend=10,pole=(1,-.3,0),handle=(-1,0,0),bones=cl(22))),
 "single_arm_dumbbell_shoulder_press":dict(base="standing_dumbbell_shoulder_press",name="Single-Arm Dumbbell Shoulder Press",one=True,other="waist",env={"FA_ONE_SIDE":"L"},yaw=-12,set=NEW),
 "overhead_press":dict(name="Overhead Press",kind="bar",move="press",way="line",roll=.9,bow=[0,-.1,0],gx=.31,primary=["front_delts"],secondary=["side_delts","triceps"],env={"FA_CAP":"1","FA_MIN_STROKE":"9"},yaw=10,pitch=10,
   start=dict(fwd=.15,up=.11,pole=(.5,-.33,-.8),bones={**cl(3),"neck01":[-15,0,0],"head":[-8,0,0]}),end=dict(fwd=0.,bend=10,pole=(1,.15,0),bones={**cl(22),"neck01":[0,0,0],"head":[0,0,0]})),
 "barbell_upright_row":dict(name="Barbell Upright Row",kind="bar",move="upright",way="line",gx=.28,primary=["side_delts"],secondary=["traps"],env={"FA_TRAPS":"1","FA_MIN_STROKE":"9"},yaw=30,pitch=26,set=BAR15,
   start=dict(fwd=.155,hang=True,bend=12,pole=(.8,.5,0),bones=cl(0)),end=dict(fwd=.20,up=-.155,pole=(1,-.05,-.06),bones=cl(9))),
 "dumbbell_upright_row":dict(name="Dumbbell Upright Row",kind="db",move="upright",way="line",bow=[0,.015,0],primary=["side_delts"],secondary=["traps"],env={"FA_TRAPS":"1","FA_MIN_STROKE":"9"},yaw=30,pitch=26,set=NEW,
   start=dict(hand=(20.5,95),bend=12,pole=(.8,.6,0),handle=(-1,0,0),bones=cl(0)),end=dict(at=(.27,.245,-.14),pole=(1,-.05,-.12),handle=(-1,0,.2),bones=cl(9))),
 "barbell_front_raise":dict(name="Barbell Front Raise",kind="bar",move="front",way="swing",gx=.24,primary=["front_delts"],secondary=["chest"],yaw=40,pitch=20,set=BAR15,env={"FA_MIN_STROKE":"9"},
   start=dict(fwd=.155,hang=True,bend=12,pole=(.8,.6,0),bones=cl(0)),end=dict(fwd=.638,up=0.,pole=(.9,0,-.4),bones=cl(5))),
 "standing_barbell_overhead_extension":dict(name="Standing Barbell Overhead Extension",kind="bar",move="ext_up",way="swing",roll=.6,gx=.24,primary=["triceps"],secondary=[],env={"FA_TRI":"1","FA_MIN_STROKE":"9"},yaw=35,pitch=12,
   set={**BAR15,"timing.keys":[[0,"start"],[1.6,"end"],[1.8,"end"],[2.9,"start"],[3.0,"start"]]},start=dict(arm=(164,60),bend=-3,bones=cl(22)),end=dict(arm=(164,60),bend=121,bones=cl(22))),
 "seated_lateral_raise":dict(base="lateral_raise",name="Seated Lateral Raise",seat=True,start=dict(hand=(17,15)),env={"FA_TRAPS":"1","FA_MIN_STROKE":"9"},
   set={**NEW,"defaults.root.loc":[0,0,.55],"defaults.feet.L.at":[.17,-.42,.074],"defaults.knees.L":[.24,-1.4,.6]}),
 "single_arm_dumbbell_lateral_raise":dict(base="lateral_raise",name="Single-Arm Dumbbell Lateral Raise",one=True,yaw=30,pitch=24,post=dict(at=(.46,.25,-.22),pole=(.3,.6,-1),handle=(0,0,1)),
   env={"FA_TRAPS":"1","FA_MIN_STROKE":"9","FA_ONE_SIDE":"L"},set=NEW),
 "single_arm_dumbbell_upright_row":dict(base="dumbbell_upright_row",name="Single-Arm Dumbbell Upright Row",secondary=["traps","biceps"],one=True,yaw=30,pitch=24,post=dict(at=(.46,.25,-.22),pole=(.3,.6,-1),handle=(0,0,1)),
   env={"FA_TRAPS":"1","FA_MIN_STROKE":"9","FA_ONE_SIDE":"L"},set=NEW),
}
def merged(k):
    c=CH[k]
    if "base" not in c: return copy.deepcopy(c)
    o=merged(c["base"])
    for a,v in c.items(): o[a]={**o[a],**v} if isinstance(v,dict) and isinstance(o.get(a),dict) else v
    return o
C=merged(KEY); [C.update({k:({**C[k],**v} if isinstance(v,dict) and isinstance(C.get(k),dict) else v) for k,v in json.loads(x[4:]).items()}) for x in sys.argv if x.startswith("try=")]; BAR=C["kind"]=="bar"
tb=json.load(open(WT+"specs/dumbbell_curl.json")); env=dict(tb["env"],FA_FRONT="1",FA_SIDE="1"); env.pop("FA_FORE"); env.update(C.get("env",{}))
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim")
import inspect,pk,arc,bar_gaps as BG; from pk import *
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; _a='b.turn("upperarm01.L",axang(u,math.atan2(np.cross(f,fo)@u,f@fo)));'; assert _a in src
src=src.replace(_a,_a+" roll_();")   # recipe field "roll", as animate.py does it
def roll_():
    k=S.get("roll",0)
    if k: tw=math.radians(uptwist()); al=un(b.M[b.i["upperarm01.L"]][:3,1]); s_=b.head("upperarm01.L"); b.turn("upperarm01.L",axang(al,-k*tw),s_); b.turn("upperarm02.L",axang(al,k*tw),s_)
ns["roll_"]=roll_; exec(src,ns); pose=ns["pose"]; ns14=dict(ns); exec(src.replace("range(40)","range(14)"),ns14); pose14=ns14["pose"]   # animate.py stops after 14 passes
HW=b.W[:,b.i["head"]].copy()
CU=open(HERE+"tools/curls.py",encoding="utf8").read()
def take(*names):   # functions of curls.py that fit unchanged
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
take("bighead","uptwist","dbM","dumbbell","bar_")
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); PT=re.sub(r"\+\[M\.fore_loops[^\n]*","",PT); exec(PT,globals())
D=tb["defaults"]
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":tb["grip_fit"],
 "props":{"bar":{"type":"barbell","lead":True,"grip_x":C["gx"],"shaft":1.05,"sleeve":.2,"shaft_r":R,"plates":[.19],"plate_t":.045}} if BAR else {f"db_{s}":{"type":"dumbbell","lead":True} for s in("L" if C.get("one") else "LR")},
 "camera":dict(tb["camera"],yaw=C["yaw"],pitch=C["pitch"]),"timing":{"fps":30,"keys":[[0,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]},"effort":{"start":0.0,"end":1.0},"check":{"move":C["move"]},
 "defaults":{"root":D["root"],"feet":D["feet"],"knees":D["knees"],"hands":{"L":{"lever":True,"axis":[-1,0,0]}},"bones":{}},
 **({"roll":C["roll"]} if "roll" in C else {}),"poses":{p:{"bones":C[p]["bones"],"lever":{}} for p in("start","end")},"env":env}
for k,v in C.get("set",{}).items():
    o=S; *p,l=k.split("."); [o:=o[x] for x in p]; o[l]=v
def bones_at(w):
    a,z=(S["poses"][p]["bones"] for p in("start","end")); return dict(S["defaults"]["bones"],**{k:[x+(y-x)*w for x,y in zip(a[k],z[k])] for k in a})
def q_of(lv,w):
    d=S["defaults"]; ft=d["feet"]["L"]; q=dict(loc=d["root"]["loc"],rot=d["root"]["rot"],bones=bones_at(w),foot=ft["at"],frot=ft["rot"],knee=d["knees"]["L"],bar=[0,*lv["at"][1:]],gx=S["props"]["bar"]["grip_x"] if BAR else lv["at"][0],pole=lv["pole"],axis=d["hands"]["L"]["axis"])
    if not BAR: q["step"]=.6; q["axis"]=(TT.T@np.array(arc.handle(lv))).tolist()   # the hand follows the handle
    return q
def way_(e,p): e,p=math.radians(e),math.radians(p); return np.array([math.sin(e)*math.cos(p),-math.sin(e)*math.sin(p),-math.cos(e)])
EXT_={}; PO={}   # the right hand on the post
if "post" in C: [S["poses"][p]["bones"].update({"clavicle.R":[0,0,0]}) for p in("start","end")]
OTHER=C.get("other")
if OTHER:   # the empty right hand on the hip, as in curls.py; only the left collar bone rises
    HIPS=json.load(open(HERE+"squats/hipfit.json")); fit=HIPS["fit"]; S["grip_fit_R"]={k:fit[k] for k in("angles","c","axis")}; S["check"]["other_hand"]=OTHER; S["defaults"]["hands"]["R"]={"lever":True,"axis":[1,0,0],"cock":round(HIPS["cock"],2)}; [S["poses"][p]["bones"].update({"clavicle.R":[0,0,0]}) for p in("start","end")]
    h_=pk.RP.HF; pk.RP.HF={**h_,**S["grip_fit_R"]}; FIT_=(*pk.RP.grasp(),pk.RP.HF); pk.RP.HF=h_; FREE=dict(way="line",at=[round(x+y,4) for x,y in zip(HIPS["at"],D["root"]["loc"])],pivot=[.2121,-.012,1.4684],pole=HIPS["pole"],handle=[round(x,4) for x in HIPS["handle"]])
def q_free():
    q=q_of(FREE,0.); q.update(fit=FIT_,cock=S["defaults"]["hands"]["R"]["cock"],bones={k:v for k,v in q["bones"].items() if not k.startswith("clavicle")}); return q
def solve():
    global TT
    TT=np.eye(3)
    for w,nm_ in((0.,"start"),(1.,"end")):
        c=C[nm_]; lv0=dict(at=[.35,-.2,1.2],pivot=[0,0,0],pole=[0,.3,-1],handle=[-1,0,0]); pose(q_of(lv0,w)); TT=torso()[0]; Sh=b.head("upperarm01.L"); L1=np.linalg.norm(b.R[b.i["lowerarm01.L"]][:3,3]-b.R[b.i["upperarm01.L"]][:3,3])
        def lv(at,pole,h=None): return dict(way=C["way"],at=[float(x) for x in at],pivot=[0. if BAR and C["way"]=="swing" else float(Sh[0]),*Sh[1:].tolist()],pole=(TT.T@np.array(pole,float)).tolist(),**({} if BAR else {"handle":h.tolist()}),**({"bow":C["bow"]} if "bow" in C else {}))
        if BAR:
            if "arm" in c:   # triceps extension: the upper arm stands still (arm = up, forward), the forearm turns back round the elbow in a plane straight ahead
                up=way_(*c["arm"]); E=Sh+L1*up; S["props"]["bar"]["grip_x"]=C["gx"]=round(float(E[0]),4); t_=math.radians(c["bend"]); fo=np.array([0,math.sin(t_),math.cos(t_)])
                def mk(r): H=E+r*fo; return {**lv([0,H[1],H[2]],up),"pivot":[0.,*E[1:].tolist()]}
                def off(r): I=pose(q_of(mk(r),w))[1]; return np.linalg.norm(b.head("lowerarm01.L")-E)+max(0,I["hand_mm"]-1)
                r=EXT_["r"]=EXT_.get("r") or min(np.linspace(.35,.385,36),key=off); v=mk(r); e=off(r); v={k:[round(float(x),4) for x in w_] if isinstance(w_,list) else w_ for k,w_ in v.items()}; I=pose(q_of(v,w))[1]
                print(f"solved {nm_}: elbow misses its place by {e*1000:.1f} mm",{k:I[k] for k in("elbow","wrist","twist","hand_mm","S","E")},"uptwist",round(uptwist()),"r",round(float(r),4),"hand",v["at"]); S["poses"][nm_]["lever"]=v; continue
            y=Sh[1]-c["fwd"]; z=Sh[2]+c.get("up",.5); mk=lambda z:lv([0,y,z],c["pole"])
            if "bend" in c:
                lo,hi=(Sh[2]+.40,Sh[2]+.72) if not c.get("hang") else (Sh[2]-.40,Sh[2]-.72)
                for _ in range(16):
                    z=(lo+hi)/2; lo,hi=(z,hi) if pose(q_of(mk(z),w))[1]["elbow"]>c["bend"] else (lo,z)
            v=mk(z); e=0
        elif "at" in c: v=lv([c["at"][0],Sh[1]-c["at"][1],Sh[2]+c["at"][2]],c["pole"],un(np.array(c["handle"],float))); e=0
        elif "hand" in c:   # the hand's direction from the shoulder joint, the bend of the elbow and where the elbow points
            u=way_(*c["hand"]); e=0; lo,hi=.42,.68; h=np.array(c["handle"],float); h=un(h-u*(h@u)*c.get("square",1)); mk=lambda r:lv(Sh+r*u,c["pole"],h)
            for _ in range(16):
                m=(lo+hi)/2; I=pose(q_of(mk(m),w))[1]; lo,hi=(m,hi) if I["elbow"]>c["bend"] and I["hand_mm"]<1 else (lo,m)
            v=mk(lo)
        else:
            up,fo=way_(*c["arm"]),way_(*c["fore"]); E=Sh+L1*up; h=np.array(c["handle"],float); h=un(h-fo*(h@fo))
            def mk(r): H=E+r*fo; u=un(H-Sh); return lv(H,un(up-u*(up@u)),h)
            def off(r): pose(q_of(mk(r),w)); return np.linalg.norm(b.head("lowerarm01.L")-E)
            lo,hi=.20,.40; a_=(5**.5-1)/2
            for _ in range(18):
                m1,m2=hi-a_*(hi-lo),lo+a_*(hi-lo)
                if off(m1)<off(m2): hi=m2
                else: lo=m1
            v=mk((lo+hi)/2); e=off((lo+hi)/2)
        v={k:[round(float(x),4) for x in w_] if isinstance(w_,list) else w_ for k,w_ in v.items()}; I=pose(q_of(v,w))[1]
        if "post" in C:
            g=C["post"]
            if w==0: PO.update({k:[round(float(x),4) for x in y] if isinstance(y,list) else y for k,y in lv([g["at"][0],Sh[1]-g["at"][1],Sh[2]+g["at"][2]],g["pole"],np.array(g["handle"],float)).items()}); PO["way"]="swing"; x_,y_=PO["at"][:2]
            if w==0: S["machine"]={"parts":[dict(name="post",role="post",shape="cyl",size=[R,1.72],at=[-x_,y_,.88],rot=[90,0,0],mat="chrome"),dict(name="post base",role="post base",shape="box",size=[.30,.30,.03],at=[-x_,y_,.015],mat="frame")]}
        print(f"solved {nm_}: elbow misses its place by {e*1000:.1f} mm",{k:I[k] for k in("elbow","wrist","twist","knee","hand_mm","axis_off","ankle_mm","S","E")},"uptwist",round(uptwist()),"hand",v["at"]); S["poses"][nm_]["lever"]={**v,**({"R":dict(PO)} if "post" in C else {"R":dict(FREE)} if OTHER else {})}
SEAT=C.get("seat")   # sits on the end of a flat bench (seat.py, as the seated curl)
if SEAT: import seat; S["machine"]={"parts":seat.flat()}; S["check"]["seated"]=True
else: solve()
K_=S["timing"]["keys"]
take("depth")
def lever(w,sd="L"): return arc.swing(S["poses"]["start"]["lever"],S["poses"]["end"]["lever"],w)
def q_at(w,sd="L"): return q_of(lever(w),w)
side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]
if SEAT: TT=np.eye(3); seat.settle(S,part,lambda:pose(q_of(dict(at=[.38,-.1,.5],pivot=[0,-.02,.9],pole=[0,.3,-1],handle=[0,-1,0]),0.))[0]); S["defaults"]["root"]["loc"]=[float(x) for x in S["defaults"]["root"]["loc"]]; print("root",S["defaults"]["root"]["loc"]); solve()
def posts():   # the post on the left side, where the kit reckons the holding arm
    return [(p["role"],p["shape"],M4(p.get("rot",(0,0,0)),np.array(p["at"])*[-1,1,1]),p["size"]) for p in S["machine"]["parts"]]
def holding(): return pose14(q_of(PO,0.))
def measure(stp=1):
    if "post" in C:
        HP,HI=holding(); HP=bighead(HP); print("holding arm",{k:HI[k] for k in("hand_mm","elbow","wrist","twist","S","E")},"uptwist",round(uptwist())); own=part["hand"]
    n=int(round(K_[-1][0]*30)); e=int(round([k[0] for k in K_ if k[1]=="end"][0]*30)); sets=BG.arm_sets(REST,b.F,np.where(isb,nm,"")); seen={}; rows=[]; skin=[]; mir=np.diag([-1.,1,1,1])
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w in seen: r,P=seen[w]; rows.append(r); skin.append(P); continue
        lv=lever(w); q=q_at(w); qo=q_free() if OTHER else {}; q.update({"right_arm":{k:qo[k] for k in("bar","gx","pole","axis","fit","cock","bones")}} if OTHER else {}); P,I=pose14(q); J=dict(L=[b.head(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(q["bar"])+[q["gx"],0,0]],**({"R":[b.head(x) for x in("upperarm01.R","lowerarm01.R","wrist.R")]+[np.array(qo["bar"])+[-qo["gx"],0,0]]} if OTHER else {})); tw=uptwist(); P=bighead(P); M=None if BAR else dbM(lv)
        r=BG.curl_frame(P,b.F,part,fg if BAR else {"L":fg},FT,b.head("foot.L"),S["defaults"]["feet"]["L"]["rot"][2],{"L":sets},J,**(dict(bar=S["props"]["bar"],c=q["bar"]) if BAR else dict(weights={"L":M})))
        if not BAR and not C.get("one"): r["two_weights"]=float(BG.weight(BG.weight_points(M),mir@M@mir).min())
        if OTHER: r.update(BG.free_hands(P,b.F,REST,np.where(isb,nm,""),(-1,))); r.update({k:I[k] for k in("hand_mm_R","wrist_R","twist_R")})
        if "post" in C: r.update(BG.post_frame(HP,posts(),own,fg,isb&side&~own,[mir@M@mir])); r["post_body"]=min(r["post_body"],*[float((BG.cyl if s_=="cyl" else BG.box)(P[isb&side],mir@m_@mir,z_).min()) for _,s_,m_,z_ in posts()])
        if SEAT: r.update(BG.seat_frame(P,part,seat.things(S),[M,mir@M@mir]))
        S_,E_,W_=[np.array(x) for x in J["L"][:3]]; r["fore_in"]=float(np.degrees(np.arctan2(E_[0]-W_[0],W_[2]-E_[2]))); r["el_fwd"]=float(np.degrees(np.arctan2(S_[1]-E_[1],E_[0]-S_[0])))   # 31 Dec 2026 (look 12): forearm leans in seen from the front (deg), elbow in front of the shoulder line (deg)
        r.update(uptwist=tw,**{k:I[k] for k in("hand_mm","axis_off","elbow","wrist","twist","knee","ankle_mm")}); rows.append(r); skin.append(P[isb]); seen[w]=(r,P[isb])
    e_=e//stp; mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))/stp**2
    T_={}; [T_.__setitem__(p1,T_.get(p1,0)+t1-t0) for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]) if p0!=p1]
    ch=BG.shoulder_checks(rows,0,e_,jump,round(T_["end"],2),round(T_["start"],2),C["move"],bar=BAR,sides="L")+(BG.other_hand_checks(rows,OTHER)+[("empty hand misses its place (mm)",mx("hand_mm_R"),mx("hand_mm_R")<4)] if OTHER else [])+(BG.seat_checks(rows) if SEAT else [])+(BG.post_checks(rows)+[("holding hand misses the post (mm)",HI["hand_mm"],HI["hand_mm"]<4),("holding wrist off straight",HI["wrist"],HI["wrist"]<25)] if "post" in C else [])+[("hands on the bar (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off the handle (deg)",mx("axis_off"),mx("axis_off")<3 or not BAR),("fingers off the bar",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the bar",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",mx("wrist"),mx("wrist")<BG.WRISTS.get(C["move"],25)),
      ("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY upper-arm twist, least / most",(round(min(r["uptwist"] for r in rows)),round(mx("uptwist"))),max(abs(r["uptwist"]) for r in rows)<75),("KIT ONLY forearm twist, least / most, step",(min(r["twist"] for r in rows),mx("twist"),step("twist")),step("twist")<12),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
    for n_,v,ok in ch: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    if C["move"]=="press": n_=e_+1; print("INFO forearm leans in, deg, start to top",[round(r["fore_in"]) for r in rows[:n_:max(1,n_//8)]],"elbow in front of the shoulder line, deg",[round(r["el_fwd"]) for r in rows[:n_:max(1,n_//8)]])
    print(len(rows),"frames,",len(seen),"different;",sum(not c[2] for c in ch),"of",len(ch),"checks fail")
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F)
def scene(body,w):
    lv=lever(w); q=q_at(w); Q,col=body(bighead(pose(q)[0])); Q2=body(bighead(holding()[0]))[0] if "post" in C else body(bighead(pose(q_free())[0]))[0] if OTHER else Q; o=[(Q,col),((Q2*[-1,1,1])[:,::-1],col if not OTHER else np.where(col[:,:1]!=75,np.array([232,230,228.]),col))]
    if not BAR: o+=[(q_*[m,1,1],c_) for m in((1,) if C.get("one") else (1,-1)) for q_,c_ in dumbbell(dbM(lv))]
    if "machine" in S: o+=draw_parts(S["machine"]["parts"])
    return o+(bar_(q["bar"],S["props"]["bar"]) if BAR else [])
def sketch(out,yaws,px=480):
    body=painted(); p=S["camera"]["pitch"]; it=[scene(body,w) for w in(0,.5,1)]; tall=C["move"] in("press","ext_up"); mid=np.array([0,-.08,1.15 if tall else .87]); sp=2.55 if tall else 2.0; mid=np.array([0,.05,.72]) if SEAT else mid
    if yaws: rows=[np.hstack([K.draw(it[j],y,p,mid,sp,330) for y in yaws]) for j in(0,2)]
    else:
        y=S["camera"]["yaw"]; z=np.array([.1,-.08,1.45 if not SEAT else 1.02]); rows=[np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]),np.hstack([K.draw(i,y,p,z,.85,px) for i in it]),np.hstack([K.draw(it[0],90,4,mid,sp,px),K.draw(it[2],90,4,mid,sp,px),K.draw(it[2],155,12,z,.95,px)])]
    K.cv2.imwrite(out,np.vstack(rows))
def seen(yaws,pitches=(4,7,10)):
    """picture points of strong / light orange (whole body in a 480 picture), start and top"""
    body=painted(); mid=np.array([0,-.08,1.08]); it=[scene(body,w) for w in(0,1)]
    for y in yaws:
        for p in pitches:
            o=[]
            for i in it: g=K.draw(i,y,p,mid,2.35,480)[:,:,:3].astype(int); B_,G_,R_=g[...,0],g[...,1],g[...,2]; h=(R_-B_)/np.maximum(R_,1); o+=[int((h>.7).sum()),int(((h>.3)&(h<=.7)).sum())]
            print("SEEN yaw",y,"pitch",p,"start strong/light",o[:2],"top strong/light",o[2:])
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"shoulders",exist_ok=True)
    if "dry" not in opt and not __import__("lockrecipe").held(KEY,ARGV): open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"shoulders/{KEY}-yaws.png",[int(x) for x in opt["yaws"].split(",")])
    if "seen" in opt: seen([int(x) for x in opt["seen"].split(",")],[int(x) for x in opt.get("pitches","4,7,10").split(",")])
    if "sketch" in opt: sketch(HERE+f"shoulders/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
