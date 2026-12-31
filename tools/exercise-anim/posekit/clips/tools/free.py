"""free.py <key> [check[=step]] [sketch] [dry] [yaws=yaw:pitch,..] [try={..}]: clips whose body moves freely (recipe field "flow", see arc.flow and flowkit.py): hanging, floor, plank, jump and walk moves. 27 Dec 2026.
Writes specs/<key>.json (not with "dry"), measures with flow_checks.py (the limits per clip stand there, from the expert cards), draws free/<key>.png.
The clips stand in free_clips.py: CH[key] = dict(base=.., name, primary, secondary, env, yaw, pitch, keys, move, path=[pose names, evenly spread], poses={name: P}, place=.., hand="flat" | "bar" | "loose", machine=[parts], props={..}).
P (degrees, metres; a pose may have base=<other pose>): lean = trunk leans forward (root x), roll, turn (root y, z); root = [x, y, z] when place is "free"; bones = {..};
 leg / legL / legR = dict(flex, out, turn, knee, ankle, toes) as in flowkit.leg, or foot / footL / footR = [ankle 3, turn 3, toes] with knee / kneeL / kneeR = direction: a planted foot (one value for both = the right side is its mirror picture);
 arm / armL / armR = dict(up, fwd, bend) in the trunk's frame, or hand / handL / handR = [x, y, z] in the room (left-hand values); under = [dx, dy, z]: both hands at height z, dx and dy from the shoulder; handle, pole, aim = directions (handle and aim in the room, pole in the trunk's frame).
vars = {"lean": deg, "root.2": m, ...} with goal = [["ankle.L", 2, .18], ...]: these numbers are worked out so that the points come to these places (hip, knee, ankle, toe, sh = one shoulder, foot = its turn in degrees, .L or .R; shs, neck, head, low = middle).
place: "hang" = the hands hold still, the body hangs under them (P: grip = [x, y, z], back = deg the arms lean back from the bar, bend = elbow); "feet" = the left ankle stands at P["stand"]; "lie" = skin of P["on"] (part names) rests at height P.get("height", 0); "free"."""
import sys,os,json,copy,time,re,math,inspect
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,WT+"pipeline"); sys.path.insert(0,HERE+"tools")
from free_clips import CH
try: from free_limits import LIMITS as LIM
except ImportError: LIM={}
def deep(a,v): return {**a,**{k:(deep(a[k],x) if isinstance(x,dict) and isinstance(a.get(k),dict) else x) for k,x in v.items()}}
def merged(k): c=copy.deepcopy(CH[k]); return deep(merged(c.pop("base")),c) if "base" in c else c
C=merged(KEY) if KEY in CH else {}
for x in ARGV:
    if x.startswith("try="): C=deep(C,json.loads(x[4:]))
from free_limits import env_of
env={"FA_TINT":"orange","FA_HULL_ON":"0","FA_FIBRE":".0011","FA_BORDER":".0026","FA_MIN_STROKE":"9","FA_EQ_STROKE":"5",**env_of(C)}
for k,v in env.items(): os.environ[k]=v
import numpy as np, flowkit as FK, muscle_map as MM, arc
from flowkit import *
import types; pkg=types.ModuleType("forgeanim"); pkg.__path__=[WT+"pipeline/forgeanim"]; sys.modules.setdefault("forgeanim",pkg)
from forgeanim import flow_checks as FC, bar_gaps as BG
CU=open(HERE+"tools/curls.py",encoding="utf8").read(); HI=open(HERE+"tools/hinge.py",encoding="utf8").read(); HW=b.W[:,b.i["head"]].copy(); ONE=env.get("FA_ONE_SIDE")=="L"; FULL=True; HZ=.988-float(env.get("FA_HEM",".25"))
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); j=lambda n:b.R[b.i[n]][:3,3].copy()
for n,src in(("bighead",CU),("painted",HI)): exec(re.search(rf"^def {n}\(.*?(?=^\S)",src,re.M|re.S)[0],globals())
top=np.where(isb,nm,"").astype(str); M_=FC.masks(REST,top); SETS={s:BG.arm_sets(REST,b.F,top,s) for s in "LR"}
import rowpose as RP
if C.get("hand","bar")!="bar":   # a flat or a loose hand (hinge/flathand.json)
    FL=json.load(open(HERE+f"hinge/{C.get('flathand','flathand')}.json")); HF_={**RP.HF,**{k:FL[k] for k in("angles","c","axis")}}; o_=RP.HF; RP.HF=HF_; FK.HFIT[0]=(*RP.grasp(),HF_); RP.HF=o_; b.reset(); GN=un(FK.HFIT[0][0][:3,:3].T@np.array(FL["n"]))
elif C.get("fingers"):   # a grip with some fingers in another place: on a brake lever (29 Dec 2026)
    HF_={**RP.HF,"angles":{**RP.HF["angles"],**C["fingers"]}}; o_=RP.HF; RP.HF=HF_; FK.HFIT[0]=(*RP.grasp(),HF_); RP.HF=o_; b.reset(); GN=None
else: HF_=RP.HF; GN=None
def cr(p,f):
    a,b_,c,d=p
    if isinstance(b_,dict):   # a joint that only one of the two poses names: 0 in the other one (or, for a bone of the right side, the value of the left side); 28 Dec: it was forgotten before, so a leg or a shoulder jumped
        def ge(x,k,v): return x[k] if isinstance(x,dict) and k in x else x[k[:-2]+".L"] if isinstance(x,dict) and k.endswith(".R") and k[:-2]+".L" in x else 0. if isinstance(v,(int,float)) else [0.]*len(v)
        both=[k for k in [*b_,*(k for k in c if k not in b_)] if (k in b_ and k in c) or isinstance(b_.get(k,c.get(k)),(int,float)) or k.startswith(("spine","neck","head","clavicle","shoulder"))]
        def val(x,k):
            v=b_.get(k,c.get(k))
            return ge(x,k,v) if not isinstance(v,(str,dict,type(None))) and k not in("hand","foot","root") and (isinstance(v,(int,float)) or k.startswith(("spine","neck","head","clavicle","shoulder"))) else x[k] if isinstance(x,dict) and k in x else (b_[k] if x is a else c[k])
        return {k:cr([val(x,k) for x in p],f) if (k in b_ and k in c) or not isinstance(b_.get(k,c.get(k)),(str,dict)) else b_.get(k,c.get(k)) for k in both}
    if isinstance(b_,(list,tuple)): return [cr(x,f) for x in zip(*p)]
    if isinstance(b_,str) or b_ is None: return b_ if f<.5 else c
    if C.get("mono"):   # a value never goes past a place where it turns or rests: a hand that stands does not sink before the next pose
        lim=lambda x,y,z:0. if (y-x)*(z-y)<=0 else math.copysign(min(abs(z-x)/2,3*min(abs(y-x),abs(z-y))),z-x); m1,m2=lim(a,b_,c),lim(b_,c,d); return (2*f**3-3*f*f+1)*b_+(f**3-2*f*f+f)*m1+(3*f*f-2*f**3)*c+(f**3-f*f)*m2
    return .5*(2*b_+(c-a)*f+(2*a-5*b_+4*c-d)*f*f+(3*b_-a-3*c+d)*f**3)
DONE_={}; RAW_={}   # RAW_ = legs still in angles (before "plant")
def pose_of(n):
    """a pose with its base filled in; its "vars" are worked out here, unless the clip says each=True (then on every knot)"""
    if n in DONE_: return copy.deepcopy(DONE_[n])
    p=copy.deepcopy(C["poses"][n]); own="vars" in p or "goal" in p; b_=C["poses"].get(p.get("base"),{}); V=p.get("vars",b_.get("vars")); G_=p.get("goal",b_.get("goal")); bs=p.pop("base",None); p=deep((pose_of(bs),copy.deepcopy(RAW_[bs]))[1 if own else 0],p) if bs else p
    if own and V: p["vars"],p["goal"]=V,G_
    elif not C.get("each") or not V: p.pop("vars",None); p.pop("goal",None)
    if "vars" in p and not C.get("each"): SOLVED.clear(); p=solved(p); print("solved",n,{k:(round(p["root"][int(k[5:])],4) if k.startswith("root.") else round(p[k.split(".")[0]][k.split(".")[1]],2) if "." in k else round(p[k],2)) for k in V})
    if "shift" in p: x,w,*z_=p.pop("shift"); p["root"]=[p["root"][0]+x,p["root"][1],p["root"][2]+(z_[0] if z_ else 0)]; p["turn"]=p.get("turn",0)+w   # the body of the base pose moves x metres to the side (and z up) and turns w degrees
    if "under" in p: u=p.pop("under"); sh=points(build(p,True))["sh.L"]; p["hand"]=[float(sh[0]+u[0]),float(sh[1]+u[1]),u[2]]; print("hand",n,[round(x,3) for x in p["hand"]],"shoulder",sh.round(3))
    if C.get("swing") and any(k in p for k in("hand","handL","handR")):   # hands on the floor in one pose, free in another: every hand in angles from its shoulder, so a straight arm swings
        q=build({k:v for k,v in p.items() if k not in("hand","handL","handR","arm","armL","armR")},True)
        for s in "LR":
            h=p.get("hand"+s,p.get("hand"))
            if h is None: continue
            FK.trunk(q,s=="R"); T,_=FK.frame_(); S_=b.head("upperarm01.L"); L1=np.linalg.norm(b.head("lowerarm01.L")-S_); L2=np.linalg.norm(b.head("wrist.L")-b.head("lowerarm01.L"))+float(np.linalg.norm(FK.HFIT[0][0][:3,3])); v=np.array(h,float)-S_; r=float(np.linalg.norm(v)); v=T.T@v/r
            p.setdefault("arm"+s,dict(up=math.degrees(math.acos(np.clip(-v[2],-1,1))),fwd=math.degrees(math.atan2(v[1],v[0])),bend=math.degrees(math.acos(np.clip((r*r-L1*L1-L2*L2)/(2*L1*L2),-1,1)))))
        [p.pop(k,None) for k in("hand","handL","handR","arm")]; print("arms",n,p.get("armL"))
    RAW_[n]=copy.deepcopy(p)
    if C.get("plant") and not any(k in p for k in("foot","footL")):   # legs in angles in the poses, but the feet hold their places in between
        q=build({k:v for k,v in p.items()},C.get("place")!="lie")   # a lying body first comes to rest on its plane
        for s in "LR": p["foot"+s]=[float(x) for x in q["foot."+s]]; p["knee"+s]=[float(x) for x in q["knee."+s]]
        if isinstance(C["plant"],str) and n!=C["plant"]: p.update({k:v for k,v in pose_of(C["plant"]).items() if k in("footL","footR")})   # plant = a pose's name: every pose stands on that pose's feet
        [p.pop(k,None) for k in("leg","legL","legR")]
    DONE_[n]=p; return copy.deepcopy(p)
def refl(a,b_):   # the knot before the first / after the last: turned over, so the way starts straight
    return {k:refl(a[k],b_[k]) if k in b_ else a[k] for k in a} if isinstance(a,dict) else [refl(x,y) for x,y in zip(a,b_)] if isinstance(a,(list,tuple)) else (2*a-b_ if not isinstance(a,(str,type(None))) else a)
def params(u):
    n=len(PS)-1
    if n==0: return PS[0]
    x=max(0,min(1,u))*n; i=min(int(x),n-1); g=lambda k:PS[k] if 0<=k<=n else refl(PS[0 if k<0 else n],PS[1 if k<0 else n-1])
    r_=cr([g(i-1),g(i),g(i+1),g(i+2)],x-i)
    for k_,i_ in C.get("stand",{}).items():   # {"footL": 2}: from this pose of the path on the foot stands where that pose put it (a soft curve would push it on and into the floor)
        if i>=i_: r_[k_]=copy.deepcopy(PS[i_][k_])
    return r_
NEAR={}
def flat_aim(handle,palm):   # aim of a flat hand: its palm looks along `palm`, its handle axis lies along `handle`
    ax,pl=un(np.array(handle,float)),un(np.array(palm,float)); return un(GN[1]*pl-GN[2]*np.cross(ax,pl)).tolist()
FK.ROLL[0]=C.get("armroll",0); SOLVED={}
def points(q):
    o={}
    for s in "LR":
        FK.trunk(q,s=="R"); w=(lambda v:np.array(v,float)) if s=="L" else (lambda v:np.array(v,float)*[-1,1,1]); o["hip."+s]=w(b.head("upperleg01.L")); o["sh."+s]=w(b.head("upperarm01.L"))
        if s=="L": o.update(shs=(b.head("upperarm01.L")+b.head("upperarm01.R"))/2,neck=b.head("neck01"),head=b.head("head"),low=b.head("spine05"))
        f=q["foot."+s]; L=[*mir(f[:3]),*mrot(f[3:6]),f[6]] if s=="R" else f; k=FK.leg_(L,mir(q["knee."+s]) if s=="R" else q["knee."+s]); o["knee."+s]=w(k["knee"]); o["ankle."+s]=w(k["ankle"]); o["toe."+s]=w(b.head("toe2-1.L")); o["foot."+s]=np.array(f[3:6],float); o["sole."+s]=np.array([f[3]+f[6],0,0],float)   # sole = the toes lie flat when it is 0
    return o
AT={}
def at_(n):
    if n not in AT: AT[n]=points(build(pose_of(n),True))
    return AT[n]
def solved(p):
    """the free numbers of "vars" so that every goal is met (small Newton steps)"""
    V=p["vars"]; G_=[[n,c,(float(at_(v[1:])[n][int(c)]) if isinstance(v,str) else v),*z] for n,c,v,*z in p["goal"]]; ks=list(V); x=np.array([SOLVED.get(k,V[k]) for k in ks],float)
    def put(x):
        r={k:v for k,v in p.items() if k not in("vars","goal")}; r["root"]=list(p.get("root",[0,0,1.]))
        for k,v in zip(ks,x):
            if k.startswith("root."): r["root"][int(k[5:])]=v
            elif "." in k: a,c=k.split("."); r[a]={**r.get(a,{}),c:v}
            else: r[k]=v
        return r
    def miss(x): Q=points(build(put(x),True)); return np.array([Q[n][int(round(c))]-(Q[z[0]][int(round(c))] if z else 0)-v for n,c,v,*z in G_])   # a 4th entry = measured from that point (a lying body comes to rest only later)
    h=np.array([.01 if k.startswith("root.") else .5 for k in ks])
    for it in range(12):
        e=miss(x)
        if abs(e).max()<2e-5: break
        J=np.stack([(miss(x+np.eye(len(x))[i]*h[i])-e)/h[i] for i in range(len(x))],1); d=-np.linalg.lstsq(J,e,rcond=None)[0]; m=np.max(np.abs(d)/np.array([.15 if k.startswith("root.") else 15. for k in ks])); x=x+d/max(1,m)
    if abs(e).max()>1e-3: print("NOT SOLVED",dict(zip(ks,x.round(3))),"miss",e.round(4))
    SOLVED.update(zip(ks,x)); return put(x)
def build(p,quick=False):
    """parameters -> the numbers of arc.flow"""
    if "vars" in p: p=solved(p)
    q={"root":[*p.get("root",[0,0,1.0]),p.get("lean",0),p.get("roll",0),p.get("turn",0)]}; B=p.get("bones",{})
    for n,v in B.items():
        q["bone:"+n]=list(v)
        if n.endswith(".L") and n[:-2]+".R" not in B: q["bone:"+n[:-2]+".R"]=list(v)   # left-hand values on both sides
    if "belly" in p: q["belly"]=[float(p["belly"])]
    pl=C.get("place","free")
    if pl=="hang":
        FK.trunk(q); T,_=FK.frame_(); S=b.head("upperarm01.L")-np.array(q["root"][:3]); L1=np.linalg.norm(b.head("lowerarm01.L")-b.head("upperarm01.L")); L2=np.linalg.norm(b.head("wrist.L")-b.head("lowerarm01.L"))+float(np.linalg.norm(FK.HFIT[0][0][:3,3]))
        r=math.sqrt(L1*L1+L2*L2+2*L1*L2*math.cos(rad(p.get("bend",8)))); g=np.array(p["grip"],float); dx=g[0]-S[0]; k=math.sqrt(max(1e-6,r*r-dx*dx)); a=rad(p.get("back",0)); s_=g-[dx,-math.sin(a)*k,math.cos(a)*k]; q["root"][1:3]=[float(s_[1]-S[1]),float(s_[2]-S[2])]
        for s in "LR": q["hand."+s]=[*p["grip"],*p.get("handle",[-1,0,0]),*p.get("pole",[.6,.4,-.6])]
    def legs():
        for s in "LR":
            if "foot" in p or "foot"+s in p: v=p.get("foot"+s,p.get("foot")); f=list(v) if s=="L" or "foot"+s in p else [*mir(v[:3]),*mrot(v[3:6]),v[6]]; kd=p.get("knee"+s,p.get("knee",[.1,-1,0])); q["foot."+s]=f; q["knee."+s]=list(kd) if s=="L" or "knee"+s in p else mir(kd)
            else:
                g=p.get("leg"+s,p.get("leg",{})); f,kd=FK.leg(q,s,**{k:v for k,v in g.items()},near=NEAR.get(s)); NEAR[s]=f[3:6]; q["foot."+s]=f; q["knee."+s]=kd
    legs(); FLATN={}
    if pl=="feet":
        d=np.array(p["stand"],float)-q["foot.L"][:3]; q["root"][:3]=(np.array(q["root"][:3])+d).tolist()
        for s in "LR":
            if not("foot" in p or "foot"+s in p): q["foot."+s][:3]=(np.array(q["foot."+s][:3])+d).tolist()
    for s in "LR":
        if pl=="hang": break
        h,ho,u_,g=(p.get(k+s,p.get(k)) for k in("hand","hold","upper","arm")); fl=p.get("flat"+s,p.get("flat"))
        if fl is not None:   # a flat hand: p = its middle, n = where the palm looks, f = where the fingers point; in the frame of the room, the trunk (from the middle of the shoulders) or the head (from its joint), left-hand values
            FK.trunk(q,s=="R"); T,o_=FK.frame_(); i_=b.i["head"]; F3,o3={"room":(np.eye(3),np.zeros(3)),"trunk":(T,o_),"head":(b.M[i_][:3,:3]@b.R[i_][:3,:3].T,b.head("head"))}[fl["at"]]; n_,f_=(F3@un(np.array(fl[k],float)) for k in "nf"); ax_=np.cross(n_,f_); q["hand."+s]=[*(o3+F3@np.array(fl["p"],float)).tolist(),*un(ax_).tolist(),*p.get("pole"+s,p.get("pole",[.5,-.6,-.6]))]; FLATN[s]=(n_,fl["at"]); continue
        if h is None and g is None and ho is None and u_ is None: continue
        FK.trunk(q,s=="R"); T,o_=FK.frame_(); po=p.get("pole"+s,p.get("pole",[.5,-.6,-.6])); ax=p.get("handle"+s,p.get("handle",[-1,0,0])); at_t=p.get("handle_t"+s,p.get("handle_t")); ax=(T@np.array(at_t,float)).tolist() if at_t is not None else ax
        if h is not None: at=list(h)
        elif ho is not None: at=(o_+T@np.array(ho,float)).tolist()
        elif u_ is not None:   # directions of the upper arm and the forearm in the room (left-hand values): the elbow holds still when "upper" does
            f_=p.get("fore"+s,p.get("fore")); S_=b.head("upperarm01.L"); L1=np.linalg.norm(b.head("lowerarm01.L")-S_); L2=np.linalg.norm(b.head("wrist.L")-b.head("lowerarm01.L"))+float(np.linalg.norm(FK.HFIT[0][0][:3,3]))+p.get("reach"+s,p.get("reach",-.0045)); a_=un(np.array(u_,float)); at=S_+L1*a_+L2*un(np.array(f_,float)); w=un(at-S_); k_=a_-w*(a_@w); po=(T.T@k_).tolist() if np.linalg.norm(k_)>.02 else po; at=at.tolist()
        else: at=FK.arm(q,s,g.get("up",0),g.get("fwd",0),g.get("bend",10))
        q["hand."+s]=[*at,*ax,*po]
    if quick: return q
    if pl=="lie":
        for _ in range(3 if "foot" in p or "footL" in p else 1):   # feet that stand: the seat's skin changes with the thigh, so look again
            P=FK.state(q)[0]; m=np.any([M_[k] for k in p["on"]],0); pn=np.array([0,math.sin(rad(p.get("plane",0))),math.cos(rad(p.get("plane",0)))]); dz=pn*(p.get("height",0)-float((P[m]@pn).min())); add=lambda v:[v.__setitem__(k,v[k]+float(dz[k])) for k in(1,2)]; add(q["root"])   # plane = degrees the head end lies lower
            for s in "LR":
                if not("foot" in p or "foot"+s in p): add(q["foot."+s])
                if "hand."+s in q and p.get("hand"+s,p.get("hand")) is None and not(s in FLATN and FLATN[s][1]=="room"): add(q["hand."+s])
    if GN is not None:
        for s in "LR":
            if "hand."+s in q:
                if s in FLATN: q["aim."+s]=flat_aim(q["hand."+s][3:6],FLATN[s][0]); continue
                pm=p.get("palm"+s,p.get("palm")); am=p.get("aim"+s,p.get("aim"))
                if pm is not None: q["aim."+s]=flat_aim(q["hand."+s][3:6],pm)
                elif am is not None: q["aim."+s]=list(am)
    else:
        for s in "LR":   # a fist that bends at the wrist: the way from the middle of the fist to the wrist, in the room (left-hand values)
            am=p.get("fist_aim"+s,p.get("fist_aim"))
            if am is not None and "hand."+s in q: q["aim."+s]=list(am)
    if p.get("exact"):   # the elbow stands where "upper" puts it and the wrist where "fore" does, also when the grip bends the wrist
        for s in "LR":
            u_,f_=p.get("upper"+s,p.get("upper")),p.get("fore"+s,p.get("fore"))
            if u_ is None or "hand."+s not in q or p.get("hand"+s) is not None: continue
            if "aim."+s in q:   # the turn of the hand is given, so its middle follows from the wrist at once (a nearly straight arm crept only 1.5 mm a round)
                a_=FK.side(q,s); h=q["hand."+s]; g_=FK.HFIT[0][0]; Wm=frame(un(np.array(h[3:6],float)),np.array(q["aim."+s],float))@np.linalg.inv(g_[:3,:3]); w=a_["sh"]+np.linalg.norm(a_["elbow"]-a_["sh"])*un(np.array(u_,float))+np.linalg.norm(a_["wrist"]-a_["elbow"])*un(np.array(f_,float)); h[:3]=[float(x) for x in w+Wm@g_[:3,3]]
            for _ in range(6):
                if p.get("square"): a_=FK.side(q,s); f=un(a_["wrist"]-a_["elbow"]); h=np.array(q["hand."+s][3:6],float); q["hand."+s][3:6]=[float(x) for x in un(h-f*(h@f))]
                a_=FK.side(q,s); L1,L2=np.linalg.norm(a_["elbow"]-a_["sh"]),np.linalg.norm(a_["wrist"]-a_["elbow"]); w=a_["sh"]+L1*un(np.array(u_,float))+L2*un(np.array(f_,float)); e=w-a_["wrist"]; q["hand."+s][:3]=[float(x) for x in np.array(q["hand."+s][:3])+e]
                if np.linalg.norm(e)<3e-4: break
    for it in range(3):   # a hand that holds nothing goes where the arm's angles bring it; a hanging body goes where its hands hold the bar
        d=[]
        for s in "LR":
            if "hand."+s not in q: continue
            free_=pl!="hang" and s not in FLATN and all(p.get(k+s,p.get(k)) is None for k in("hand","hold","upper"))
            if free_ or pl=="hang":
                a_=FK.side(q,s); e=np.array(q["hand."+s][:3])-a_["hand"]; d.append(e)
                if free_: q["hand."+s][:3]=[float(x) for x in a_["hand"]]
            if "aim."+s not in q and (free_ or p.get("square")): f=un((a_ if free_ else FK.side(q,s))["wrist"]-(a_ if free_ else FK.side(q,s))["elbow"]); h=np.array(q["hand."+s][3:6],float); q["hand."+s][3:6]=[float(x) for x in un(h-f*(h@f))]   # nothing is held: the hand stays in line with the forearm
        if pl=="hang": e=(d[0]+d[1])/2; q["root"][1]+=float(e[1]); q["root"][2]+=float(e[2]); [q["foot."+s].__setitem__(k,q["foot."+s][k]+float(e[k])) for s in "LR" for k in(1,2)]
        if not d or max(np.linalg.norm(x) for x in d)<3e-4: break
    if "track" in C: q.update({"pt."+n:[float(x) for x in v] for n,v in C["track"](q,FK.state(q,False)[1]).items()})   # moving points of a weight or a machine: C["track"](numbers, joints) -> {name: place}
    return q
PATH=C["path"]; PS=[pose_of(n) for n in PATH] if "fn" not in C else [0]*C.get("parts",3)
for k in("leg","foot","knee","arm","hand","hold","flat","upper","fore","handle","handle_t","pole","palm","aim"):   # one side set in one pose: then every pose has both sides
    if "fn" not in C and any(k+s in p for p in PS for s in "LR"):
        for p in PS:
            c=p.pop(k,None); [p.__setitem__(k+s,deep(c,p[k+s]) if isinstance(c,dict) and k+s in p else p.get(k+s,c)) for s in "LR" if k+s in p or c is not None]
N_=C.get("knots",24*max(1,len(PS)-1)+1) if len(PS)>1 else 2; FN=C.get("fn"); QS=[build(FN(i/(N_-1)) if FN else params(i/(N_-1))) for i in range(N_)]; NAMES=[[k,len(v)] for k,v in QS[0].items()]; KN=[[round(float(x),5) for k,_ in NAMES for x in q[k]] for q in QS]; FLOW={"names":NAMES,"knots":KN}
from free_limits import effort_of
q_at=lambda u:arc.flow(FLOW,u); K_=C["keys"]; hands=any(k.startswith("hand.") for k in QS[0])
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":{k:HF_[k] for k in("r","angles","c","axis")},"props":C.get("props") or {"hands":{"type":"free","lead":True}},"camera":{"yaw":C["yaw"],"pitch":C["pitch"],"lens":C.get("lens",50),"fill":C.get("fill",.9),"res":768,"still_res":1024,"samples":16,**({"offset":C["offset"]} if "offset" in C else {})},
 "timing":{"fps":30,"keys":K_},"effort":effort_of(KEY,C),"check":{"move":C.get("move",KEY)},"leg_solver":"direct",**({"roll":C["armroll"]} if "armroll" in C else {}),"defaults":{"bones":{k[5:]:[0,0,0] for k,_ in NAMES if k.startswith("bone:")},"toes":{"L":0,"R":0},"feet":{s:{"at":QS[0]["foot."+s][:3],"rot":QS[0]["foot."+s][3:6]} for s in "LR"},**({"hands":{s:{"lever":True,"axis":[-1,0,0],**({"aim":QS[0]["aim."+s]} if "aim."+s in QS[0] else {})} for s in "LR"}} if hands else {})},
 "poses":{n:{"flow":{"u":u},**({"lever":{"pole":[0,1,0]}} if hands else {})} for n,u in C.get("at",{"start":0,"end":1}).items()},"flow":FLOW,"machine":{"parts":C.get("machine",[])},"env":env}
_a,_z=(S["poses"][K_[i][1]]["flow"]["u"] for i in(0,-1)); _a,_z=q_at(_a),q_at(_z); _d=max((float(np.abs(np.array(_a[n],float)-np.array(_z[n],float)).max()),n) for n in _a if not re.match(r"pt\.(b|[ab]\d+$)",n))   # pt.b.., pt.a0, pt.a1 .. = marks that run along with a moving floor
for _g in "ab":   # each line of the floor must stand where another line stood at the start (one line may leave the picture while a new one comes in)
    _s,_e=([np.array(x[n],float) for n in sorted(x) if re.match(rf"pt\.{_g}\d+$",n)] for x in(_a,_z)); _m=sum(min(float(np.abs(v-w).max()) for w in _s)>.004 for v in _e) if _s else 0; assert _m<=1,f"LOOP: {_m} floor lines stand at a new place when the film starts again"
assert _d[0]<.004,f"LOOP: the last pose is not the first one: {_d[1]} is {_d[0]:.3f} away"   # the film starts again without a jump (30 Dec 2026: box jump arms, toes of the negative pull-up)
assert np.abs(np.array(S["effort"][K_[0][1]],float)-np.array(S["effort"][K_[-1][1]],float)).max()<.02,"LOOP: the muscle colour at the end is not the colour at the start"
ease=lambda x:x*x*x*(x*(6*x-15)+10) if C.get("ease")=="smoother" else x*x*(3-2*x)
EA=re.search(r"^def ease\(.*?(?=^\S)",open(WT+"pipeline/forgeanim/animate.py",encoding="utf8").read(),re.M|re.S)[0]; exec(EA,globals())
def u_at(t):
    for (t0,p0,*_),(t1,p1,*kd) in zip(K_,K_[1:]):
        if t0<=t<=t1: a,z=S["poses"][p0]["flow"]["u"],S["poses"][p1]["flow"]["u"]; return a+(z-a)*(globals()["ease"]((t-t0)/(t1-t0),*(kd[:1] or ["smooth"])) if t1>t0 else 0)
    return S["poses"][K_[-1][1]]["flow"]["u"]
def near_parts(f,P):
    """every part of the machine to the skin, nearest (m, - = inside); a pad may press 25 mm in, a hard part 4 mm, a part in the hands ("hold") is not asked, a weight in the hands ("held") is asked without the skin of the hands"""
    q=q_at(u_at(f/30)); wh=lambda p:[a+b_ for a,b_ in zip(q["pt."+p["track"]],p.get("off",(0,0,0)))] if isinstance(p,dict) and "track" in p else p; XA=P[isb]; XH=P[isb&~(M_["hand.L"]|M_["hand.R"])]; o={}
    for p in S["machine"]["parts"]:
        if p.get("hold") and not p.get("head") or p.get("check") is False: continue
        X=P[HEAD&isb] if p.get("head") else XH if p.get("held") else XA   # head = a rope in the hands that may not go through the head (29 Dec 2026)
        v=1e9
        for m in((1,-1) if p.get("mirror") else (1,)):
            if "a" in p:
                a,b_=(np.array(wh(p[k]),float)*[m,1,1] for k in "ab"); d=b_-a; l=max(1e-9,float(np.linalg.norm(d))); d=d/l; t=(X-a)@d; Y=np.stack([np.linalg.norm(X-a-t[:,None]*d,axis=1)-p["size"][0],np.abs(t-l/2)-l/2],1); v=min(v,float((np.linalg.norm(np.maximum(Y,0),axis=1)+np.minimum(Y.max(1),0)).min()))
            else:
                if p["shape"]=="ball": v=min(v,float(np.linalg.norm(XA-np.array(wh(p["at"]),float)*[m,1,1],axis=1).min())-p["size"][0]); continue
                M=pk.M4(tuple(p.get("rot",(0,0,0))),np.array(wh(p["at"]),float)*[m,1,1]); v=min(v,float(BG.box(X,M,p["size"]).min()))
        o[p["name"]]=v
    H_=[(np.array(wh(p["a"]),float)*[m,1,1],np.array(wh(p["b"]),float)*[m,1,1],p["hold"]) for p in S["machine"]["parts"] if p.get("hold") and "a" in p for m in((1,-1) if p.get("mirror") else (1,))]
    for s in "LR":   # a fist is ON the bar it holds (28 Dec 2026: a bar stood 60 cm beside the hands and no number saw it)
        if any(h[2] in(True,s) for h in H_) and "hand."+s in q and C.get("hand","bar")=="bar":   # hold = True (both hands), "L" / "R", or "hug" (two hands round a thick end: not asked)
            c=np.array(q["hand."+s][:3],float)*[1 if s=="L" else -1,1,1]; o["@hand "+s]=min(float(np.linalg.norm(c-a-np.clip((c-a)@(b_-a)/max(1e-9,(b_-a)@(b_-a)),0,1)*(b_-a))) for a,b_,h in H_ if h in(True,s))
    return o
LOOK={"parts"}
def measure(step):
    F_=next((json.loads(x[7:]) for x in ARGV if x.startswith("limits=")),None) or LIM.get(KEY) or FC.FLOWS.get(KEY); n=int(round(K_[-1][0]*30)); fs=sorted({*range(0,n,step),*(min(n-1,int(round(k[0]*30))) for k in K_)}); rows=[]; PP={}
    if F_ is None: print("NO LIMITS in flow_checks.FLOWS for",KEY); F_={}
    for f in fs: P,I=FK.state(q_at(u_at(f/30))); PP[f]=P; rows.append(FC.frame(P,b.F[isb[b.F].all(1)],REST,M_,SETS,I))
    jump=max((float(np.linalg.norm(PP[f]-2*PP[f-1]+PP[f-2],axis=1)[isb].max()) for f in range(2,n)),default=0.) if step==1 else 0.
    at={k[1]:fs.index(min(n-1,int(round(k[0]*30)))) for k in reversed(K_)}; tm={f"{p}>{q_}":round(t1-t0,2) for (t0,p,*_),(t1,q_,*_) in zip(K_,K_[1:])}; ch=FC.checks(rows,F_,at,jump,tm); bad=0
    for nm_,r in at.items(): print("pose",nm_,{k:(round(v,3) if isinstance(v,float) else v) for k,v in rows[r].items() if not k.startswith("@") and k!="mass"},"mass",[round(x,3) for x in rows[r]["mass"]])
    if S["machine"]["parts"] and "parts" in LOOK:
        nr=[near_parts(f,PP[f]) for f in fs[::max(1,len(fs)//C.get("parts_n",24))]]; mt={p["name"]:p["mat"] for p in S["machine"]["parts"]}; lo_={k:min(r[k] for r in nr) for k in nr[0] if k[0]!="@"}; ch+=[(f"{k[1:]} on the bar it holds, furthest (m)",v,v<.006) for k in nr[0] if k[0]=="@" for v in[max(r[k] for r in nr)]]; ch+=[(f"{k} to the skin, nearest (m)",v,v>(-.025 if mt[k]=="pad" else -.004)) for k,v in lo_.items()]; ch+=[(f"{k} touches the body (m)",lo_[k],lo_[k]<.012) for k in lo_ if k in F_.get("touch",())]
    for n_,v,ok in ch: bad+=not ok; print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    for n_,v,ok in ch:   # where a fail happens (28 Dec 2026): the frame, so that nobody has to look for it
        if ok: continue
        if n_.startswith("no jump") and step==1:
            r_=sorted(((float(d_.max()),f,top[isb][int(d_.argmax())],[round(float(x),3) for x in PP[f][isb][int(d_.argmax())]]) for f in range(2,n) for d_ in[np.linalg.norm(PP[f]-2*PP[f-1]+PP[f-2],axis=1)[isb]]),reverse=True)[:5]
            for j_,f,b_,p_ in r_: print("  WHERE jump %.4f frame %d u %.3f"%(j_,f,u_at(f/30)),b_,p_)
        elif n_.startswith("every frame: "):
            k_=n_[13:].split(" ")[0]; w_=[(r[k_],f) for r,f in zip(rows,fs) if k_ in r]
            if w_: print("  WHERE",k_,*["%.2f frame %d u %.3f"%(a_,f,u_at(f/30)) for a_,f in(min(w_),max(w_))])
        elif n_.endswith("to the skin, nearest (m)") and S["machine"]["parts"] and "parts" in LOOK:
            k_=n_.split(" to the skin")[0]; w_=sorted((r[k_],f) for r,f in zip(nr,fs[::max(1,len(fs)//C.get("parts_n",24))]) if k_ in r); print("  WHERE",k_,*["%.4f frame %d u %.3f"%(a_,f,u_at(f/30)) for a_,f in w_[:4]])
        else:
            c_=[k for k in rows[0] if isinstance(rows[0][k],(int,float)) and any(abs(float(r[k])-(v if isinstance(v,(int,float)) else 1e9))<2e-5 for r in rows)]
            if c_: print("  WHERE",n_[:40],[(k,"frame %d u %.3f"%(f,u_at(f/30))) for k in c_[:2] for r,f in zip(rows,fs) if abs(float(r[k])-v)<2e-5][:3])
    # 30 Dec 2026 (look 5r, landmine press): a clip limit of 60 let a loaded wrist of 27 degrees pass. Over 20 degrees is always said aloud: bend it straight, or write the coach's reason in free_limits.py
    for c in ch:
        m_=re.match(r"wrist ([LR]) off straight",str(c[0])); v_=c[1] if m_ else None
        if m_ and isinstance(v_,(int,float)) and v_>20: print(f"LOOK wrist {m_[1]} {v_:.0f} deg off straight: does this hand carry a weight?")
    print("times",tm); print(len(fs),"frames;",bad,"of",len(ch),"checks fail")
def scene(body,u):
    P,I=FK.state(q_at(u)); q=q_at(u); wh=lambda p:[a+b_ for a,b_ in zip(q["pt."+p["track"]],p.get("off",(0,0,0)))] if isinstance(p,dict) and "track" in p else p; o=[body(bighead(P))]+draw_parts([{**p,**{k:wh(p[k]) for k in("at","a","b") if k in p},**({"frame":[wh(v) for v in p["frame"]]} if "frame" in p else {})} for p in S["machine"]["parts"]]); pr=C.get("draw")
    if pr=="bar": g=QS[0]["hand.L"]; o.append((K.cyl(np.array([-.62,g[1],g[2]]),np.array([.62,g[1],g[2]]),R,12),COL["chrome"]))
    if pr in("db","dbL","dbR"):
        for s,m in(("L",1),("R",-1)):
            if pr[2:] not in("",s): continue
            h=q_at(u)["hand."+s]; c=np.array(h[:3])*[m,1,1]; a=un(np.array(h[3:6])*[m,1,1]); o+=[(K.cyl(c-a*.16,c+a*.16,R,12),COL["chrome"])]+[(K.cyl(c+a*t*.075,c+a*t*.16,.06,16),COL["iron"]) for t in(1,-1)]
    return o
def sketch(out,views=None,px=430):
    body=painted(3); us=C.get("us",[0,.5,1]); it=[scene(body,u) for u in us]; Q=np.concatenate([FK.state(q_at(u))[0][isb] for u in us]); lo,hi=Q.min(0),Q.max(0); mid=(lo+hi)/2; sp=float(max(hi-lo))*1.12
    views=views or [(C["yaw"],C["pitch"]),(90,4),(180,6)]; K.cv2.imwrite(out,np.vstack([np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]) for y,p in views]))
opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"free",exist_ok=True)
if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
if "dry" not in opt and not __import__("lockrecipe").held(KEY,ARGV): open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,separators=(",",":"))+"\n")
if "sketch" in opt or "yaws" in opt: sketch(HERE+"free/"+KEY+".png",[tuple(int(v) for v in x.split(":")) for x in opt["yaws"].split(",")] if "yaws" in opt else None)
print("seconds",round(time.time()-T0))
