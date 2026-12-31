"""smith.py <key> [dry] [sketch] [yaws=a,b,..] [try={json}]: a Smith machine clip = a ready barbell recipe with the bar on two upright rails (27 Dec 2026).
CH[key] = dict(base = ready spec; y = the rails' place (m, the bar never leaves it); start / end = how the bar's height is found: "elbow" = the arm as straight as in the base, "gap" = as near to the trunk as in the base, "keep" = the base's height, or a number;
 poles = {"end": [..]} other elbow direction; yaw, pitch; post = where the frame's posts stand, y from the rails (+ = behind); drop = name parts of the base's machine that go (rack); set = {"dotted.path": value}).
Prints elbow, wrist, twist, bar to trunk / legs, body to rails and posts on 7 depths; the cloud's bar_check.py judges every frame."""
import sys,os,json,copy,time,re,math
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
CH={
 "smith_machine_bench_press":dict(base="barbell_bench_press",name="Smith Machine Bench Press",secondary=["triceps","front_delts"],y=.43,start="elbow",end="gap",post=.13,drop=(7,8,9)),
 "smith_machine_incline_press":dict(base="incline_barbell_press",name="Smith Machine Incline Press",secondary=["front_delts","triceps"],y=.39,start="elbow",end="gap",post=.13,drop=("upright","hook","hook lip")),
 "smith_machine_decline_press":dict(base="decline_barbell_bench_press",name="Smith Machine Decline Press",secondary=["triceps","front_delts"],y=.43,start="elbow",end="gap",post=.13,drop=("upright","hook","hook lip")),
 "smith_machine_shoulder_press":dict(base="seated_barbell_shoulder_press",name="Smith Machine Shoulder Press",secondary=["side_delts","triceps"],y=-.03,start="keep",end="elbow",post=.13,drop=("upright","hook","hook lip")),
 "smith_machine_upright_row":dict(base="barbell_upright_row",name="Smith Machine Upright Row",secondary=["traps","biceps"],y=-.195,start="elbow",end="keep",post=.13,yaw=8),
 "smith_machine_row":dict(base="barbell_row",plate=.225,name="Smith Machine Row",secondary=["lats","biceps","rear_delts"],y=-.12,start="elbow",end="gap",post=-.13),
 "smith_machine_squat":dict(base="smith_machine_squat",name="Smith Machine Squat",primary=["quads"],secondary=["glutes","adductors"],post=.13),   # these three: the ready clip's bar goes straight up and down by itself, only the frame is new
 "smith_machine_good_morning":dict(base="smith_machine_good_morning",name="Smith Machine Good Morning",primary=["hamstrings"],secondary=["lower_back","glutes"],post=-.13),
 "smith_machine_split_squat":dict(base="smith_machine_split_squat",name="Smith Machine Split Squat",primary=["quads"],secondary=["glutes","adductors"],post=.13),
 "smith_machine_calf_raise":dict(base="smith_machine_calf_raise",name="Smith Machine Calf Raise",primary=["calves"],secondary=[],post=-.13),
 "smith_machine_hip_thrust":dict(base="smith_machine_hip_thrust",name="Smith Machine Hip Thrust",primary=["glutes"],secondary=["hamstrings"],post=.34,yaw=64,pitch=5),
 "smith_machine_deadlift":dict(base="deadlift",name="Smith Machine Deadlift",primary=["lower_back","glutes"],secondary=["hamstrings","traps","forearms"],post=-.13),
 "smith_machine_shrug":dict(base="barbell_shrug",name="Smith Machine Shrug",secondary=["forearms"],y=-.102,start="keep",end="keep",post=-.13),
}
C=copy.deepcopy(CH[KEY]); [C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]; B_=json.load(open(WT+"specs/"+C["base"]+".json")); S=copy.deepcopy(B_); S["env"]["FA_MIN_STROKE"]="9"; S.get("machine") and C["base"]==KEY and S["machine"].update(parts=[p for p in S["machine"]["parts"] if not p["name"].startswith("smith ")]); S.update(key=KEY,name=C["name"]); S["primary"]=C.get("primary",S["primary"]); S["secondary"]=C["secondary"]
for a in("yaw","pitch"):
    if a in C: S["camera"][a]=C[a]
for k,v in C.get("set",{}).items():
    o=S; *p,l=k.split("."); [o:=o[x] for x in p]; o[l]=v
for k,v in S["env"].items(): os.environ[k]=v if isinstance(v,str) else json.dumps(v)
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import inspect,pk,arc,bar_gaps as BG; from pk import *
src=inspect.getsource(pk.pose); n0=dict(pk.__dict__); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read()
def take(*names):
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
take("bighead","uptwist")
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=PT if "FA_FORE" in S["env"] else re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); PT=PT if "FA_FORE" in S["env"] else re.sub(r"\+\[M\.fore_loops[^\n]*","",PT); exec(PT,globals())
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); r4=lambda v,n=4:[round(float(x),n) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]
BAR=S["props"]["bar"]; BAR["shaft"]=1.31; BAR["plates"]=[C["plate"]]*len(BAR["plates"]) if "plate" in C else BAR["plates"]; RX=.60; BODY="carry" in BAR or "hinge" in S
if BODY:
    ys=[BAR["carry"]["y"]] if "carry" in BAR else [k[3] for k in S["hinge"]["knots"]]; C["y"]=sum(ys)/len(ys); print("bar wanders (m)",round(max(ys)-min(ys),4),"y",round(C["y"],4),"base muscles",B_["primary"],B_["secondary"]); assert max(ys)-min(ys)<.003,"the bar does not go straight up and down"
Y=C["y"]; PY=Y+C["post"]; TOP=C.get("top",2.12); r_=BAR.get("shaft_r",.014); D_=S["defaults"]; PO=S["poses"]; NM=("start","end"); side=b.P[:,0]>=-1e-6
TRK=isb&~FIN&~ARM&~LEG&~HEAD; LG=LEG&isb; ALLB=isb&side
def of(n,k,d=None): return PO[n].get(k,D_.get(k,d))
def q_(n,lv,SP=None):
    root=of(n,"root"); return dict(loc=root["loc"],rot=root["rot"],bones={**D_.get("bones",{}),**PO[n].get("bones",{})},foot=D_["feet"]["L"]["at"],frot=D_["feet"]["L"]["rot"],knee=D_["knees"]["L"],bar=list(lv["at"]),gx=BAR["grip_x"],pole=lv["pole"],axis=of(n,"hands")["L"]["axis"],step=S.get("grip_step",1.))
def gap(P,y,z,m): q=P[m&(np.abs(P[:,0])<.6)]; return float((np.hypot(q[:,1]-y,q[:,2]-z)-r_).min())
for n in () if BODY else NM:
    l0=PO[n]["lever"]; I0=bones_only(q_(n,l0))[1]; P0=pose(q_(n,l0))[0]; g0=gap(P0,l0["at"][1],l0["at"][2],TRK); v=copy.deepcopy(l0); v["at"][0]=0.; v["at"][1]=Y; v["pole"]=C.get("poles",{}).get(n,v["pole"]); how=C[n]; z=l0["at"][2]
    if how=="elbow":   # hands far from the shoulder = straight; find the height that bends the elbow as in the base
        up=z>I0["S"][2]; lo,hi=z-.12,z+.12
        for _ in range(16): m=(lo+hi)/2; v["at"][2]=m; I=bones_only(q_(n,v))[1]; st=I["elbow"]<I0["elbow"] or I["hand_mm"]>1; lo,hi=(lo,m) if st==up else (m,hi)
        v["at"][2]=round(m,4)
    elif how=="gap":
        above=C["base"]!="barbell_row"; lo,hi=(z-.04,z+.12) if above else (z-.12,z+.04)   # not deeper: inside the body the skin is far away again
        if above:
            for _ in range(9): m=(lo+hi)/2; v["at"][2]=m; g=gap(pose(q_(n,v))[0],Y,m,TRK); lo,hi=(lo,m) if g>g0 else (m,hi)
        else:   # the row: the bar comes from below to the belly
            for _ in range(9): m=(lo+hi)/2; v["at"][2]=m; g=gap(pose(q_(n,v))[0],Y,m,TRK); lo,hi=(m,hi) if g>g0 else (lo,m)
        v["at"][2]=round(m,4)
    elif how!="keep": v["at"][2]=how
    v["way"]="line"; v.setdefault("pivot",r4(I0["S"])); v["at"]=r4(v["at"]); PO[n]["lever"]=v; I=bones_only(q_(n,v))[1]; print("solved",n,v["at"],"was",l0["at"],{k:(I0[k],I[k]) for k in("elbow","wrist","twist")},"hand_mm",I["hand_mm"],"gap was",round(g0,4))
def lever(w): return arc.swing(PO["start"]["lever"],PO["end"]["lever"],w)
def q_at(w):
    a,z=(of(n,"root") for n in NM); x,y=(q_(n,PO[n]["lever"]) for n in NM); lv=lever(w); x.update(loc=mix(a["loc"],z["loc"],w),rot=mix(a["rot"],z["rot"],w),bones={k:mix(x["bones"].get(k,[0,0,0]),y["bones"].get(k,[0,0,0]),w) for k in {**x["bones"],**y["bones"]}},bar=list(lv["at"]),pole=lv["pole"],axis=mix(x["axis"],y["axis"],w)); return x
def machine():
    P=[p for i,p in enumerate(S.get("machine",{}).get("parts",[])) if i not in C.get("drop",()) and p.get("name") not in C.get("drop",())]; bx=lambda n,s,a,m="frame",**k:dict(name=n,shape="box",size=[round(x,4) for x in s],at=r4(a),mat=m,mirror=True,**k); f=1 if C["post"]>0 else -1
    P+=[bx("smith post",[.06,.06,TOP],[RX,PY,TOP/2]),bx("smith floor bar",[.07,C.get("floor",[1.10,0])[0],.05],[RX,Y+C.get("floor",[1.10,0])[1],.025]),bx("smith top arm",[.05,abs(PY-Y)+.10,.05],[RX,(PY+Y)/2,TOP-.025]),bx("smith low arm",[.05,abs(PY-Y)+.06,.05],[RX,(PY+Y)/2,.13]),
        dict(name="smith rail",shape="rod",size=[.0135],a=r4([RX,Y,.13]),b=r4([RX,Y,TOP-.04]),mat="chrome",check=False,mirror=True),
        dict(name="smith slider",shape="box",size=[.055,.06,.13],at={"prop":"bar","loc":[RX,0,0]},mat="iron",mirror=True,role="slider"),
        dict(name="smith top beam",shape="box",size=[2*RX+.06,.06,.06],at=r4([0,PY,TOP+.03]),mat="frame")]
    return P
S["machine"]={**S.get("machine",{}),"parts":machine()}; PARTS=S["machine"]["parts"]
def boxgap(P,c,s): d=np.abs(P-np.array(c))-np.array(s)/2; return float((np.linalg.norm(np.maximum(d,0),axis=1)+np.minimum(d.max(1),0)).min())
for w in() if BODY else (0,.17,.33,.5,.67,.83,1):
    P,I=pose(q_at(w)); lv=lever(w); Q=P[ALLB]; m=(Q[:,2]>.13); print("w",w,"z",round(lv["at"][2],3),{k:I[k] for k in("elbow","wrist","twist","hand_mm")},"trunk",round(gap(P,Y,lv["at"][2],TRK),3),"legs",round(gap(P,Y,lv["at"][2],LG),3),"head",round(gap(P,Y,lv["at"][2],HEAD&isb),3),"rail",round(float(np.hypot(Q[m][:,0]-RX,Q[m][:,1]-Y).min())-.0135,3),"slider",round(boxgap(Q,[RX,Y,lv["at"][2]],[.055,.06,.13]),3),"post",round(boxgap(Q,[RX,PY,TOP/2],[.06,.06,TOP]),3),"floor",round(boxgap(Q,[RX,Y,.025],[.07,1.1,.05]),3))
def scene(body,w):
    z=lever(w)["at"][2]; c=np.array([0,Y,z]); X=np.array([1.,0,0]); o=[body(bighead(pose(q_at(w))[0])),(K.cyl(c-X*.66,c+X*.66,r_,14),COL["chrome"])]
    for s in(1,-1):
        o.append((K.cyl(c+s*X*.66,c+s*X*(.69+BAR.get("sleeve",.2)),.025,14),COL["chrome"])); off=.69
        for r in BAR["plates"]: t=BAR.get("plate_t",.045); o.append((K.cyl(c+s*X*off,c+s*X*(off+t),r,40),COL["iron"])); off+=t+.003
    for p in PARTS:
        for sx in((1,-1) if p.get("mirror") else(1,)):
            f=lambda v:np.array(v,float)*[sx,1,1]
            if p["shape"]=="rod": o.append((K.cyl(f(p["a"]),f(p["b"]),p["size"][0],10),COL[p["mat"]])); continue
            at=c+np.array(p["at"]["loc"])*[sx,1,1] if isinstance(p["at"],dict) else f(p["at"]); r=p.get("rot",(0,0,0)); M=M4((r[0],sx*r[1],sx*r[2]),at)
            if p["shape"]=="box": o.append((K.box(p["size"],M),COL[p["mat"]]))
            else: y=M[:3,1]*p["size"][1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,p["size"][0],20),COL[p["mat"]]))
    return o
def sketch(out,yaws,pitch=None,px=520):
    body=painted(); p=S["camera"]["pitch"] if pitch is None else pitch; it=[scene(body,w) for w in(0,.5,1)]; mid,sp=np.array([0,Y+.1,1.0]),3.0
    if yaws: rows=[np.hstack([K.draw(it[i],y,p,mid,sp,430) for y in yaws]) for i in(0,2)]
    else: y=S["camera"]["yaw"]; rows=[np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]),np.hstack([K.draw(it[0],90,4,mid,sp,px),K.draw(it[2],90,4,mid,sp,px),K.draw(it[2],0,8,mid,sp,px)])]
    K.cv2.imwrite(out,np.vstack(rows))
opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"smith",exist_ok=True)
if "dry" not in opt and not __import__("lockrecipe").held(KEY,ARGV): open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
if BODY: opt.pop("sketch",0); opt.pop("yaws",0)   # no laptop sketch: look at the cloud pictures
if "yaws" in opt: sketch(HERE+"smith/"+KEY+"-yaws.png",[int(x) for x in opt["yaws"].split(",")],int(opt["pitch"]) if "pitch" in opt else None)
if "sketch" in opt: sketch(HERE+"smith/"+KEY+".png",None)
print("seconds",round(time.time()-T0))
