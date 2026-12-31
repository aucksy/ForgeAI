"""pulleys.py <key> [check[=step]] [sketch] [yaws=a,b,..] [pitch=p] [seen=yaws] [dry]: standing cable moves with one handle and one cable for EACH hand (prop "stirrup") or with a rope (27 Dec 2026).
Writes specs/<key>.json (not with "dry"), measures with the cloud's own lines (bar_gaps.py pulley_frame + pulley_checks), draws pulleys/<key>.png. Drawing parts come from curls.py.
A RELATIVE = CH[key] = dict(base=..., only what differs). All values of a hand are left-hand values in the ROOM (x out to the left, y back, z up), angles in degrees:
  wheel = where the cable meets its wheel (x below 0 = the cable crosses to the other side); wheel_R = the right hand's, when it is not the same;
  start / end = dict(hand=(up from hanging, forward from straight out to the side) seen from the shoulder joint, bend = elbow, pole = where the elbow points, handle = where the thumb end points)
     or meet=(x off the middle, up over the shoulder joint) with bend: the hand's place forward is solved; or at=(x, forward, up) against the shoulder joint (no bend);
     R = {...} what differs for the right hand; bones = clavicle, neck, head; square = share the grip is made square to the line shoulder - hand (1)
  way = "swing" round the shoulder joint or "line" (+ bow); lean = trunk forward; root = (y, z) of the hips; feet = left (x, y, toe), back = right foot (split stance, both soles flat);
  one=True: only the left hand works, the right hand rests on the hip and stays white; rope = dict(length, up, low, below) = a rope in place of the handles, wheel then (0, y, z);
  towers = "LR" / "L" / "R" which towers stand there; stack = (x, y) shift of the plates off the post; set = {"dotted.path": value} for the rest."""
import sys,os,json,copy,time,re,math
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; OUT=HERE+"pulleys/"
cl=lambda y,z:{"clavicle.L":[0,y,z]}
K3=[[0,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]
CH={
 "cable_fly":dict(name="Cable Fly",move="fly_high",way="swing",primary=["chest"],secondary=["front_delts"],yaw=8,pitch=7,wheel=(1.1,0,1.95),lean=12,root=(.02,.955),feet=(.12,-.17,8),back=(.14,.19,14),
   start=dict(hand=(92,2),bend=22,pole=(.1,.9,-.35),handle=(0,-.8,.55),bones=cl(0,3)),end=dict(meet=(.06,-.15),bend=22,pole=(1,.1,-.3),handle=(-.25,.1,1),bones=cl(0,0))),
 "low_to_high_cable_fly":dict(base="cable_fly",name="Low-to-High Cable Fly",move="fly_low",wheel=(1.1,.05,.2),lean=7,root=(.01,.957),
   start=dict(hand=(36,3),bend=20,pole=(.3,.9,-.2),handle=(.75,-.6,.4),bones=cl(0,0)),end=dict(meet=(.064,-.06),bend=22,pole=(.8,.1,-.7),handle=(.42,-.12,.85),bones=cl(0,3))),
 "single_arm_cable_fly":dict(base="cable_fly",name="Single-Arm Cable Fly",move="fly_one",one=True,wheel=(1.15,0,1.38),lean=0,root=(0,.965),feet=(.13,-.02,10),back=None,yaw=12,
   start=dict(hand=(90,2),bend=20,pole=(.1,.6,-.8),handle=(0,-.1,1),bones=cl(0,2)),end=dict(meet=(-.07,-.07),bend=24,pole=(1,.1,-.4),handle=(0,-.1,1),bones=cl(0,0))),
 "cable_lateral_raise":dict(name="Cable Lateral Raise",move="raise_cross",way="swing",primary=["side_delts"],secondary=["traps"],yaw=22,pitch=20,env={"FA_TRAPS":"1"},wheel=(-1.15,-.26,.2),wheel_R=(-1.15,-.52,.2),lean=0,root=(0,.965),feet=(.12,-.02,10),
   start=dict(hand=(22,108),bend=18,pole=(.6,.8,.1),handle=(-.25,-1,0),bones=cl(0,0),R=dict(hand=(30,107))),end=dict(hand=(88,14),bend=16,pole=(.1,.9,.5),handle=(.1,-1,0),bones=cl(0,4))),
 "single_arm_cable_lateral_raise":dict(base="cable_lateral_raise",name="Single-Arm Cable Lateral Raise",move="raise_cross_one",one=True,wheel=(-1.15,-.30,.2),wheel_R=None,start=dict(R=None)),
 "face_pull":dict(name="Face Pull",move="face_pull",way="line",primary=["rear_delts"],secondary=["upper_back","traps"],yaw=145,pitch=18,env={"FA_FRONT":None,"FA_SIDE":None,"FA_RDELT":"1","FA_TRAPS":"1"},stack=(0,-.17),wheel=(0,-1.45,1.58),rope=dict(length=.40,below=True,up=.07,low=.05),lean=-3,root=(.02,.96),feet=(.13,-.02,8),
   start=dict(at=(.06,.568,.224),pole=(1,.3,-1),handle=(0,.5,.866),bones=cl(0,0)),end=dict(at=(.27,.10,.224),pole=(1,.2,.3),handle=(0,.707,.707),bones=cl(0,3))),
 "cable_rear_delt_fly":dict(name="Cable Rear Delt Fly",move="rear_fly",way="swing",primary=["rear_delts"],secondary=["upper_back"],yaw=150,pitch=18,env={"FA_FRONT":None,"FA_SIDE":None,"FA_RDELT":"1"},wheel=(-1.15,-.80,1.40),wheel_R=(-1.15,-.80,1.54),lift0=.06,lean=0,root=(0,.965),feet=(.13,-.02,10),
   start=dict(meet=(-.08,-.12),bend=22,pole=(1,.2,-.4),handle=(0,-.1,1),bones=cl(0,0),R=dict(meet=(-.08,.09))),end=dict(hand=(90,0),bend=18,pole=(.1,.8,-.6),handle=(0,-.1,1),bones=cl(0,2))),
 "cable_front_raise":dict(name="Cable Front Raise",move="raise_rope",way="swing",primary=["front_delts"],secondary=["chest"],yaw=35,pitch=14,wheel=(0,.40,.12),rope=dict(length=.40,below=True,up=.07,low=.05),lean=3,root=(.0,.95),feet=(.23,-.02,16),
   start=dict(meet=(.055,-.54),bend=12,pole=(1,.6,0),handle=(0,-1,.1),bones=cl(0,0)),end=dict(meet=(.07,-.02),bend=12,pole=(1,.2,-.5),handle=(0,-.1,1),bones=cl(0,2))),
 "single_arm_cable_front_raise":dict(name="Single-Arm Cable Front Raise",move="raise_front_one",way="swing",one=True,primary=["front_delts"],secondary=["chest"],yaw=35,pitch=14,wheel=(.34,.62,.15),lean=0,root=(0,.965),feet=(.12,-.02,10),
   start=dict(hand=(14,15),bend=16,pole=(.5,.9,0),handle=(-1,-.2,0),bones=cl(0,0)),end=dict(meet=(.17,.045),bend=14,pole=(.8,.2,-.6),handle=(-1,0,0),bones=cl(0,2))),
 "single_arm_cable_reverse_fly":dict(base="cable_rear_delt_fly",name="Single-Arm Cable Reverse Fly",move="rear_fly_one",one=True,wheel=(-1.15,-.75,1.42),wheel_R=None,start=dict(meet=(-.10,-.05),R=None)),
 "single_arm_cable_curl":dict(name="Single-Arm Cable Curl",move="elbow_curl_one",way="swing",one=True,primary=["biceps"],secondary=["forearms"],yaw=57,pitch=10,stack=(0,-.17),env={"FA_FORE":"1","FA_FRONT":None,"FA_SHAPES":None},wheel=(.24,-.62,.15),lean=0,root=(0,.965),feet=(.12,-.02,10),
   start=dict(arm=(2,8),bend=17,handle=(1,0,0),bones=cl(0,0)),end=dict(arm=(12,8),bend=122,handle=(1,0,0),bones=cl(0,0))),
 "single_arm_cable_pushdown":dict(name="Single-Arm Cable Pushdown",move="elbow_push_one",way="swing",one=True,primary=["triceps"],secondary=[],yaw=130,pitch=12,env={"FA_TRI":"1"},stack=(0,-.17),wheel=(.24,-.95,1.90),lean=7,root=(.05,.96),feet=(.12,-.02,10),
   start=dict(arm=(12,6),bend=95,handle=(-1,0,0),bones=cl(0,0)),end=dict(arm=(12,6),bend=10,handle=(-1,0,0),bones=cl(0,0))),
 "single_arm_reverse_grip_pushdown":dict(base="single_arm_cable_pushdown",name="Single-Arm Reverse-Grip Pushdown",start=dict(arm=(12,9),handle=(1,0,0)),end=dict(arm=(12,9),handle=(1,0,0))),
 # NOT ready: with palms facing in, a cable from below pulls along the grip (132 deg); needs one end of a rope
 "single_arm_cable_hammer_curl":dict(base="single_arm_cable_curl",name="Single-Arm Cable Hammer Curl",yaw=50,stack=(0,.17),wheel=(1.1,-.25,.2),start=dict(handle=(0,-1,0)),end=dict(handle=(0,.69,.72))),
 "behind_the_back_cable_curl":dict(base="single_arm_cable_curl",name="Behind-the-Back Cable Curl",move="elbow_curl_behind",stack=(0,.17),wheel=(.26,.95,.2),start=dict(arm=(-18,6)),end=dict(arm=(-10,6),bend=118)),
 "overhead_cable_curl":dict(name="Overhead Cable Curl",move="elbow_curl_high",way="swing",primary=["biceps"],secondary=["forearms"],yaw=8,pitch=6,env={"FA_FORE":"1","FA_SHAPES":None},wheel=(1.35,-.08,1.66),lean=0,root=(0,.965),feet=(.14,-.02,10),
   start=dict(arm=(0,90),plane=(0,-.3,1),bend=20,handle=(0,-1,0),bones=cl(0,2)),end=dict(arm=(0,90),plane=(0,-.3,1),bend=122,handle=(0,-1,0),bones=cl(0,2))),
 "single_arm_high_cable_curl":dict(base="overhead_cable_curl",name="Single-Arm High Cable Curl",one=True,yaw=12),
 # own hand fit for the bent body (hipfit_lying.py "bent"); its elbow direction is in the body frame, not in the room frame
 "bent_over_cable_rear_delt_raise":dict(base="cable_rear_delt_fly",name="Bent-Over Cable Rear Delt Raise",move="rear_bent_one",one=True,yaw=142,pitch=16,wheel=(-1.15,-.30,.2),wheel_R=None,lean=78,rest=[0,0,.012],hip="presses/hipfit_bent.json",root=(.2862,.9815),feet=(.145,0,13),
   set={"defaults.bones":{"neck01":[-12,0,0],"head":[-8,0,0]},"defaults.knees.L":[.3372,-.7192,.9354]},
   start=dict(meet=None,hand=(25,180),bend=18,pole=(1,0,.2),handle=(0,-1,0),bones={"clavicle.L":[8,0,0]},R=None),end=dict(hand=(84,8),bend=16,pole=(.1,.3,.9),handle=(0,-1,0),bones={"clavicle.L":[-12,0,0]})),
 "cable_triceps_kickback":dict(name="Cable Triceps Kickback",move="elbow_kick_one",way="swing",one=True,primary=["triceps"],secondary=[],yaw=130,pitch=34,env={"FA_TRI":"1"},stack=(0,-.17),wheel=(.24,-1.35,.35),lean=68,hip="presses/hipfit_bent.json",root=(.2862,.9815),feet=(.145,0,13),
   set={"defaults.bones":{"neck01":[-12,0,0],"head":[-8,0,0]},"defaults.knees.L":[.3372,-.7192,.9354]},
   start=dict(arm=(-74,14),bend=92,handle=(-1,0,0),bones=cl(0,0)),end=dict(arm=(-74,14),bend=15,handle=(-1,0,0),bones=cl(0,0))),
 "cable_chest_press":dict(base="cable_fly",name="Cable Chest Press",move="cable_press",way="line",secondary=["triceps","front_delts"],env={"FA_TRI":"1"},yaw=4,pitch=16,wheel=(1.25,.42,1.38),lean=8,root=(.01,.957),lift0=.06,
   start=dict(hand=None,bend=None,at=(.30,.22,-.18),pole=(.6,.5,-.6),handle=(0,-.15,1),bones=cl(0,0)),end=dict(meet=None,bend=None,at=(.085,.60,-.07),pole=(.8,.1,-.6),handle=(0,-.1,1),bones=cl(0,0))),   # hands 5 to 10 cm apart in front of the middle of the chest; from the front both cables get longer (J2FIT)
 "cross_body_cable_extension":dict(name="Cross-Body Cable Extension",move="elbow_cross_one",way="swing",one=True,primary=["triceps"],secondary=[],yaw=50,pitch=12,env={"FA_TRI":"1"},wheel=(-1.15,-.40,1.95),lean=0,root=(0,.965),feet=(.13,-.02,10),lift0=.06,
   start=dict(arm=(10,20),plane=(-1,-.55,0),bend=122,handle=(0,-.1,1),bones=cl(0,0)),end=dict(arm=(10,20),plane=(-1,-.55,0),bend=10,handle=(0,-.1,1),bones=cl(0,0))),   # pulley high on the other side, elbow down and still, from the other upper chest to the own hip: the cable crosses the chest, never the throat (Ryan Jewers, Elliott Upton; 27 Dec 2026)
 "cable_overhead_triceps_extension":dict(roll=.6,name="Cable Overhead Triceps Extension",move="over_rope",way="swing",primary=["triceps"],secondary=[],yaw=65,pitch=10,env={"FA_TRI":"1"},stack=(0,.17),wheel=(0,1.30,1.66),rope=dict(length=.40,up=.045,low=.07),lean=22,root=(.06,.95),feet=(.12,-.17,8),back=(.14,.19,14),
   start=dict(arm=(120,-3),plane=(.06,1,-.2),bend=122,square=.75,handle=(0,.8,-.5),bones=cl(0,14)),end=dict(arm=(120,-3),plane=(.06,1,-.2),bend=10,handle=(0,.6,.8),bones=cl(0,14))),
 "single_arm_overhead_cable_extension":dict(roll=.6,name="Single-Arm Overhead Cable Extension",move="over_one",way="swing",one=True,primary=["triceps"],secondary=[],yaw=62,pitch=10,env={"FA_TRI":"1"},stack=(0,.17),wheel=(.24,1.0,.2),lean=4,root=(.01,.963),feet=(.13,-.02,10),
   start=dict(arm=(168,7),plane=(0,1,0),bend=122,handle=(-1,0,0),bones=cl(0,22)),end=dict(arm=(168,7),plane=(0,1,0),bend=12,handle=(-1,0,0),bones=cl(0,22))),
 "cable_y_raise":dict(base="cable_lateral_raise",name="Cable Y Raise",move="raise_y",primary=["side_delts"],secondary=["rear_delts","traps"],yaw=158,pitch=12,env={"FA_RDELT":"1"},wheel=(-1.15,-.40,.2),wheel_R=(-1.15,-.66,.2),
   start=dict(hand=(23,93),pole=(.6,.8,.1),handle=(-.52,-.85,0),R=dict(hand=(30.5,95))),end=dict(hand=(136,17),bend=16,pole=(.4,.9,.1),handle=(-.48,-.87,0),bones=cl(0,12))),
 "single_arm_cable_row":dict(name="Single-Arm Cable Row",move="row_cable_one",way="line",one=True,primary=["lats"],secondary=["upper_back","biceps","rear_delts"],yaw=140,pitch=16,env={"FA_FRONT":None,"FA_SIDE":None,"FA_RDELT":"1"},stack=(0,-.17),wheel=(.24,-1.25,.42),lean=16,root=(.04,.945),feet=(.13,.17,12),back=(.12,-.20,8),
   start=dict(hand=(50,90),bend=12,pole=(.5,.5,-.7),handle=(0,-.6,.8),bones=cl(8,0)),end=dict(at=(.235,.03,-.36),pole=(.25,1,-.1),handle=(0,-.6,.8),bones=cl(-10,0))),
 "single_arm_lat_pulldown":dict(name="Single-Arm Lat Pulldown",move="pulldown_kneel_one",way="line",one=True,kneel=True,primary=["lats"],secondary=["upper_back","biceps"],yaw=140,pitch=10,env={"FA_FRONT":None,"FA_SIDE":None},stack=(0,-.17),wheel=(.24,-.62,1.90),lean=4,root=(.0,.5),mid=(0,-.2,1.0),near=(0,-.1,1.05),span=2.7,
   start=dict(hand=(152,90),bend=12,pole=(.65,-.4,-.4),handle=(-.6,.8,.3),bones=cl(0,14)),end=dict(at=(.255,.24,.03),pole=(.16,.2,-1),handle=(0,.84,.54),bones=cl(-6,-2))),
 "kneeling_cable_triceps_extension":dict(base="cable_overhead_triceps_extension",name="Kneeling Cable Triceps Extension",move="over_rope_kneel",kneel=True,feet=None,back=None,wheel=(0,1.30,1.20),root=(.0,.5),mid=(0,.25,.95),near=(0,-.05,1.05),span=2.7),
 # NOT ready: a rope from above leaves the fist on the wrong side when the arms are up; it needs a straight bar here (27 Dec 2026)
 "kneeling_cable_pulldown":dict(name="Kneeling Cable Pulldown",move="pulldown_kneel",way="line",kneel=True,primary=["lats"],secondary=["upper_back","biceps"],yaw=140,pitch=10,env={"FA_FRONT":None,"FA_SIDE":None},stack=(0,-.17),wheel=(0,-.74,1.90),rope=dict(length=.40,below=True,up=.07,low=.05),lean=4,root=(.0,.5),mid=(0,-.2,1.0),near=(0,-.1,1.05),span=2.7,
   start=dict(at=(.075,.32,.52),pole=(.65,-.4,-.4),handle=(0,.48,.88),bones=cl(0,14)),end=dict(at=(.17,.24,-.02),pole=(.3,.2,-1),handle=(-.2,.35,.92),bones=cl(-6,-2))),
 # on a bench (27 Dec 2026): body = a looked-at recipe that gives the body, the bench and the poses; given = {pose here: its pose there}; at = the hand's place where it differs
 "flat_bench_cable_fly":dict(name="Flat Bench Cable Fly",move="fly_bench",way="swing",body="dumbbell_fly",given=dict(start="end",end="start"),at=dict(end=(.045,.5401,1.1546)),primary=["chest"],secondary=["front_delts"],yaw=26,pitch=40,env={"FA_SIDE":None},wheel=(1.25,.50,.20),top=1.55,stack=(0,.17),lean=0,root=(0,.96),feet=(.13,-.02,10),
   keys=[[0,"start"],[1.3,"end"],[1.5,"end"],[3.2,"start"],[3.3,"start"]],start=dict(bones={}),end=dict(bones={}),mid=(0,.2,.75),near=(0,.45,.80)),
 "lying_rope_triceps_extension":dict(base="cable_overhead_triceps_extension",name="Lying Rope Triceps Extension",move="skull_rope",body="barbell_skull_crusher",yaw=52,pitch=16,wheel=(0,1.90,.16),back=None,mid=(0,.45,.95),near=(0,.55,.95),
   start=dict(arm=(194,-3),plane=(.06,1,-.2),bend=94,square=.6,handle=(0,.5,-.87),bones=cl(0,0)),end=dict(arm=(188,-3),plane=(.06,1,-.2),bend=10,handle=(0,.956,-.29),bones=cl(0,0))),
 "seated_cable_rear_delt_fly":dict(base="cable_rear_delt_fly",name="Seated Cable Rear Delt Fly",move="rear_seat",body="seated_rear_delt_fly",yaw=150,pitch=30,wheel=(-1.15,-1.02,.2),wheel_R=(-1.15,-.80,.2),top=1.75,mid=(0,-.3,.8),near=(0,-.4,.75),set={"defaults.bones.neck01":[-12,0,0],"defaults.bones.head":[-8,0,0]},
   start=dict(meet=None,hand=(61,121),bend=20,pole=(1,0,.2),handle=(.15,-.6,.79),bones={"clavicle.L":[8,0,0]},R=dict(meet=None,hand=(44,124),handle=(.1,-.75,.65))),end=dict(hand=(86,2),bend=18,pole=(.1,.3,.9),handle=(0,-.92,.38),bones={"clavicle.L":[-10,0,0]})),
 "single_arm_cable_preacher_curl":dict(base="single_arm_cable_curl",name="Single-Arm Cable Preacher Curl",move="preacher_one",body="single_arm_dumbbell_preacher_curl",given=dict(start="start",end="end"),pad=True,yaw=50,pitch=14,wheel=(.27,-1.20,.17),start=dict(bones={}),end=dict(bones={}),mid=(0,-.35,.95),near=(0,-.2,1.0)),   # the resting arm lies on the pad
 "incline_cable_fly":dict(base="flat_bench_cable_fly",name="Incline Cable Fly",move="fly_bench_incline",body="incline_dumbbell_fly",at=dict(end=(.045,.4664,1.4103)),yaw=26,pitch=30,wheel=(1.25,.44,.20),top=1.75,mid=(0,.2,.85),near=(0,.42,1.05)),
}
def merged(k):
    c=CH[k]
    if "base" not in c: return copy.deepcopy(c)
    o=merged(c["base"])
    for a,v in c.items(): o[a]={x:y for x,y in {**o[a],**v}.items() if y is not None} if isinstance(v,dict) and isinstance(o.get(a),dict) else v
    return {a:v for a,v in o.items() if v is not None}   # None takes a field of the base away
C=merged(KEY); [C.update({k:({**C[k],**v} if isinstance(v,dict) and isinstance(C.get(k),dict) else v) for k,v in json.loads(x[4:]).items()}) for x in ARGV if x.startswith("try=")]; ONE=C.get("one",False); ROPE="rope" in C; SIDES="L" if ONE else "LR"
tb=json.load(open(WT+"specs/dumbbell_curl.json")); env=dict(tb["env"],FA_FRONT="1",FA_SIDE="1",FA_MIN_STROKE="9"); env.pop("FA_FORE"); env.update({"FA_ONE_SIDE":"L"} if ONE else {}); env.update(C.get("env",{})); env={k:v for k,v in env.items() if v is not None}
if not {"side_delts","traps"}&{*C["primary"],*C["secondary"]}: env.pop("FA_SIDE",None)   # the round shoulder cap takes a strip off the triceps and the biceps, the edge gets steps (27 Dec 2026)
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import inspect,pk,arc,bar_gaps as BG; from pk import *
src=inspect.getsource(pk.pose); _a='b.turn("upperarm01.L",axang(u,math.atan2(np.cross(f,fo)@u,f@fo)));'; assert "range(40)" in src and _a in src; src=src.replace(_a,_a+" roll_();")   # recipe field "roll", as animate.py does it
def roll_():
    k=C.get("roll",0)
    if k: tw=math.radians(uptwist()); al=un(b.M[b.i["upperarm01.L"]][:3,1]); s_=b.head("upperarm01.L"); b.turn("upperarm01.L",axang(al,-k*tw),s_); b.turn("upperarm02.L",axang(al,k*tw),s_)
ns=dict(pk.__dict__,roll_=roll_); exec(src.replace("range(40)","range(14)"),ns); pose=pose14=ns["pose"]   # animate.py stops after 14 passes
assert "return b.skin(),I" in src; n0=dict(pk.__dict__,roll_=roll_); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read()
def take(*names):
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
take("bighead","uptwist","depth")
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=PT if "FA_FORE" in env else re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); PT=PT if "FA_FORE" in env else re.sub(r"\+\[M\.fore_loops[^\n]*","",PT); PT=PT.replace("[half]","[ALL]").replace("half=np.tile(","ALL=slice(None);half=np.tile("); exec(PT,globals())   # the whole body: the two sides differ here
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); r4=lambda v,n=4:[round(float(x),n) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]
fx,fy,ft=C.get("feet",(.13,-.02,8)); WL=C["wheel"]; WR=C.get("wheel_R",WL)
PROPS={"bar":{"type":"rope","lead":True,"r":R,"wheel":list(WL),**C["rope"]}} if ROPE else {f"h_{s}":{"type":"stirrup","lead":True,"wheel":list(WL if s=="L" else WR),**C.get("handle",{})} for s in SIDES}
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":tb["grip_fit"],"props":PROPS,"camera":dict(tb["camera"],yaw=C["yaw"],pitch=C["pitch"]),
 "timing":{"fps":30,"keys":C.get("keys",K3)},"effort":{"start":0.0,"end":1.0},"check":{"move":C["move"]},"leg_solver":"direct",**({"roll":C["roll"]} if "roll" in C else {}),
 "defaults":{"root":{"loc":[0,C["root"][0],C["root"][1]],"rot":[C["lean"],0,0]},"feet":{"L":{"at":[fx,fy,.074],"rot":[0,0,ft]}},"knees":{"L":[fx+.2,fy-1.05,.9]},"hands":{"L":{"lever":True,"axis":[-1,0,0]}},"bones":{}},
 "poses":{p:{"bones":dict(C[p]["bones"]),"lever":{}} for p in("start","end")},"machine":{"parts":[]},"env":env}
if C.get("kneel"):   # on both knees: the hips stand so high that the skin of the knees lies on the floor, the shins rise until the feet do too (kneelfit.py)
    a_=[b.head(n) for n in("upperleg01.L","lowerleg01.L","foot.L")]; l2_=float(np.linalg.norm(a_[2]-a_[1])); tp_=np.where(isb,nm,""); fo_=np.array([x.startswith(("foot","toe")) for x in tp_]); kn_=np.array([x.startswith(("upperleg","lowerleg")) for x in tp_])&(REST[:,2]<.75)
    sh_,z_,x_=4.,.5,.13; pt_=C.get("point",42)
    for _ in range(12):
        F_=[x_,round(l2_*math.cos(math.radians(sh_)),4),round(.055+l2_*math.sin(math.radians(sh_)),4)]; q0=dict(loc=[0,C["root"][0],z_],rot=[C["lean"],0,0],bones={},foot=F_,frot=[90+sh_+pt_,0,0],toesL=0,knee=[x_,-.8,.1],bar=[0,-.4,z_+.7],gx=.3,pole=[0,.3,-1],axis=[-1,0,0],step=.6); P_=pk.pose(q0)[0]; kz,fz=float(P_[kn_][:,2].min()),float(P_[fo_][:,2].min()); z_-=kz*.9; sh_-=math.degrees(fz/(l2_+.15))*.9
        if abs(kz)<.0004 and abs(fz)<.0006: break
    print("on the knees: hips",round(z_,4),"shins up",round(sh_,2),"skin of knees and feet",round(kz,4),round(fz,4)); S["defaults"].update(root={"loc":[0,C["root"][0],round(z_,4)],"rot":[C["lean"],0,0]},feet={"L":{"at":r4(F_),"rot":r4([90+sh_+pt_,0,0],2)}},knees={"L":[x_,-.8,.1]},toes={"L":0,"R":0})
BODY=json.load(open(WT+"specs/"+C["body"]+".json")) if "body" in C else None
if BODY:
    d_=BODY["defaults"]; [S["defaults"].__setitem__(k,copy.deepcopy(d_[k])) for k in ("root","feet","knees","toes","bones") if k in d_]
    if "roll" in BODY: S["roll"]=C["roll"]=BODY["roll"]
RIGHT=None
if "back" in C: bx_,by_,bt_=C["back"]; S["defaults"]["feet"]["R"]={"at":[-bx_,by_,.074],"rot":[0,0,-bt_]}; S["defaults"]["knees"]["R"]=[-bx_-.2,by_-1.05,.9]; RIGHT=dict(at=[-bx_,by_,.074],rot=[0,0,-bt_],toes=0,knee_at=[-bx_-.2,by_-1.05,.9])
for k,v in C.get("set",{}).items():
    o=S; *p,l=k.split("."); [o:=o[x] for x in p]; o[l]=v
if ONE:   # the empty right hand on the hip, as in shoulders.py; only the left collar bone moves
    HIPS=json.load(open(HERE+C.get("hip","squats/hipfit.json"))); fit=HIPS["fit"]; S["grip_fit_R"]={k:fit[k] for k in("angles","c","axis")}; S["check"]["other_hand"]="waist"; S["defaults"]["hands"]["R"]={"lever":True,"axis":[1,0,0],"cock":round(HIPS["cock"],2)}; [S["poses"][p]["bones"].update({"clavicle.R":[0,0,0]}) for p in("start","end")]
    h_=pk.RP.HF; pk.RP.HF={**h_,**S["grip_fit_R"]}; FIT_=(*pk.RP.grasp(),pk.RP.HF); pk.RP.HF=h_; LR_=np.array(euler((C["lean"],0,0))); FREE=dict(way="line",at=[round(float(x+y),4) for x,y in zip(LR_@(np.array(HIPS["at"],float)+C.get("rest",0)),S["defaults"]["root"]["loc"])],pivot=[.2121,-.012,1.4684],pole=r4(np.array(HIPS["pole"],float) if "hip" in C else LR_@np.array(HIPS["pole"],float)),handle=r4(LR_@np.array(HIPS["handle"],float)))   # the hip leans with the trunk
if C.get("pad"):   # the resting right arm as in the body's recipe: on the preacher pad
    S["grip_fit_R"]=copy.deepcopy(BODY["grip_fit_R"]); S["check"]["other_hand"]="pad"; S["defaults"]["hands"]=copy.deepcopy(BODY["defaults"]["hands"]); h_=pk.RP.HF; pk.RP.HF={**h_,**S["grip_fit_R"]}; FIT_=(*pk.RP.grasp(),pk.RP.HF); pk.RP.HF=h_; r_=BODY["poses"]["start"]["lever"]["R"]; FREE={"at":r4(np.array(r_["at"])+C.get("near_r",.028)*un(np.array([.2121,-.173,1.007])-np.array(r_["at"]))),"pivot":r_["pivot"],"pole":r_["pole"],"handle":r4(arc.handle(r_))}
def bones_at(w): a,z=(S["poses"][p]["bones"] for p in("start","end")); return dict(S["defaults"]["bones"],**{k:mix(a[k],z[k],w) for k in a})
hand_=lambda lv:([lv["rope"]["x"],*lv["at"][1:]],lv["rope"]["dir"]) if "rope" in lv else (lv["at"],arc.handle(lv))
def q_of(lv,w):
    d=S["defaults"]; f=d["feet"]["L"]; at,h=hand_(lv); return dict(loc=d["root"]["loc"],rot=d["root"]["rot"],bones=bones_at(w),foot=f["at"],frot=f["rot"],**({"toesL":d["toes"]["L"]} if C.get("kneel") else {}),knee=d["knees"]["L"],bar=[0,*at[1:]],gx=at[0],pole=lv["pole"],axis=(TT.T@un(np.array(h,float))).tolist(),step=.6,**({"oc":(0,0,0),"axis_w":un(np.array(h,float)).tolist()} if ONE else {}))
TT=np.eye(3)
def solve():
    global TT
    for w,nm_ in((0.,"start"),(1.,"end")):
        for sd in ("L","R") if "R" in C["start"] or "R" in C["end"] else ("L",):
            c={k:v for k,v in C[nm_].items() if k!="R"}; c.update(C[nm_].get("R",{}) if sd=="R" else {}); mk0=dict(way=C["way"],at=[.35,-.2,1.2],pivot=[0,0,0],pole=[0,.3,-1],handle=[-1,0,0]); bones_only(q_of(mk0,w)); TT=torso()[0]; Sh=b.head("upperarm01.L")
            def lv(at,h):
                o=dict(way=C["way"],at=[float(x) for x in at],pivot=[float(x) for x in Sh],pole=(TT.T@np.array(c["pole"],float)).tolist(),handle=un(np.array(h,float)).tolist(),**({"bow":C["bow"]} if "bow" in C else {}))
                if ROPE: o["rope"]={"x":o["at"][0],"dir":o.pop("handle")}; o["at"][0]=0.
                return o
            h=np.array(c["handle"],float); h=h/np.linalg.norm(h)
            if "arm" in c:   # only the elbow bends: arm = upper arm (forward, out) in degrees off hanging, turn = the forearm's plane turned inward from straight ahead, bend = elbow; the elbow is the pivot
                f_,o_=map(math.radians,c["arm"]); E=b.head("lowerarm01.L"); L1=float(np.linalg.norm(E-Sh)); u=np.array([math.sin(o_),-math.sin(f_)*math.cos(o_),-math.cos(f_)*math.cos(o_)]); E=Sh+L1*u
                f0=np.array(c.get("plane",(0,-1,0)),float); f0=un(f0-u*(f0@u)); t_=math.radians(c.get("turn",0)); f0=f0*math.cos(t_)+np.cross(u,f0)*math.sin(t_); B_=math.radians(c["bend"]); c["pole"]=(-f0+.0*u).tolist()
                def mk(r,a): d=math.cos(a)*u+math.sin(a)*f0; hh=h-d*(h@d)*c.get("square",1); at_=E+r*d+off; L_=un(at_-Sh); p_=(E-Sh)-L_*((E-Sh)@L_); c["pole"]=un(p_).tolist() if c["bend"]>40 else (-f0).tolist(); o=lv(at_,un(hh)); o["pivot"]=[float(x) for x in E]; return o
                a=B_; off=np.zeros(3)
                for _ in range(14):   # the hand's distance that leaves the elbow in its place, then the angle that gives the wanted bend
                    lo,hi=.20,.42
                    for _ in range(14): r=(lo+hi)/2; I=bones_only(q_of(mk(r,a),w))[1]; d=E-b.head("lowerarm01.L"); lo,hi=(r,hi) if d@(math.cos(a)*u+math.sin(a)*f0)>0 else (lo,r)
                    x_=math.cos(a)*u+math.sin(a)*f0; off_=d-x_*(d@x_)   # the fist's middle is not on the forearm's line: move the hand sideways until the elbow is in its place
                    if abs(c["bend"]-I["elbow"])<.1 and np.linalg.norm(off_)<.002: break
                    off=off+off_*.7; a+=math.radians(c["bend"]-I["elbow"])*.8
                v=mk(r,a); print("   elbow misses its place by (mm)",round(1000*float(np.linalg.norm(d)),1))
            elif "at" in c: v=lv([c["at"][0],Sh[1]-c["at"][1],Sh[2]+c["at"][2]],h)
            else:
                if "hand" in c: e,p=map(math.radians,c["hand"]); u=np.array([math.sin(e)*math.cos(p),-math.sin(e)*math.sin(p),-math.cos(e)]); mk=lambda r:lv(Sh+r*u,un(h-u*(h@u)*c.get("square",1)))
                else:
                    x,z=c["meet"]
                    def mk(r): g=np.array([x-Sh[0],0,z]); g[1]=-math.sqrt(max(.0001,r*r-g@g)); u=un(g); return lv(Sh+g,un(h-u*(h@u)*c.get("square",1)))
                lo,hi=.42,.68
                for _ in range(16): m=(lo+hi)/2; I=bones_only(q_of(mk(m),w))[1]; lo,hi=(m,hi) if I["elbow"]>c["bend"] and I["hand_mm"]<1 else (lo,m)
                v=mk(lo)
            v={k:r4(x) if isinstance(x,list) else {a:r4(y) if isinstance(y,list) else round(y,4) for a,y in x.items()} if isinstance(x,dict) else x for k,x in v.items()}; I=bones_only(q_of(v,w))[1]; g,h=hand_(v); W_=np.array(WL if sd=="L" else WR)-g; f=un(np.array(g)-I["E"])
            print(f"solved {nm_} {sd}:",{k:I[k] for k in("elbow","wrist","twist","knee","hand_mm","S","E")},"uptwist",round(uptwist()),"hand",g,"grip",h,"cable-grip",round(math.degrees(math.acos(un(W_)@np.array(h)))),"cable-forearm",round(math.degrees(math.acos(un(W_)@f))),"off body",r4(np.array(g)-Sh,3))
            if sd=="L": S["poses"][nm_]["lever"]=v; [S["poses"][nm_]["lever"].update({"R":dict(FREE,pole=pk.rest_pole(FREE["pole"]))}) if ONE else 0]
            else: S["poses"][nm_]["lever"]["R"]=v
def given():
    global TT
    for nm_,k in C["given"].items(): S["poses"][nm_]["bones"]={**BODY["poses"][k].get("bones",{}),**C[nm_]["bones"]}
    for nm_,k in C["given"].items():
        v=copy.deepcopy(BODY["poses"][k]["lever"]); v.pop("R",None); v["handle"]=r4(arc.handle(v)); v.pop("palm",None); C.get("pad") and v.update(R=dict(FREE)); v["at"]=list(C.get("at",{}).get(nm_,v["at"])); S["poses"][nm_]["lever"]=v; w=float(nm_=="end"); bones_only(q_of(v,w)); TT=torso()[0]; I=bones_only(q_of(v,w))[1]; g,h=hand_(v); W_=np.array(WL)-g
        print(f"given {nm_}:",{k:I[k] for k in("elbow","wrist","twist","knee","hand_mm","ankle_mm","S","E")},"uptwist",round(uptwist()),"hand",g,"grip",h,"cable-grip",round(math.degrees(math.acos(un(W_)@np.array(h)))))
given() if "given" in C else solve()
def lever(w,sd="L"): a,z=(arc.side(S["poses"][p]["lever"],sd) for p in("start","end")); return arc.swing({k:v for k,v in a.items() if k!="R"},{k:v for k,v in z.items() if k!="R"},w)
TWO="R" in S["poses"]["start"]["lever"] and not ONE
def q_at(w):
    q=q_of(lever(w),w); keep=("bar","gx","pole","axis","axis_w","fit","cock","bones")
    if ONE: o=q_of(lever(w,"R"),w); o.update(axis_w=FREE["handle"],fit=FIT_,cock=S["defaults"]["hands"]["R"]["cock"],bones={k:v for k,v in o["bones"].items() if not k.startswith("clavicle")}); q["right_arm"]={k:o[k] for k in keep}
    elif TWO: o=q_of(lever(w,"R"),w); q["right_arm"]={k:o[k] for k in keep if k in o}
    if RIGHT: q["right"]=RIGHT
    return q
MX=np.array([-1.,1,1])
def handles(w,L0=None):
    """the handles of this frame in the world, as bar_check.py reads them from the scene"""
    o=[]
    if ROPE: lv=lever(w); p=arc.rope(PROPS["bar"],lv); c=np.array(lv["at"]); o=[dict(name="bar",sides="LR",parts=[(c+a_,c+b_,r,g) for a_,b_,r,g in p["parts"]],eye=c+p["eye"],wheel=np.array(WL,float),at=c,dir=p["dir"],shape=p)]
    else:
        for s in SIDES: lv=lever(w,s); p=arc.stirrup(PROPS["h_"+s],lv["at"],arc.handle(lv),s); c=np.array(lv["at"])*(MX if s=="R" else 1); o.append(dict(name="h_"+s,sides=s,parts=[(c+a_,c+b_,r,g) for a_,b_,r,g in p["parts"]],eye=c+p["eye"],wheel=np.array(p["wheel"],float)*(MX if s=="R" else 1),at=c,dir=p["dir"]))
    for h in o: h["rise"]=float(np.linalg.norm(h["eye"]-h["wheel"]))-(L0[h["name"]] if L0 else 0.)
    return o
L0={h["name"]:round(h["rise"]-C.get("lift0",0.),5) for h in handles(0.)}   # lift0 = m the plates hang over their rest already at the start (experts, 27 Dec 2026: step out until the weights are off the stack)
def machine():
    """one tower for each cable: a post with the pulley on a slider, the plates behind it (our own shape)"""
    P=[]; bx=lambda n,s,a,m="frame",**k:dict(name=n,shape="box",size=[round(x,4) for x in s],at=r4(a),mat=m,**k); rod=lambda n,a,z,r=.006,m="rubber",**k:dict(name=n,shape="rod",size=[r],a=a,b=z,mat=m,check=False,**k); wr=.05; top=C.get("top",2.06)
    for h,hz in zip(handles(0.),handles(1.)):
        W=h["wheel"]; d=un(un(W-h["eye"])+un(W-hz["eye"])); f=np.array([-d[0],-d[1],0]); f=un(f); a_,b_=float(-d@f),float(-d[2]); n=f*-b_+np.array([0,0,a_]); n=n if b_>=0 else -n; cn=W+wr*n   # the cable meets the wheel on its rim; b_ = rises toward the hand
        out=np.array([1. if W[0]>=0 else -1.,0,0]) if abs(W[0])>.3 else np.array([0,1. if W[1]>0 else -1.,0]); ax=np.array([-f[1],f[0],0]); nm_=h["name"][-1] if h["name"]!="bar" else "M"
        px,py=(cn+out*(wr+.075))[:2]; sx,sy=np.array([px,py])+np.array(C.get("stack",(0,.17)))*[out[0] if out[0] else 1,1]; X=lambda x,y,z:[x,y,z]; foot=(.09,.62) if abs(out[0]) else (.09,.62)
        P+=[bx(f"post {nm_}",[.07,.07,top],[px,py,top/2]),bx(f"floor bar {nm_}",[.09,.52,.05],[(px+sx)/2,(py+sy)/2,.025]),bx(f"floor cross bar {nm_}",[.34,.09,.04],[sx,sy,.02]),bx(f"top bar {nm_}",[max(.07,abs(px-sx)+.07),max(.07,abs(py-sy)+.14),.06],[(px+sx)/2,(py+sy)/2,top+.03]),bx(f"cross piece {nm_}",[.27,.06,.05],[sx,sy,top+.025]),
            bx(f"slider {nm_}",[.10,.10,.13],[px,py,cn[2]],"iron"),bx(f"wheel arm {nm_}",[.09 if out[0] else .028,.028 if out[0] else .09,.05],[*(cn+out*.045)[:2],cn[2]],"iron"),
            dict(name=f"wheel {nm_}",shape="cyl",size=[wr,.03],at=r4(cn),mat="rubber",rot=[0,0,round(math.degrees(math.atan2(-ax[0],ax[1])),2)]),
            bx(f"foot of the plates {nm_}",[.26,.13,.022],[sx,sy,.062])]+[rod(f"guide rod {nm_}{i}",r4([sx+q,sy,.05]),r4([sx+q,sy,top]),.009,"chrome") for i,q in enumerate((-.09,.09))]
        up=lambda z:{"counter":h["name"],"wheel":r4(W),"length":L0[h["name"]],"rest":r4([sx,sy,z])}
        for i in range(12): z=.09+i*.038; P.append(bx(f"plate {i+1} {nm_}",[.25,.115,.034],[sx,sy,z],"iron",bevel=.004) if i<7 else dict(name=f"plate {i+1} {nm_}",shape="box",size=[.25,.115,.034],at=up(z),mat="iron",bevel=.004,role="plate"))
        P+=[rod(f"cable {nm_}",{"prop":h["name"]+"_eye","loc":[0,0,0]},r4(W),role="cable"),rod(f"cable to the plates {nm_}",up(.09+11*.038),r4([sx,sy,top]))]
    return P
PARTS=S["machine"]["parts"]=machine()+([{**p,"role":"bench"} for p in BODY["machine"]["parts"]] if BODY else [])
def pt(v,H):
    if isinstance(v,dict): h=next(h for h in H if h["name"]==(v["counter"] if "counter" in v else v["prop"][:-4])); return np.array(v["rest"])+[0,0,h["rise"]] if "counter" in v else np.array(h["eye"])
    return np.array(v,float)
THINGS=[(p["name"],p.get("role",""),p["shape"],M4(p.get("rot",(0,0,0)),np.array(p["at"],float)),p["size"]) for p in PARTS if p["shape"]!="rod" and p.get("role")!="plate"]
def drawn(H):
    o=[]
    for h in H:
        o+=[(K.cyl(a-(z-a)*15*(r>.022),z+(z-a)*15*(r>.022),r,14),COL["rubber"]) for a,z,r,g in h["parts"]]; u=un(h["wheel"]-h["eye"]); o.append((K.cyl(h["eye"]-u*.047,h["eye"]+u*.003,.021,16),COL["chrome"]))
    for p in PARTS:
        if p["shape"]=="rod": o.append((K.cyl(pt(p["a"],H),pt(p["b"],H),p["size"][0],10),COL[p["mat"]])); continue
        M=M4(p.get("rot",(0,0,0)),pt(p["at"],H))
        if p["shape"]=="box": o.append((K.box(p["size"],M),COL[p["mat"]]))
        else: y=M[:3,1]*p["size"][1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,p["size"][0],20),COL[p["mat"]]))
    return o
part=dict(hand=FIN&isb,arm=ARM&isb&~FIN,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~part["hand"]&~part["arm"]&~LEG&~HEAD; OWN={s:(ARM&isb)&((REST[:,0]>0)==(s=="L")) for s in "LR"}; fg={"L":{},"R":{}}
for i in np.where(isb)[0]:
    if nm[i].startswith("finger"): fg[nm[i][-1]].setdefault(nm[i][6]+nm[i][-1],[]).append(i)
FT=np.where(FOOT&isb&(REST[:,0]>0))[0]; FTR=np.where(FOOT&isb&(REST[:,0]<0))[0]; z0=REST[:,2]; CLOTH=(LEG&isb|part["trunk"])&(z0<1.103)&(z0>.738); COFF=.0065+.016*np.clip((1.008-z0)/.27,0,1)**.8
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e_=int(round([k[0] for k in K_ if k[1]=="end"][0]*30))//stp; SETS={s:BG.arm_sets(REST,b.F,np.where(isb,nm,""),s) for s in ("LR" if TWO or ONE else "L")}; seen={}; rows=[]; skin=[]
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w not in seen:
            q=q_at(w); H=handles(w,L0); P,I=pose14(q); tw=uptwist(); P=bighead(P); J={}
            for s in ("LR" if ONE else SIDES):   # one handle: the resting hand is measured too
                g=FREE["at"] if ONE and s=="R" else hand_(lever(w,s))[0]; J[s]=[b.head(x+s) for x in("upperarm01.","lowerarm01.","wrist.")]+[np.array(g)*(MX if s=="R" else 1)]
            r=BG.pulley_frame(P,b.F,part,fg,FT,b.head("foot.L"),S["defaults"]["feet"]["L"]["rot"][2],SETS,J,H,THINGS,(b.head("spine05"),b.head("neck01")),OWN,FTR)
            if ROPE: r.update(BG.rope_shape(H[0]["shape"]))
            if ONE: r.update(BG.free_hands(P,b.F,REST,np.where(isb,nm,""),(-1,)))
            G4=b.M[b.i["wrist.L"]]@G; r.update(cloth=float((BG.pulley_gap(P[CLOTH],H)-COFF[CLOTH]).min()),uptwist=tw,axis_off=float(np.degrees(np.arccos(min(1,abs(G4[:3,0]@un(np.array(hand_(lever(w))[1]))))))),**{k:v for k,v in I.items() if k in("hand_mm","elbow","wrist","twist","ankle_mm","hand_mm_R","wrist_R","ankle_R_mm")}); seen[w]=(r,P[isb])
        rows.append(seen[w][0]); skin.append(seen[w][1])
    mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))/stp**2
    T_={}; [T_.__setitem__(p1,round(T_.get(p1,0)+t1-t0,3)) for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]) if p0!=p1]; hm=max(mx("hand_mm"),mx("hand_mm_R") if "hand_mm_R" in rows[0] else 0); wr=max(mx("wrist"),mx("wrist_R") if TWO else 0); am=max(mx("ankle_mm"),mx("ankle_R_mm") if RIGHT else 0)
    ch=BG.pulley_checks(rows,0,e_,jump,T_["end"],T_["start"],C["move"],SIDES)+(BG.other_hand_checks(rows,S["check"]["other_hand"]) if ONE else [])+[("hands on the handle (mm)",hm,hm<4),("grip line off the handle (deg)",mx("axis_off"),mx("axis_off")<3),("fingers off the handle",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the handle",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",wr,wr<25),("elbow bend, least (deg), cloud limit 4",min(r["elbow"] for r in rows),min(r["elbow"] for r in rows)>4.5),
      ("handle and cable to the shorts",min(r["cloth"] for r in rows),min(r["cloth"] for r in rows)>.002),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY upper-arm twist, least / most",(round(min(r["uptwist"] for r in rows)),round(mx("uptwist"))),max(abs(r["uptwist"]) for r in rows)<75),("KIT ONLY forearm twist, least / most, step",(min(r["twist"] for r in rows),mx("twist"),step("twist")),step("twist")<12),("foot misses its place (mm)",am,am<2)]
    full="all" in ARGV
    for n_,v,ok in ch:
        if full or not ok: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    print(len(rows),"frames,",len(seen),"different;",sum(not c[2] for c in ch),"of",len(ch),"checks fail; nearest frame part",{r["frame_part"] for r in rows},"loosest finger",{r["loose"] for r in rows})
K_=S["timing"]["keys"]
def scene(body,w):
    H=handles(w,L0); Q,col=body(bighead(pose(q_at(w))[0]))
    if ONE: x=body.half; col=np.where(~x[:,None]&(col[:,:1]!=75),np.array([232,230,228.]),col)
    return [(Q,col)]+drawn(H)
def sketch(out,yaws,pitch=None,px=520):
    body=painted(); k=4; body.half=np.tile(REST[b.F][:,:,0].mean(1)>=-1e-6,k*k); p=S["camera"]["pitch"] if pitch is None else pitch; it=[scene(body,w) for w in(0,.5,1)]; mid,sp,near,ns_=np.array(C.get("mid",(0,0,1.05))),C.get("span",2.95),np.array(C.get("near",(0,-.15,1.30))),C.get("near_span",1.55)
    if yaws: rows=[np.hstack([K.draw(it[i],y,p,mid,sp,430) for y in yaws]) for i in(0,2)]
    else: y=S["camera"]["yaw"]; rows=[np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]),np.hstack([K.draw(i,y,p,near,ns_,px) for i in it]),np.hstack([K.draw(it[0],90,4,mid,sp,px),K.draw(it[2],90,4,mid,sp,px),K.draw(it[2],0,85,near,ns_,px)])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(OUT,exist_ok=True)
    if "dry" not in opt and not __import__("lockrecipe").held(KEY,ARGV): open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(OUT+KEY+"-yaws.png",[int(x) for x in opt["yaws"].split(",")],int(opt["pitch"]) if "pitch" in opt else None)
    if "sketch" in opt: sketch(OUT+KEY+".png",None)
    print("seconds",round(time.time()-T0))
