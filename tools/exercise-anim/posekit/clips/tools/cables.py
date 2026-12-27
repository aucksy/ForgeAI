"""cables.py <key> [check[=step]] [sketch] [yaws=a,b,..] [dry] [try={"gx":..}]: a handle on a cable (pushdowns, seated rows). Writes specs/<key>.json (not with "dry"), measures the clip with the cloud's own
lines (bar_gaps.py cable_frame + cable_checks), draws cables/<key>.png. Drawing parts come from curls.py.
A RELATIVE = CH[key] = dict(base=..., only what differs). kind "stand" (pushdown): lean = trunk forward, fwd / out = degrees of the upper arm forward / away from the trunk (it stays there), start / end = degrees of elbow bend.
 ends_up = a rope that leaves the fist under the little finger (low wheel): (length toward the rope, toward the knob over the thumb);
 curl=True: fwd / out = (start, end); low = (y, z) where the cable leaves a LOW wheel in front of the feet (the high wheels then only lead it to the plates); eye = the cable's eye on the handle;
 long=True: long arms go round the shoulder joint: start / end = dict(ang = hand's direction from straight down, forward; bend = elbow, pole in world directions); away = the tower stands so much further from the body;
 kind "seat" (row): lean = (start, end) trunk forward, seat = height of the hip joints' root, foot = (out, up) of the ankle, slope = foot plate from level, knee = bend, toe; start = elbow bend, up = handle over the root (m), gap = air between handle or hand and belly at the end.
 both: handle = "bar" (gx = hand from the middle, half = half its length) or "v" (palms face each other, slant = top of the grips leans forward); palm -1 = down, 1 = up; pole = where the elbow points (out, FORWARD: minus = back, up; trunk's frame);
 handle also "rowbar" = bar for rows, the eye in front, ends = (out, back, down) of its bent ends; "vbar" = angled pushdown bar (slope), "rope" (length; gx and hold = (start, end): hold = thumb end leans (forward, inward) in degrees off upright); ends = (out, drop) of a long bar with bent ends;
 blade = shoulder blades (start, end); wheel = where the cable meets the pulley (y, z; a row: only y); neck; set = {"dotted.path": value} for the rest."""
import sys,os,json,copy,time,re,math
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
CH={
 "triceps_pushdown":dict(name="Triceps Pushdown",kind="stand",move="pushdown",env={"FA_TRI":"1"},primary=["triceps"],secondary=[],yaw=130,pitch=12,handle="bar",gx=.262,half=.335,palm=-1,lean=7,fwd=17,out=8,start=96,end=9.5,blade=(0,0),neck=(-3,-2),foot=[.13,0,.074],toe=10,wheel=(-.42,1.93),
   keys=[[0,"start"],[1.0,"end"],[1.2,"end"],[2.8,"start"],[3.0,"start"]]),
 "seated_cable_row":dict(name="Seated Cable Row",kind="seat",move="cable_row",primary=["upper_back"],secondary=["lats","biceps","rear_delts"],yaw=140,pitch=22,handle="v",gx=.058,slant=24,lean=(4,-3),seat=.52,foot=(.17,.24),slope=60,toe=5,knee=25,start=11,up=.21,gap=.0105,
   pole=((.55,-.5,-.6),(.45,-.85,0)),blade=(10,-10),neck=(-2,-2),wheel=(-1.12,),keys=[[0,"start"],[1.0,"end"],[1.3,"end"],[2.8,"start"],[3.0,"start"]]),
 "rope_triceps_pushdown":dict(base="triceps_pushdown",name="Rope Triceps Pushdown",yaw=120,move="rope_pushdown",handle="rope",gx=(.085,.22),hold=((4,6),(62,8)),length=.34),
 "v_bar_triceps_pushdown":dict(base="triceps_pushdown",name="V-Bar Triceps Pushdown",move="v_pushdown",handle="vbar",gx=.14,slope=22,fwd=21,out=2.5,start=92,end=10),
 "reverse_grip_triceps_pushdown":dict(base="triceps_pushdown",name="Reverse-Grip Triceps Pushdown",move="reverse_pushdown",palm=1,gx=.30,half=.38,fwd=11,start=90,yaw=112,pitch=16),
 "straight_arm_pulldown":dict(base="triceps_pushdown",name="Straight-Arm Pulldown",move="straight_pulldown",long=True,primary=["lats"],secondary=["triceps"],yaw=135,gx=.24,half=.33,lean=18,hip=.978,back=.13,neck=(-7,-6),away=.36,wheel=(-.78,1.93),
   start=dict(ang=106,bend=14,pole=(.9,0,-.4)),end=dict(ang=8,bend=14,pole=(.8,.6,0)),blade=(8,-3)),
 "cable_pullover":dict(base="straight_arm_pulldown",name="Cable Pullover",move="rope_pullover",handle="rope",gx=(.10,.18),hold=((-14,10),(66,12)),length=.28,wheel=(-.88,2.08),start=dict(ang=106,bend=14,pole=(.8,.1,-.5)),end=dict(ang=13,bend=16,pole=(.7,.7,0))),
 "cable_curl":dict(name="Cable Curl",kind="stand",curl=True,move="cable_curl",env={"FA_FORE":"1","FA_SHAPES":None},primary=["biceps"],secondary=["forearms"],yaw=57,pitch=10,handle="rowbar",gx=.28,half=.35,eye=(0,-.028,-.053),palm=1,lean=0,back=.066,fwd=(2,12),out=(8,8),start=22,end=124,blade=(0,0),
   neck=(0,0),foot=[.13,0,.074],toe=10,low=(-.55,.17),away=.15,wheel=(-.66,1.93),keys=[[0,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]),
 "cable_reverse_curl":dict(base="cable_curl",name="Cable Reverse Curl",move="cable_curl_back",primary=["forearms"],secondary=["biceps"],palm=-1,gx=.27,half=.36,fwd=(7,15),out=10),
 "rope_hammer_curl":dict(base="cable_curl",name="Rope Hammer Curl",move="rope_curl",yaw=50,handle="rope",gx=(.135,.13),hold=((43,14),(-46,4)),length=.40,ends_up=(.07,.05),fwd=(13,19),start=24,end=120,low=(-.40,.17),away=.05,wheel=(-.66,1.93)),
 "rope_cable_curl":dict(base="rope_hammer_curl",name="Rope Cable Curl",move="rope_curl_out",gx=(.135,.186),hold=((43,14),(-40,-50)),end=110),
 "cable_upright_row":dict(name="Cable Upright Row",kind="stand",taken="barbell_upright_row",move="cable_upright",primary=["side_delts"],secondary=["traps","biceps"],yaw=57,pitch=20,handle="rowbar",gx=.28,half=.35,eye=(0,-.028,-.053),palm=-1,lean=0,neck=(0,0),foot=[.13,0,.074],toe=10,
   low=(-.55,.17),away=.15,wheel=(-.66,1.93),keys=[[0,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]),
 "cable_shrug":dict(base="cable_upright_row",name="Cable Shrug",yaw=150,pitch=14,taken="barbell_shrug",move="cable_shrug",primary=["traps"],secondary=["forearms"]),
 # with a bench (27 Dec 2026): bench=True takes the bench of the taken recipe too; swap = its start and end change places (the plates must rest at the start); flip = the tower stands on the other side (y -> flip - y)
 "cable_preacher_curl":dict(base="cable_upright_row",name="Cable Preacher Curl",taken="barbell_preacher_curl",bench=True,move="preacher_cable",env={"FA_SIDE":None},primary=["biceps"],secondary=["forearms"],yaw=57,pitch=14,palm=1,low=(-1.05,.17),away=.65,wheel=(-1.16,1.93)),
 "cable_skull_crusher":dict(base="cable_upright_row",name="Cable Skull Crusher",taken="barbell_skull_crusher",bench=True,swap=True,flip=1.35,low=(-.55,.27),move="skull_cable",env={"FA_SIDE":None},primary=["triceps"],secondary=[],yaw=52,pitch=16,eye=(0,.058,-.012),mid=(0,.5,.9),keys=[[0,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]),
 "incline_cable_triceps_extension":dict(base="cable_skull_crusher",name="Incline Cable Triceps Extension",taken="incline_barbell_skull_crusher",cut=.085,eye=(0,.05,-.03)),
 "straight_bar_cable_row":dict(base="seated_cable_row",name="Straight-Bar Cable Row",move="cable_row_bar",handle="rowbar",gx=.25,half=.34,palm=-1,pole=((.75,-.35,-.55),(.5,-.85,-.1))),
 "wide_grip_cable_row":dict(base="seated_cable_row",name="Wide-Grip Cable Row",move="cable_row_wide",handle="rowbar",gx=.40,half=.47,ends=(.10,.05,.04),palm=-1,up=.33,pole=((.9,-.2,-.35),(.85,-.5,-.1)),secondary=["rear_delts","lats","biceps"]),
}
def merged(k):
    c=CH[k]
    if "base" not in c: return copy.deepcopy(c)
    o=merged(c["base"])
    for a,v in c.items(): o[a]={**o[a],**v} if isinstance(v,dict) and isinstance(o.get(a),dict) else v
    return o
C=merged(KEY)
if "taken" in C: TK=json.load(open(WT+"specs/"+C["taken"]+".json")); C["env"]={**TK["env"],**C.get("env",{})}; C.update({k:TK["camera"][k] for k in("yaw","pitch") if k not in CH[KEY]}); C["gx"]=TK["props"]["bar"]["grip_x"]; C["half"]=C["gx"]+.09   # the ready free-weight clip gives body, arms and paint; bar, cable and tower are new
[C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]; SEAT=C["kind"]=="seat"; V=C["handle"] in("v","vbar","rope"); ROPE=C["handle"]=="rope"; HALF=C["handle"]=="vbar" or (not SEAT and C.get("palm")==1); SCAN=V or HALF   # HALF, SCAN: how the straight end of the arm is solved
tb=json.load(open(WT+"specs/barbell_row.json")); env={**tb["env"],"FA_MIN_STROKE":"9",**C.get("env",{})}
env={k:v for k,v in env.items() if v is not None}
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import inspect,pk,arc,bar_gaps as BG; from pk import *
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
assert "return b.skin(),I" in src; n0=dict(pk.__dict__); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]   # solving needs no skin
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read()
def take(*names):
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
take("bighead","uptwist","depth")
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=PT if "FA_FORE" in env else re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); PT=PT if "FA_FORE" in env else re.sub(r"\+\[M\.fore_loops[^\n]*","",PT); exec(PT,globals())
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); r1=lambda v,n=4:[round(float(x),n) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]
BAR={"type":"v_handle","lead":True,"grip_x":C["gx"],"slant":C["slant"],"up":.062,"low":.084,"r":R,"eye":[0,-.15,0]} if C["handle"]=="v" else {"type":"lat_bar","lead":True,"grip_x":C["gx"],"half":C["half"],"out":C.get("ends",(0,0))[0],"drop":C.get("ends",(0,0))[1],"r":R}
if C["handle"]=="rowbar": BAR={"type":"row_bar","lead":True,"grip_x":C["gx"],"half":C["half"],"ends":list(C.get("ends",(0,0,0))),"eye":list(C.get("eye",(0,-.06,0))),"r":R}
if C["handle"]=="vbar": BAR={"type":"v_bar","lead":True,"grip_x":C["gx"],"slope":C["slope"],"r":R,"eye":[0,0,round(C["gx"]*math.tan(math.radians(C["slope"]))+.045,4)]}
if ROPE: BAR={"type":"rope","lead":True,"r":R,"length":C["length"],"wheel":[0,*C.get("low",C["wheel"])],**({"below":True,"up":C["ends_up"][0],"low":C["ends_up"][1]} if "ends_up" in C else {})}
def hold(i): a,f=(math.radians(x) for x in C["hold"][i]); return un(np.array([-math.sin(f),-math.sin(a)*math.cos(f),math.cos(a)*math.cos(f)]))
now=lambda q:arc.rope(BAR,q) if ROPE else BAR   # the handle on this frame; only a rope changes its shape
AXW=None if ROPE else np.array(arc.grip_line(BAR))*(1 if V else C["palm"])
j=lambda n:b.R[b.i[n]][:3,3]; HO=j("upperleg01.L")-R0; LL=[np.linalg.norm(j(q)-j(p)) for p,q in(("upperleg01.L","lowerleg01.L"),("lowerleg01.L","foot.L"))]
if SEAT:   # feet on their plates: the leg's length at this knee bend gives the place
    k=math.radians(C["knee"]); D=math.sqrt(LL[0]**2+LL[1]**2+2*LL[0]*LL[1]*math.cos(k)); H=np.array([0,0,C["seat"]])+HO; x,z=C["foot"]; SL=euler((-C["slope"],0,0)); Q=SL@euler((0,0,C["toe"]))
    FOOT_={"at":r1([x,H[1]-math.sqrt(D*D-(x-H[0])**2-(z-H[2])**2),z]),"rot":r1([math.degrees(v) for v in(math.atan2(Q[2,1],Q[2,2]),-math.asin(Q[2,0]),math.atan2(Q[1,0],Q[0,0]))],3)}; KNEE=[.34,-.42,1.4]; ROOT=[[0,0,C["seat"]],[0,0,C["seat"]]]; LEAN=C["lean"]
else: FOOT_={"at":C["foot"],"rot":[0,0,C["toe"]]}; KNEE=[.30,-1.0,.97]; ROOT=[[0,C.get("back",.066),C.get("hip",.976)]]*2; LEAN=(C["lean"],)*2
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":tb["grip_fit"],"props":{"bar":BAR},"camera":dict(tb["camera"],yaw=C["yaw"],pitch=C["pitch"]),
 "timing":{"fps":30,"keys":C["keys"]},"effort":{"start":0.0,"end":1.0},"check":{"move":C["move"]},"leg_solver":"direct","defaults":{"feet":{"L":FOOT_},"knees":{"L":KNEE},"bones":{"neck01":[C["neck"][0],0,0],"head":[C["neck"][1],0,0]}},"poses":{},"machine":{"parts":[]},"env":env}
if C.get("palm")==1 and not SEAT: S["grip_step"]=.6
for k,v in C.get("set",{}).items():
    o=S; *p,l=k.split("."); [o:=o[x] for x in p]; o[l]=v
if "taken" in C: S["defaults"]=copy.deepcopy(TK["defaults"]); S["poses"]=copy.deepcopy(TK["poses"]); S["timing"]=copy.deepcopy(TK["timing"]); S["effort"]=copy.deepcopy(TK.get("effort",S["effort"])); [S.update({k:copy.deepcopy(TK[k])}) for k in("grip_fit","grip_step","leg_solver") if k in TK]
K_=S["timing"]["keys"]; PO=S["poses"]; NM=("start","end")
def q_(root,bones,at,pole,axis,gx=None): d=S["defaults"]; return dict(loc=root["loc"],rot=root["rot"],bones={**d["bones"],**bones},foot=d["feet"]["L"]["at"],frot=d["feet"]["L"]["rot"],knee=d["knees"]["L"],bar=list(at),gx=C["gx"] if gx is None else gx,pole=pole,axis=axis,step=.6 if ROPE else S.get("grip_step",1.))
part={}; side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]; SETS=BG.arm_sets(REST,b.F,np.where(isb,nm,"")); HI=np.where(part["hand"])[0][::3]
def under(P): P=P[part["trunk"]|part["leg"]]; return float(P[(np.abs(P[:,1]-.02)<.21)&(P[:,0]<.18)][:,2].min())
def solve():
    if SEAT:   # the trunk rocks a little on the hips; the skin on the seat keeps its height
        u=[under(pose(q_({"loc":ROOT[i],"rot":[LEAN[i],0,0]},{},[0,-.45,.8],[.5,-.8,0],[0,0,1.]))[0]) for i in(0,1)]; ROOT[1][2]=round(ROOT[1][2]+u[0]-u[1],4)
    for i,n in enumerate(NM):
        root={"loc":ROOT[i],"rot":[LEAN[i],0,0]}; bn={"clavicle.L":[0,0,C["blade"][i]]} if not SEAT else {"clavicle.L":[-C["blade"][i]*0,0,0]}
        if SEAT: bn=dict(json.load(open(WT+"specs/barbell_row.json"))["poses"][n]["bones"]); bn={k:v for k,v in bn.items() if k.startswith("clavicle")}
        gx=C["gx"][i] if ROPE else C["gx"]; q0=lambda at,pole,ax=(0,0,1.):q_(root,bn,at,pole,list(ax),gx); pose(q0([0,-.4,1.],[0,-1,0])); T=torso()[0]; ax=(T.T@(hold(i) if ROPE else AXW)).tolist(); Sh=b.head("upperarm01.L"); L1=np.linalg.norm(b.head("lowerarm01.L")-Sh); e=0
        if C.get("long"):
            c=C[n]; a=math.radians(c["ang"]); pole=(T.T@np.array(c["pole"],float)).tolist(); lo,hi=.42,.74; mk=lambda r:[0,Sh[1]-r*math.sin(a),Sh[2]-r*math.cos(a)]
            for _ in range(16): m=(lo+hi)/2; I=bones_only(q0(mk(m),pole,ax))[1]; lo,hi=(m,hi) if I["elbow"]>c["bend"] and I["hand_mm"]<1 else (lo,m)
            v={"way":"swing","at":r1(mk(lo)),"pivot":r1([0,*Sh[1:]]),"pole":r1(pole)}
            if ROPE: v.pop("way"); v["pivot"]=r1(Sh); v["rope"]={"x":gx,"dir":r1(hold(i),5)}
        elif SEAT:
            pole=C["pole"][i]; z=C["seat"]+C["up"]; f=lambda y,p=bones_only:p(q0([0,y,z],pole,ax))
            if i==0:
                lo,hi=-.75,-.3   # the nearer, the more bent
                for _ in range(18): m=(lo+hi)/2; I=f(m)[1]; lo,hi=(lo,m) if I["elbow"]>C["start"] and I["hand_mm"]<1 else (m,hi)
                at=[0,hi,z]
            else:
                def air(y): P=f(y,pose)[0]; N=BG.normals(P,b.F); return min(BG.small_gap(P,N,HI,SETS["arm_trunk"][1]),float(BG.handle_gap(P[part["trunk"]],[0,y,z],BAR).min()))
                lo,hi=-.4,-.1
                for _ in range(12): m=(lo+hi)/2; lo,hi=(m,hi) if air(m)>C["gap"] else (lo,m)
                at=[0,lo,z]
            v={"at":r1(at),"pole":list(pole)}
        else:
            two=lambda k:C[k][i] if isinstance(C[k],(tuple,list)) else C[k]; f_,o_=math.radians(two("fwd")),math.radians(two("out")); up=np.array(euler(root["rot"])@np.array([math.sin(o_),-math.sin(f_)*math.cos(o_),-math.cos(f_)*math.cos(o_)])); E=Sh+L1*up; pole=(T.T@up).tolist(); a_=(5**.5-1)/2
            def best(g,r):   # the hand's distance from the elbow that leaves the elbow in its place
                if HALF:   # nearly straight arms: small steps run away here, so halve the interval instead
                    lo,hi=.22,.42
                    for _ in range(15):
                        r=(lo+hi)/2; at=[0,E[1]-r*math.sin(g),E[2]-r*math.cos(g)]; I=bones_only(q0(at,pole,ax))[1]; d=E-b.head("lowerarm01.L"); lo,hi=(r,hi) if d@un(np.array([gx-E[0],at[1]-E[1],at[2]-E[2]]))>0 else (lo,r)
                    return at,float(np.linalg.norm(d)),I["elbow"],r
                for _ in range(16 if SCAN else 6):
                    at=[0,E[1]-r*math.sin(g),E[2]-r*math.cos(g)]; I=bones_only(q0(at,pole,ax))[1]; d=E-b.head("lowerarm01.L"); u=un(np.array([gx-E[0],at[1]-E[1],at[2]-E[2]]))
                    if abs(d@u)<1e-4: break
                    r+=float(d@u)
                return at,float(np.linalg.norm(d)),I["elbow"],r
            g=math.radians(C[n]+two("fwd")-C["lean"]); scan=SCAN and C[n]<110; rr=.33
            if scan:   # a hand turned inward sits beside the forearm's line: look for the straightest arm first, then bend it from there
                sc=[(round(y[2]+3000*y[1],1),d) for d in range(-28,29,4) for y in [best(g+math.radians(d),rr)]]; d0=min(sc)[1]; lo,hi=g+math.radians(d0),g+math.radians(d0+(40 if i else 60)); print("   straightest arm (deg)",min(sc),"others",[x[0] for x in sc] if "scan" in ARGV else "")
                for _ in range(14): m=(lo+hi)/2; at,e,el,rr=best(m,rr); lo,hi=(m,hi) if el<C[n] else (lo,m)
            for _ in range(0 if scan else 6):
                at,e,el,rr=best(g,rr); g+=math.radians(C[n]-el)*.9
                if abs(C[n]-el)<.1: break
            v={"at":r1(at),"pivot":r1([0,E[1],E[2]]),"pole":r1(pole)}
            if ROPE: v["pivot"]=r1(E); v["rope"]={"x":gx,"dir":r1(hold(i),5)}
        I=pose(q0(v["at"],v["pole"],ax))[1]; PO[n]={"root":root,"bones":bn,"lever":v,"hands":{"L":{"lever":True,"axis":r1(ax,5)}}}
        print(f"solved {n}: elbow misses its place by {e*1000:.1f} mm",{k:I[k] for k in("elbow","wrist","twist","knee","hand_mm","axis_off","ankle_mm","S","E","kneeP")},"uptwist",round(uptwist()),"handle",v["at"])
if "taken" not in C: solve()
else:
    if C.get("swap"): PO["start"],PO["end"]=PO["end"],PO["start"]; S["timing"]={"fps":30,"keys":C["keys"]}; S["effort"]={"start":0.,"end":1.}; K_=S["timing"]["keys"]
    for n in NM: PO[n].setdefault("root",S["defaults"]["root"]); PO[n].setdefault("hands",S["defaults"]["hands"]); PO[n].setdefault("bones",{})
def lever(w):
    a,z=PO["start"]["lever"],PO["end"]["lever"]; return arc.swing(a,z,w) if "pivot" in a else {k:mix(a[k],z[k],w) for k in("at","pole")}
def q_at(w):
    a,z=PO["start"],PO["end"]; lv=lever(w);
    if ROPE: b.reset(); b.xf("root",rootX(a["root"]["loc"],a["root"]["rot"])); return {**q_(a["root"],{k:mix(a["bones"][k],z["bones"][k],w) for k in a["bones"]},lv["at"],lv["pole"],(torso()[0].T@un(np.array(lv["rope"]["dir"]))).tolist(),lv["rope"]["x"]),"now":now(lv)}
    return q_({k:mix(a["root"][k],z["root"][k],w) for k in("loc","rot")},{k:mix(a["bones"][k],z["bones"][k],w) for k in a["bones"]},lv["at"],lv["pole"],mix(a["hands"]["L"]["axis"],z["hands"]["L"]["axis"],w))
# ---- the machine: stack, wheels and cable as at the lat pulldown
def machine():
    c0=PO["start"]["lever"]["at"]; bx=lambda n,s,a,m="frame",**k:dict(name=n,shape="box",size=s,at=r1(a),mat=m,**k); wh=lambda n,y,z:dict(name=n,shape="cyl",size=[.055,.035],at=r1([0,y,z]),mat="rubber",rot=[0,0,90]); rod=lambda n,a,z,**k:dict(name=n,shape="rod",size=[.006],a=a,b=z,mat="rubber",check=False,**k)
    CLIP=[0,C["wheel"][0],c0[2] if SEAT else C["wheel"][1]]; top_=CLIP; CLIP=[0,*C["low"]] if "low" in C else CLIP; FL=C.get("flip"); fy=lambda v:[v[0],round(FL-v[1],4),v[2]] if FL is not None else v; L0=round(arc.pulled(c0,now(PO["start"]["lever"]),fy(CLIP)),5); wr=.055; holders=lambda y,z:bx("wheel holder",[.008,.04,.11],[.024,y,z],mirror=True)
    if SEAT:
        yc=CLIP[1]-wr; top=1.28; ys=yc-2*wr; lo=min(PO_z); P=[bx("seat",[.36,.42,.07],[0,.02,lo-.035],"pad",role="pad"),bx("seat plate",[.22,.34,.02],[0,.02,lo-.08]),bx("seat post",[.07,.07,lo-.09],[0,.02,(lo-.09)/2]),bx("rear floor bar",[.5,.07,.05],[0,.17,.027])]
        A=np.array(FOOT_["at"]); mid=A+SL@np.array([0,-.055,-.084]); mid[0]=A[0]+.005; P+=[dict(name="foot plate",shape="box",size=[.15,.29,.02],at=r1(mid),rot=[-C["slope"],0,0],mat="iron",role="foot",mirror=True)]
        bk=A+SL@np.array([0,-.055,-.139]); P+=[bx("foot plate bar",[.42,.05,.05],[0,bk[1],bk[2]]),bx("foot plate post",[.06,.05,bk[2]-.02],[0,bk[1],(bk[2]-.02)/2+.01]),bx("floor beam",[.08,.2-ys,.06],[0,(ys+.2)/2,.03]),bx("front floor bar",[.6,.07,.05],[0,ys,.027])]
        P+=[bx("upright",[.05,.05,top],[.215,ys,top/2],mirror=True),bx("top cross piece",[.48,.06,.06],[0,ys,top+.03]),bx("top arm",[.05,ys*-1+yc+.10,.05],[0,(ys+yc+.06)/2,top+.03]),bx("low wheel arm",[.05,.05,CLIP[2]-.04],[0,CLIP[1]+0,(CLIP[2]-.04)/2+0]) if 0 else bx("low wheel post",[.05,.05,CLIP[2]-.02],[0,CLIP[1]+.02,(CLIP[2]-.02)/2]),
            wh("low wheel",CLIP[1],CLIP[2]+wr),bx("low wheel holder",[.008,.04,.12],[.024,CLIP[1]+.0,CLIP[2]+.02],mirror=True),wh("top wheel",yc-wr,top-.08),holders(yc-wr,top-.04)]
        cables=[rod("cable up from the low wheel",[0,yc,CLIP[2]+wr],[0,yc,top-.08])]; zt=top-.08; gz=top
    else:
        aw=C.get("away",0); ys=-.95-aw; yw=top_[1]-wr; zt=top_[2]; fr=C["wheel"][0]+.06
        P=[bx("floor beam",[.08,.62,.06],[0,-.74-aw,.03]),bx("rear floor bar",[.6,.07,.05],[0,-.44-aw,.027]),bx("front floor bar",[.7,.07,.05],[0,-1.03-aw,.027]),bx("post",[.08,.08,zt+.08],[0,-.77-aw,(zt+.08)/2]),bx("top arm",[.07,fr+.985+aw,.07],[0,(fr-.985-aw)/2,zt+.11]),wh("wheel over bar",yw,zt),wh("wheel over stack",ys+wr,zt),holders(yw,zt+.04),holders(ys+wr,zt+.04)]
        P+=[bx("cross piece over the plates",[.32,.06,.07],[0,ys,zt+.11])]; cables=[rod("cable over the wheels",[0,yw,zt+wr],[0,ys+wr,zt+wr])]; gz=zt+.08
        if "low" in C:   # the low pulley: the cable goes round it and up to the high wheels
            y_,z_=CLIP[1]-wr,CLIP[2]; h_=lambda n,y:[wh(n,y,z_),bx(n+" holder",[.008,.05,z_+.02],[.024,y,(z_+.02)/2],mirror=True)]
            if abs(y_-wr-top_[1])>1e-6: y2=top_[1]+wr; assert y_-y2>2*wr+.01; P+=h_("second low wheel",y2); cables+=[rod("cable along the floor",[0,y_,z_-wr],[0,y2,z_-wr])]   # further to the tower, away from the hands
            else: y2=y_
            P+=h_("low wheel",y_); cables+=[rod("cable up from the low wheel",[0,y2-wr,z_],[0,y2-wr,zt])]
    P+=[bx("foot of the plates",[.34,.15,.022],[0,ys,.062]),dict(name="guide rod",shape="rod",size=[.01],a=r1([.12,ys,.05]),b=r1([.12,ys,gz]),mat="chrome",mirror=True)]
    up=lambda z:{"counter":"bar","wheel":r1(CLIP),"length":L0,"rest":r1([0,ys,z])}
    for i in range(12): z=.09+i*.038; P.append(bx(f"plate {i+1}",[.34,.13,.034],[0,ys,z],"iron",bevel=.004) if i<7 else dict(name=f"plate {i+1}",shape="box",size=[.34,.13,.034],at=up(z),mat="iron",bevel=.004,role="plate"))
    if C.get("bench"):
        P+=cables+[rod("cable to the plates",up(z),[0,ys,zt])]
        for q in P:
            if q["shape"]=="rod": q.update({k:({**q[k],"wheel":fy(q[k]["wheel"]),"rest":fy(q[k]["rest"])} if isinstance(q[k],dict) else r1(fy(q[k]))) for k in("a","b")})
            else: q["at"]={**q["at"],"wheel":fy(q["at"]["wheel"]),"rest":fy(q["at"]["rest"])} if isinstance(q["at"],dict) else fy(q["at"])
        BP=copy.deepcopy(TK["machine"]["parts"]); [(q["at"].__setitem__(slice(None),r1(np.array(q["at"])-euler(q.get("rot",(0,0,0)))@np.array([0,C["cut"]/2,0]))),q["size"].__setitem__(1,round(q["size"][1]-C["cut"],4))) for q in BP if "cut" in C and q["name"]=="back pad"]; return [{**q,"role":"bench"} for q in BP]+P+[rod("cable to the handle",{"prop":"bar","loc":BAR.get("eye",[0,0,.05])},r1(fy(CLIP)),role="cable")]
    return P+cables+[rod("cable to the handle",{"prop":"bar_eye","loc":[0,0,0]} if ROPE else {"prop":"bar","loc":BAR.get("eye",[0,0,.05])},r1(CLIP),role="cable"),rod("cable to the plates",up(z),r1([0,ys,zt]))]
if SEAT:   # the seat lies right under the skin that sits on it
    PO_z=[]
    for w in(0,.5,1): PO_z.append(under(pose(q_at(w))[0])+.004)
PARTS=S["machine"]["parts"]=machine(); CB=next(p for p in PARTS if p.get("role")=="cable"); LIFT=next(p for p in PARTS if p.get("role")=="plate")
def pt(v,c,h=None):
    h=h or BAR
    if isinstance(v,dict): return np.array(v["rest"])+[0,0,arc.pulled(c,h,v["wheel"])-v["length"]] if "counter" in v else np.array(c)+(h["eye"] if ROPE else v["loc"])
    return np.array(v,float)
def solids():
    for p in PARTS:
        for sx in((1,-1) if p.get("mirror") else(1,)): yield p,sx,(None if p["shape"]=="rod" else (lambda r:M4((r[0],sx*r[1],sx*r[2]),pt(p["at"],[0,0,0] if not isinstance(p["at"],dict) else PO["start"]["lever"]["at"],now(PO["start"]["lever"]))*[sx,1,1]))(p.get("rot",(0,0,0))))
THINGS=[(p["name"],p.get("role",""),p["shape"],M,p["size"]) for p,sx,M in solids() if M is not None and p.get("role")!="plate"]
def drawn(c,h=None):
    h=h or BAR
    o=[(K.cyl(a-(z-a)*15*(r>.022),z+(z-a)*15*(r>.022),r,14),COL["rubber" if g or ROPE else "chrome"]) for a,z,r,g in BG.handle_parts(c,h)]
    if ROPE: o.append((K.cyl(np.array(c)+h["knot"],np.array(c)+h["eye"],.021,16),COL["chrome"]))
    for p,sx,M in solids():
        if M is None: o.append((K.cyl(pt(p["a"],c,h)*[sx,1,1],pt(p["b"],c,h)*[sx,1,1],p["size"][0],10),COL[p["mat"]])); continue
        M=M.copy(); M[:3,3]=pt(p["at"],c,h)*[sx,1,1]
        if p["shape"]=="box": o.append((K.box(p["size"],M),COL[p["mat"]]))
        else: y=M[:3,1]*p["size"][1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,p["size"][0],20),COL[p["mat"]]))
    return o
z0=REST[:,2]; CLOTH=LEG&isb&side|part["trunk"]; CLOTH&=(z0<1.103)&(z0>.738); COFF=.0065+.016*np.clip((1.008-z0)/.27,0,1)**.8   # the shorts stand off the skin
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e_=int(round([k[0] for k in K_ if k[1]=="end"][0]*30))//stp; seen={}; rows=[]; skin=[]
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w not in seen:
            q=q_at(w); P,I=pose14(q); c=q["bar"]; h_=q.get("now",BAR); H=b.head; J=dict(L=[H(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(c)+[q["gx"],0,0]]); tw=uptwist(); P=bighead(P)
            r=BG.cable_frame(P,b.F,part,fg,FT,H("foot.L"),FOOT_["rot"][2],{"L":SETS},J,h_,c,CB["b"],CB["size"][0],THINGS,(H("spine05"),H("neck01")),(H("upperleg01.L"),H("lowerleg01.L")))
            r.update(rise=float(pt(LIFT["at"],c,h_)[2]-LIFT["at"]["rest"][2]),cloth=float((BG.handle_gap(P,c,h_)-COFF)[CLOTH].min()),uptwist=tw,**{k:I[k] for k in("hand_mm","elbow","wrist","twist","ankle_mm")}); G4=b.M[b.i["wrist.L"]]@G; r["axis_off"]=float(np.degrees(np.arccos(min(1,abs(G4[:3,0]@(AXW if not ROPE else np.array(h_["dir"]))))))); seen[w]=(r,P[isb])
        rows.append(seen[w][0]); skin.append(seen[w][1])
    mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))/stp**2
    T_={}; [T_.__setitem__(p1,round(T_.get(p1,0)+t1-t0,3)) for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]) if p0!=p1]
    ch=BG.cable_checks(rows,0,e_,jump,T_["end"],T_["start"],C["move"])+[("hands on the handle (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off the handle (deg)",mx("axis_off"),mx("axis_off")<3),("fingers off the handle",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the handle",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",mx("wrist"),mx("wrist")<25),
      ("handle to the shorts",min(r["cloth"] for r in rows),min(r["cloth"] for r in rows)>.002),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY upper-arm twist, least / most",(round(min(r["uptwist"] for r in rows)),round(mx("uptwist"))),max(abs(r["uptwist"]) for r in rows)<(80 if C.get("bench") else 75)),("KIT ONLY forearm twist, least / most, step",(min(r["twist"] for r in rows),mx("twist"),step("twist")),step("twist")<12),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
    for n_,v,ok in ch: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    print(len(rows),"frames,",len(seen),"different;",sum(not c[2] for c in ch),"of",len(ch),"checks fail; nearest parts",{r["machine_part"] for r in rows},{r["frame_part"] for r in rows})
def scene(body,w): q=q_at(w); Q,col=body(bighead(pose(q)[0])); return [(Q,col),((Q*[-1,1,1])[:,::-1],col)]+drawn(q["bar"],q.get("now"))
def sketch(out,yaws,px=520):
    body=painted(); p=S["camera"]["pitch"]; it=[scene(body,w) for w in(0,.5,1)]; mid,sp,near=(np.array([0,-.55,.72]),2.0,np.array([0,-.12,.90])) if SEAT else (np.array(C.get("mid",[0,-.42,1.02])),2.25 if not C.get("bench") else 3.,np.array([.05,-.12,1.18]) if "mid" not in C else np.array(C["mid"]))
    if yaws: rows=[np.hstack([K.draw(it[i],y,p,near,1.15,400) for y in yaws]) for i in(0,2)]
    else: y=S["camera"]["yaw"]; rows=[np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]),np.hstack([K.draw(i,y,p,near,1.05,px) for i in it]),np.hstack([K.draw(i,90,4,mid,sp,px) for i in it])]+[np.hstack([K.draw(it[2],a,z,near,1.05,px) for a,z in((60,25),(180,10),(20,12))])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"cables",exist_ok=True)
    if "dry" not in opt: open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"cables/{KEY}-yaws.png",[int(x) for x in opt["yaws"].split(",")])
    if "sketch" in opt: sketch(HERE+f"cables/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
