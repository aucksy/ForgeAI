"""write_pulldown.py: lat-pulldown/result.json -> the recipe specs/lat_pulldown.json; then every frame of the clip in the pose kit, read
back from the recipe and measured with the same lines as the cloud check (forgeanim/bar_gaps.py lat_frame, lat_checks)."""
import sys,json,inspect,importlib.util as U
import pk; from pk import *
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; F_=WT+"specs/lat_pulldown.json"
D=json.load(open(HERE+"lat-pulldown/result.json")); tb=json.load(open(WT+"specs/chest_supported_t_bar_row_machine.json")); s_,e_=D["poses"]["start"],D["poses"]["end"]
y0,z0,z1=s_["bar"][1],s_["bar"][2],e_["bar"][2]; EYE=.05; ST=D["weight_stack"]; CB=D["cable"]; WZ=CB["over_bar"]["to_z"]; YS=ST["y"]
arm=lambda q:{"lever":{"at":q["bar"],"pole":q["pole"]},"bones":{"clavicle.L":q["bones"]["clavicle.L"]}}
P_=[dict(p) for p in D["machine"]]; by={p["name"]:p for p in P_}
# 2 cm of room between the wheels and the top arm, so the cable passes under it; post and guide rods reach up to it
by["top arm"]["at"]=[0,by["top arm"]["at"][1],2.15]; by["post"].update(size=[.08,.08,2.12],at=[0,by["post"]["at"][1],1.06])
bx=lambda n,s,a,m="frame",**k:dict(name=n,shape="box",size=s,at=a,mat=m,**k); rise=lambda z:{"counter":"bar","from":z0,"rest":[0,YS,round(z,4)]}
P_+=[bx("cross piece over the plates",[.32,.06,.07],[0,YS,2.15]),bx("foot of the plates",[.34,.15,.022],[0,YS,.062])]
P_+=[bx("wheel holder",[.008,.04,.11],[.024,w,2.08],mirror=True) for w in(by["wheel over bar"]["at"][1],by["wheel over stack"]["at"][1])]
P_+=[dict(name="guide rod",shape="rod",size=[.01],a=[ST["guide_x"],YS,.05],b=[ST["guide_x"],YS,2.12],mat="chrome",mirror=True)]
n0=ST["plates"]-ST["lifted"]
for i in range(ST["plates"]):
    z=round(ST["first_z"]+i*ST["step"],4); P_.append(bx(f"plate {i+1}",ST["size"],[0,YS,z] if i<n0 else rise(z),"iron",bevel=.004,**({} if i<n0 else {"role":"plate"})))
wr=.055; wy=[by["wheel over bar"]["at"][1],by["wheel over stack"]["at"][1]]
P_+=[dict(name="cable to the bar",shape="rod",size=[CB["radius"]],a={"prop":"bar","loc":[0,0,EYE]},b=[0,y0,WZ],mat="rubber",role="cable",check=False),
     dict(name="cable over the wheels",shape="rod",size=[CB["radius"]],a=[0,wy[0],WZ+wr],b=[0,wy[1],WZ+wr],mat="rubber"),
     dict(name="cable to the plates",shape="rod",size=[CB["radius"]],a=rise(z),b=[0,YS,WZ],mat="rubber",check=False)]
# muscles: the lats are the main one here, so they get their full size up to the armpit; the upper back (helping) is a smaller kite over them
a_=lambda g,z:["a",g,z]
SHAPES={**tb["env"]["FA_SHAPES"],
 "lats":["trunk",[[.012,1.262],[.035,1.303],[.058,1.336],[.095,1.352],[.125,1.368],a_(70,1.392),a_(82,1.402),a_(94,1.396),a_(101,1.365),a_(102,1.31),a_(97,1.235),a_(86,1.16),a_(68,1.100),[.072,1.088],[.046,1.130],[.020,1.190],[.008,1.225]],
  [[[.035,1.268],[.085,1.316],a_(68,1.362),a_(84,1.380)],[[.030,1.222],[.080,1.268],a_(70,1.318),a_(92,1.350)],[[.045,1.165],[.090,1.212],a_(74,1.258),a_(94,1.298)],[[.070,1.118],a_(62,1.160),a_(80,1.208),a_(92,1.245)]]],
 "lower_traps":["trunk",[[-.0005,1.522],[.03,1.525],[.06,1.524],[.105,1.517],[.142,1.503],[.122,1.476],[.103,1.450],[.099,1.42],[.092,1.385],[.076,1.348],[.054,1.312],[.030,1.280],[.010,1.258],[-.0005,1.252],[-.0005,1.275],[-.0005,1.33],[-.0005,1.39],[-.0005,1.45],[-.0005,1.50]],
  [[[.014,1.50],[.07,1.50],[.12,1.49]],[[.014,1.452],[.055,1.463],[.097,1.470]],[[.014,1.392],[.045,1.420],[.083,1.435]],[[.014,1.328],[.035,1.355],[.066,1.380]]]]}
env=dict(tb["env"],FA_SHAPES=SHAPES,FA_EQ_STROKE="5")
spec={"key":"lat_pulldown","name":"Lat Pulldown","style":"muscle","primary":["lats"],"secondary":["biceps","upper_back"],"grip_fit":tb["grip_fit"],
 "props":{"bar":{"type":"lat_bar","lead":True,"grip_x":s_["gx"],"half":.44,"out":.12,"drop":.09,"r":R}},
 "camera":dict(tb["camera"],yaw=D["camera"]["yaw"],pitch=D["camera"]["pitch"]),
 "timing":{"fps":30,"keys":[[0,"start"],[.2,"start"],[1.2,"end"],[1.5,"end"],[2.85,"start"],[3.0,"start"]]},"effort":{"start":0.0,"end":1.0},"check":{"touch":"end"},
 "defaults":{"root":{"loc":s_["loc"],"rot":s_["rot"]},"feet":{"L":{"at":s_["foot"],"rot":s_["frot"]}},"knees":{"L":s_["knee"]},"hands":{"L":{"lever":True,"axis":[-1,0,0]}},"bones":{k:v for k,v in s_["bones"].items() if k!="clavicle.L"}},
 "poses":{"start":arm(s_),"end":arm(e_)},"machine":{"parts":P_},"env":env}
if __name__=="__main__": open(F_,"w",newline="\n").write(json.dumps(spec,indent=1)+"\n")
s=json.load(open(F_)); bar=s["props"]["bar"]; d=s["defaults"]; K_=s["timing"]["keys"]; ab,pb=s["poses"]["start"],s["poses"]["end"]; mix=lambda a,b,u:[x+(y-x)*u for x,y in zip(a,b)]
sp=U.spec_from_file_location("bg",WT+"pipeline/forgeanim/bar_gaps.py"); BG=U.module_from_spec(sp); sp.loader.exec_module(BG)
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
HW=b.W[:,b.i["head"]].copy()
def bighead(P): return P+(.09*HW)[:,None]*(P-b.head("head"))   # the drawn head is 1.09 times bigger (character.py)
def state(t):
    for (t0,p0),(t1,p1) in zip(K_,K_[1:]):
        if t0<=t<=t1+1e-9: u=(t-t0)/(t1-t0); u=u*u*(3-2*u); v0,v1=(0. if x=="start" else 1. for x in(p0,p1)); return v0+(v1-v0)*u
def q_at(w):
    A_,Z=ab["lever"],pb["lever"]
    return dict(loc=d["root"]["loc"],rot=d["root"]["rot"],bones=dict(d["bones"],**{"clavicle.L":mix(ab["bones"]["clavicle.L"],pb["bones"]["clavicle.L"],w)}),foot=d["feet"]["L"]["at"],frot=d["feet"]["L"]["rot"],knee=d["knees"]["L"],gx=bar["grip_x"],bar=mix(A_["at"],Z["at"],w),pole=mix(A_["pole"],Z["pole"],w))
def moving(p,c):
    if "counter" in p: return np.array(p["rest"])+[0,0,p["from"]-c[2]]
    return np.array(c)+p["loc"]
def drawn(c):
    """machine and bar as sketch items, straight from the recipe, for a bar centre c"""
    o=[]; pts=BG.lat_line(c,bar); o+=[(K.cyl(a,z,bar["r"],16),COL["rubber"]) for a,z in zip(pts,pts[1:])]
    for p in s["machine"]["parts"]:
        for sx in((1,-1) if p.get("mirror") else(1,)):
            f=lambda v:moving(v,c) if isinstance(v,dict) else np.array(v,float)*[sx,1,1]
            if p["shape"]=="rod": o.append((K.cyl(f(p["a"]),f(p["b"]),p["size"][0],10),COL[p["mat"]])); continue
            r=p.get("rot",(0,0,0)); M=M4((r[0],sx*r[1],sx*r[2]),f(p["at"]))
            if p["shape"]=="box": o.append((K.box(p["size"],M),COL[p["mat"]]))
            else: y=M[:3,1]*p["size"][1]/2; o.append((K.cyl(M[:3,3]-y,M[:3,3]+y,p["size"][0],20),COL[p["mat"]]))
    return o
def uptwist():
    i=b.i["upperarm01.L"]; j=int(b.par[i]); m=(b.R[j][:3,:3].T@b.R[i][:3,:3]).T@(b.M[j][:3,:3].T@b.M[i][:3,:3]); return (math.degrees(2*math.atan2(m[0,2]-m[2,0],1+np.trace(m)))+180)%360-180
if __name__=="__main__":
    side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
    for i in np.where(isb&side)[0]:
        if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
    fg={k:np.array(v) for k,v in fg.items()}; things=[]; cable=lifted=None
    for i,p in enumerate(s["machine"]["parts"]):
        for sx in((1,-1) if p.get("mirror") else(1,)):
            if p.get("role")=="plate": lifted=lifted or p
            elif p.get("role")=="cable": cable=p
            elif p["shape"]!="rod": r=p.get("rot",(0,0,0)); things.append((p["name"],p.get("role",""),p["shape"],M4((r[0],sx*r[1],sx*r[2]),np.array(p["at"])*[sx,1,1]),p["size"]))
    rows=[]
    for f in range(90):
        q=q_at(state(f/30)); P,I=pose14(q); tw=uptwist(); P=bighead(P); c=q["bar"]
        r=BG.lat_frame(P,part,fg,c,bar,cable["a"]["loc"][2],cable["b"],cable["size"][0],things); r.update(bar=[float(x) for x in c],rise=float(moving(lifted["at"],c)[2]-lifted["at"]["rest"][2]),heel=float(P[FOOT&part["leg"],2].min()),uptwist=tw)
        eye=np.array(c)+[0,0,.031]; r["eye_body"]=float(BG.box(P[part["trunk"]|part["head"]],M4((0,0,0),eye),[.03,.024,.05]).min()); r.update({k:I[k] for k in("hand_mm","axis_off","elbow","wrist","fore_off_vertical","from_side","twist")}); rows.append(r)
    for f,n in((0,"start"),(36,"end")): print("pose",n,{k:round(v,4) if isinstance(v,float) else v for k,v in rows[f].items()})
    print("all 90 frames, least / most:"); [print("  ",k,round(min(r[k] for r in rows),4),round(max(r[k] for r in rows),4)) for k in rows[0] if k not in("loose","bar","machine_part","frame_part")]
    print("biggest step in one frame:",{k:round(max(abs(x[k]-y[k]) for x,y in zip(rows,rows[1:])),2) for k in("twist","uptwist","elbow","wrist")}, "nearest parts",{r["machine_part"] for r in rows},{r["frame_part"] for r in rows})
    for n_,v,ok in BG.lat_checks(rows,0,36): print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
