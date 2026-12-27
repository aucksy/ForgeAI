"""write_squat.py: back-squat/result.json -> the recipe specs/barbell_back_squat.json; then every frame of the clip in the pose kit, read
back from the recipe (same steps as animate.py carry and blend) and measured with the same lines as the cloud check (forgeanim/bar_gaps.py)."""
import sys,json,inspect,importlib.util as U
import pk; from pk import *
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; F_=WT+"specs/barbell_back_squat.json"
D=json.load(open(HERE+"back-squat/result.json")); tb=json.load(open(WT+"specs/chest_supported_t_bar_row_machine.json")); s_,e_=D["poses"]["start"],D["poses"]["end"]; B_=D["barbell"]
low={k:s_["bones"][k] for k in("spine03","spine02","clavicle.L")}; assert all(e_["bones"][k]==v for k,v in low.items()) and s_["pole"]==e_["pole"] and s_["foot"]==e_["foot"]
at=lambda q,d:{"root":{"loc":[0,0,q["loc"][2]],"rot":q["rot"]},"carry":{"depth":d,"knee":q["knee_pole_deg"]},"bones":{k:v for k,v in q["bones"].items() if k not in low}}
env=dict(tb["env"],FA_EQ_STROKE="5"); env.pop("FA_SHAPES",None); env.update(FA_LEG="1",FA_HEM="0.15")
spec={"key":"barbell_back_squat","name":"Barbell Back Squat","style":"muscle","primary":["quads"],"secondary":["glutes","adductors","lower_back"],"grip_fit":tb["grip_fit"],
 "props":{"bar":{"type":"barbell","lead":True,"grip_x":s_["gx"],"shaft":B_["shaft_length"],"sleeve":.42,"shaft_r":R,"plates":[B_["plate_radius"]],"plate_t":.045,"carry":{"at":D["bar_in_root_frame_c"],"y":D["foot_middle_y"]}}},
 "camera":dict(tb["camera"],yaw=D["camera"]["yaw"],pitch=D["camera"]["pitch"]),
 "timing":{"fps":30,"keys":[[0,"start"],[1.5,"end","smoother"],[1.65,"end"],[3.0,"start","smoother"]]},"effort":{"start":0.0,"end":1.0},
 "defaults":{"feet":{"L":{"at":s_["foot"],"rot":s_["frot"]}},"hands":{"L":{"lever":True,"axis":[-1,0,0]}},"bones":low,"lever":{"pole":s_["pole"]}},
 "poses":{"start":at(s_,0),"end":at(e_,1)},"env":env}
if __name__=="__main__": open(F_,"w",newline="\n").write(json.dumps(spec,indent=1)+"\n")
s=json.load(open(F_)); bar=s["props"]["bar"]; d=s["defaults"]; K_=s["timing"]["keys"]; ab,pb=s["poses"]["start"],s["poses"]["end"]; mix=lambda a,b,u:[x+(y-x)*u for x,y in zip(a,b)]
sp=U.spec_from_file_location("bg",WT+"pipeline/forgeanim/bar_gaps.py"); BG=U.module_from_spec(sp); sp.loader.exec_module(BG)
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
HW=b.W[:,b.i["head"]].copy(); HIP=b.R[b.i["upperleg01.L"]][:3,3]-R0
def bighead(P): return P+(.09*HW)[:,None]*(P-b.head("head"))   # the drawn head is 1.09 times bigger (character.py)
def depth(t):
    for (t0,p0,*_),(t1,p1,*kd) in zip(K_,K_[1:]):   # "smoother": a leg that is nearly straight would snap open and shut with the usual ease
        if t0<=t<=t1+1e-9: u=(t-t0)/(t1-t0); u=u**3*(u*(6*u-15)+10) if kd==["smoother"] else u*u*(3-2*u); v0,v1=(0. if x=="start" else 1. for x in(p0,p1)); return v0+(v1-v0)*u
def q_at(w):
    """w = depth 0..1. Mixing from the bottom up gives the same pose as from the top down, because the lean is a function of the depth"""
    p=1-(1-w)**2; rot=mix(ab["root"]["rot"],pb["root"]["rot"],p); X=euler(rot); a=X@np.array(bar["carry"]["at"]); z=ab["root"]["loc"][2]+(pb["root"]["loc"][2]-ab["root"]["loc"][2])*w
    loc=np.array([0,bar["carry"]["y"]-a[1],z]); m=math.radians(ab["carry"]["knee"]+(pb["carry"]["knee"]-ab["carry"]["knee"])*p); ft=d["feet"]["L"]
    return dict(loc=loc.tolist(),rot=rot,bones=dict(d["bones"],**{k:mix(ab["bones"][k],pb["bones"][k],p) for k in ab["bones"]}),foot=ft["at"],frot=ft["rot"],knee=(loc+X@HIP+[math.sin(m),-math.cos(m),0]).tolist(),gx=bar["grip_x"],bar=(loc+a).tolist(),pole=d["lever"]["pole"])
if __name__=="__main__":
    for w,q in((0,s_),(1,e_)): r=q_at(w); print("recipe against result.json, biggest difference (m, deg):",round(max(abs(x-y) for k in("loc","rot","knee","bar") for x,y in zip(r[k],q[k])),4))
    side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
    for i in np.where(isb&side)[0]:
        if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
    fg={k:np.array(v) for k,v in fg.items()}; fold=BG.folds(b.P,b.F,np.where(isb,nm,"")); foot=np.where(FOOT&part["leg"])[0]; rows=[]
    if "+at" in sys.argv: print({k:len(v[0]) for k,v in fold.items()})
    KY=[int(round(k[0]*30)) for k in K_]; i0,i1=0,KY[1]
    for f in range(90):
        q=q_at(depth(f/30)); P,I=pose14(q); P=bighead(P); c=q["bar"]; r=BG.frame(P,part,fg,c,bar,[],[]); r.update(BG.carry_frame(P,b.F,foot,fold,c,b.head("upperleg01.L"),b.head("lowerleg01.L"),b.head("foot.L"),d["feet"]["L"]["rot"][2]))
        r.update(bar=c,**{k:I[k] for k in("hand_mm","axis_off","elbow","wrist","fore_off_vertical","from_side","twist","knee","ankle_mm")}); rows.append(r)
    for f,n in((i0,"start"),(i1,"end")): print("pose",n,{k:round(v,4) if isinstance(v,float) else v for k,v in rows[f].items() if k not in("bar_rack","rack_part")})
    print("all 90 frames, least / most:"); [print("  ",k,round(min(r[k] for r in rows),4),round(max(r[k] for r in rows),4)) for k in rows[0] if k not in("loose","bar","rack_part","bar_rack")]
    print("biggest step in one frame:",{k:round(max(abs(x[k]-y[k]) for x,y in zip(rows,rows[1:])),2) for k in("twist","elbow","wrist","knee","knee_out")},"bar path, worst off its line (m)",round(max(abs(r["bar"][1]-bar["carry"]["y"]) for r in rows),6))
    for n_,v,ok in BG.carry_checks(rows,i0,i1): print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
