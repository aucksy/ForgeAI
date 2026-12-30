"""relatives.py <key> [check] [sketch] [scan] [yaw,pitch ...]: a RELATIVE of a finished recipe = the base spec + a short change list (CH below).
Hands and elbows are solved in the pose kit; every frame is measured with the cloud check's own lines (bar_gaps.py); then specs/<key>.json is written.
Change list: base; name, primary, secondary (as in catalogData.ts); set {"dotted.path": value} for anything else (camera, timing);
  gx = hand centre from the middle, m; palms "face" = grip turned round (palms toward the face);
  start / end: upright = the elbow that makes the forearm stand most upright; tuck = degrees between upper arm and trunk (elbow found for it), or pole = elbow direction in the trunk's frame (left, forward, up); clavicle = its angles;
  start elbow = degrees of bend if not as in the base; copy {"to": "from"} = one place of the recipe gets what another has;
  touch = where the bar meets the chest, m from the shoulder joint toward the feet (bench only; its height is solved on the skin).
The start height is solved so that the arm is exactly as straight as in the base. No gx = the arms stay as they are."""
import sys,os,json,time,copy
T0=time.time(); KEY=sys.argv[1]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
CH={
 "wide_grip_bench_press":dict(base="barbell_bench_press",name="Wide-Grip Bench Press",primary=["chest"],secondary=["front_delts","triceps"],gx=.395,touch=.10,end=dict(upright=1)),
 "close_grip_bench_press":dict(base="barbell_bench_press",name="Close-Grip Bench Press",primary=["triceps"],secondary=["chest","front_delts"],gx=.23,touch=.19,set={"camera.yaw":110,"camera.pitch":7,"props.bar.plates":[0.15],"env.FA_TRI":"1"},start=dict(pole=[.5,-.4,-.7]),end=dict(upright=1)),
 "reverse_grip_bench_press":dict(base="barbell_bench_press",name="Reverse-Grip Bench Press",primary=["triceps","chest"],secondary=["front_delts"],gx=.235,palms="face",touch=.14,set={"camera.yaw":157,"camera.pitch":14,"env.FA_MIN_STROKE":"9"},start=dict(pole=[.46,-.046,-.885]),end=dict(pole=[-.03,-.75,-.66])),
 "reverse_grip_lat_pulldown":dict(base="lat_pulldown",name="Reverse-Grip Lat Pulldown",primary=["lats"],secondary=["biceps","upper_back"],
   copy={"env.FA_SHAPES.mid_back":"env.FA_SHAPES.lower_traps"},gx=.235,palms="face",start=dict(pole=[.26,.76,-.59],elbow=20),end=dict(clavicle=[-10,0,-16],pole=[.16,-.17,-.96])),
 "pause_squat":dict(base="barbell_back_squat",name="Pause Squat",primary=["quads"],secondary=["glutes","adductors","lower_back"],
   set={"timing.keys":[[0,"start"],[1.5,"end","smoother"],[3.5,"end"],[4.9,"start","smoother"]]}),
}
C=CH[KEY]; [C.update({k:({**C[k],**v} if isinstance(v,dict) and isinstance(C.get(k),dict) else v) for k,v in json.loads(x[4:]).items()}) for x in sys.argv if x.startswith("try=")]; base=json.load(open(WT+"specs/"+C["base"]+".json")); S=copy.deepcopy(base); S.update(key=KEY,name=C["name"],primary=C["primary"],secondary=C["secondary"])
for k,v in C.get("set",{}).items():
    o=S; *p,l=k.split("."); [o:=o[x] for x in p]; o[l]=v
for k,v in C.get("copy",{}).items():   # give one place of the recipe what another place has
    o=S; *p,l=v.split("."); [o:=o[x] for x in p]; w=o[l]; o=S; *p,l=k.split("."); [o:=o[x] for x in p]; o[l]=copy.deepcopy(w)
for k,v in S["env"].items(): os.environ[k]=v if isinstance(v,str) else json.dumps(v)   # before muscle_map is loaded
sys.path.insert(0,WT+"pipeline/forgeanim")
import inspect,pk,bar_gaps as BG; from pk import *
LAT="lat_bar"==S["props"]["bar"]["type"]; CARRY="carry" in S["props"]["bar"]; PRESS=not LAT and not CARRY
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
HW=b.W[:,b.i["head"]].copy(); HIP=b.R[b.i["upperleg01.L"]][:3,3]-R0
def bighead(P): return P+(.09*HW)[:,None]*(P-b.head("head"))   # the drawn head is 1.09 times bigger (character.py)
mix=lambda a,z,u:[x+(y-x)*u for x,y in zip(a,z)]
def q_at(s,w):
    """the pose at w (0 = start, 1 = end), mixed as animate.py does it"""
    bar=s["props"]["bar"]; d=s["defaults"]; a,z=s["poses"]["start"],s["poses"]["end"]; ft=d["feet"]["L"]; q=dict(foot=ft["at"],frot=ft["rot"],gx=bar["grip_x"],axis=d["hands"]["L"]["axis"])
    if CARRY:   # the body leads: bar over the middle of the foot (see write_squat.py q_at)
        p=1-(1-w)**2; rot=mix(a["root"]["rot"],z["root"]["rot"],p); X=euler(rot); at=X@np.array(bar["carry"]["at"]); loc=np.array([0,bar["carry"]["y"]-at[1],mix([a["root"]["loc"][2]],[z["root"]["loc"][2]],w)[0]])
        m=math.radians(mix([a["carry"]["knee"]],[z["carry"]["knee"]],p)[0]); q.update(loc=loc.tolist(),rot=rot,knee=(loc+X@HIP+[math.sin(m),-math.cos(m),0]).tolist(),bar=(loc+at).tolist(),pole=d["lever"]["pole"])
    else: p=w; q.update(loc=d["root"]["loc"],rot=d["root"]["rot"],knee=d["knees"]["L"],bar=mix(a["lever"]["at"],z["lever"]["at"],w),pole=mix(a["lever"]["pole"],z["lever"]["pole"],w))
    q["bones"]=dict(d["bones"],**{k:mix(a["bones"][k],z["bones"][k],p) for k in a["bones"]}); return q
def depth(s,t):
    K_=s["timing"]["keys"]
    for (t0,p0,*_),(t1,p1,*kd) in zip(K_,K_[1:]):
        if t0<=t<=t1+1e-9: u=(t-t0)/(t1-t0); u=u**3*(u*(6*u-15)+10) if kd==["smoother"] else u*u*(3-2*u); v0,v1=(float(x=="end") for x in(p0,p1)); return v0+(v1-v0)*u
BARM=np.array([x.startswith(("upperarm02","lowerarm")) for x in nm])&isb&(b.P[:,0]>0)
def arm_body(P):
    """lower half of the upper arm + forearm against the trunk: + = free, - = pressed in (not in the cloud check)"""
    A=np.where(BARM)[0][::3]; Bf=b.F[TR[b.F].all(1)]; Bf=Bf[b.P[Bf][:,:,0].mean(1)>-.02]; N=BG.normals(P,b.F); Q=BG.dense(P,Bf); M=BG.dense(N,Bf); M/=np.maximum(np.linalg.norm(M,axis=1,keepdims=True),1e-9); o=9.
    for i in A:   # same rule as bar_gaps.self_gap, point by point (little memory)
        v=P[i]-Q; d=(v*v).sum(1); k=d.argmin(); h=float(v[k]@M[k]); o=min(o,h if d[k]-h*h<1e-4 else math.sqrt(d[k]))
    return round(o*1000,1)
def uptwist():
    i=b.i["upperarm01.L"]; j=int(b.par[i]); m=(b.R[j][:3,:3].T@b.R[i][:3,:3]).T@(b.M[j][:3,:3].T@b.M[i][:3,:3]); return (math.degrees(2*math.atan2(m[0,2]-m[2,0],1+np.trace(m)))+180)%360-180
def circle(q,step=5):
    """every place the elbow can be (it turns on a circle round the line shoulder - hand): pole, numbers"""
    pose(q); T,_=torso(); I=pose(q)[1]; s=np.array(I["S"]); g=np.array(q["bar"])+[q["gx"],0,0]; u=un(g-s); x=un(np.array([1.,0,0])-u*u[0]); y=np.cross(u,x); o=[]
    for a in range(-90,91,step):
        v=T.T@(x*math.cos(math.radians(a))+y*math.sin(math.radians(a))); P,I=pose(dict(q,pole=v.tolist())); o.append((a,[round(float(c),3) for c in v],I))
    return o
def solve():
    I0=pose(q_at(base,0))[1]; bar=S["props"]["bar"]; bar["grip_x"]=C["gx"]; ab,pb=S["poses"]["start"],S["poses"]["end"]
    if C.get("palms")=="face": S["defaults"]["hands"]["L"]["axis"]=[1,0,0]
    if "pole" in C.get("start",{}): ab["lever"]["pole"]=C["start"]["pole"]
    goal=C.get("start",{}).get("elbow",I0["elbow"]); at=ab["lever"]["at"]; old=at[2]; lo,hi=old-.12,old+.06
    for _ in range(12):   # the height at which the elbow is exactly as straight as in the base (or start "elbow", degrees)
        at[2]=(lo+hi)/2; lo,hi=(at[2],hi) if pose14(q_at(S,0))[1]["elbow"]>goal else (lo,at[2])
    at[2]=round(at[2],4)
    if LAT:   # the plates hang on the bar: same rest height, new start height of the bar
        for p in S["machine"]["parts"]:
            for v in p.values():
                if isinstance(v,dict) and "counter" in v: assert v["from"]==old; v["from"]=at[2]
    if "touch" in C:
        P,I=pose(q_at(S,1)); yb=I["S"][1]-C["touch"]; q=P[TR&(np.abs(P[:,0])<.2)]; near=q[np.abs(q[:,1]-yb)<R]; pb["lever"]["at"]=[0,round(float(yb),4),round(float((near[:,2]+np.sqrt(R*R-(near[:,1]-yb)**2)).max())-.002,4)]
    for n,w,ps in(("start",0,ab),("end",1,pb)):
        c=C.get(n,{})
        if "pole" in c: ps["lever"]["pole"]=c["pole"]
        if "scan" in sys.argv:
            print(n,"bar",ps["lever"]["at"]); [print("  ",a,v,{k:I[k] for k in("from_side","fore_off_vertical","elbow","wrist","twist","E","hand_mm")}) for a,v,I in circle(q_at(S,w),15)]
        if "clavicle" in c: ps["bones"]["clavicle.L"]=c["clavicle"]
        if "upright" in c:   # the elbow that lets the forearm stand most upright
            a,v,I=min((r for r in circle(q_at(S,w)) if r[2]["E"][0]>=r[2]["S"][0]-.003 and r[2]["E"][2]<r[2]["S"][2]),key=lambda r:r[2]["fore_off_vertical"]); ps["lever"]["pole"]=v; print(n,"most upright forearm",I["fore_off_vertical"],"upper arm from the body",I["from_side"],"wrist",I["wrist"],"pole",v,"E",I["E"],"S",I["S"])
        if "tuck" in c:
            o=circle(q_at(S,w)); a,v,I=min(o,key=lambda r:abs(r[2]["from_side"]-c["tuck"])+(20 if r[2]["E"][0]<r[2]["S"][0] else 0)); ps["lever"]["pole"]=v; print(n,"elbow: asked",c["tuck"],"got",I["from_side"],"pole",v)
if "gx" in C: solve()
side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; bar=S["props"]["bar"]; things=[]; solids=[]; pads=[]; cable=lifted=None
for i,p in enumerate(S.get("machine",{}).get("parts",[])):
    for sx in((1,-1) if p.get("mirror") else(1,)):
        if p.get("role")=="plate": lifted=lifted or p
        elif p.get("role")=="cable": cable=p
        elif p["shape"]!="rod":
            r=p.get("rot",(0,0,0)); M=M4((r[0],sx*r[1],sx*r[2]),np.array(p["at"])*[sx,1,1]); things.append((p.get("name",""),p.get("role",""),p["shape"],M,p["size"])); solids.append((f"{i}{sx}",M,p["size"]))
            if p.get("role")=="pad": pads.append((M,p["size"]))
def press_checks(rows,e):
    """the bench lines of bar_check.py"""
    mx=lambda k:max(r[k] for r in rows); mn=lambda k:min(r[k] for r in rows); two=lambda k:(round(mn(k),4),round(mx(k),4)); t=rows[e]["bar_trunk"]; limb=min(mn("bar_arm"),mn("bar_leg"))
    return [("bar to the chest in pose end",t,-.006<t<.002),("bar to the trunk, nearest",mn("bar_trunk"),mn("bar_trunk")>-.006),("bar to the head",mn("bar_head"),mn("bar_head")>.05),("bar to arm and leg",limb,limb>.005),("plates to the body",mn("plate_body"),mn("plate_body")>.05),("bar and plates to bench and rack",mn("bar_rack"),mn("bar_rack")>.02),
      ("upper back to the pad",two("pad_back"),-.008<mn("pad_back") and mx("pad_back")<.002),("hips to the pad",two("pad_hips"),-.008<mn("pad_hips") and mx("pad_hips")<.002),("head to the pad",two("pad_head"),.002<mn("pad_head") and mx("pad_head")<.012),("arm and hand to the pad",mn("pad_arm"),mn("pad_arm")>.005)]
def measure():
    keys=S["timing"]["keys"]; n=int(round(keys[-1][0]*30)); e=int(round([k[0] for k in keys if k[1]=="end"][0]*30)); rows=[]; seen={}
    if CARRY: fold=BG.folds(b.P,b.F,np.where(isb,nm,"")); foot=np.where(FOOT&part["leg"])[0]
    for f in range(n):
        w=round(depth(S,f/30),6)
        if w in seen: rows.append(seen[w]); continue   # a still frame is measured once
        q=q_at(S,w); P,I=pose14(q); tw=uptwist(); P=bighead(P); c=q["bar"]
        if PRESS and f==0: part["hips"]=part["trunk"]&(P[:,1]>-.05)&(P[:,1]<.13); part["back"]=part["trunk"]&(P[:,1]>.3)
        if LAT: r=BG.lat_frame(P,part,fg,c,bar,cable["a"]["loc"][2],cable["b"],cable["size"][0],things); r["rise"]=float(lifted["at"]["from"]-c[2])
        else: r=BG.frame(P,part,fg,c,bar,pads,solids)
        if CARRY: r.update(BG.carry_frame(P,b.F,foot,fold,c,b.head("upperleg01.L"),b.head("lowerleg01.L"),b.head("foot.L"),S["defaults"]["feet"]["L"]["rot"][2]))
        r.update(bar=c,uptwist=tw,**{k:I[k] for k in("hand_mm","axis_off","elbow","wrist","fore_off_vertical","from_side","twist","knee")})
        if f%6==0 or f==e: r["arm_body_mm"]=arm_body(P)
        rows.append(r); seen[w]=r
    for f,t in((0,"start"),(e,"end")): print("pose",t,{k:round(v,4) if isinstance(v,float) else v for k,v in rows[f].items() if k not in("loose","rack_part","machine_part","frame_part")})
    mx=lambda k:max(r[k] for r in rows if k in r); mn=lambda k:min(r[k] for r in rows if k in r); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:]))
    lim=46 if LAT or CARRY else 8; fo=rows[e]["fore_off_vertical"]; checks=(BG.lat_checks if LAT else BG.carry_checks)(rows,0,e) if LAT or CARRY else press_checks(rows,e)
    checks+=[("hands on the bar (mm)",mx("hand_mm"),mx("hand_mm")<4),("fingers off the bar",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the bar",mx("finger_in"),mx("finger_in")<.004),("elbow bend",(mn("elbow"),mx("elbow")),mn("elbow")>4),("wrist off straight",mx("wrist"),mx("wrist")<(42 if CARRY else 25)),
      ("forearm off upright in pose end",fo,fo<lim),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),
      ("KIT ONLY forearm twist, least / most, step",(mn("twist"),mx("twist"),step("twist")),step("twist")<12),("KIT ONLY arm to the trunk, nearest (mm)",mn("arm_body_mm"),True),("KIT ONLY forearm off upright, any frame",mx("fore_off_vertical"),True)]
    for n_,v,ok in checks: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    print(n,"frames,",len(seen),"different,",sum(not c[2] for c in checks),"of",len(checks),"checks fail")
def diff(a,z,p=""):
    if isinstance(a,dict) and isinstance(z,dict): return [x for k in {**a,**z} for x in diff(a.get(k),z.get(k),p+"."+k)]
    if isinstance(a,list) and isinstance(z,list) and len(a)==len(z) and any(isinstance(x,dict) for x in a): return [x for i,(m,n) in enumerate(zip(a,z)) for x in diff(m,n,f"{p}[{i}]")]
    return [] if a==z else [p[1:]]
def machine(c):
    o=barbell(c,S["props"]["bar"]["plates"][0],S["props"]["bar"]["shaft"]) if not LAT else [(K.cyl(a,z,bar["r"],16),COL["rubber"]) for l in[BG.lat_line(c,bar)] for a,z in zip(l,l[1:])]; mv=lambda p:np.array(p["rest"])+[0,0,p["from"]-c[2]] if "counter" in p else np.array(c)+p["loc"]
    for p in S.get("machine",{}).get("parts",[]):
        for sx in((1,-1) if p.get("mirror") else(1,)):
            f=lambda v:mv(v) if isinstance(v,dict) else np.array(v,float)*[sx,1,1]
            if p["shape"]=="rod": o.append((K.cyl(f(p["a"]),f(p["b"]),p["size"][0],10),COL[p["mat"]])); continue
            r=p.get("rot",(0,0,0)); M=M4((r[0],sx*r[1],sx*r[2]),f(p["at"]))
            if p["shape"]=="box": o.append((K.box(p["size"],M),COL[p["mat"]]))
            else: y=M[:3,1]*p["size"][1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,p["size"][0],20),COL[p["mat"]]))
    return o
def sketch(out,views,px=640,close=True):
    """start and end with the lit muscles, one row per camera angle, then the arms close"""
    import muscle_map as M
    b.reset(); P0=b.P.copy(); F=b.F; N=BG.normals(P0,F); sel=lambda *p:b.W[:,[x.startswith(p) for x in b.names]].sum(1); aw=sel("upperarm","lowerarm","wrist","finger","metacarpal"); J=[b.H[b.i[x]] for x in("upperarm01.L","lowerarm01.L","upperleg01.L","lowerleg01.L")]
    im=list(M.pictures(S["primary"],S["secondary"],P0,N,*J[:2])); uv=list(M.loops(P0,N,F,aw,*J[:2]))
    if M.LEG: im.append(M.leg_picture(S["primary"],S["secondary"],P0,N,*J[2:])); uv.append(M.leg_loops(P0,F,sel("upperleg","lowerleg","foot","toe"),*J[2:]))
    k=4; g=np.linspace(0,1,k+1); w=lambda u,v:np.array([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v]); cut=lambda Q:np.concatenate([np.stack([np.einsum("c,fcd->fd",w(*c),Q) for c in((g[i],g[j]),(g[i+1],g[j]),(g[i+1],g[j+1]),(g[i],g[j+1]))],1) for i in range(k) for j in range(k)])
    def look(im,uv): h,w_=im.shape[:2]; return im[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w_).astype(int),0,w_-1)]
    c=[look(i,cut(u.reshape(-1,4,2)).mean(1)) for i,u in zip(im,uv)]; half=np.tile(P0[F][:,:,0].mean(1)>=-1e-6,k*k); short=np.array([x.startswith(("root","pelvis")) or x.startswith("upperleg01") for x in nm])[np.tile(F[:,0],k*k)]
    col=np.array([232,230,228.])*np.ones((len(half),1)); ln=np.zeros((len(col),1)); col[short]=(75,80,90)
    for m in c: col[m[:,0]>.5]=(255,122,26); col[m[:,1]>.5]=(255,192,138); ln=np.maximum(ln,m[:,2:])
    col=(col*(1-ln*.8))[half]; rows=[]; mid,span=(([0,-.35,1.09],2.55) if LAT else ([0,-.05,.85],2.0) if CARRY else ([0,.3,.68],1.9)); near=[]
    for y,p in views:
        r=[]
        for t in(0,1):
            q=q_at(S,t); Q=cut(bighead(pose(q)[0])[F])[half]; it=(np.concatenate([Q,(Q*[-1,1,1])[:,::-1]]),np.concatenate([col,col])); r.append(K.draw([it]+machine(q["bar"]),y,p,np.array(mid),span,px))
            if (y,p)==views[0]: near.append(K.draw([it]+machine(q["bar"])[:3 if LAT else 1],y,p,np.array(b.head("lowerarm01.L"))*[.5,1,1]+[0,0,.05],.95,px))
        rows.append(np.hstack(r))
    K.cv2.imwrite(out,np.vstack(rows+([np.hstack(near)] if close else [])))
if __name__=="__main__":
    print("changed against",C["base"]+":",diff(base,S))
    if "check" in sys.argv: measure()
    open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "sketch" in sys.argv: os.makedirs(HERE+"relatives",exist_ok=True); sketch(HERE+"relatives/"+KEY+".png",[tuple(int(x) for x in a.split(",")) for a in sys.argv[2:] if "," in a and "=" not in a] or [(S["camera"]["yaw"],S["camera"]["pitch"])])
    print("seconds",round(time.time()-T0))
