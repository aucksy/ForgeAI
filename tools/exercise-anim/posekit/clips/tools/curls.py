"""curls.py <key> [check[=step]] [sketch] [yaws=a,b,..] [dry]: standing curls. Writes specs/<key>.json (not with "dry"), measures the clip with the cloud's own lines (bar_gaps.py curl_*), draws curls/<key>.png.
A RELATIVE = CH[key] = dict(base=..., only what differs). Per pose, in the athlete's own words (solve() turns them into numbers):
  fwd / out = degrees of the upper arm forward / away from the trunk; ang = where the hand is round the elbow, degrees from hanging straight down (0) over level (90) to the shoulder;
  x = hand from the middle (dumbbells; a bar has gx), palm (dumbbells) 0 = forward / up, 90 = in (hammer), 180 = back / down; palms="back" turns the grip on a bar;
  R = {start:{..},end:{..}}: the right hand does something else (alternating, one arm); one=True: only the left hand has a dumbbell;
  other="waist" | "hang" (with one=True): the empty right hand rests on the hip (squats/hipfit.json) or hangs still; ez = {...}: more fields of the bent bar (arc.ez_curl), slope = its angle when it is not `palm`;
  kind2="drag" (27 Dec 2026): the bar goes up along the body, elbows back: per pose bar = (in front of the shoulder joint, under it) in m, pole = where the elbow points (trunk's frame); bow = the middle of the way off the line;
  set = {"dotted.path": value} for the rest (timing, camera, root, feet)."""
import sys,os,json,copy,time
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
NEW={"leg_solver":"direct","env.FA_MIN_STROKE":"9"}   # every recipe made after 25 Dec 2026, 18:00
PSET={**NEW,"defaults.root.loc":[0,.05,.56],"defaults.root.rot":[29,0,0],"defaults.bones.clavicle.L":[15,0,0],"defaults.feet.L.at":[.25,-.36,.074],"defaults.knees.L":[.36,-1.4,.6],"defaults.bones.neck01":[-12,0,0],"env.FA_FORE_TOP":"flat"}   # sits at the preacher bench
PSET2={**PSET,"defaults.root.rot":[24,0,0],"defaults.bones.clavicle.L":[13,0,0],"defaults.bones.neck01":[-9,0,0]}   # hands closer together: the upper arms would press 4 cm into the chest with the long lean
LOW={"env.FA_FORE_TOP":"low"}   # the forearm colour begins lower: no zigzag line under the biceps (29 Dec 2026)
CH={
 "barbell_curl":dict(name="Barbell Curl",kind="bar",primary=["biceps"],secondary=["forearms"],gx=.28,yaw=25,pitch=8,start=dict(fwd=2,out=7,ang=25),end=dict(fwd=12,out=7,ang=133)),
 "barbell_21s":dict(base="barbell_curl",name="Barbell 21s",more=("mid",),start=dict(fwd=2,out=7,ang=25),mid=dict(fwd=6,out=7,ang=94),end=dict(fwd=12,out=7,ang=133),
   set={**NEW,"timing.keys":[[0,"start"],[1.0,"mid"],[1.3,"mid"],[2.4,"start"],[3.4,"mid"],[3.7,"mid"],[4.5,"end"],[4.65,"end"],[5.6,"mid"],[5.9,"mid"],[7.0,"start"],[7.1,"start"],[8.5,"end"],[8.65,"end"],[10.2,"start"],[10.3,"start"]],"effort":{"start":0.,"mid":.7,"end":1.}}),   # one lower half (thighs to elbow height), one upper half (elbow height to the top and back), one full curl (29 Dec 2026: the stop was at 67 degrees, and the full curl was not seen as its own rep)
 "barbell_drag_curl":dict(base="barbell_curl",name="Barbell Drag Curl",kind2="drag",yaw=20,pitch=4,start=dict(bar=(.1485,.607),pole=(.17,-.1,-.98)),end=dict(bar=(.142,.225),pole=(.17,-.4,-1)),bow=[0,.006,0],set={**NEW,"grip_step":.6}),
 "dumbbell_curl":dict(name="Dumbbell Curl",kind="db",primary=["biceps"],secondary=["forearms"],yaw=25,pitch=8,start=dict(fwd=2,out=10,ang=23,x=.34,palm=0),end=dict(fwd=12,out=10,ang=133,x=.30,palm=0)),
 "reverse_barbell_curl":dict(base="barbell_curl",name="Reverse Barbell Curl",primary=["forearms"],secondary=["biceps"],palms="back",start=dict(fwd=7,out=10,ang=22),end=dict(fwd=15,out=10,ang=130)),
 "wide_grip_barbell_curl":dict(base="barbell_curl",name="Wide-Grip Barbell Curl",gx=.37,start=dict(out=12.5,ang=29),end=dict(out=12.5)),
 "close_grip_barbell_curl":dict(base="barbell_curl",name="Close-Grip Barbell Curl",gx=.225,start=dict(fwd=5,out=4.2,ang=29),end=dict(fwd=13,out=5.2)),
 "ez_bar_curl":dict(base="barbell_curl",name="EZ Bar Curl",kind="ez",palm=22,gx=.225,start=dict(fwd=4,out=6,ang=25),end=dict(fwd=12,out=6,ang=132),set=NEW),
 "alternating_dumbbell_curl":dict(base="dumbbell_curl",name="Alternating Dumbbell Curl",alt=True,
   set={**NEW,"timing.keys":[[0,"start"],[1.0,"end"],[1.15,"end"],[2.5,"start"],[2.6,"start"],[3.6,"other"],[3.75,"other"],[5.1,"start"],[5.2,"start"]],"effort":{"start":[0.,0.],"end":[1.,0.],"other":[0.,1.]}}),
 "seated_dumbbell_curl":dict(base="dumbbell_curl",name="Seated Dumbbell Curl",seat=True,yaw=30,pitch=10,start=dict(fwd=0,out=14,ang=20,x=.38,palm=70),end=dict(out=14,x=.34,palm=0),
   set={**NEW,"defaults.root.loc":[0,0,.55],"defaults.feet.L.at":[.17,-.42,.074],"defaults.knees.L":[.24,-1.4,.6]}),
 # wrist curls (27 Dec 2026): sits, the forearms lie on the thighs, only the wrists turn; wrist = the wrist's place in the room (its height is solved), cock = bent back (+) / toward the palm (-)
 "dumbbell_wrist_curl":dict(base="dumbbell_curl",name="Dumbbell Wrist Curl",seat=True,primary=["forearms"],start=dict(cock=45,palm=0),end=dict(cock=-50,palm=0),kind2="wrist",turns=False,secondary=[],bench=dict(long=.60),yaw=50,pitch=16,wrist=(.19,-.60,.60),pole=(.1,.5,-1),
   set={**NEW,"defaults.root.loc":[0,0,.55],"defaults.root.rot":[26,0,0],"defaults.feet.L.at":[.19,-.42,.074],"defaults.knees.L":[.21,-1.4,.6],"defaults.bones.neck01":[-6,0,0]}),
 "reverse_dumbbell_wrist_curl":dict(base="dumbbell_wrist_curl",name="Reverse Dumbbell Wrist Curl",start=dict(cock=-44,palm=180),end=dict(cock=48,palm=180),wrist=(.22,-.60,.60),set={"defaults.feet.L.at":[.22,-.42,.074],"defaults.knees.L":[.245,-1.4,.6]}),
 "reverse_barbell_wrist_curl":dict(base="barbell_curl",name="Reverse Barbell Wrist Curl",seat=True,palms="back",gx=.19,primary=["forearms"],start=dict(cock=-44),end=dict(cock=48),kind2="wrist",turns=False,secondary=[],bench=dict(long=.60),yaw=50,pitch=16,wrist=(.19,-.60,.60),pole=(.1,.5,-1),
   set={**NEW,"defaults.root.loc":[0,0,.55],"defaults.root.rot":[26,0,0],"defaults.feet.L.at":[.19,-.42,.074],"defaults.knees.L":[.21,-1.4,.6],"defaults.bones.neck01":[-6,0,0]}),
 "hammer_curl":dict(base="dumbbell_curl",name="Hammer Curl",start=dict(out=10.5,ang=22,x=.31,palm=90),end=dict(out=10.5,ang=130,x=.29,palm=90)),
 "alternating_hammer_curl":dict(base="alternating_dumbbell_curl",name="Alternating Hammer Curl",start=dict(out=10.5,ang=22,x=.31,palm=90),end=dict(out=10.5,ang=130,x=.29,palm=90)),
 "seated_hammer_curl":dict(base="seated_dumbbell_curl",name="Seated Hammer Curl",turns=False,start=dict(palm=90),end=dict(ang=132,x=.36,palm=90)),
 "cross_body_hammer_curl":dict(base="alternating_hammer_curl",name="Cross-Body Hammer Curl",kind2="cross",start=dict(out=13.5,ang=23,turn=-23),end=dict(fwd=20,out=7,ang=121,turn=60)),
 "incline_dumbbell_curl":dict(base="dumbbell_curl",name="Incline Dumbbell Curl",seat=True,incline=45,kind2="incline",yaw=60,pitch=10,start=dict(fwd=0,out=11,ang=17,x=.38,palm=0),end=dict(fwd=5,out=11,ang=130,x=.38,palm=0),set={**NEW,"defaults.feet.L.at":[.23,-.36,.0756],"defaults.knees.L":[.38,-1.1,1.0],"defaults.bones.head":[4,0,0]}),
 "incline_hammer_curl":dict(base="incline_dumbbell_curl",name="Incline Hammer Curl",turns=False,start=dict(x=.33,palm=90),end=dict(x=.32,palm=90)),
 "dumbbell_reverse_curl":dict(base="dumbbell_curl",name="Dumbbell Reverse Curl",primary=["forearms"],secondary=["biceps"],start=dict(fwd=7,out=12,ang=19,x=.34,palm=160),end=dict(fwd=15,out=12,ang=128,x=.32,palm=160),set=NEW),
 "zottman_curl":dict(base="dumbbell_curl",name="Zottman Curl",more=("turned","low"),start=dict(fwd=6,out=15.5,ang=22,x=.37),end=dict(fwd=13,out=14,ang=130,x=.34),turned=dict(fwd=13,out=16,ang=128,x=.26,palm=172),low=dict(fwd=8,out=16,ang=30,x=.26,palm=172),
   set={**NEW,"timing.keys":[[0,"start"],[1.1,"end"],[2.8,"turned"],[4.5,"low"],[6.2,"start"],[6.3,"start"]],"effort":{"start":0.,"end":1.,"turned":1.,"low":0.},"check":{"palm_turns":"over"}}),   # up with the palms up, turned at the top, down with the palms down
 "single_arm_hammer_curl":dict(base="hammer_curl",name="Single-Arm Hammer Curl",one=True,other="hang",set=NEW),
 "single_arm_dumbbell_curl":dict(base="dumbbell_curl",name="Single-Arm Dumbbell Curl",one=True,other="waist",set=NEW),
 "close_grip_ez_bar_curl":dict(base="ez_bar_curl",name="Close-Grip EZ Bar Curl",gx=.148,roll=40,ez={"hold":"inner"},start=dict(fwd=6,out=4,ang=27),end=dict(fwd=14,out=4)),
 "wide_grip_ez_bar_curl":dict(base="ez_bar_curl",name="Wide-Grip EZ Bar Curl",gx=.285,ez={"middle":.07},start=dict(out=9),end=dict(out=9)),
 "ez_bar_reverse_curl":dict(base="ez_bar_curl",name="EZ Bar Reverse Curl",primary=["forearms"],secondary=["biceps"],palms="back",palm=158,slope=-22,ez={"over":True,"up":.084,"low":.062},start=dict(fwd=7,out=8,ang=22),end=dict(fwd=15,out=8,ang=130)),
 # a preacher bench (27 Dec 2026): seat="preacher", fwd = upper arm forward of hanging in the room (it lies on the pad)
 "barbell_preacher_curl":dict(base="barbell_curl",name="Barbell Preacher Curl",kind2="preacher",seat="preacher",pad=dict(notch=.32),turns=False,gx=.245,yaw=48,pitch=14,start=dict(fwd=43,out=6,ang=59),end=dict(fwd=43,out=6,ang=156),
   set={**PSET,**LOW}),
 "dumbbell_spider_curl":dict(base="dumbbell_curl",name="Dumbbell Spider Curl",kind2="spider",seat="prone",turns=False,yaw=40,pitch=8,start=dict(fwd=2,out=5,ang=16,x=.25,palm=0),end=dict(fwd=4,out=5,ang=128,x=.24,palm=0),set=NEW),   # chest down on the sloped bench, the arms hang
 "barbell_spider_curl":dict(base="barbell_curl",name="Barbell Spider Curl",kind2="spider",seat="prone",turns=False,yaw=40,pitch=8,gx=.225,start=dict(fwd=2,out=5,ang=16),end=dict(fwd=4,out=5,ang=130),set=NEW),
 "ez_bar_spider_curl":dict(base="ez_bar_curl",name="EZ Bar Spider Curl",kind2="spider",seat="prone",turns=False,yaw=40,pitch=8,start=dict(fwd=2,out=5,ang=16),end=dict(fwd=4,out=5,ang=130),set=NEW),
 "ez_bar_preacher_curl":dict(base="ez_bar_curl",name="EZ Bar Preacher Curl",kind2="preacher",seat="preacher",pad=dict(notch=.32),turns=False,yaw=48,pitch=14,start=dict(fwd=43,out=6,ang=59),end=dict(fwd=43,out=6,ang=162),set={**PSET,**LOW}),
 "reverse_preacher_curl":dict(base="ez_bar_reverse_curl",name="Reverse Preacher Curl",kind2="preacher",seat="preacher",pad=dict(notch=.32),turns=False,yaw=48,pitch=14,start=dict(fwd=43,out=7,ang=59),end=dict(fwd=43,out=7,ang=150),set=PSET2),
 "dumbbell_preacher_curl":dict(base="dumbbell_curl",name="Dumbbell Preacher Curl",kind2="preacher",seat="preacher",pad=dict(notch=.32),turns=False,yaw=48,pitch=14,start=dict(fwd=43,out=6,ang=59,x=.27,palm=0),end=dict(fwd=43,out=6,ang=159,x=.26,palm=0),set={**PSET2,**LOW}),
 "single_arm_dumbbell_preacher_curl":dict(base="dumbbell_preacher_curl",name="Single-Arm Dumbbell Preacher Curl",one=True,other="hang",pad=dict(width=.26,off=.325,long=.35,notch=None),set={**PSET,"defaults.root.rot":[18,0,0],"defaults.root.loc":[0,.06,.56],"defaults.bones.neck01":[-6,0,0]}),
 "preacher_hammer_curl":dict(base="hammer_curl",name="Preacher Hammer Curl",kind2="preacher",seat="preacher",pad=dict(notch=.32),turns=False,yaw=48,pitch=14,start=dict(fwd=43,out=8,ang=59,x=.27,palm=90),end=dict(fwd=43,out=8,ang=160,x=.26,palm=90),set=PSET2),
}
def merged(k):
    c=CH[k]
    if "base" not in c: return copy.deepcopy(c)
    o=merged(c["base"])
    for a,v in c.items(): o[a]={**o[a],**v} if isinstance(v,dict) and isinstance(o.get(a),dict) else v
    return o
C=merged(KEY); [C.update({k:({**C[k],**v} if isinstance(v,dict) and isinstance(C.get(k),dict) else v) for k,v in json.loads(x[4:]).items()}) for x in sys.argv if x.startswith("try=")]; EZ=C["kind"]=="ez"; BAR=C["kind"]=="bar" or EZ
tb=json.load(open(WT+"specs/barbell_back_squat.json")); env=dict(tb["env"],FA_FORE="1"); [env.pop(k) for k in("FA_LEG","FA_HEM")]
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim")
import inspect,pk,arc,bar_gaps as BG; from pk import *
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
HW=b.W[:,b.i["head"]].copy(); HIP=b.R[b.i["upperleg01.L"]][:3,3]-R0
def bighead(P): return P+(.09*HW)[:,None]*(P-b.head("head"))   # the drawn head is 1.09 times bigger (character.py)
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":tb["grip_fit"],
 "props":{"bar":{"type":"barbell","lead":True,"grip_x":C["gx"],"shaft":.96,"sleeve":.2,"shaft_r":R,"plates":[.15],"plate_t":.04}} if BAR else {f"db_{s}":{"type":"dumbbell","lead":True} for s in("L" if C.get("one") else "LR")},
 "camera":dict(tb["camera"],yaw=C["yaw"],pitch=C["pitch"]),
 "timing":{"fps":30,"keys":[[0,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]},"effort":{"start":0.0,"end":1.0},
 "defaults":{"root":{"loc":[0,.066,.976],"rot":[0,0,0]},"feet":{"L":{"at":[.15,0,.074],"rot":[0,0,14]}},"knees":{"L":[.33,-1.0,.97]},"hands":{"L":{"lever":True,"axis":[-1 if C.get("palms")=="back" else 1,0,0]}},"bones":{"clavicle.L":[0,0,0]}},
 "poses":{"start":{"lever":{}},"end":{"lever":{}}},"env":env}
if EZ: S["props"]["bar"]={"type":"ez_curl","lead":True,"grip_x":C["gx"],"slope":C.get("slope",C["palm"]),"shaft":.80,"sleeve":.17,"shaft_r":R,"plates":[.13],"plate_t":.04,**C.get("ez",{})}
OTHER=C.get("other")
if OTHER:   # the empty right hand
    HIPS=json.load(open(HERE+"squats/hipfit.json")); fit=HIPS["fit"] if OTHER=="waist" else {**HIPS["fit"],"angles":{"2":[10,14,10],"3":[12,16,12],"4":[14,18,12],"5":[16,18,12],"1":[[10,8,10],5,10]}}
    S["grip_fit_R"]={k:fit[k] for k in("angles","c","axis")}; S["env"]["FA_ONE_SIDE"]="L"; S["check"]={"other_hand":OTHER}; S["defaults"]["hands"]["R"]={"lever":True,"axis":[1,0,0],"cock":round(HIPS["cock"],2) if OTHER=="waist" else 0}
    h_=pk.RP.HF; pk.RP.HF={**h_,**S["grip_fit_R"]}; FIT_=(*pk.RP.grasp(),pk.RP.HF); pk.RP.HF=h_; REL=dict(fwd=43,out=6,ang=66,x=.27,palm=0) if OTHER=="pad" else dict(fwd=2,out=12,ang=14,x=.315,palm=90)   # "pad": the resting arm lies on the preacher pad
for k,v in C.get("set",{}).items():
    o=S; *p,l=[x.replace("|",".") for x in k.replace("clavicle.L","clavicle|L").split(".")]; [o:=o[x] for x in p]; o[l]=v
if C.get("kind2"): S.setdefault("check",{})["curl"]=C["kind2"]
def q_of(lv,free=False):
    d=S["defaults"]; ft=d["feet"]["L"]; q=dict(loc=d["root"]["loc"],rot=d["root"]["rot"],bones=d["bones"],foot=ft["at"],frot=ft["rot"],knee=d["knees"]["L"],bar=[0,*lv["at"][1:]],gx=S["props"]["bar"]["grip_x"] if BAR else lv["at"][0],pole=lv["pole"],axis=d["hands"]["L"]["axis"])
    if EZ: q["step"]=.6; q["axis"]=(TT.T@np.array(arc.handle(lv) if "roll" not in lv else arc.grip_line({**S["props"]["bar"],"lie":arc.lie(lv)}))).tolist()
    if not BAR: q["step"]=.6; q["axis"]=(TT.T@np.array(arc.handle(lv))).tolist()   # the hand follows the handle
    if "cock" in lv: q["cock"]=lv["cock"]
    if "toes" in d: q["toesL"]=d["toes"]["L"]
    if "grip_step" in S: q["step"]=S["grip_step"]
    if free: q["fit"]=FIT_; q["cock"]=S["defaults"]["hands"]["R"]["cock"]
    return q
def lie_on():
    """wrist curl: the wrist's height and the bend of the back, so that both halves of the forearm lie on the thigh; the bar turns round the wrist"""
    d=S["defaults"]; bn=d["bones"]; W=np.array(C["wrist"],float); X=np.array([W[2],C.get("bow",6.)],float); aim=np.array(C.get("lie",(.012,.001))); one=np.isin(np.arange(len(b.P)),np.where(isb)[0])&(b.P[:,0]>0)
    pt=dict(arm=ARM&isb&~FIN,leg=LEG&isb)
    def put(x,nm_="start"):
        W[2]=x[0]; [bn.__setitem__(k,[float(x[1]),0,0]) for k in("spine03","spine02","spine01")]; c=C[nm_]; at=np.array([W[0],W[1]-.08,W[2]-.03*np.sign(c["cock"])])
        for _ in range(14):
            v=dict(at=[0. if BAR else float(at[0]),float(at[1]),float(at[2])],pivot=[0.,float(W[1]),float(W[2])],pole=list(C["pole"]),cock=c["cock"],**({} if BAR else {"palm":c["palm"]})); P,I=pose14(q_of(v)); e=W-b.head("wrist.L"); e[0]=0 if BAR else e[0]; at=at+e
            if np.linalg.norm(e)<1e-4: break
        return v,P,I
    def gaps(x): v,P,I=put(x); f=BG.wrist_frame(P,b.F,pt,{"L":[b.head(k) for k in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(v["at"])]}); return np.array([f["lie_elbow"],f["lie_knee"]])
    for _ in range(6):
        g=gaps(X); print("  forearm to the thigh, elbow half and knee half",g.round(4),"wrist z, back",X.round(4))
        if np.abs(g-aim).max()<.0015: break
        A=np.column_stack([(gaps(X+[.006,0])-g)/.006,(gaps(X+[0,1.5])-g)/1.5]); X=X+np.clip(np.linalg.lstsq(A,aim-g,rcond=.05)[0],[-.03,-6],[.03,6])
    X=np.array([round(X[0],4),round(X[1],2)])
    for nm_ in("start","end"): v,P,I=put(X,nm_); S["poses"][nm_]["lever"].update({k:([round(float(x),4) for x in w] if isinstance(w,list) else w) for k,w in v.items()}); print("solved",nm_,{k:I[k] for k in("elbow","wrist","twist","hand_mm","axis_off","S","E")},"hand",v["at"])
def solve():
    global TT
    TT=np.eye(3); lv0=dict(at=[.25,-.1,.95],pivot=[0,-.02,1.2],pole=[0,.3,-1],palm=0); pose(q_of(lv0)); TT=torso()[0]; Sh=b.head("upperarm01.L"); L1=np.linalg.norm(b.R[b.i["lowerarm01.L"]][:3,3]-b.R[b.i["upperarm01.L"]][:3,3])
    for nm_ in("start","end",*C.get("more",())):
        S["poses"].setdefault(nm_,{"lever":{}})
        for sd in("L",)+(("R",) if "R" in C or OTHER else ()):
            if sd=="R" and OTHER=="waist": S["poses"][nm_]["lever"]["R"]={"way":"line","at":[round(x+y,4) for x,y in zip(HIPS["at"],S["defaults"]["root"]["loc"])],"pivot":[round(float(x),4) for x in Sh],"pole":HIPS["pole"],"handle":[round(x,4) for x in HIPS["handle"]]}; continue
            if C.get("kind2")=="drag":
                c=C[nm_]; v=dict(way="line",at=[0,round(float(Sh[1]-c["bar"][0]),4),round(float(Sh[2]-c["bar"][1]),4)],pivot=[round(float(x),4) for x in Sh],pole=list(c["pole"]),bow=C["bow"]); I=pose(q_of(v))[1]; S["poses"][nm_]["lever"].update(v); print("solved",nm_,{k:I[k] for k in("elbow","wrist","twist","hand_mm","axis_off","S","E")},"hand",v["at"]); continue
            c={**C[nm_],**(C["R"].get(nm_,{}) if "R" in C and sd=="R" else REL if sd=="R" else {})}; f,o,g=(math.radians(c[k]) for k in("fwd","out","ang")); d=np.array([math.sin(o),-math.sin(f)*math.cos(o),-math.cos(f)*math.cos(o)]); up=np.array(euler(S["defaults"]["root"]["rot"])@d) if not C.get("incline") and C.get("seat") not in("preacher","prone") else d; E=Sh+L1*up
            def lv(r):
                if C.get("kind2")=="cross": return arc.crossed(dict(pivot=list(E),pole=(TT.T@up).tolist(),cross=dict(r=r,ang=c["ang"],turn=c["turn"])))   # the hand goes round the elbow in space, thumb on top
                return dict(at=[0 if BAR else c["x"],E[1]-r*math.sin(g),E[2]-r*math.cos(g)],pivot=[0,E[1],E[2]],pole=(TT.T@up).tolist(),**({"palm":C["palm"],**({"roll":C["roll"]} if "roll" in C else {})} if EZ else {} if BAR else {"palm":c["palm"]}))
            def off(r): pose(q_of(lv(r),bool(OTHER) and sd=="R")); return np.linalg.norm(b.head("lowerarm01.L")-E)
            lo,hi=.20,.40; a_=(5**.5-1)/2
            for _ in range(22):
                m1,m2=hi-a_*(hi-lo),lo+a_*(hi-lo)
                if off(m1)<off(m2): hi=m2
                else: lo=m1
            v=lv((lo+hi)/2); e=off((lo+hi)/2); v={k:[round(float(x),4) for x in w] if isinstance(w,list) else {n_:round(float(x),4) for n_,x in w.items()} if isinstance(w,dict) else w for k,w in v.items()}; I=pose(q_of(v,bool(OTHER) and sd=="R"))[1]
            print(f"solved {nm_} {sd}: elbow misses its place by {e*1000:.1f} mm",{k:I[k] for k in("elbow","wrist","twist","knee","hand_mm","axis_off","ankle_mm","S","E")},"hand",v["at"])
            if sd=="L": S["poses"][nm_]["lever"].update(v)
            else: S["poses"][nm_]["lever"]["R"]=v
if C.get("seat"):
    import seat; PREACH=C["seat"]=="preacher"; S["machine"]={"parts":seat.preacher() if PREACH else seat.prone(S) if C["seat"]=="prone" else seat.flat(**C.get("bench",{}))}; S["check"]={**S.get("check",{}),"seated":True,**({"palm_turns":True} if C.get("turns",True) and not C.get("incline") else {})}
    if C.get("incline"):
        seat.incline(S,HIP,C["incline"])
        for k,v in C.get("set",{}).items():   # the recipe's own feet and knees win
            o=S; *p,l=[x.replace("|",".") for x in k.replace("clavicle.L","clavicle|L").split(".")]; [o:=o[x] for x in p]; o[l]=v
if not C.get("seat"): solve()
K_=S["timing"]["keys"]; ALT=C.get("alt")
if ALT:   # one arm after the other: "end" = left up, "other" = right up; the arms are mirror images, so the kit reckons one arm at two depths
    dn,up_=(copy.deepcopy(S["poses"][p]["lever"]) for p in("start","end")); S["poses"]={"start":{"lever":dn},"end":{"lever":{**up_,"R":dn}},"other":{"lever":{**dn,"R":up_}}}
def depth(t,top="end"):
    for (t0,p0,*_),(t1,p1,*kd) in zip(K_,K_[1:]):
        if t0<=t<=t1+1e-9: u=(t-t0)/(t1-t0); u=u**3*(u*(6*u-15)+10) if kd==["smoother"] else u*u*(3-2*u); v0,v1=(float(x==top) for x in(p0,p1)); return v0+(v1-v0)*u
SIDES=("L","R") if "R" in C else ("L",)
def barnow(lv): return {**S["props"]["bar"],**({"lie":arc.lie(lv)} if EZ else {})}
def lever(w,sd="L"): return arc.swing(arc.side(S["poses"]["start"]["lever"],sd),arc.side(S["poses"]["end"]["lever"],sd),w)
def path(t):   # "more" = poses besides start and end: (from, to, share) at second t
    for (t0,p0,*_),(t1,p1,*kd) in zip(K_,K_[1:]):
        if t0<=t<=t1+1e-9: u=(t-t0)/(t1-t0); return (p0,p1,round(u*u*(3-2*u),6)) if p0!=p1 else (p0,p0,0.)
LEVER1=lever
def lever(w,sd="L"): return LEVER1(w,sd) if not isinstance(w,tuple) else arc.swing(S["poses"][w[0]]["lever"],S["poses"][w[1]]["lever"],w[2])
def q_at(w,sd="L"): return q_of(lever(w,sd))
def dbM(lv): return np.block([[np.column_stack([frame(np.array(arc.handle(lv)),np.array([0,0,1.]) if abs(arc.handle(lv)[2])<.99 else np.array([0,1.,0])),np.array(lv["at"])])],[np.array([[0,0,0,1.]])]])
side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side if C.get("kind2")!="cross" or k in("arm","hand") else v for k,v in part.items()}; fg={}   # a hand that crosses the middle is measured against both halves of the body
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
if C.get("seat"):
    TT=np.eye(3); C["seat"]!="prone" and (seat.lift if C.get("incline") else seat.settle)(S,part,lambda:pose(q_of(dict(at=[.3,-.1,.6],pivot=[0,-.02,.9],pole=[0,.3,-1],palm=0)))[0]); S["defaults"]["root"]["loc"]=[float(x) for x in S["defaults"]["root"]["loc"]]; print("root",S["defaults"]["root"]["loc"]); (lie_on if C.get("kind2")=="wrist" else solve)()
    if PREACH: Q_=[pose(q_of(S["poses"][x]["lever"]))[0].copy() for x in ("end","start")]; seat.arm_pad(S,Q_,np.array([x.startswith("upperarm") for x in nm])&isb&side,part["trunk"],b.head("upperarm01.L"),b.head("lowerarm01.L"),**C.get("pad",{}))
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]
def uptwist():
    i=b.i["upperarm01.L"]; j=int(b.par[i]); m=(b.R[j][:3,:3].T@b.R[i][:3,:3]).T@(b.M[j][:3,:3].T@b.M[i][:3,:3]); return (math.degrees(2*math.atan2(m[0,2]-m[2,0],1+np.trace(m)))+180)%360-180
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e=int(round([k[0] for k in K_ if k[1]=="end"][0]*30)); sets=BG.arm_sets(REST,b.F,np.where(isb,nm,"")); bad=0
    for sd in SIDES:
        seen={}; rows=[]; skin=[]
        for f in range(0,n,stp):
            w=round(depth(f/30),6) if not C.get("more") else path(f/30); wR=round(depth(f/30,"other"),6) if ALT else w
            if (w,wR) in seen: r,P=seen[w,wR]; rows.append(r); skin.append(P); continue   # a still frame is measured once
            lv=lever(w,sd); q=q_at(w,sd)
            if OTHER: qo=q_of(lever(w,"R"),True); q["right_arm"]={k:qo[k] for k in("bar","gx","pole","axis","fit","cock")}
            P,I=pose14(q); J=dict(L=[b.head(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(q["bar"])+[q["gx"],0,0]])
            if OTHER: J["R"]=[b.head(x) for x in("upperarm01.R","lowerarm01.R","wrist.R")]+[np.array(qo["bar"])+[-qo["gx"],0,0]]
            tw=uptwist(); P=bighead(P); hold=BAR or sd=="L" or not C.get("one")
            M=dbM(lv) if not BAR else None; mir=lambda M:np.diag([-1.,1,1,1])@M@np.diag([-1.,1,1,1])
            if BAR: r=BG.curl_frame(P,b.F,part,fg,FT,b.head("foot.L"),S["defaults"]["feet"]["L"]["rot"][2],{"L":sets},J,bar=barnow(lv),c=q["bar"])
            else:
                r=BG.curl_frame(P,b.F,part,{"L":fg},FT,b.head("foot.L"),S["defaults"]["feet"]["L"]["rot"][2],{"L":sets},J,weights={"L":M})
                if not C.get("one"): r["two_weights"]=float(BG.weight(BG.weight_points(M),mir(dbM(lever(wR,"R" if not ALT else "L")))).min())
            if C.get("kind2")=="wrist": r.update(BG.wrist_frame(P,b.F,part,J))
            if C.get("seat"): r.update(BG.seat_frame(P,{k:v|False for k,v in part.items()},seat.things(S),[] if BAR else [M,mir(M)],(q["bar"],barnow(lv)) if BAR else None))
            if OTHER: r.update(BG.free_hands(P,b.F,REST,np.where(isb,nm,""),(-1,))); r.update({k:I[k] for k in("hand_mm_R","wrist_R","twist_R")})
            r.update(uptwist=tw,**{k:I[k] for k in("hand_mm","axis_off","elbow","wrist","twist","knee","ankle_mm")}); rows.append(r); skin.append(P[isb]); seen[w,wR]=(r,P[isb]); r["w"],r["wR"]=w,wR
        e_=e//stp
        if ALT:
            hu={r["w"]:r["hand_up_L"] for r in rows}
            for r in rows: r["hand_up_R"]=hu.get(r["wR"]) or min(hu.items(),key=lambda x:abs(x[0]-r["wR"]))[1]
        for f,t in((0,"start"),(e_,"end")) if "all" in ARGV else (): print(sd,"pose",t,{k:round(v,4) if isinstance(v,float) else v for k,v in rows[f].items() if k not in("loose","rack_part","bar_rack")})
        mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))/stp**2
        T_={}; [T_.__setitem__(p1,T_.get(p1,0)+t1-t0) for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]) if p0!=p1]
        ch=BG.curl_checks(rows,0,e_,jump,round(T_["end"]+T_.get("other",0),2),round(T_.get("low",T_["start"]),2),bar=BAR,sides="L",reach={"over":.021}.get(S.get("check",{}).get("palm_turns"),.012) if S.get("check",{}).get("palm_turns") else .008,kind=C.get("kind2"))+(BG.alternate_checks(rows) if ALT else [])+(BG.seat_checks(rows) if C.get("seat") else [])+(BG.other_hand_checks(rows,OTHER)+[("empty hand misses its place (mm)",mx("hand_mm_R"),mx("hand_mm_R")<4)] if OTHER else [])+[("hands on the bar (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off the handle (deg)",mx("axis_off"),abs(mx("axis_off")-(abs(S["props"]["bar"]["slope"]) if EZ else 0))<3 or not BAR),("fingers off the bar",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the bar",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",mx("wrist"),mx("wrist")<(75 if C.get("kind2")=="wrist" else 25)),
          ("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY forearm twist, least / most, step",(min(r["twist"] for r in rows),mx("twist"),step("twist")),step("twist")<12),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
        for n_,v,ok in ch:
            if not ok or "all" in ARGV: print("CHECK","PASS" if ok else "FAIL",sd,n_,"=",round(v,5) if isinstance(v,float) else v)
        bad+=sum(not c[2] for c in ch); print(sd,len(rows),"frames,",len(seen),"different;",bad,"of",len(ch),"checks fail")
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F)
def dumbbell(M):
    X=M[:3,0]; c=M[:3,3]; o=[(K.cyl(c-X*.08,c+X*.08,.0165,16),COL["chrome"])]
    for s in(1,-1): o+=[(K.cyl(c+X*s*x0,c+X*s*x1,r,28),COL["chrome" if r<.05 else "iron"]) for x0,x1,r in BG.DUMBBELL[1:]]
    return o
def bar_(c,p):
    c=np.array(c); X=np.array([1.,0,0]); h=p["shaft"]/2; o=[(K.cyl(c-X*h,c+X*h,R,16),COL["chrome"])] if p["type"]!="ez_curl" else [(K.cyl(a,b_,r,16),COL["chrome"]) for a,b_,r,_ in BG.handle_parts(c,p)]
    for s in(1,-1): o+=[(K.cyl(c+X*s*h,c+X*s*(h+.03),.04,16),COL["chrome"]),(K.cyl(c+X*s*(h+.035),c+X*s*(h+.035+p["plate_t"]),p["plates"][0],36),COL["iron"]),(K.cyl(c+X*s*(h+.03),c+X*s*(h+.03+p["sleeve"]),.025,12),COL["chrome"])]
    return o
def painted(k=4):
    import muscle_map as M
    P0=REST; F=b.F; N=BG_N; sel=lambda *p:b.W[:,[x.startswith(p) for x in b.names]].sum(1); aw=sel("upperarm","lowerarm","wrist","finger","metacarpal"); J=[b.R[b.i[x]][:3,3] for x in("upperarm01.L","lowerarm01.L","wrist.L")]
    im=list(M.pictures(S["primary"],S["secondary"],P0,N,*J[:2]))+[M.fore_picture(S["primary"],S["secondary"],P0,N,*J[1:])]; uv=list(M.loops(P0,N,F,aw,*J[:2]))+[M.fore_loops(P0,F,aw,*J[1:])]
    g=np.linspace(0,1,k+1); w=lambda u,v:np.array([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v]); cut=lambda Q:np.concatenate([np.stack([np.einsum("c,fcd->fd",w(*c),Q) for c in((g[i],g[j]),(g[i+1],g[j]),(g[i+1],g[j+1]),(g[i],g[j+1]))],1) for i in range(k) for j in range(k)])
    look=lambda im,uv:im[np.clip((uv[:,1]*im.shape[0]).astype(int),0,im.shape[0]-1),np.clip((uv[:,0]*im.shape[1]).astype(int),0,im.shape[1]-1)]
    c=[look(i,cut(u.reshape(-1,4,2)).mean(1)) for i,u in zip(im,uv)]; half=np.tile(P0[F][:,:,0].mean(1)>=-1e-6,k*k); cz=cut(P0[F]).mean(1); arm=np.tile(aw[F].mean(1)>.5,k*k); hz=.988-.25; short=~arm&(cz[:,2]<1.103)&(cz[:,2]>hz+.012+.13*(np.abs(cz[:,0])-.11))
    col=np.array([232,230,228.])*np.ones((len(half),1)); ln=np.zeros((len(col),1)); col[short]=(75,80,90)
    for m in c: col[m[:,0]>.5]=(255,122,26); col[m[:,1]>.5]=(255,192,138); ln=np.maximum(ln,m[:,2:])
    col=(col*(1-ln*.8))[half]; off=.0065+.016*np.clip((1.008-cut(P0[F])[:,:,2])/(1.008-hz),0,1)**.8
    def body(P):   # the shorts stand off the skin
        q=cut(P[F]); q[short]+=cut(BG.normals(P,F)[F])[short]*off[short][:,:,None]; return q[half],col
    return body
def scene(body,w):
    o=[]
    for sd,m,w in zip("LR",(1,-1),w if isinstance(w,tuple) and not isinstance(w[0],str) else (w,w)):
        if ALT: sd="L"
        lv=lever(w,sd if m>0 or not OTHER else "R"); q=q_of(lv,m<0 and bool(OTHER)); Q,col=body(bighead(pose(q)[0])); 
        if OTHER and m<0: col=np.where(col[:,:1]!=75,np.array([232,230,228.]),col)   # FA_ONE_SIDE: the arm that never works stays white
        o.append((Q if m>0 else (Q*[-1,1,1])[:,::-1],col))
        if not BAR and (sd=="L" or not C.get("one")): M=dbM(lv); o+=[(q_*[m,1,1],c_) for q_,c_ in dumbbell(M)]
    if C.get("seat"): o+=draw_parts(S["machine"]["parts"])
    return o+(bar_(q["bar"],barnow(lv)) if BAR else [])
def sketch(out,yaws,px=560):
    body=painted(); p=S["camera"]["pitch"]; it=[scene(body,w) for w in(C["more"] and [("start","start",0.),("end","end",0.),(C["more"][0],C["more"][-1],.5)] if C.get("more") else (0,.5,1) if not ALT else ((0.,0.),(1.,0.),(0.,1.)))]; it2=it if not ALT else [scene(body,w) for w in((.5,0.),(1.,0.),(0.,.5))]; mid=np.array([0,-.08,.87] if not C.get("seat") else [0,.12,.65] if C.get("incline") else [0,.05,.72]); rows=[]
    if yaws: rows=[np.hstack([K.draw(it[j],y,p,mid,1.95,330) for y in yaws]) for j in(0,2)]
    else:
        y=S["camera"]["yaw"]; rows=[np.hstack([K.draw(i,y,p,mid,1.95,px) for i in it]),np.hstack([K.draw(i,y,p,np.array([.12,-.12,1.15 if not C.get("seat") else .82] if not C.get("incline") else [.2,.25,.72]),.85,px) for i in it2]),np.hstack([K.draw(it[0],90,4,mid,1.95,px),K.draw(it[2],90,4,mid,1.95,px),K.draw(it[0],0,4,mid,1.95,px)])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"curls",exist_ok=True)
    if "dry" not in opt: open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"curls/{KEY}-yaws.png",[int(x) for x in opt["yaws"].split(",")])
    if "sketch" in opt: sketch(HERE+f"curls/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
