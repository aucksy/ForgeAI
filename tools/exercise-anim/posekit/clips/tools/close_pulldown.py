"""close_pulldown.py [check[=step]] [sketch] [yaws=a,b] [dry] [try={"y":..}]: close-grip lat pulldown = specs/lat_pulldown.json with the close handle (arc.v_down) and its cable line further forward.
Writes specs/close_grip_lat_pulldown.json, measures with lat_frame + close_frame (bar_gaps.py, table DOWNS), draws relatives/close_grip_lat_pulldown.png.
y = where handle and cable run (minus = forward); z = handle at the chest; hang = elbow bend at the top; pole / blade = (start, end) as in pullups.py; slant = thumb end of the grips higher (deg)."""
import sys,os,json,copy,re,math,time,inspect
T0=time.time(); ARGV=sys.argv[1:]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; KEY="close_grip_lat_pulldown"
C=dict(gx=.058,z=1.0,hang=13,eye=.12,slant=18,pole=((.6,.5,-.6),(.35,.1,-.93)),blade=((0,0,16),(-10,0,-10)),yaw=130,pitch=14,rot=-16,gap=.002)
[C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]
S=json.load(open(WT+"specs/lat_pulldown.json"))
for k,v in S["env"].items(): os.environ[k]=v if isinstance(v,str) else json.dumps(v)
os.environ["FA_MIN_STROKE"]=S["env"]["FA_MIN_STROKE"]="9"
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools"); sys.argv=sys.argv[:1]
import write_pulldown as W, arc; from pk import *; import pk; BG=W.BG
CU=open(HERE+"tools/curls.py",encoding="utf8").read(); r1=lambda v,n=4:[round(float(x),n) for x in v]
PT=re.search(r"^def painted\(.*?(?=^\S)",CU,re.M|re.S)[0]; PT=re.sub(r"\+\[M\.fore_picture[^;]*;",";",PT); exec(re.sub(r"\+\[M\.fore_loops[^\n]*","",PT),globals())
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); isb_=isb; side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; SETS=BG.arm_sets(REST,b.F,np.where(isb,nm,""))
S.update(key=KEY,name="Close-Grip Lat Pulldown",leg_solver="direct",check={"touch":"end","move":"close_pulldown"}); S["camera"].update(yaw=C["yaw"],pitch=C["pitch"])
BAR=S["props"]["bar"]={"type":"v_down","lead":True,"grip_x":C["gx"],"r":R,"eye":[0,0,C["eye"]],"slant":C["slant"]}
D=S["defaults"]; D["root"]["rot"]=[C["rot"],0,0]; AXW=np.array(arc.grip_line(BAR))
b.reset(); b.xf("root",rootX(D["root"]["loc"],D["root"]["rot"])); [b.eul(k,v) for k,v in sorted(D["bones"].items(),key=lambda x:b.i[x[0]])]; AX=r1(torso()[0].T@AXW,5); D["hands"]["L"]["axis"]=AX
n0=dict(pk.__dict__); exec(inspect.getsource(pk.pose).replace("return b.skin(),I","return None,I"),n0); bones_only=n0["pose"]
def q_(i,at): return dict(loc=D["root"]["loc"],rot=D["root"]["rot"],bones={**D["bones"],"clavicle.L":list(C["blade"][i])},foot=D["feet"]["L"]["at"],frot=D["feet"]["L"]["rot"],knee=D["knees"]["L"],gx=C["gx"],bar=at,pole=list(C["pole"][i]),axis=AX)
y=-.2
for _ in range(5): P=pose(q_(1,[0,y,C["z"]]))[0]; y+=float(BG.handle_gap(P[part["trunk"]],[0,y,C["z"]],BAR).min())-C["gap"]
lo,hi=1.3,1.9
for _ in range(18):
    m=(lo+hi)/2; I=bones_only(q_(0,[0,y,m]))[1]; lo,hi=(m,hi) if I["elbow"]>C["hang"] and I["hand_mm"]<1 else (lo,m)
y=round(y,4); z0=round(lo,4)
for i,n,z in((0,"start",z0),(1,"end",C["z"])): S["poses"][n]={"lever":{"at":[0.,y,z],"pole":list(C["pole"][i])},"bones":{"clavicle.L":list(C["blade"][i])}}
# the machine: the wheel over the handle comes forward with the cable, the top arm gets shorter; the plates start from the new height
dy=y+.1082
for p in S["machine"]["parts"]:
    if p["name"]=="wheel over bar" or p["name"]=="wheel holder" and p["at"][1]>-.5: p["at"][1]=round(p["at"][1]+dy,4)
    if p["name"]=="top arm": p["size"][1]=round(p["size"][1]+dy,4); p["at"][1]=round(p["at"][1]+dy/2,4)
    if p["name"]=="cable to the bar": p["a"]["loc"]=[0,0,C["eye"]]; p["b"][1]=y
    if p["name"]=="cable over the wheels": p["a"][1]=round(p["a"][1]+dy,4)
    for k in("at","a","b"):
        if isinstance(p.get(k),dict) and "counter" in p[k]: p[k]["from"]=z0
W.s=S; W.bar=BAR; W.d=D; W.ab,W.pb=S["poses"]["start"],S["poses"]["end"]; q_at=lambda w:dict(W.q_at(w),axis=AX)
for i in(0,1): I=pose(q_at(i))[1]; print("solved",i,{k:I[k] for k in("elbow","wrist","twist","hand_mm","axis_off","S","E")},"uptwist",round(W.uptwist()),"handle",q_at(i)["bar"])
def drawn(c):
    keep=BG.lat_line; BG.lat_line=lambda c,p:np.zeros((1,3)); o=W.drawn(c); BG.lat_line=keep
    return o+[(K.cyl(a,z,r,14),COL["rubber" if g else "chrome"]) for a,z,r,g in BG.handle_parts(c,BAR)]
def measure(stp):
    things=[]; cable=lifted=None; rows=[]; seen={}
    for p in S["machine"]["parts"]:
        for sx in((1,-1) if p.get("mirror") else(1,)):
            if p.get("role")=="plate": lifted=lifted or p
            elif p.get("role")=="cable": cable=p
            elif p["shape"]!="rod": r=p.get("rot",(0,0,0)); things.append((p["name"],p.get("role",""),p["shape"],M4((r[0],sx*r[1],sx*r[2]),np.array(p["at"])*[sx,1,1]),p["size"]))
    fr=sorted({*range(0,90,stp),36}); s_,e_=0,fr.index(36); H=b.head
    for f in fr:
        w=round(W.state(f/30),6)
        if w not in seen:
            q=q_at(w); P,I=W.pose14(q); tw=W.uptwist(); P=W.bighead(P); c=q["bar"]; r=BG.lat_frame(P,part,fg,c,BAR,C["eye"],cable["b"],cable["size"][0],things)
            r.update(BG.close_frame(P,b.F,part,{"L":SETS},{"L":[H(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array(c)+[q["gx"],0,0]]},BAR,c),bar=[float(x) for x in c],rise=float(W.moving(lifted["at"],c)[2]-lifted["at"]["rest"][2]),heel=float(P[FOOT&part["leg"],2].min()),uptwist=tw,**{k:I[k] for k in("hand_mm","elbow","wrist","twist","fore_off_vertical","ankle_mm")})
            r["axis_off"]=float(np.degrees(np.arccos(min(1,abs((b.M[b.i["wrist.L"]]@G)[:3,0]@AXW))))); seen[w]=r
        rows.append(seen[w])
    mx=lambda k:max(r[k] for r in rows); st=lambda k:max(abs((x[k]-z[k]+180)%360-180) for x,z in zip(rows,rows[1:]))
    ch=BG.lat_checks(rows,s_,e_)+BG.close_checks(rows,s_,e_,"close_pulldown")+[("hands on the handle (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off (deg)",mx("axis_off"),mx("axis_off")<3),("fingers off the handle",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the handle",mx("finger_in"),mx("finger_in")<.004),
        ("wrist off straight",mx("wrist"),mx("wrist")<25),("forearm off upright, start / end",(rows[0]["fore_off_vertical"],rows[e_]["fore_off_vertical"]),max(rows[0]["fore_off_vertical"],rows[e_]["fore_off_vertical"])<46),("upper-arm twist, biggest step",st("uptwist"),st("uptwist")<8*max(1,stp)),("KIT ONLY upper-arm twist, least / most",(round(min(r["uptwist"] for r in rows)),round(mx("uptwist"))),max(abs(r["uptwist"]) for r in rows)<75),
        ("KIT ONLY forearm twist, step",st("twist"),st("twist")<12*max(1,stp)),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2)]
    log=[f"CHECK {'PASS' if ok else 'FAIL'} {n} = {round(v,5) if isinstance(v,float) else v}" for n,v,ok in ch]; open(HERE+f"relatives/{KEY}.log","w").write("\n".join(log)+"\n"); [print(x) for x in log if "FAIL" in x]; print(len(rows),"frames;",sum(c[2] for c in ch),"of",len(ch),"checks pass; nearest",{r["machine_part"] for r in rows},{r["frame_part"] for r in rows})
def scene(body,w): q=q_at(w); Q,col=body(W.bighead(pose(q)[0])); return [(Q,col),((Q*[-1,1,1])[:,::-1],col)]+drawn(q["bar"])
def sketch(yaws,px=300):
    body=painted(); p=C["pitch"]; mid=np.array([0,-.35,1.08]); hi=np.array([0,-.1,1.15]); y_=C["yaw"]
    if yaws: it=[scene(body,w) for w in(0,1)]; I=np.vstack([np.hstack([K.draw(i,a,p,mid,2.35,px) for a in yaws]) for i in it]); out=f"relatives/{KEY}-yaws.png"
    else: it=[scene(body,w) for w in(0,.5,1)]; I=np.vstack([np.hstack([K.draw(i,y_,p,mid,2.35,px) for i in it]),np.hstack([K.draw(i,y_,p,hi,1.3,px) for i in it]),np.hstack([K.draw(it[0],90,3,mid,2.35,px),K.draw(it[2],90,3,hi,1.3,px),K.draw(it[2],25,8,hi,1.3,px)])]); out=f"relatives/{KEY}.png"
    K.cv2.imwrite(HERE+out,I)
o={x.split("=")[0]:x.split("=")[-1] for x in ARGV}
if "dry" not in o: open(WT+f"specs/{KEY}.json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
if "check" in o: measure(int(o["check"]) if o["check"].isdigit() else 1)
if "yaws" in o: sketch([int(x) for x in o["yaws"].split(",")])
if "sketch" in o: sketch(None)
print("seconds",round(time.time()-T0))
