"""pullups.py <key> [check[=step]] [sketch] [yaws=a,b,..] [dry] [try={"gx":..}]: a pull-up = the lat pulldown turned round: the bar stands still, the root goes up and down.
Writes specs/<key>.json (not with "dry"), measures with the cloud's own lines (bar_gaps.py pull_frame + pull_checks), draws pullups/<key>.png.
A RELATIVE = CH[key] = dict(base=..., only what differs). gx = hand from the middle; palm -1 = away from the face, 1 = to the face; neutral = two short parallel handles, palms in;
 lean = trunk back; hang = elbow bend at the start; pole = where the elbow points (out, forward: minus = back, up; trunk's frame), blade = clavicle angles, each (start, end);
 over = bar over the shoulder joint at the top (m), gap = bar to the chest at the top (m); hip / knee = thigh forward, knee bend (deg), toe = foot pointed down;
 clear = feet over the floor at the start; half = middle to post; belt = radius of a plate on a belt; keys = timing (a slow lowering = other keys)."""
import sys,os,json,copy,time,re,math,inspect
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
CH={
 "pull_up":dict(name="Pull-Up",move="pull_up",primary=["lats"],secondary=["biceps","upper_back"],yaw=157,pitch=10,gx=.30,palm=-1,lean=-13,hang=12,pole=((.75,.25,-.6),(.72,.05,-.7)),blade=((0,0,12),(-10,0,-10)),
   over=.08,gap=.03,hip=8,knee=40,toe=28,clear=.12,half=.60,neck=(6,4),keys=[[0,"start"],[.1,"start"],[1.1,"end"],[1.3,"end"],[2.9,"start"],[3.0,"start"]]),
 "chin_up":dict(base="pull_up",name="Chin-Up",cam={"fill":1.9,"offset":[0,0,.66]},move="chin_up",gx=.248,palm=1,over=.11,gap=.045,lean=-15,pole=((.2,.28,-.59),(.275,.15,-.94)),blade=((0,0,12),(-10,0,-14)),hang=14),
 "wide_grip_pull_up":dict(base="pull_up",name="Wide-Grip Pull-Up",move="wide_pull_up",secondary=["upper_back","biceps"],gx=.405,half=.64,pole=((.9,.1,-.4),(.9,0,-.5))),
 "neutral_grip_pull_up":dict(base="pull_up",name="Neutral-Grip Pull-Up",move="neutral_pull_up",gx=.265,neutral=True,over=.12,gap=-.003,pole=((.7,.45,-.6),(.45,.08,-.9))),
 "weighted_pull_up":dict(base="pull_up",name="Weighted Pull-Up",move="weighted_pull_up",belt=.13,chain=.60,spread=.13,yaw=166,plate_y=-.02,belt_mat="frame"),
 "weighted_chin_up":dict(base="chin_up",name="Weighted Chin-Up",cam={"fill":1.2,"offset":[0,0,.31]},move="weighted_chin_up",belt=.115,chain=.575,spread=.13,yaw=166,plate_y=-.02,belt_mat="frame")   # 30 Dec 2026: from behind, as the weighted pull-up: the plate hangs on its chain between the thighs, just under the shorts, and the palms look at the viewer (from the side the chain was hidden and the head was cut off)
}
def merged(k): c=copy.deepcopy(CH[k]); return {**merged(c["base"]),**c} if "base" in c else c
C=merged(KEY); [C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]; NEU=C.get("neutral",False)
lp=json.load(open(WT+"specs/lat_pulldown.json")); env={**lp["env"],"FA_MIN_STROKE":"9"}
if KEY!="pull_up" or 1: env["FA_SHAPES"]=copy.deepcopy(env["FA_SHAPES"])
for k,v in env.items(): os.environ[k]=v if isinstance(v,str) else json.dumps(v)
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import pk,arc,bar_gaps as BG; from pk import *
src=inspect.getsource(pk.pose); assert "range(40)" in src and "return b.skin(),I" in src; ns=dict(pk.__dict__); exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
n0=dict(pk.__dict__); exec(src.replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read()
for n in("bighead","uptwist","depth"): exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); exec(re.sub(r"\+\[M\.fore_loops[^\n]*","",PT),globals())
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); r1=lambda v,n=4:[round(float(x),n) for x in v]; mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]
BAR={"type":"pull_bar","lead":True,"grip_x":C["gx"],"half":C["half"],"r":R,**({"neutral":True,"front":.18,"back":.115} if NEU else {})}; AXW=np.array(arc.grip_line(BAR))*(1 if NEU else C["palm"]); PY=-.18 if NEU else 0.
j=lambda n:b.R[b.i[n]][:3,3]; HO=j("upperleg01.L")-R0; LL=[np.linalg.norm(j(q)-j(p)) for p,q in(("upperleg01.L","lowerleg01.L"),("lowerleg01.L","foot.L"))]
side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]; SETS=BG.arm_sets(REST,b.F,np.where(isb,nm,"")); CHIN=BG.chin_point(REST,part["head"])
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":lp["grip_fit"],"props":{"bar":BAR},"camera":dict(lp["camera"],yaw=C["yaw"],pitch=C["pitch"],**C.get("cam",{})),"timing":{"fps":30,"keys":C["keys"]},
 "effort":{"start":0.0,"end":1.0},"check":{"move":C["move"]},"leg_solver":"direct","defaults":{"bones":{"spine03":[-2,0,0],"spine02":[-2,0,0],"neck01":[C["neck"][0],0,0],"head":[C["neck"][1],0,0]}},"poses":{},"machine":{"parts":[]},"env":env}
if C["palm"]==1 and not NEU: S["grip_step"]=.6
K_=S["timing"]["keys"]; NM=("start","end"); PO=S["poses"]; ROT=[C["lean"],0,0]
def legs(loc):
    """the leg hangs from the hip: thigh forward, shin back"""
    H=np.array(loc)+euler(ROT)@HO; a,s=math.radians(C["hip"]),math.radians(C["knee"]-C["hip"]); Kn=H+LL[0]*np.array([C.get("spread",.02),-math.sin(a),-math.cos(a)]); A=Kn+LL[1]*np.array([0,math.sin(s),-math.cos(s)]); m=(H+A)/2
    return r1(A),[round(math.degrees(s)+C["toe"],2),0,0],r1(Kn+(Kn-m)*3)
def q_(loc,bn,bar,pole,ax): A,f,k=legs(loc); return dict(loc=loc,rot=ROT,bones={**S["defaults"]["bones"],**bn},foot=A,frot=f,knee=k,bar=list(bar),gx=C["gx"],pole=list(pole),axis=list(ax),step=S.get("grip_step",1.))
def solve():
    """in the body's own frame the bar goes down like a pulldown bar; then the bar gets its place and the root moves instead"""
    L=[0,0,1.2]; bl=[{"clavicle.L":list(v)} for v in C["blade"]]; b.reset(); b.xf("root",rootX(L,ROT)); [b.eul(k,v) for k,v in sorted(S["defaults"]["bones"].items(),key=lambda x:b.i[x[0]])]; T=torso()[0]; ax=r1(T.T@AXW,5); po=C["pole"]
    I=bones_only(q_(L,bl[1],[0,-.2,1.7],po[1],ax))[1]; zb=I["S"][2]+C["over"]; yb=I["S"][1]-.17
    for _ in range(4): P=pose(q_(L,bl[1],[0,yb,zb],po[1],ax))[0]; g=float(BG.handle_gap(P[part["trunk"]],[0,yb,zb],BAR).min()) if not NEU else float((np.hypot(P[part["trunk"]][:,1]-yb,P[part["trunk"]][:,2]-zb)-R).min()); yb+=g-C["gap"]
    lo,hi=zb+.25,zb+.85
    for _ in range(18):
        m=(lo+hi)/2; I=bones_only(q_(L,bl[0],[0,yb,m],po[0],ax))[1]; lo,hi=(m,hi) if I["elbow"]>C["hang"] and I["hand_mm"]<1 else (lo,m)
    zt=lo; P=pose(q_(L,bl[0],[0,yb,zt],po[0],ax))[0]; low=P[FT,2].min(); ZB=round(float(zt-low+C["clear"]),4)
    if C.get("belt"): ZB=round(ZB+C.get("lift",0),4)
    for i,(n,z) in enumerate(zip(NM,(zt,zb))):
        loc=r1([0,-yb,L[2]+ZB-z]); A,f,k=legs(loc); PO[n]={"root":{"loc":loc,"rot":ROT},"bones":bl[i],"lever":{"at":[0,0,ZB],"pole":list(po[i])},"feet":{"L":{"at":A,"rot":f}},"knees":{"L":k}}
        I=pose(q_at(i))[1] if i or 0 else None
    S["defaults"]["hands"]={"L":{"lever":True,"axis":ax}}; return ZB,L
def q_at(w):
    a,z=PO["start"],PO.get("end",PO["start"]); g=lambda *k:(lambda f:mix(f(a),f(z),w))(lambda o:[o:=o[x] for x in k][-1]); h=S["defaults"].get("hands")
    return dict(loc=g("root","loc"),rot=g("root","rot"),bones={**S["defaults"]["bones"],"clavicle.L":g("bones","clavicle.L")},foot=g("feet","L","at"),frot=g("feet","L","rot"),knee=g("knees","L"),bar=a["lever"]["at"],gx=C["gx"],pole=g("lever","pole"),axis=h["L"]["axis"] if h else [-1,0,0],step=S.get("grip_step",1.))
ZB,_=solve()
for i,n in enumerate(NM): I=pose(q_at(i))[1]; print("solved",n,{k:I[k] for k in("elbow","wrist","twist","knee","hand_mm","axis_off","ankle_mm","from_side","fore_off_vertical","S","E")},"uptwist",round(uptwist()),"root",PO[n]["root"]["loc"],"bar",ZB)
def machine():
    h=C["half"]; bx=lambda n,s,a,m="frame",**k:dict(name=n,shape="box",size=r1(s),at=r1(a),mat=m,**k); H=ZB+.05
    P=[bx("upright",[.06,.06,H],[h+.028,PY,H/2],mirror=True),bx("foot of the upright",[.07,1.0,.05],[h+.028,PY,.025],mirror=True),bx("floor cross bar",[2*h,.06,.05],[0,PY-.45,.025])]
    if C.get("belt"):   # a belt round the waist, two chains to one plate that hangs between the legs; all of it hangs on the root
        q=q_at(0); P0=pose(q)[0]; r0=np.array(q["loc"]); o=lambda v:{"bone":"root","off":r1(np.array(v)-r0-RB)}; I=b.head("root")-r0; global RB_; Q=P0[part["trunk"]|part["leg"]]; zb=r0[2]+C.get("belt_z",.12); s_=Q[np.abs(Q[:,2]-zb-(Q[:,1]-r0[1])*math.tan(math.radians(-C["lean"]))*0)<.012]
        ang=[-90+180*i/8 for i in range(9)]; c0=np.array([0,(s_[:,1].min()+s_[:,1].max())/2]); pts=[]
        for a in ang:   # the skin's reach in this direction + the shorts and the belt itself
            d=np.array([math.cos(math.radians(a)),math.sin(math.radians(a))]); r=float(((s_[:,:2]-c0)@d).max())+.018; pts.append((a,d,r))
        hull=[]; 
        for i,(a,d,r) in enumerate(pts): hull.append(np.array([*(c0+d*r*(.985 if 0<i<8 else 1)),zb]))
        for i,(a,z) in enumerate(zip(hull,hull[1:])): P.append(dict(name=f"belt {i+1}",shape="rod",size=[.014],a=o(a),b=o(z),mat=C.get("belt_mat","pad"),mirror=True,role="belt",check=False))
        y=float(c0[1]-pts[0][2])+C.get("plate_y",-.03); zp=zb-C.get("chain",.42); top_=[0,y,zp+C["belt"]*.45]
        P+=[dict(name="belt chain",shape="rod",size=[.006],a=o(hull[1]),b=o(top_),mat="chrome",mirror=True,role="belt",check=False),
            dict(name="plate on the belt",shape="cyl",size=[C["belt"],.035],at=o([0,y,zp]),rot=[0,0,0],mat=C.get("plate_mat","iron"),role="weight",check=False),dict(name="plate hub",shape="cyl",size=[.035,.045],at=o([0,y,zp]),rot=[0,0,0],mat="chrome",role="belt",check=False)]
    return P
RB=np.zeros(3); pose(q_at(0)); RB=b.head("root")-np.array(q_at(0)["loc"]); PARTS=S["machine"]["parts"]=machine()
def items(root):
    """every part as (part, side, points or matrix) for the root bone's place on this frame"""
    pt=lambda v,sx:(np.array(root)+v["off"])*[sx,1,1] if isinstance(v,dict) else np.array(v,float)*[sx,1,1]
    for p in PARTS:
        for sx in((1,-1) if p.get("mirror") else(1,)): yield p,(pt(p["a"],sx),pt(p["b"],sx)) if p["shape"]=="rod" else M4(p.get("rot",(0,0,0)),pt(p["at"],sx))
def drawn(c,root):
    o=[(K.cyl(a,z,r,14),COL["rubber" if g else "chrome"]) for a,z,r,g in BG.handle_parts(c,BAR)]
    for p,M in items(root):
        if p["shape"]=="rod": o.append((K.cyl(*M,p["size"][0],8),COL[p["mat"]]))
        elif p["shape"]=="box": o.append((K.box(p["size"],M),COL[p["mat"]]))
        else: y=M[:3,1]*p["size"][1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,p["size"][0],28),COL[p["mat"]]))
    return o
z0=REST[:,2]; CLOTH=(LEG&isb&side|part["trunk"])&(z0<1.103)&(z0>.738); COFF=.0065+.016*np.clip((1.008-z0)/.27,0,1)**.8   # the shorts stand off the skin
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e_=int(round([k[0] for k in K_ if k[1]=="end"][0]*30))//stp; s_=int(round([k[0] for k in K_ if k[1]=="start"][1]*30))//stp if K_[1][1]=="start" else 0; seen={}; rows=[]; skin=[]; H=b.head
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w not in seen:
            q=q_at(w); P,I=pose14(q); c=q["bar"]; tw=uptwist(); P=bighead(P); rt=H("root"); G4=b.M[b.i["wrist.L"]]@G; th=[(p["name"],p.get("role",""),p["shape"],M,p["size"]) for p,M in items(rt)]
            r=BG.pull_frame(P,b.F,part,fg,FT,CHIN,{"L":SETS},{"L":[H(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(c)+[q["gx"],0,0]]},BAR,c,th,(H("spine05"),H("neck01")),rt,(H("lowerleg01.L"),H("foot.L")))
            r.update(cloth=float((BG.handle_gap(P,c,BAR)-COFF)[CLOTH].min()),uptwist=tw,**{k:I[k] for k in("hand_mm","elbow","wrist","twist","ankle_mm")}); r["axis_off"]=float(np.degrees(np.arccos(min(1,abs(G4[:3,0]@AXW))))); seen[w]=(r,P[isb])
        rows.append(seen[w][0]); skin.append(seen[w][1])
    mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; jump=max(float(np.linalg.norm(z-2*y+x,axis=1).max()) for x,y,z in zip(loop,loop[1:],loop[2:]))/stp**2
    T_={}; [T_.__setitem__(p1,round(T_.get(p1,0)+t1-t0,3)) for (t0,p0,*_),(t1,p1,*_) in zip(K_,K_[1:]) if p0!=p1]
    ch=BG.pull_checks(rows,s_,e_,jump,T_["end"],T_["start"],C["move"])+[("hands on the bar (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off the bar (deg)",mx("axis_off"),mx("axis_off")<3),("fingers off the bar",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the bar",mx("finger_in"),mx("finger_in")<.004),("wrist off straight",mx("wrist"),mx("wrist")<25),
      ("bar to the shorts",min(r["cloth"] for r in rows),min(r["cloth"] for r in rows)>.002),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY upper-arm twist, least / most",(round(min(r["uptwist"] for r in rows)),round(mx("uptwist"))),max(abs(r["uptwist"]) for r in rows)<75),("KIT ONLY forearm twist, step",(min(r["twist"] for r in rows),mx("twist"),step("twist")),step("twist")<12),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
    fm=lambda v:round(v,5) if isinstance(v,float) else v; log=[f"CHECK {'PASS' if ok else 'FAIL'} {n_} = {fm(v)}" for n_,v,ok in ch]; open(HERE+f"pullups/{KEY}.log","w").write("\n".join(log)+"\n"); [print(x) for x in log if "FAIL" in x]
    print(len(rows),"frames,",len(seen),"different;",sum(c[2] for c in ch),"of",len(ch),"checks pass; nearest frame part",{r["frame_part"] for r in rows})
def scene(body,w): q=q_at(w); P=bighead(pose(q)[0]); rt=b.head("root"); Q,col=body(P); return [(Q,col),((Q*[-1,1,1])[:,::-1],col)]+drawn(q["bar"],rt)
def sketch(out,yaws,px=300):
    body=painted(); p=S["camera"]["pitch"]; it=[scene(body,w) for w in(0,.5,1)]; mid=np.array([0,.05,(ZB+.35)/2]); sp=ZB+.55; hi=np.array([0,.05,ZB-.22]); y=S["camera"]["yaw"]
    if yaws: rows=[np.hstack([K.draw(it[i],a,p,mid,sp,330) for a in yaws]) for i in(0,2)]
    else: rows=[np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]),np.hstack([K.draw(i,y,p,hi,1.25,px) for i in it]),np.hstack([K.draw(it[0],90,3,mid,sp,px),K.draw(it[2],90,3,mid,sp,px),K.draw(it[2],25,6,hi,1.25,px)])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}
    if "dry" not in opt: open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"pullups/{KEY}-yaws.png",[int(x) for x in opt["yaws"].split(",")])
    if "sketch" in opt: sketch(HERE+f"pullups/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
