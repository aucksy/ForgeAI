"""squats.py <key> [check[=step]] [sketch] [yaws=a,b,..] [dry]: squats with the weight in FRONT, a fixed point of the trunk (bar field "carry" of animate.py, as the back squat).
Writes specs/<key>.json, measures the clip with the cloud's own lines (bar_gaps.py squat_checks), draws squats/<key>.png. Drawing parts come from curls.py and hinge.py.
 kind "goblet": one upright dumbbell; hands = squats/cupfit.json (cup.py); zc = its middle over the hip root (m), tilt = degrees against the trunk, press = m into the chest.
 lean = trunk (standing, bottom); below = hip joint under the knee joint at the bottom (m); fx, toe = foot; shin = degrees at the bottom. The knees stand over the toe line; the line of the weight follows
 from the bottom pose, and the hips from that line on every frame. Two dumbbells at the sides: hinge.py (dumbbell_squat)."""
import sys,os,json,re,math,time,inspect
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
KEYS=[[0,"start"],[1.6,"end","smoother"],[1.7,"end"],[2.9,"start","smoother"],[3.0,"start"]]
CH={"goblet_squat":dict(name="Goblet Squat",kind="goblet",primary=["quads"],secondary=["glutes","adductors"],yaw=40,pitch=10,fx=.225,toe=25,lean=(3,None),shin=37,line=-.222,below=.03,zc=.365,tilt=-6,press=.001,pole=[.25,0,-1.],neck=((0,0),(-8,-6)))}
BK=dict(primary=["quads"],line=-.0704,pole=[.45,-.1,-.9],bones={"spine03":[-2,0,0],"spine02":[-3,0,0],"clavicle.L":[-18,0,0]},neck=((2,2),(-8,-5)),pitch=10)   # bar, hands and arms of barbell_back_squat
CH.update({
 "barbell_sumo_squat":dict(BK,name="Barbell Sumo Squat",kind="sumo",env=dict(FA_INNER="1"),primary=["quads","adductors"],secondary=["glutes"],yaw=20,fx=.36,toe=38,lean=(7,None),shin=24,below=.0,pitch=4,line=-.063,knee0=71),
 "box_squat":dict(BK,name="Box Squat",kind="box",secondary=["glutes","hamstrings","adductors"],env=dict(FA_HAM="1"),yaw=62,fx=.29,toe=34,lean=(9,None),shin=17,below=.01,knee0=58,line=-.065,box=(.46,.36),keys=[[0,"start"],[1.7,"end","smoother"],[2.1,"end"],[3.4,"start","smoother"],[3.5,"start"]]),
})
CH["smith_machine_squat"]=dict(BK,name="Smith Machine Squat",kind="smith_squat",secondary=["glutes","adductors"],yaw=50,pitch=10,fx=.2,toe=22,lean=(4,None),shin=24,below=.03,line=.025,knee0=38)   # feet 9.5 cm in front of the bar (31 Dec 2026, was 7; FitnessVolt 3 to 6 inches), camera from the front so that the quads show; then smith.py adds the frame
SPLIT=ONE=FULL=WALL=False; C=CH[KEY]; [C.update({k:({**C[k],**v} if isinstance(v,dict) and isinstance(C.get(k),dict) else v) for k,v in json.loads(x[4:]).items()}) for x in sys.argv if x.startswith("try=")]; tb=json.load(open(WT+"specs/barbell_curl.json")); env=dict(tb["env"]); env.pop("FA_FORE"); env.update(FA_LEG="1",FA_HEM="0.15",FA_MIN_STROKE="9"); env.update(C.get("env",{})); KEYS=C.get("keys",KEYS)
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import pk,rowpose as RP,bar_gaps as BG,muscle_map as MM
GOB=C["kind"]=="goblet"; BACK=C["kind"] in("sumo","box","smith_squat"); CUP=json.load(open(HERE+"squats/cupfit.json")) if GOB else None; FITJ=CUP["fit"] if GOB else tb["grip_fit"]
if GOB: RP.HF.update(angles={k:v for k,v in FITJ["angles"].items()},c=FITJ["c"],axis=FITJ["axis"]); pk.G,pk.PHI=RP.grasp()
from pk import *
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
HW=b.W[:,b.i["head"]].copy()
def take(f,*names):
    t=open(HERE+"tools/"+f,encoding="utf8").read()
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",t,re.M|re.S)[0],globals())
take("curls.py","bighead","uptwist","bar_","dumbbell"); take("hinge.py","painted")
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); HZ=.988-float(env["FA_HEM"]); j=lambda n:b.R[b.i[n]][:3,3]; BASE=torso()[0].copy()
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":FITJ,"props":{},"camera":dict(tb["camera"],yaw=C["yaw"],pitch=C["pitch"]),"timing":{"fps":30,"keys":KEYS},"effort":{"start":0.0,"end":1.0},"check":{"move":C["kind"]},
 "defaults":{"feet":{"L":{"at":[C["fx"],0,.074],"rot":[0,0,C["toe"]]}},"hands":{"L":{"lever":True}},"bones":C.get("bones",{}),"lever":{"pole":C["pole"]}},"poses":{},"env":env,"leg_solver":"direct"}
A=np.array([C["fx"],0,.074]); TOE=C["toe"]; HO=j("upperleg01.L")-R0; L1=np.linalg.norm(j("lowerleg01.L")-j("upperleg01.L")); L2=np.linalg.norm(j("foot.L")-j("lowerleg01.L")); TD=np.array([math.sin(math.radians(TOE)),-math.cos(math.radians(TOE)),0]); E3=lambda a:np.array(euler((float(a),0,0)))
UPR=np.array([[0,1.,0],[0,0,1],[1,0,0]]); un=lambda v:v/np.linalg.norm(v)
def q_of(loc,lean,bones,at,knee):
    """at = the weight's middle in the root's frame"""
    X=E3(lean); g=X@at; q=dict(loc=[float(v) for v in loc],rot=[float(lean),0,0],bones=bones,foot=A.tolist(),frot=[0,0,TOE],knee=knee,pole=C["pole"],bar=(np.array(loc)+g).tolist())
    if GOB: Y=X@E3(C["tilt"]); h=np.array(q["bar"])+Y@np.array(CUP["point"]); q.update(M=np.vstack([np.c_[Y@UPR,q["bar"]],[0,0,0,1]]),mid=q["bar"],bar=[0,h[1],h[2]],gx=float(h[0]),axis=AXIS,cock=S["defaults"]["hands"]["L"].get("cock",0))
    if BACK: q["gx"]=.38
    return q
def legs(lean,z,at,y):
    """root place for this lean and height with the weight on its line y; the knee over the toe line"""
    X=E3(lean); loc=np.array([0,y-(X@at)[1],z]); H=loc+X@HO; lo,hi=-.6,1.6
    for _ in range(36): m=(lo+hi)/2; Kn,_a=bend(H,A,L1,L2,np.array([math.sin(m),-math.cos(m),0.])); lo,hi=(lo,m) if np.cross(TD,Kn-A)[2]>0 else (m,hi)
    return loc,H,Kn,m
def height(lean,at,y,test):
    lo,hi=.30,1.02
    for _ in range(36): m=(lo+hi)/2; _,H,Kn,_=legs(lean,m,at,y); lo,hi=(lo,m) if test(H,Kn)>0 else (m,hi)
    return m
nk=lambda i:{"neck01":[C["neck"][i][0],0,0],"head":[C["neck"][i][1],0,0]}
def solve():
    global AXIS; AXIS=[-1,0,0]; at=np.array([0,.0382,.5536]) if BACK else np.array([0,-.35,C["zc"]]); l0=C["lean"][0]
    if GOB:   # the weight against the chest: from the front until it touches
        P=b.P; X=E3(C["tilt"]); T_=np.where(TR)[0]; lo,hi=-.6,-.1
        for _ in range(24): m=(lo+hi)/2; M=np.vstack([np.c_[X@UPR,R0+[0,m,C["zc"]]],[0,0,0,1]]); lo,hi=(m,hi) if BG.weight(P[T_],M).min()>-C["press"] else (lo,m)
        at=np.array([0,lo,C["zc"]]); AXIS=(BASE.T@X@np.array(CUP["axis"])).round(5).tolist()
    y0=y=C["line"]; lo,hi=5,60   # the lean at the bottom that gives the wanted shin
    for _ in range(26):
        m=(lo+hi)/2; z=height(m,at,y,lambda H,Kn:H[2]-Kn[2]+C["below"]); _,H,Kn,k1=legs(m,z,at,y); sh=math.degrees(math.acos(un(Kn-A)[2])); lo,hi=(m,hi) if sh>C["shin"] else (lo,m)
    l1,z1=C["lean"][1] or m,z; z0=height(l0,at,y0,lambda H,Kn:np.linalg.norm(H-A)-(L1+L2-.004)); loc0,H0,_,_=legs(l0,z0,at,y0); print("weight in the root frame",at.round(4).tolist(),"line",y,"lean",round(l0,1),round(l1,1),"root z",round(z0,4),round(z1,4),"hip against the ankle: standing",round(H0[1],3),"bottom",round(H[1],3),"knee",round(math.degrees(k1),1))
    if GOB:
        for _ in range(8):   # the hand turns round its grip line until it lies as fitted
            q=q_of(loc0,l0,{**C.get("bones",{}),**nk(0)},at,(H0+[.6,-1,0]).tolist()); P,I=pose(q); want=E3(l0)@E3(C["tilt"])@np.array(CUP["rot"]); have=b.M[b.i["wrist.L"]][:3,:3]@b.R[b.i["wrist.L"]][:3,:3].T; D=want@have.T; ang=math.degrees(math.atan2(np.array([D[2,1]-D[1,2],D[0,2]-D[2,0],D[1,0]-D[0,1]])@(E3(l0)@E3(C["tilt"])@np.array(CUP["axis"]))/2,(np.trace(D)-1)/2)); S["defaults"]["hands"]["L"]["cock"]=round(S["defaults"]["hands"]["L"].get("cock",0)+ang,2)
            if abs(ang)<.05: break
        print("hand turned",S["defaults"]["hands"]["L"]["cock"],"rest",round(ang,3),{k:I[k] for k in("hand_mm","elbow","wrist","twist","E")}); S["defaults"]["hands"]["L"]["axis"]=AXIS
        S["props"]={"db":{"type":"goblet","lead":True,"tilt":C["tilt"],"hold":CUP["point"],"carry":{"at":at.round(4).tolist(),"y":y}}}
    if BACK: S["props"]={"bar":{"type":"barbell","lead":True,"grip_x":.38,"shaft":1.2,"sleeve":.2,"shaft_r":R,"plates":[.18],"plate_t":.045,"carry":{"at":at.tolist(),"y":y}}}; S["defaults"]["hands"]["L"]["axis"]=[-1,0,0]
    if "box" in C:   # our own plain box: its top meets the lowest point of the shorts at the bottom
        P,_=pose14(q_of(np.array([0,y-(E3(l1)@at)[1],z1]),l1,{**C["bones"],**nk(1)},at,(H+[math.sin(k1),-math.cos(k1),0]).tolist())); z_=REST[:,2]; off=np.where((z_>HZ-.01)&(z_<1.103),.0085+.016*np.clip((1.008-z_)/(1.008-HZ),0,1)**.8,0); T_=isb&(z_>.5)&(TR|LEG); w,d=C["box"]; front=H[1]-.15; i=T_&(P[:,1]>front); top=float((P[:,2]-off)[i].min()); print("box top",round(top,3),"front",round(front,3))
        S["machine"]={"parts":[{"name":"box","shape":"box","size":[w,d,round(top,4)],"at":[0,round(float(front+d/2),4),round(top/2,4)],"mat":"frame"}]}
    S["poses"]={n:{"root":{"loc":[0,0,round(z,4)],"rot":[round(l,2),0,0]},"carry":{"depth":i,"knee":k},"bones":nk(i)} for n,z,l,i,k in(("start",z0,l0,0,C.get("knee0",38)),("end",z1,l1,1,round(math.degrees(k1),1)))}
solve(); K_=S["timing"]["keys"]; PO=S["poses"]; CA=next(iter(S["props"].values()))["carry"]; mix=lambda a,c,w:[x+(y-x)*w for x,y in zip(a,c)]
def depth(t):
    for (t0,p0,*_),(t1,p1,*kd) in zip(K_,K_[1:]):
        if t0<=t<=t1+1e-9: u=(t-t0)/(t1-t0); u=u**3*(u*(6*u-15)+10) if kd==["smoother"] else u*u*(3-2*u); v0,v1=(float(x=="end") for x in(p0,p1)); return v0+(v1-v0)*u
def q_at(w):
    """as animate.py carry and blend: lean, neck and knees run ahead of the depth"""
    p=1-(1-w)**2; a,z=PO["start"],PO["end"]; l=mix(a["root"]["rot"],z["root"]["rot"],p)[0]; at=np.array(CA["at"]); X=E3(l); loc=np.array([0,CA["y"]-(X@at)[1],mix(a["root"]["loc"],z["root"]["loc"],w)[2]]); m=math.radians(a["carry"]["knee"]+(z["carry"]["knee"]-a["carry"]["knee"])*p)
    return q_of(loc,l,dict(S["defaults"]["bones"],**{k:mix(a["bones"][k],z["bones"][k],p) for k in a["bones"]}),at,(loc+X@HO+[math.sin(m),-math.cos(m),0]).tolist())
side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]
def numbers(w,sets,fold):
    q=q_at(w); P,I=pose14(q); P=bighead(P); tw=uptwist(); c=q["mid"] if GOB else q["bar"]; r=BG.goblet_frame(P,part,fg,q["M"]) if GOB else BG.frame(P,part,fg,c,S["props"]["bar"],[],[]); N=BG.normals(P,b.F)
    r.update(BG.carry_frame(P,b.F,FT,fold,c,b.head("upperleg01.L"),b.head("lowerleg01.L"),b.head("foot.L"),TOE)); r.update({k:BG.small_gap(P,N,*sets[k]) for k in("arm_trunk","fore_upper")}); r.update(arm_leg=BG.arm_leg(P,b.F,part["arm"]|part["hand"],part["leg"]),lean=BG.trunk_lean(b.head("spine05"),b.head("neck01")),uptwist=tw,bar=[round(float(v),4) for v in c],toe=TOE,stance=2*C["fx"],shin=math.degrees(math.acos(un(b.head("lowerleg01.L")-b.head("foot.L"))[2])),hands_apart=2*float(P[part["hand"]][:,0].min()),**{k:I[k] for k in("hand_mm","elbow","wrist","twist","ankle_mm","fore_off_vertical")})
    if "box" in C: m=S["machine"]["parts"][0]; r.update(BG.box_seat(P,REST,TR&side,LEG&isb&side,M4((0,0,0),m["at"]),m["size"],HZ))
    return r,P[isb]
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e=int(round(K_[1][0]*30)); T=np.where(isb,nm,""); sets=BG.arm_sets(REST,b.F,T); fold=BG.folds(REST,b.F,T); seen={}; rows=[]; skin=[]
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w not in seen: seen[w]=numbers(w,sets,fold)
        rows.append(seen[w][0]); skin.append(seen[w][1])
    e_=e//stp
    for f,t in((0,"start"),(e_,"end")): print("pose",t,{k:round(v,3) if isinstance(v,float) else v for k,v in rows[f].items() if k not in("plate_body","bar_rack","rack_part")})
    mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; J_=[float(np.linalg.norm(z-2*y+x,axis=1).max())/stp**2 for x,y,z in zip(loop,loop[1:],loop[2:])]
    ch=BG.squat_checks(rows,0,e_,max(J_),round(K_[3][0]-K_[2][0],2),K_[1][0],C["kind"])+[("hands on their place (mm)",mx("hand_mm"),mx("hand_mm")<4),("fingers off the weight",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the weight",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",mx("wrist"),mx("wrist")<BG.SQUATS[C["kind"]]["wrist"]),
      ("KIT the two hands apart (m)",min(r["hands_apart"] for r in rows),min(r["hands_apart"] for r in rows)>0),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY forearm twist, step",step("twist"),step("twist")<12),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
    for n_,v,ok in ch: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    print(sum(not c[2] for c in ch),"of",len(ch),"checks fail,",len(seen),"different frames")
def scene(body,w):
    q=q_at(w); Q,col=body(bighead(pose(q)[0])); return [(Q,col),((Q*[-1,1,1])[:,::-1],col)]+(draw_parts(S["machine"]["parts"]) if "machine" in S else [])+(dumbbell(q["M"]) if GOB else bar_(q["bar"],S["props"]["bar"]))
def sketch(out,yaws,px=520):
    body=painted(); p=S["camera"]["pitch"]; it=[scene(body,w) for w in(0,.5,1)]; mid=np.array([0,-.05,.86]); y=S["camera"]["yaw"]; hz=q_at(0)["bar"][2]
    rows=[np.hstack([K.draw(it[i],y_,p,mid,2.05,330) for y_ in yaws]) for i in(0,2)] if yaws else [np.hstack([K.draw(i,y,p,mid,1.95,px) for i in it]),np.hstack([K.draw(it[0],90,4,mid,1.95,px),K.draw(it[2],90,4,mid,1.95,px),K.draw(it[0],y,p,np.array([0,-.15,hz]),.75,px)])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}
    if "dry" not in opt and not __import__("lockrecipe").held(KEY,ARGV): open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"squats/{KEY}-yaws.png",[int(x) for x in opt["yaws"].split(",")])
    if "sketch" in opt: sketch(HERE+f"squats/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
