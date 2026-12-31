"""presses.py <key> [check[=step]] [sketch] [yaws=a,b,..[:pitch]] [seen=a,b,..:p,p] [trace] [all] [dry]: presses and flies on a bench. Writes specs/<key>.json (not with "dry"), measures the clip with the
cloud's own lines (bar_gaps.py bench_frame + bench_checks), draws presses/<key>.png. Body, bench and drawing parts come from the approved barbell_bench_press recipe (read only) and curls.py.
A RELATIVE = CH[key] = dict(base=..., only what differs):
  bench = degrees of the back pad (the whole body turns with it; over 0 = with a seat, seat = its slope, long = its length); tool = "db" or "bar" (rack=True: uprights behind the head); move = the limits (BENCHES in bar_gaps.py)
  a press: bottom = dict(feet = hand from the shoulder joint toward the feet along the trunk (m), over = handle over the chest skin (m; a bar finds the touch by itself), lean = forearm tips toward the feet, tilt = outward (deg));
           the forearm stands on the elbow, so the width of the hands follows from these. top = dict(x = hand from the middle (a bar keeps the bottom's width), fwd = in front of the shoulder joint, toward the feet (m), bend, pole)
  a fly:   bend = the elbow's, the same all the way; bottom = dict(up = hand over (+) the shoulder joint's level (deg), feet = toward the feet (deg), pole), top = dict(x, fwd, pole)
  an overhead press (kind "over", bench 80): start = the bottom, end = arms up, given as in shoulders.py: arm / fore or hand / bend or (bar) fwd / up / bend, pole, bones, handle; turn = palm's turn (0 to the body, 180 forward);
           padtop = how far the back pad goes up past the shoulder joint (m), rackx, shaft, plate = the smaller bar and rack
  a decline (bench under 0): rolls = thigh over level and shin forward of upright (deg), knees out, toes down, knee and ankle roll = (radius, half length, middle over the ankle joint)
           body = degrees the trunk sits more upright than the pad, padin = pad moved onto the skin (m)
  only the elbow moves (kind "ext", triceps extensions): the upper arm stands still: arm = (deg off upright toward the head, deg outward), top / bottom = dict(bend); "pivot" of the lever = the elbow; a bar's grip_x = the elbow's x + wide
  cut = the back pad of an incline ends that much earlier (m), padw = its width
  tool = "ez": the bent curl bar (arc.ez_curl): gx = hand from the middle, ez = its fields, slope, palm (27 Dec 2026)
  other = "waist": only the left hand has a dumbbell, the empty right hand rests on the hip (squats/hipfit.json, turned with the trunk) and that side stays white (27 Dec 2026)
  a press with bottom x: the hand's distance from the middle is given (dumbbells pressed together), pole = where the elbow points; over = over the chest skin
  pole = where the elbow points (out, over the chest, toward the head; trunk's frame); handle = the thumb's end of a dumbbell (world), palms toward the feet (-1,0,0), palms in (0,1,0)
  bow = [x,y,z] the middle of the way off the straight line (a bar: x stays 0); bones = extra; set = {"dotted.path": value} for the rest (timing, camera, feet)."""
import sys,os,json,copy,time,re,math
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
PK=[[0,"start"],[.2,"start"],[1.7,"end"],[1.8,"end"],[2.9,"start"],[3.0,"start"]]; ACROSS=(-1,0,0); ALONG=(0,1,0)
CH={
 "dumbbell_bench_press":dict(name="Dumbbell Bench Press",kind="press",tool="db",move="press_flat",bench=0,secondary=["triceps","front_delts"],yaw=33,pitch=52,keys=PK,handle=ACROSS,
   bottom=dict(feet=.11,over=.02,lean=4,tilt=-1),bow=[.065,-.03,0],top=dict(x=.215,fwd=0,bend=10,pole=(.9,.2,-.45))),
 "incline_dumbbell_press":dict(base="dumbbell_bench_press",name="Incline Dumbbell Press",move="press_incline",bench=30,seat=8,long=.27,secondary=["front_delts","triceps"],yaw=33,pitch=42,
   bottom=dict(feet=.02,over=.045,lean=8,tilt=0,clav=(-8,0,0))),
 "incline_barbell_press":dict(base="incline_dumbbell_press",name="Incline Barbell Press",tool="bar",rack=True,bow=[0,-.03,0],bottom=dict(feet=.03,lean=10,tilt=0),top=dict(fwd=.0)),
 "dumbbell_fly":dict(name="Dumbbell Fly",kind="fly",tool="db",move="fly_flat",bench=0,secondary=["front_delts"],yaw=33,pitch=52,keys=[[0,"start"],[1.7,"end"],[1.8,"end"],[2.9,"start"],[3.0,"start"]],handle=ALONG,bend=17,
   bottom=dict(up=13,feet=6,pole=(0,-1,-.45)),top=dict(x=.125,fwd=0,pole=(1,0,-.4))),
 "incline_dumbbell_fly":dict(base="dumbbell_fly",name="Incline Dumbbell Fly",move="fly_incline",bench=30,seat=8,long=.27,yaw=33,pitch=42,handle=(0,.985,.174),bottom=dict(up=14,feet=2)),
 "neutral_grip_dumbbell_press":dict(base="dumbbell_bench_press",name="Neutral-Grip Dumbbell Press",move="press_neutral",handle=ALONG,bottom=dict(feet=.22,over=.048,lean=2,tilt=-8),bow=[.02,-.02,0],top=dict(x=.16,pole=(.9,-.5,-.45))),
 "dumbbell_shoulder_press":dict(name="Dumbbell Shoulder Press",kind="over",tool="db",move="over_db",bench=80,seat=6,long=.34,padtop=.03,body=1.5,padin=.0135,roll=.9,bow=[.1,-.08,0],primary=["front_delts"],secondary=["side_delts","triceps"],env={"FA_SIDE":"1","FA_CAP":"1"},yaw=38,pitch=12,
   keys=[[0,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]],start=dict(arm=(54,40),fore=(180,0),handle=ACROSS,bones={"clavicle.L":[0,0,5]}),end=dict(hand=(177,0),bend=10,pole=(1,-.3,0),handle=ACROSS,bones={"clavicle.L":[0,0,22]})),   # 31 Dec 2026: the hand goes out and forward half-way, so that the forearm stands upright (it leaned in 28 deg) and the elbow stays about 25 deg in front
 "seated_barbell_shoulder_press":dict(base="dumbbell_shoulder_press",name="Seated Barbell Shoulder Press",tool="bar",move="over_bar",gx=.31,shaft=1.05,sleeve=.2,plate=.19,rack=True,rackx=.45,racky=.50,rackz=1.18,pitch=10,bow=[0,-.1,0],
   start=dict(fwd=.15,up=.11,pole=(.5,-.33,-.8),bones={"clavicle.L":[0,0,3],"neck01":[-8,0,0],"head":[-4,0,0]}),end=dict(fwd=0.,bend=10,pole=(1,.15,0),bones={"clavicle.L":[0,0,22],"neck01":[-.92,0,0],"head":[1,0,0]})),
 "arnold_press":dict(base="dumbbell_shoulder_press",name="Arnold Press",move="over_turn",yaw=35,pitch=10,start=dict(arm=(38,80),turn=8),end=dict(turn=180)),
 "decline_barbell_bench_press":dict(base="dumbbell_bench_press",name="Decline Barbell Bench Press",tool="bar",move="press_decline",bench=-15,rise=.16,rack=True,yaw=40,pitch=55,rolls=dict(thigh=22,shin=15,out=9,foot=6,knee=(.05,.24),ankle=(.045,.24,.10)),
   bottom=dict(feet=.19,lean=0,tilt=-1),bow=[0,-.02,0]),
 "decline_dumbbell_press":dict(base="decline_barbell_bench_press",name="Decline Dumbbell Press",tool="db",rack=False,bottom=dict(feet=.18,over=.03,lean=0),bow=[.065,-.03,0]),
 "barbell_skull_crusher":dict(name="Barbell Skull Crusher",kind="ext",tool="bar",move="ext_bar",bench=0,primary=["triceps"],secondary=[],env={"FA_TRI":"1"},shaft=1.05,sleeve=.2,plate=.15,yaw=46,pitch=16,keys=PK,arm=(0,5),wide=-.01,top=dict(bend=8),bottom=dict(bend=104)),
 "dumbbell_skull_crusher":dict(base="barbell_skull_crusher",name="Dumbbell Skull Crusher",tool="db",move="ext_db",wide=-.017,top=dict(bend=16),bottom=dict(bend=112)),
 "jm_press":dict(base="barbell_skull_crusher",name="JM Press",move="ext_jm",secondary=["chest","front_delts"],env={"FA_TRI":"1","FA_FRONT":"1"},top=dict(arm=(-6,8),bend=10),bottom=dict(arm=(-79,8),bend=130)),   # half bench press, half skull crusher (27 Dec 2026)
 "incline_barbell_skull_crusher":dict(base="barbell_skull_crusher",name="Incline Barbell Skull Crusher",move="ext_bar_incline",bench=30,seat=8,long=.27,roll=.3,arm=(14,5),bottom=dict(bend=88)),
 "single_arm_dumbbell_bench_press":dict(base="dumbbell_bench_press",name="Single-Arm Dumbbell Bench Press",env={"FA_FACE_LINE":"1"},other="waist",hipfit="presses/hipfit_lying.json",yaw=50,secondary=["triceps","front_delts"]),
 "incline_neutral_grip_dumbbell_press":dict(base="incline_dumbbell_press",name="Incline Neutral-Grip Dumbbell Press",env={"FA_FACE_LINE":"1"},move="press_neutral_incline",handle=(0,.985,.174),bottom=dict(feet=.085,over=.045,lean=5,tilt=-5,clav=(-8,0,0)),bow=[.05,-.01,0],top=dict(x=.15,pole=(.9,-.5,-.45))),
 "dumbbell_squeeze_press":dict(base="dumbbell_bench_press",name="Dumbbell Squeeze Press",env={"FA_FACE_LINE":"1"},move="press_squeeze",yaw=62,handle=ALONG,bottom=dict(x=.0881,feet=.15,over=.10,pole=(.4,-.3,-1)),bow=[0,0,0],top=dict(x=.0881,pole=(.9,-.5,-.45))),
 "dumbbell_floor_press":dict(base="dumbbell_bench_press",name="Dumbbell Floor Press",env={"FA_FACE_LINE":"1"},move="press_floor",floor=dict(foot=[.17,.47],out=.20,down=.4425),bottom=dict(feet=.13,over=.1435,lean=3,tilt=-2),yaw=50,pitch=30),
 "decline_dumbbell_fly":dict(base="dumbbell_fly",name="Decline Dumbbell Fly",env={"FA_FACE_LINE":"1"},move="fly_decline",bench=-15,rise=.16,yaw=40,pitch=55,rolls=dict(thigh=22,shin=15,out=9,foot=6,knee=(.05,.24),ankle=(.045,.24,.10)),handle=ALONG,bottom=dict(up=13,feet=10)),
 "ez_bar_skull_crusher":dict(base="barbell_skull_crusher",name="EZ Bar Skull Crusher",tool="ez",move="ext_ez",gx=.148,slope=-22,palm=158,ez={"hold":"inner","over":True,"up":.084,"low":.062},arm=(0,0),bottom=dict(bend=100)),
 "decline_dumbbell_skull_crusher":dict(base="dumbbell_skull_crusher",name="Decline Dumbbell Skull Crusher",move="ext_db_decline",bench=-15,rise=.16,rolls=dict(thigh=22,shin=15,out=9,foot=6,knee=(.05,.24),ankle=(.045,.24,.10))),
 "decline_ez_bar_skull_crusher":dict(base="ez_bar_skull_crusher",name="Decline EZ Bar Skull Crusher",move="ext_ez_decline",bench=-15,rise=.16,rolls=dict(thigh=22,shin=15,out=9,foot=6,knee=(.05,.24),ankle=(.045,.24,.10)),bottom=dict(bend=110)),
 "seated_barbell_overhead_extension":dict(base="barbell_skull_crusher",name="Seated Barbell Overhead Extension",move="ext_bar_up",bench=80,seat=6,long=.34,padtop=.03,body=1.5,padin=.0155,roll=.6,yaw=35,pitch=12,arm=(-2,8),
   top=dict(bend=8,clav=(0,0,22)),bottom=dict(bend=130,clav=(0,0,22))),
 "single_arm_lying_dumbbell_extension":dict(base="dumbbell_skull_crusher",name="Single-Arm Lying Dumbbell Extension",env={"FA_FACE_LINE":"1"},other="waist",hipfit="presses/hipfit_lying.json"),
 "single_arm_overhead_dumbbell_extension":dict(base="seated_barbell_overhead_extension",name="Single-Arm Overhead Dumbbell Extension",tool="db",move="ext_db_up",env={},arm=(-12,10),other="waist",hipfit="presses/hipfit_sit.json",long=.33,padin=.0140,wide=-.017,top=dict(bend=18,pole=(0.022,-0.06,0.04)),bottom=dict(bend=127,pole=(0.1736,-0.208,0.978))),
 "seated_overhead_dumbbell_extension":dict(base="seated_barbell_overhead_extension",name="Seated Overhead Dumbbell Extension",tool="cup",move="ext_cup_up",long=.29,padtop=-.04,yaw=62,top=dict(arm=(2,-12),bend=13,tilt=18),bottom=dict(arm=(2,3),bend=118,tilt=-20)),
 "single_dumbbell_skull_crusher":dict(base="barbell_skull_crusher",name="Single-Dumbbell Skull Crusher",tool="cup",move="ext_cup",roll=.6,yaw=56,end=.83,padup=.0032,top=dict(arm=(48,-12),bend=13,tilt=-4),bottom=dict(arm=(53,0),bend=59,tilt=0)),
 "barbell_pullover":dict(base="barbell_skull_crusher",name="Barbell Pullover",move="pull_bar",round="shoulder",end=.83,roll=.6,padup=.0032,primary=["chest"],secondary=["lats","triceps"],yaw=50,pitch=18,arm=(6,5),top=dict(arm=(6,5),bend=10),bottom=dict(arm=(84,7),bend=27)),
 "behind_the_head_skull_crusher":dict(base="barbell_skull_crusher",name="Behind-the-Head Skull Crusher",move="ext_bar_behind",end=.83,padup=.0022,top=dict(arm=(8,5),bend=10),bottom=dict(arm=(38,5),bend=94)),
 "dumbbell_pullover":dict(base="single_dumbbell_skull_crusher",name="Dumbbell Pullover",move="pull_cup",round="shoulder",primary=["chest"],secondary=["lats","triceps"],env={},yaw=56,top=dict(arm=(6,-12),bend=16,tilt=14),bottom=dict(arm=(92,-8),bend=22,tilt=-35)),
 "overhead_triceps_extension":dict(base="seated_overhead_dumbbell_extension",name="Overhead Triceps Extension",stand="standing_barbell_overhead_extension",bench=90,move="ext_cup_stand",roll=.6,yaw=62,pitch=12,top=dict(clav=[0,0,22],arm=(-6,-12),bend=15,tilt=22),bottom=dict(clav=[0,0,22],arm=(-5,3),bend=114,tilt=-20)),
 "incline_dumbbell_skull_crusher":dict(base="dumbbell_skull_crusher",name="Incline Dumbbell Skull Crusher",move="ext_db_incline",bench=30,seat=8,long=.27,roll=.3,cut=.05,padw=.24,yaw=38,arm=(14,8),bottom=dict(bend=97)),
}
CAM_={"decline_barbell_bench_press": [125, 10], "decline_dumbbell_press": [115, 10], "decline_dumbbell_fly": [115, 10], "decline_dumbbell_skull_crusher": [60, 8], "decline_ez_bar_skull_crusher": [60, 8], "dumbbell_bench_press": [130, 13], "neutral_grip_dumbbell_press": [130, 13], "single_arm_dumbbell_bench_press": [130, 13], "dumbbell_fly": [130, 13], "dumbbell_squeeze_press": [62, 13], "dumbbell_floor_press": [130, 13], "incline_barbell_press": [65, 11], "incline_dumbbell_press": [65, 11], "incline_neutral_grip_dumbbell_press": [65, 11], "incline_dumbbell_fly": [50, 11], "incline_dumbbell_skull_crusher": [54, 12]}   # design decision 6 of exercise-clips-right-movement: a flat bench looks flat, a decline shows the head under the hips, the chest is open to the camera (experts and critic, 27 Dec 2026)
def cam_(k): return {n:CH[k][n] if n in CH[k] else cam_(CH[k]["base"])[n] for n in("yaw","pitch")}
KEEP_={k:cam_(k) for k in CH}
for k_ in CH: CH[k_].update(dict(zip(("yaw","pitch"),CAM_[k_])) if k_ in CAM_ else KEEP_[k_])   # every other clip keeps its own camera
def merged(k):
    c=CH[k]
    if "base" not in c: return copy.deepcopy(c)
    o=merged(c["base"])
    for a,v in c.items(): o[a]={**o[a],**v} if isinstance(v,dict) and isinstance(o.get(a),dict) else v
    return o
C=merged(KEY); [C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]; EZ=C["tool"]=="ez"; OTHER=C.get("other"); BAR=C["tool"]=="bar" or EZ; PRESS=C["kind"]=="press"; OVER=C["kind"]=="over"; EXT=C["kind"]=="ext"; CUP=C["tool"]=="cup"; ONE=OTHER or CUP   # cup = ONE upright dumbbell, both palms under its top plate (cupup.py)
BP=json.load(open(WT+"specs/barbell_bench_press.json")); env={**BP["env"],"FA_MIN_STROKE":"9",**C.get("env",{}),**({"FA_ONE_SIDE":"L"} if OTHER else {})}
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import inspect,pk,arc,bar_gaps as BG; from pk import *
src=inspect.getsource(pk.pose); _a='b.turn("upperarm01.L",axang(u,math.atan2(np.cross(f,fo)@u,f@fo)));'; assert "range(40)" in src and _a in src and "return b.skin(),I" in src
src=src.replace(_a,_a+" roll_();"); ns=dict(pk.__dict__)   # recipe field "roll", as animate.py does it
def roll_():
    k=S.get("roll",0)
    if k: tw=math.radians(uptwist()); al=un(b.M[b.i["upperarm01.L"]][:3,1]); s_=b.head("upperarm01.L"); b.turn("upperarm01.L",axang(al,-k*tw),s_); b.turn("upperarm02.L",axang(al,k*tw),s_)
ns["roll_"]=roll_; exec(src.replace("range(40)","range(14)"),ns); pose=ns["pose"]; n0=dict(ns); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]   # animate.py stops after 14 passes; solving needs no skin
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read()
def take(*names):
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
take("bighead","uptwist","dbM","dumbbell","bar_","depth")
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); PT=re.sub(r"\+\[M\.fore_loops[^\n]*","",PT); exec(PT,globals())
r1=lambda v,n=4:[round(float(x),n) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]; j=lambda n:b.R[b.i[n]][:3,3]; b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); D=BP["defaults"]
# ---- the body: the approved bench press body; an incline turns trunk and back pad together about the hip joint
rot0=D["root"]["rot"]; loc0=np.array(D["root"]["loc"]); HO=j("upperleg01.L")-R0; hip0=loc0+euler(rot0)@HO; TURN=euler((C["bench"],0,0)); hip1=hip0+[0,0,C.get("rise",.012 if C["bench"] else 0)]
ROT=r1([rot0[0]+C["bench"]+C.get("body",0),0,0]); LOC=r1(hip1-euler(ROT)@HO); there=lambda p:hip1+TURN@(np.array(p,float)-hip0); RO=C.get("rolls"); LEGS_={}
if C.get("floor"):   # flat on the floor, knees bent, feet flat: the body of the bench press, one pad height lower; floor = dict(foot = [x, m from the hip joint toward the feet], out = knee)
    F0=C["floor"]; hip1=hip1-[0,0,F0.get("down",.44)]; LOC=r1(hip1-euler(ROT)@HO); fy=hip1[1]-F0["foot"][1]; LEGS_=dict(feet={"L":{"at":r1([F0["foot"][0],fy,.074]),"rot":[0,0,8]}},knees={"L":r1([F0["out"],fy+.12,1.2])})
STAND=C.get("stand")
if STAND:   # no bench: the body, legs and trunk of a finished standing clip (27 Dec 2026)
    D=json.load(open(WT+"specs/"+STAND+".json"))["defaults"]; ROT=D["root"]["rot"]; LOC=D["root"]["loc"]; hip1=np.array(LOC)+HO
if RO:   # the legs over the rolls: knee and ankle joint
    a_,o_,s_=(math.radians(RO[k]) for k in("thigh","out","shin")); KNEE=hip1+np.linalg.norm(j("lowerleg01.L")-j("upperleg01.L"))*np.array([math.cos(a_)*math.sin(o_),-math.cos(a_)*math.cos(o_),math.sin(a_)]); ANK=KNEE+np.linalg.norm(j("foot.L")-j("lowerleg01.L"))*np.array([0,-math.sin(s_),-math.cos(s_)])
    LEGS_=dict(feet={"L":{"at":r1(ANK),"rot":[RO["foot"],0,8]}},knees={"L":r1(KNEE)}); print("knee",r1(KNEE,3),"ankle",r1(ANK,3))
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C.get("primary",["chest"]),"secondary":C["secondary"],"grip_fit":BP["grip_fit"],
 "props":{"bar":{**BP["props"]["bar"],"grip_x":0,"sleeve":C.get("sleeve",.42),**({"shaft":C["shaft"],"plates":[C["plate"]]} if "shaft" in C else {})}} if BAR else {f"db_{s}":{"type":"dumbbell","lead":True} for s in("L" if OTHER else "LR")},
 "camera":dict(BP["camera"],yaw=C["yaw"],pitch=C["pitch"]),"timing":{"fps":30,"keys":C["keys"]},"effort":{"start":0.0,"end":1.0},"check":{"move":C["move"]},"leg_solver":"direct",
 "defaults":{**D,"root":{"loc":LOC,"rot":ROT},"bones":{**D["bones"],**C.get("bones",{})},**LEGS_},**({"roll":C["roll"]} if "roll" in C else {}),"poses":{p:{"bones":copy.deepcopy(C[p]["bones"]),"lever":{}} for p in("start","end")} if OVER else {p:{"bones":{"clavicle.L":list(C["top" if p=="start" else "bottom"].get("clav",(0,0,0)))},"lever":{}} for p in("start","end")},"machine":{"parts":[]},"env":env}
def put():
    for k,v in C.get("set",{}).items():
        o=S; *p,l=k.split("."); [o:=o[int(x) if x.isdigit() else x] for x in p]; o[l]=v
if EZ: S["props"]["bar"]={"type":"ez_curl","lead":True,"grip_x":C["gx"],"slope":C["slope"],"shaft":.80,"sleeve":.17,"shaft_r":R,"plates":[.13],"plate_t":.04,**C["ez"]}
if OTHER:   # the empty right hand lies on the hip, as in curls.py; its place turns with the trunk
    HIPS=json.load(open(HERE+(C.get("hipfit","squats/hipfit.json")))); fit=HIPS["fit"]; S["grip_fit_R"]={k:fit[k] for k in("angles","c","axis")}; S["check"]["other_hand"]=OTHER; S["defaults"]["hands"]={**D["hands"],"R":{"lever":True,"axis":[1,0,0],"cock":round(HIPS["cock"],2)}}; [S["poses"][p]["bones"].update({"clavicle.R":[0,0,0]}) for p in("start","end") if any(S["poses"][p]["bones"].get("clavicle.L",[0]))]
    h_=pk.RP.HF; pk.RP.HF={**h_,**S["grip_fit_R"]}; FIT_=(*pk.RP.grasp(),pk.RP.HF); pk.RP.HF=h_; XR=euler(ROT); FREE=dict(way="line",at=r1(LOC+XR@np.array(HIPS["at"])),pivot=[0,0,0],pole=HIPS["pole"],handle=r1(XR@np.array(HIPS["handle"])))
if CUP:   # hand and dumbbell are one piece: the hand's grip line and its aim are fixed in the dumbbell's own frame (Z = up along the handle)
    CJ=json.load(open(HERE+"presses/cupup.json")); S["grip_fit"]=CJ["fit"]; h_=pk.RP.HF; pk.RP.HF={**h_,**{k:CJ["fit"][k] for k in("angles","c","axis")}}; FITC=(*pk.RP.grasp(),pk.RP.HF); pk.RP.HF=h_
    G_=np.array(CJ["rot"])@b.R[b.i["wrist.L"]][:3,:3]@FITC[0][:3,:3]; HOLD=np.array(CJ["point"]); S["props"]={"db":{"type":"goblet","lead":True,"hold":r1(HOLD),"cup":{"axis":r1(G_[:,0],5),"aim":r1(G_[:,1],5)}}}; S["defaults"]["hands"]={"L":{"lever":True,"axis":r1(G_[:,0],5),"aim":r1(G_[:,1],5)}}
    def dbM(lv): Rt=euler((lv["tilt"],0,0)); M=np.eye(4); M[:3,:3]=Rt@np.stack([[0,0,1.],[1,0,0],[0,1,0]],1); M[:3,3]=np.array(lv["at"])-Rt@HOLD; M[0,3]=0; return M
put(); K_=S["timing"]["keys"]; DF=S["defaults"]
def q_of(lv,w,free=False):
    ft=DF["feet"]["L"]; a,z=(S["poses"][p]["bones"] for p in("start","end")); q=dict(loc=LOC,rot=ROT,bones=dict(DF["bones"],**{k:mix(a.get(k,DF["bones"].get(k,[0,0,0])),z.get(k,DF["bones"].get(k,[0,0,0])),w) for k in {**a,**z}}),foot=ft["at"],frot=ft["rot"],knee=DF["knees"]["L"],bar=[lv["at"][0] if BAR else 0,*lv["at"][1:]],gx=S["props"]["bar"]["grip_x"] if BAR else lv["at"][0],pole=lv["pole"],axis=DF["hands"]["L"]["axis"])
    if CUP: Rt=euler((lv.get("tilt",0),0,0)); q["step"]=.6; q["fit"]=FITC; q["axis"],q["aim"]=((Rt@np.array(S["props"]["db"]["cup"][k])).tolist() for k in("axis","aim")); return q
    if not BAR: q["step"]=.6; q["axis"]=(TT.T@np.array(arc.handle(lv))).tolist()   # the hand follows the handle
    if EZ: q["step"]=.6; q["axis"]=(TT.T@np.array(arc.handle(lv))).tolist()
    if OTHER and any(DF["bones"].get("clavicle.L",[0])+S["poses"]["start"]["bones"].get("clavicle.L",[0])): q["oc"]=(0,0,0) if not free else q["bones"].get("clavicle.L",(0,0,0))
    if free: q["axis_w"]=lv["handle"]; q["fit"]=FIT_; q["cock"]=S["defaults"]["hands"]["R"]["cock"]; q["bones"]={k:v for k,v in q["bones"].items() if not k.startswith("clavicle")}   # the shoulder of the empty hand stays down
    return q
def barnow(lv): return {**S["props"]["bar"],**({"lie":arc.lie(lv)} if EZ else {})}
side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side if not(OTHER and k in("hand","arm")) else v for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]; TT=np.eye(3)
def solve():
    global TT
    L1=np.linalg.norm(j("lowerarm01.L")-j("upperarm01.L")); way="line" if PRESS else "swing"
    for nm_,w in(("end",1.),("start",0.)):
        c=C["top" if nm_=="start" else "bottom"]; h=C["handle"]
        lv0=dict(way=way,at=[.35,hip1[1]+.4,1.1],pivot=[0,0,0],pole=[.8,0,-.5],handle=list(map(float,h)))
        if BAR: S["props"]["bar"]["grip_x"]=S["props"]["bar"]["grip_x"] or .36
        P=pose(q_of(lv0,w))[0]; TT=torso()[0]; Sh=b.head("upperarm01.L").copy(); z=TT[:,2]; n=TT[:,1]*(1 if TT[2,1]>0 else -1)
        a=(P-Sh)@z; m=part["trunk"]&(a>-.16)&(a<0)&(np.abs(P[:,0])<.20); chest=float(((P[m]-Sh)@n).max()); TRK=P[part["trunk"]]
        def lv(at,pole,world=False): return dict(way=way,at=r1(at),pivot=r1(Sh),pole=r1(TT.T@np.array(pole,float) if world else pole),**({} if BAR else {"handle":r1(h)}),**({"bow":C["bow"]} if "bow" in C else {}))
        def bent(mk,lo,hi,want):   # the reach that gives this bend of the elbow
            for _ in range(18):
                m_=(lo+hi)/2; I=bones_only(q_of(mk(m_),w))[1]; lo,hi=(m_,hi) if I["elbow"]>want and I["hand_mm"]<1.5 else (lo,m_)
            return mk(lo)
        if PRESS and nm_=="end":
            f=un(np.array([math.tan(math.radians(c["tilt"])),-math.tan(math.radians(c["lean"])),1.])); r=.3695
            H_=Sh-z*c["feet"]+n*(chest+c.get("over",0))
            if BAR:   # the bar comes down along the trunk's normal until it is 2 mm in the skin
                at_=lambda t:Sh-z*c["feet"]+n*t; H_=at_(next(t for t in np.arange(.30,0,-.0005) if BG.shaft(TRK,at_(t),R).min()<-.0015))
            if "x" in c: H_[0]=c["x"]; v=lv(H_,c["pole"])
            for _ in range(6 if "x" not in c else 0):
                E=H_-r*f; dy=np.linalg.norm((E-Sh)[1:]); assert dy<L1,f"the forearm cannot stand there: elbow {dy:.3f} from the shoulder's line, upper arm {L1:.3f}"
                E[0]=Sh[0]+math.sqrt(L1*L1-dy*dy); H=E+r*f; H[1:]=H_[1:]
                if BAR: S["props"]["bar"]["grip_x"]=round(float(H[0]),4)
                u=un(H-Sh); v=lv([0,*H[1:]] if BAR else H,un((E-Sh)-u*((E-Sh)@u)),True); I=bones_only(q_of(v,w))[1]; r=float(np.linalg.norm(H-np.array(b.head("lowerarm01.L"))))
        elif PRESS:
            gx=S["props"]["bar"]["grip_x"] if BAR else c["x"]; v=bent(lambda t:lv([0 if BAR else gx,Sh[1]-c["fwd"],Sh[2]+t],c["pole"]),.45,.70,c["bend"])
        else:
            if nm_=="end": e,o=math.radians(c["up"]),math.radians(c["feet"]); u=np.array([math.cos(e)*math.cos(o),-math.cos(e)*math.sin(o),math.sin(e)]); mk=lambda t:lv(Sh+t*u,c["pole"])
            else: mk=lambda t:lv([c["x"],Sh[1]-c["fwd"],Sh[2]+math.sqrt(t*t-(c["x"]-Sh[0])**2-c["fwd"]**2)],c["pole"])
            v=bent(mk,.45,.70,C["bend"])
        S["poses"][nm_]["lever"]=v; I=bones_only(q_of(v,w))[1]
        print("solved",nm_,{k:I[k] for k in("elbow","wrist","twist","hand_mm","from_side","fore_off_vertical")},"uptwist",round(uptwist()),"hand",v["at"],"grip",S["props"]["bar"]["grip_x"] if BAR else "","S",r1(Sh,3),"E",I["E"])
def way_(e,p): e,p=math.radians(e),math.radians(p); return np.array([math.sin(e)*math.cos(p),-math.sin(e)*math.sin(p),-math.cos(e)])
def solve_over():   # the poses of an overhead press, as in shoulders.py
    global TT
    L1=np.linalg.norm(j("lowerarm01.L")-j("upperarm01.L"))
    if BAR: S["props"]["bar"]["grip_x"]=C["gx"]
    for nm_,w in(("start",0.),("end",1.)):
        c=C[nm_]; bones_only(q_of(dict(way="line",at=[.35,hip1[1]-.2,1.2],pivot=[0,0,0],pole=[.8,0,-.5],handle=[-1.,0,0]),w)); TT=torso()[0]; Sh=b.head("upperarm01.L").copy()
        def lv(at,pole,h=None): return dict(way="line",at=r1(at),pivot=r1(Sh),pole=r1(TT.T@np.array(pole,float)),**({} if BAR else {"turn":c["turn"]} if "turn" in c else {"handle":r1(h)}),**({"bow":C["bow"]} if "bow" in C else {}))
        ask=lambda v:q_of(arc.swing(v,v,0),w)
        if BAR and "up" in c: v=lv([0,Sh[1]-c["fwd"],Sh[2]+c["up"]],c["pole"])
        elif "bend" in c:
            u=way_(*c["hand"]) if not BAR else 0; h=None if BAR or "turn" in c else np.array(c["handle"],float); h=h if h is None else un(h-u*(h@u)); mk=(lambda t:lv([0,Sh[1]-c["fwd"],Sh[2]+t],c["pole"])) if BAR else (lambda t:lv(Sh+t*u,c["pole"],h)); lo,hi=.40,.72
            for _ in range(18): m_=(lo+hi)/2; I=bones_only(ask(mk(m_)))[1]; lo,hi=(m_,hi) if I["elbow"]>c["bend"] and I["hand_mm"]<1 else (lo,m_)
            v=mk(lo)
        else:
            up,fo=way_(*c["arm"]),way_(*c["fore"]); E=Sh+L1*up; h=None if "turn" in c else un(np.array(c["handle"],float)-fo*(np.array(c["handle"],float)@fo)); mk=lambda r:lv(E+r*fo,un(up-un(E+r*fo-Sh)*(up@un(E+r*fo-Sh))),h)
            def off(r): bones_only(ask(mk(r))); return np.linalg.norm(b.head("lowerarm01.L")-E)
            v=mk(min(np.arange(.30,.40,.001),key=off))
        S["poses"][nm_]["lever"]=v; I=bones_only(ask(v))[1]
        print("solved",nm_,{k:I[k] for k in("elbow","wrist","twist","hand_mm","axis_off","fore_off_vertical")},"uptwist",round(uptwist()),"hand",v["at"],"S",r1(Sh,3),"E",I["E"])
def solve_cup():   # as solve_ext, but the hand is a palm under the plate: its distance to the elbow changes a little with the wrist, so each end is solved for itself
    global TT
    L1=np.linalg.norm(j("lowerarm01.L")-j("upperarm01.L")); gx=float(HOLD[0])
    bones_only(q_of(dict(way="swing",at=[gx,hip1[1]+.4,1.1],pivot=[0,0,0],pole=[.8,0,-.5],tilt=0),0.)); TT=torso()[0]; Sh=b.head("upperarm01.L").copy()
    for nm_,w in(("start",0.),("end",1.)):
        c=C["top" if nm_=="start" else "bottom"]; a_,o_=map(math.radians,c["arm"]); u=un([math.tan(o_),math.sin(a_),math.cos(a_)]); E=Sh+L1*u; t=a_+math.radians(c["bend"]); mk=lambda r:dict(way="swing",at=[gx,E[1]+r*math.sin(t),E[2]+r*math.cos(t)],pivot=[gx,*E[1:]],pole=(TT.T@u).tolist(),tilt=c["tilt"])
        def off(r): I=bones_only(q_of(mk(r),w))[1]; return np.linalg.norm(b.head("lowerarm01.L")-E)+max(0,I["hand_mm"]-1)*.01
        r=min(np.arange(.16,.36,.002),key=off); r=min(np.arange(r-.002,r+.0021,.0004),key=off); v={k:r1(x,5) if isinstance(x,list) else x for k,x in mk(r).items()}; I=bones_only(q_of(v,w))[1]
        v.update({"pivot":r1([gx,*Sh[1:]],5)} if C.get("round")=="shoulder" else {}); S["poses"][nm_]["lever"]=v; print("solved",nm_,"elbow off",round(off(r)*1000,1),{k:I[k] for k in("elbow","wrist","twist","hand_mm")},"uptwist",round(uptwist()),"hand",v["at"],"r",round(float(r),4),"S",r1(Sh,3),"E",I["E"])
def solve_ext():   # the elbow joint stands still, the hand goes round it in one upright plane, front to back
    global TT
    L1=np.linalg.norm(j("lowerarm01.L")-j("upperarm01.L")); a_,o_=map(math.radians,C["arm"])
    if BAR: S["props"]["bar"]["grip_x"]=.25 if not EZ else C["gx"]
    bones_only(q_of(dict(way="swing",at=[.25,hip1[1]+.4,1.1],pivot=[0,0,0],pole=[.8,0,-.5],palm=90),0.)); TT=torso()[0]; Sh=b.head("upperarm01.L").copy(); u=un([math.tan(o_),math.sin(a_),math.cos(a_)]); E=Sh+L1*u; gx=E[0]+C.get("wide",0) if not EZ else C["gx"]; r=.3695
    if BAR: S["props"]["bar"]["grip_x"]=round(float(gx),4)
    for nm_,w in(("start",0.),("end",1.)):
        if "arm" in C["top" if nm_=="start" else "bottom"]: a_,o_=map(math.radians,C["top" if nm_=="start" else "bottom"]["arm"]); u=un([math.tan(o_),math.sin(a_),math.cos(a_)]); E=Sh+L1*u   # the upper arm moves too (pullover, behind the head)
        for _ in range(6 if nm_=="start" else 1):   # one distance elbow - hand for the whole way
            t=a_+math.radians(C["top" if nm_=="start" else "bottom"]["bend"]); at=[0 if BAR else gx,E[1]+r*math.sin(t),E[2]+r*math.cos(t)]; v=dict(way="swing",at=r1(at,5),pivot=r1([0 if BAR else gx,*E[1:]],5),pole=r1(TT.T@np.array(C["top" if nm_=="start" else "bottom"].get("pole",u),float)),**({"palm":C["palm"]} if EZ else {} if BAR else {"palm":90})); I=bones_only(q_of(v,w))[1]; C.get("round")=="shoulder" and v.update(pivot=r1([0,*Sh[1:]],5))
            if nm_=="start": r=float(np.hypot(*(np.array(at)-b.head("lowerarm01.L"))[1:]))if I["hand_mm"]<5 else r-.003
        S["poses"][nm_]["lever"]=v; print("solved",nm_,{k:I[k] for k in("elbow","wrist","twist","hand_mm","axis_off")},"uptwist",round(uptwist()),"hand",v["at"],"r",round(r,4),"grip",round(float(gx),4),"S",r1(Sh,3),"E",I["E"])
solve_cup() if CUP else solve_ext() if EXT else solve_over() if OVER else solve()
if OTHER:
    bones_only(q_of(lever_:=S["poses"]["start"]["lever"],0.)); FREE["pivot"]=r1(b.head("upperarm01.L")); FREE["pole"]=pk.rest_pole(FREE["pole"]); [S["poses"][p]["lever"].update(R=dict(FREE)) for p in("start","end")]
def lever(w): return arc.swing(S["poses"]["start"]["lever"],S["poses"]["end"]["lever"],w)
def q_at(w): return q_of(lever(w),w)
if "skin" in ARGV: np.save(HERE+"presses/sit.npy",(pose(q_at(0))[0]-LOC)@euler(ROT)+pk.R0); print("skin saved"); sys.exit()   # the body of this pose in the frame of the root, for hipfit_lying.py sit
# ---- the bench: our own; the approved flat pad, or the same pad turned with the body plus a seat
def bench():
    box=lambda n,s,at,mat="frame",**k:dict(name=n,shape="box",size=r1(s),at=r1(at),mat=mat,**k); OLD=BP["machine"]["parts"]; pad=OLD[0]; deg=C["bench"]; top=S["poses"]["start"]["lever"]["at"]
    if C.get("floor") or STAND: return []
    if not deg:
        P_=[dict(p,name=n) for p,n in zip(OLD[:6],("back pad","pad board","beam","front post","rear post","front floor bar"))]+[box("rear floor bar",[.44,.07,.06],[0,.94,.03])]; yb=.94
        if C.get("end"):   # a shorter bench: the pad ends here (y), just past the head, so a weight can go down behind it
            d_=1.03-C["end"]
            for p in P_:
                if p["name"] in("back pad","pad board","beam"): p.update(size=r1([p["size"][0],p["size"][1]-d_,p["size"][2]]),at=r1([0,p["at"][1]-d_/2,p["at"][2]+C.get("padup",0)]))
                elif p["name"].startswith("rear"): p.update(at=r1([0,p["at"][1]-d_,p["at"][2]]))
            yb-=d_
    elif RO:   # a pad that falls toward the head, a roll under the knees and one in front of the ankles
        n=TURN@np.array([0,0,1.]); L_=TURN@np.array([0,1.,0]); wd,l,th=pad["size"]; mid=there(pad["at"]); Q=pose(q_at(0))[0][part["leg"]]; un0=lambda v:un(np.array([0,*v[1:]])); up_=un0(KNEE-ANK)
        def roll_at(c,d,r,h): return next(q for q in (np.array([0,*(c+d*t)[1:]]) for t in np.arange(.01,.25,.0005)) if BG.cyl(Q,M4([0,0,90],q),(r,2*h)).min()>-.004)
        r,h=RO["knee"]; ck=roll_at(KNEE,un(un0(hip1-KNEE)-up_),r,h); r2,h2,o2=RO["ankle"]; ca=roll_at(ANK+up_*o2,np.array([0,-up_[2],up_[1]]),r2,h2); roll=lambda k,q,r,h:dict(name=k,shape="cyl",size=[r,2*h],at=r1(q),rot=[0,0,90],mat="pad",role=k)
        lo=max(-l/2,float((ck-mid)@L_)+r+.02); pm=mid+L_*(lo+l/2)/2; pl=l/2-lo; z_=mid+L_*l*.27-n*(th/2+.02); a=mid+L_*(lo+.16)-n*(th/2+.02); yb=float(z_[1]) if not C.get("rack") else top[1]+.20
        P_=[box("back pad",[wd,pl,th],pm,"pad",rot=[deg,0,0],role="pad"),box("pad board",[.18,pl-.12,.02],pm-n*(th/2+.01),rot=[deg,0,0]),roll("knee roll",ck,r,h),roll("ankle roll",ca,r2,h2),
            box("leg post",[.05,.05,ck[2]-.06],[0,ck[1],(ck[2]+.06)/2]),box("ankle arm",[.05,abs(ck[1]-ca[1]),.05],[0,(ck[1]+ca[1])/2,ca[2]]),box("front post",[.06,.06,a[2]-.09],[0,a[1],(a[2]+.10)/2]),box("rear post",[.06,.06,z_[2]-.08],[0,z_[1],(z_[2]+.10)/2]),
            box("beam",[.07,yb-ck[1],.06],[0,(ck[1]+yb)/2,.08]),box("front floor bar",[.44,.07,.06],[0,ck[1],.03]),box("rear floor bar",[1.10 if C.get("rack") else .44,.07,.06],[0,yb,.03])]
    else:
        n=TURN@np.array([0,0,1.]); L_=TURN@np.array([0,1.,0]); th=pad["size"][2]; wd=C.get("padw",pad["size"][0]); face=there([0,pad["at"][1],pad["at"][2]+th/2]); far=there([0,pad["at"][1]+pad["size"][1]/2-C.get("cut",0),pad["at"][2]+th/2])
        e=math.radians(C["seat"]); m=np.array([0,math.sin(e),math.cos(e)]); W_=np.array([0,-math.cos(e),math.sin(e)]); ls=C["long"]; Q=pose(q_at(0))[0]; q=Q[part["trunk"]|part["leg"]]; face=face+n*C.get("padin",.0015); os_=float((q@m)[q[:,1]>hip1[1]-ls+.06].min())
        for _ in range(6): C0=np.array([0,*np.linalg.solve(np.array([n[1:],m[1:]]),[float(face@n),os_])]); os_+=float(BG.box(q,M4([-C["seat"],0,0],C0+W_*ls/2-m*th/2),[wd+.03,ls,th]).min())+.003   # the seat comes up until it lies on the skin, 3 mm pressed in
        lb=float((far-C0)@L_); gap=.012
        if "padtop" in C: pose(q_at(0)); lb=float((b.head("upperarm01.L")-C0)@L_)+C["padtop"]; far=C0+L_*lb
        P_=[box("back pad",[wd,lb-gap,th],C0+L_*(lb+gap)/2-n*th/2,"pad",rot=[deg,0,0],role="pad"),box("seat",[wd+.03,ls,th],C0+W_*ls/2-m*th/2,"pad",rot=[-C["seat"],0,0],role="seat"),
            box("pad board",[.18,lb-.16,.02],C0+L_*(lb/2+.03)-n*(th+.01),rot=[deg,0,0]),box("seat board",[.18,ls-.08,.02],C0+W_*ls/2-m*(th+.01),rot=[-C["seat"],0,0])]
        a=C0+W_*ls*.55-m*(th+.02); z_=C0+L_*lb*.62-n*(th+.02); y0=float((C0+W_*ls)[1])+.02; yb=float(far[1])-.02 if not C.get("rack") else top[1]+(.20 if not OVER else C["racky"])
        if deg>60 and not C.get("rack"): yb=z_[1]+.16   # an upright pad: the rear foot stands well behind the post
        P_+=[box("front post",[.06,.06,a[2]-.09],[0,a[1],(a[2]+.10)/2]),box("rear post",[.06,.06,z_[2]-.08],[0,z_[1],(z_[2]+.10)/2]),box("beam",[.07,yb-y0,.06],[0,(y0+yb)/2,.08]),box("front floor bar",[.44,.07,.06],[0,y0+.05,.03]),box("rear floor bar",[1.10 if C.get("rack") else .44,.07,.06],[0,yb,.03])]
    if C.get("rack"):
        H0=top[2]-.10 if not OVER else C["rackz"]; x_=C.get("rackx",.52); P_+=[box("upright",[.05,.06,H0],[x_,yb,H0/2+.03],mirror=True),box("hook",[.05,.10,.025],[x_,yb-.07,H0-.02],mirror=True),box("hook lip",[.05,.02,.07],[x_,yb-.11,H0+.01],mirror=True)]
    return P_
PARTS=S["machine"]["parts"]=bench(); put()
THINGS=[(p["name"],p.get("role",""),M4((lambda r:(r[0],s*r[1],s*r[2]))(p.get("rot",(0,0,0))),np.array(p["at"],float)*[s,1,1]),p["size"]) for p in PARTS for s in((1,-1) if p.get("mirror") else(1,))]
if C.get("floor") or STAND: THINGS=[("floor","pad",M4([0,0,0],[0,0,-.05]),[4.,4.,.1])]
z0=REST[:,2]; HZ=.988-.25; CLOTH=(LEG&isb|part["trunk"])&side&(z0<1.103)&(z0>HZ); COFF=.0065+.016*np.clip((1.008-z0)/.27,0,1)**.8   # the shorts stand off the skin
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e=int(round([k[0] for k in K_ if k[1]=="end"][0]*30)); fr=sorted({*range(0,n,stp),e}); sets=BG.arm_sets(REST,b.F,np.where(isb,nm,"")); sR=BG.arm_sets(REST,b.F,np.where(isb,nm,""),"R") if OTHER else None; seen={}; rows=[]; skin=[]; mir=np.diag([-1.,1,1,1])
    for f in fr:
        w=round(depth(f/30),6)
        if w not in seen:
            lv=lever(w); q=q_at(w); qo=q_of(FREE,w,True) if OTHER else {}; q.update({"right_arm":{k:qo[k] for k in("bar","gx","pole","axis","axis_w","fit","cock","bones")}} if OTHER else {}); P,I=pose(q); h=b.head; J=dict(L=[h(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(q["bar"])+[q["gx"],0,0]],**({"R":[h(x) for x in("upperarm01.R","lowerarm01.R","wrist.R")]+[np.array(qo["bar"])+[-qo["gx"],0,0]]} if OTHER else {})); tw=uptwist(); P=bighead(P); M=None if BAR else dbM(lv); sh=J["L"][0]; ro=h("root")
            if not rows: near=lambda c,d:np.linalg.norm(P[:,1:]-c[1:],axis=1)<d; part["hips"]=part["trunk"]&near(ro,.11)&(np.abs(P[:,0])<.14); part["back"]=part["trunk"]&near(sh,.24)
            r=BG.bench_frame(P,b.F,part,fg if BAR else {"L":{k:v for k,v in fg.items() if not(CUP and k=="1")}},FT,h("foot.L"),DF["feet"]["L"]["rot"][2],{"L":sets,**({"R":sR} if OTHER else {})},J,(h("spine05"),h("neck01")),THINGS,**(dict(bar=barnow(lv),c=q["bar"]) if BAR else dict(weights={"L":M})))
            if OTHER: r.update(BG.free_hands(P,b.F,REST,np.where(isb,nm,""),(-1,))); r.update({k:I[k] for k in("hand_mm_R","wrist_R","twist_R")})
            if CUP: v_=[BG.weight(P[i],M) for i in fg.values()]; g_={k:float(x.min()) for k,x in zip(fg,v_)}; r["finger_gap"]=max(x for k,x in g_.items() if k!="1"); r["finger_in"]=-min(g_.values()); r["plate_body"]=min(r["plate_body"],-r["finger_in"])
            if not BAR and not ONE: r["two_weights"]=float(BG.weight(BG.weight_points(M),mir@M@mir).min())
            S_,E_,W_=[np.array(x) for x in J["L"][:3]]; r["fore_in"]=float(np.degrees(np.arctan2(E_[0]-W_[0],W_[2]-E_[2]))); r["el_fwd"]=float(np.degrees(np.arctan2(S_[1]-E_[1],E_[0]-S_[0])))   # 31 Dec 2026 (look 12): forearm leans in seen from the front (deg), elbow in front of the shoulder line (deg)
            r.update(cloth=float(((BG.shaft(P,q["bar"],R) if BAR else BG.weight(P,M))-COFF)[CLOTH].min()),uptwist=tw,**{k:I[k] for k in("hand_mm","axis_off","wrist","twist","ankle_mm")}); seen[w]=(r,P[isb])
        rows.append(seen[w][0]); skin.append(seen[w][1])
    mx=lambda k:max(r[k] for r in rows); mn=lambda k:min(r[k] for r in rows); two=lambda k:(round(mn(k),4),round(mx(k),4)); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); big=stp==1
    if big: loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))
    else: jump=0.; print("coarse run: 'no jump' and the steps of the twist are not measured")
    T_={}; [T_.__setitem__(p1,round(T_.get(p1,0)+t1-t0,3)) for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]) if p0!=p1]
    if "head" in ARGV: print("solved head per frame",[(f,round(1000*r["bar_head"])) for f,r in zip(fr,rows)])
    ch=BG.bench_checks(rows,0,fr.index(e),jump,T_["end"],T_["start"],C["move"],bar=BAR,sides="L")+(BG.other_hand_checks(rows,OTHER)+[("empty hand misses its place (mm)",mx("hand_mm_R"),mx("hand_mm_R")<4)] if OTHER else [])+[("upper back to the pad",two("pad_back"),-.008<mn("pad_back") and mx("pad_back")<.002),("hips to the pad",two("pad_hips"),-.008<mn("pad_hips") and mx("pad_hips")<(.008 if C.get("floor") else .002)),("skin of the head to the pad (hair between)",two("pad_head"),.002<mn("pad_head") and (mx("pad_head")<.012 or OVER or C["bench"]>60)),("arm and hand to the pad",mn("pad_arm"),mn("pad_arm")>(.005 if not C.get("floor") else -.004)),
      ("hands on the bar (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off the handle (deg)",mx("axis_off"),abs(mx("axis_off")-(abs(C["slope"]) if EZ else 0))<3 or not BAR),("fingers off the bar",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the bar",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",mx("wrist"),mx("wrist")<(80 if CUP else 25)),("bar or dumbbell to the shorts",mn("cloth"),mn("cloth")>.002),
      ("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8 or not big),("KIT ONLY upper-arm twist",two("uptwist"),max(abs(r["uptwist"]) for r in rows)<75),("KIT ONLY forearm twist",two("twist"),max(abs(r["twist"]) for r in rows)<90),("KIT ONLY forearm twist, step",step("twist"),step("twist")<12 or not big),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
    if STAND: ch=[c for c in ch if not any(t in c[0] for t in(" pad"," bench"))]
    ch+=BG.camera_checks(S)
    for n_,v,ok in ch:
        if not ok or "all" in opt or big: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    if OVER: n_=fr.index(e)+1; print("INFO forearm leans in, deg, start to top",[round(r["fore_in"]) for r in rows[:n_:max(1,n_//8)]],"elbow in front of the shoulder line, deg",[round(r["el_fwd"]) for r in rows[:n_:max(1,n_//8)]])
    print(len(rows),"frames,",len(seen),"different;",sum(not c[2] for c in ch),"of",len(ch),"checks fail"); return rows
def scene(body,w):
    lv=lever(w); q=q_at(w); Q,col=body(bighead(pose(q)[0])); Q2,c2=(body(bighead(pose(q_of(FREE,w,True))[0]))[0],np.where(col[:,:1]!=75,np.array([232,230,228.]),col)) if OTHER else (Q,col); o=[(Q,col),((Q2*[-1,1,1])[:,::-1],c2)]
    if not BAR: o+=[(q_*[m,1,1],c_) for m in((1,) if ONE else (1,-1)) for q_,c_ in dumbbell(dbM(lv))]
    return o+(bar_(q["bar"],barnow(lv)) if BAR else [])+draw_parts(PARTS)
def fit(y,p,items):   # the clip's own frame: everything in the picture on every frame
    c,r,u=K.cam(y,p); V=np.concatenate([q.reshape(-1,3) for i in items for q,_ in i]); a,z=V@r,V@u; return r*(a.min()+a.max())/2+u*(z.min()+z.max())/2,max(np.ptp(a),np.ptp(z))/.9
def sketch(out,yaws,px=560,pit=None):
    body=painted(3); p=pit or S["camera"]["pitch"]; it=[scene(body,w) for w in((0,1) if yaws else(0,.5,1))]
    if yaws: rows=[np.hstack([K.draw(i,y,p,*fit(y,p,it),400) for y in yaws]) for i in it]
    else:
        y=S["camera"]["yaw"]; m,sp=fit(y,p,it); pose(q_at(0)); z=b.head("upperarm01.L")*[0,1,1]+[.06,-.05,.08]; rows=[np.hstack([K.draw(i,y,p,m,sp,px) for i in it]),np.hstack([K.draw(i,y,p,z,.95,px) for i in it]),np.hstack([K.draw(it[0],90,4,*fit(90,4,it),px),K.draw(it[2],90,4,*fit(90,4,it),px),K.draw(it[2],0,14,*fit(0,14,it),px)])]; print("picture span",round(sp,2))
    K.cv2.imwrite(out,np.vstack(rows))
def seen(yaws,pitches):
    """picture points of strong / light orange in the clip's own frame (480 wide), start and bottom"""
    body=painted(2); it=[scene(body,w) for w in(0,1)]
    for y in yaws:
        for p in pitches:
            o=[]; m,sp=fit(y,p,it)
            for i in it: g=K.draw(i,y,p,m,sp,480)[:,:,:3].astype(int); B_,R_=g[...,0],g[...,2]; h=(R_-B_)/np.maximum(R_,1); o+=[int((h>.7).sum()),int(((h>.3)&(h<=.7)).sum())]
            print("SEEN yaw",y,"pitch",p,"top strong/light",o[:2],"bottom",o[2:],"span",round(sp,2))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"presses",exist_ok=True); ints=lambda t:[int(x) for x in t.split(",")]
    if "dry" not in opt and not __import__("lockrecipe").held(KEY,ARGV): open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "trace" in opt:
        for w in(0,.15,.3,.5,.7,.85,1): q=q_at(w); I=bones_only(q)[1]; W_=b.head("wrist.L"); E=np.array(I["E"]); d=W_-E; print(w,"hand",r1([q["gx"],*q["bar"][1:]],3),"elbow",r1(E,3),"forearm out/feet",[round(math.degrees(math.atan2(x,d[2]))) for x in(d[0],-d[1])],"bend",I["elbow"],"side",I["from_side"],"uptwist",round(uptwist()),"twist",I["twist"],"wrist",I["wrist"])
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: a,_,z=opt["yaws"].partition(":"); sketch(HERE+f"presses/{KEY}-yaws.png",ints(a),pit=int(z) if z else None)
    if "seen" in opt: a,_,z=opt["seen"].partition(":"); seen(ints(a),ints(z) if z else [S["camera"]["pitch"]])
    if "sketch" in opt: sketch(HERE+f"presses/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
