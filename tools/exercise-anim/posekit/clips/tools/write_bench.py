"""write_bench.py: bench.py's numbers -> the recipe specs/barbell_bench_press.json; then every frame of the clip in the pose kit, read back
from the recipe and measured with the same lines as the cloud check (forgeanim/bar_gaps.py)."""
import sys,json,importlib.util as U
from pk import *; import bench as B
WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; F_=WT+"specs/barbell_bench_press.json"
tb=json.load(open(WT+"specs/chest_supported_t_bar_row_machine.json")); s_,e_=B.POS["start"],B.POS["end"]; rd=lambda v:[round(float(x),4) for x in v]
arm=lambda q:{"lever":{"at":rd(q["bar"]),"pole":q["pole"]},"bones":{"clavicle.L":q["bones"]["clavicle.L"]}}
spec={"key":"barbell_bench_press","name":"Barbell Bench Press","style":"muscle","primary":["chest"],"secondary":["triceps","front_delts"],"grip_fit":tb["grip_fit"],
 "props":{"bar":{"type":"barbell","lead":True,"grip_x":B.GX,"shaft":1.31,"sleeve":.42,"shaft_r":R,"plates":[.225],"plate_t":.045}},
 "camera":dict(tb["camera"],yaw=157,pitch=14),
 "timing":{"fps":30,"keys":[[0,"start"],[.2,"start"],[1.6,"end"],[1.8,"end"],[2.8,"start"],[3.0,"start"]]},"effort":{"start":0.0,"end":1.0},"check":{"touch":"end"},
 "defaults":{"root":{"loc":rd(s_["loc"]),"rot":rd(s_["rot"])},"feet":{"L":{"at":s_["foot"],"rot":s_["frot"]}},"knees":{"L":s_["knee"]},"hands":{"L":{"lever":True,"axis":[-1,0,0]}},"bones":{k:v for k,v in s_["bones"].items() if k!="clavicle.L"}},
 "poses":{"start":arm(s_),"end":arm(e_)},
 "machine":{"parts":[dict(p,size=rd(p["size"]),at=rd(p["at"])) for p in B.PARTS]},
 "env":{"FA_TINT":"orange","FA_HULL_ON":"0","FA_FIBRE":".0011","FA_BORDER":".0026","FA_MIN_STROKE":"19","FA_EQ_STROKE":"5","FA_FRONT":"1"}}
open(F_,"w",newline="\n").write(json.dumps(spec,indent=1)+"\n")
s=json.load(open(F_)); sp=U.spec_from_file_location("bg",WT+"pipeline/forgeanim/bar_gaps.py"); BG=U.module_from_spec(sp); sp.loader.exec_module(BG)
bar=s["props"]["bar"]; d=s["defaults"]; K_=s["timing"]["keys"]; ab,pb=s["poses"]["start"],s["poses"]["end"]; mix=lambda a,b,u:[x+(y-x)*u for x,y in zip(a,b)]
hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; fg={}
for i in np.where(isb)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; side=b.P[:,0]>=-1e-6; part={k:v&side for k,v in part.items()}; fg={k:v[side[v]] for k,v in fg.items()}; fg={k:v for k,v in fg.items() if len(v)}
so=[]; pads=[]
for i,p in enumerate(s["machine"]["parts"]):
    for sx in((1,-1) if p.get("mirror") else(1,)):
        r=p.get("rot",(0,0,0)); M=M4((r[0],sx*r[1],sx*r[2]),np.array(p["at"])*[sx,1,1]); so.append((f"{i}{sx}",M,p["size"])); pads+=[(M,p["size"])] if p.get("role")=="pad" else []
part["hips"]=part["trunk"]&False; rows=[]
for f in range(90):
    t=f/30
    for (t0,p0),(t1,p1) in zip(K_,K_[1:]):
        if t0<=t<=t1: u=(t-t0)/(t1-t0); u=u*u*(3-2*u); v0,v1=(0. if x=="start" else 1. for x in(p0,p1)); w=v0+(v1-v0)*u; break
    A_,Z=ab["lever"],pb["lever"]
    q=dict(loc=d["root"]["loc"],rot=d["root"]["rot"],bones=dict(d["bones"],**{"clavicle.L":mix(ab["bones"]["clavicle.L"],pb["bones"]["clavicle.L"],w)}),foot=d["feet"]["L"]["at"],frot=d["feet"]["L"]["rot"],knee=d["knees"]["L"],gx=bar["grip_x"],bar=mix(A_["at"],Z["at"],w),pole=mix(A_["pole"],Z["pole"],w))
    P,I=pose(q); P=B.bighead(P)
    if f==0: part["hips"]=part["trunk"]&(P[:,1]>-.05)&(P[:,1]<.13); part["back"]=part["trunk"]&(P[:,1]>.3)
    r=BG.frame(P,part,fg,q["bar"],bar,pads,so); r.update({k:I[k] for k in("hand_mm","elbow","wrist","fore_off_vertical","from_side","twist")}); rows.append(r)
    if f in(0,48): print("pose","start" if f==0 else "end",{k:round(v,4) if isinstance(v,float) else v for k,v in r.items()})
print("all 90 frames, least / most:"); [print("  ",k,round(min(r[k] for r in rows),4),round(max(r[k] for r in rows),4)) for k in rows[0] if k not in("loose","rack_part")]
print("biggest step of the forearm twist",max(abs(x["twist"]-y["twist"]) for x,y in zip(rows,rows[1:])))
