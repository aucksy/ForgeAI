"""backflat.py <key ..>: is the back flat in a squat or hinge film whose own log has no such line? Same measure and limits as bar_gaps.back_line (bend forward against standing: in all under -2.5 deg, at no joint over .5; shoulder joint at least 6 mm behind the spine line). Reads the recipe, 11 moments (31 Dec 2026, plan check point 10)."""
import sys,json,io,contextlib,numpy as np
KEYS_=sys.argv[1:]; SP_="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; sys.path.insert(0,SP_+"pipeline/forgeanim")
for k_ in KEYS_:
    s_=json.load(open(SP_+f"specs/{k_}.json",encoding="utf8")); o_=[]
    try:
        if "flow" in s_:
            sys.argv=["free.py",k_,"dry"]; g_={"__name__":"x"}
            with contextlib.redirect_stdout(io.StringIO()): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"),g_)
            import flowkit as FK; b=FK.b
            for u in np.linspace(0,1,11): FK.state(g_["q_at"](float(u))); o_.append([b.head(x).copy() for x in ("spine05","spine04","spine03","spine02","spine01","neck01","upperarm01.L")])
        else:
            from pk import *
            D_=s_.get("defaults",{}); bn=lambda p:{**D_.get("bones",{}),**p.get("bones",{})}; P_=s_["poses"]
            # a hinge recipe keeps its back in defaults.bones too: the result must be the same as in its own log (air_squat -5.0, dumbbell_squat -5.0 and 10.9 mm)
            for n_,p in P_.items():
                b.reset()
                for x,r in bn(p).items():
                    if x.startswith(("spine","neck","clavicle","shoulder","breast")): b.eul(x,tuple(r))
                o_.append([b.head(x).copy() for x in ("spine05","spine04","spine03","spine02","spine01","neck01","upperarm01.L")])
        import bar_gaps as BG
        if "flow" not in s_ and not any(x.startswith("spine") for p in P_.values() for x in bn(p)): print("NOT MEASURED",k_,"(no spine in the recipe: hinge.py bends the trunk itself, use its own check)",flush=True); continue
        R_=[BG.back_line(np.array(v[:6]),[b.H[b.i[x]] for x in BG.SPINE],v[6]) for v in o_]
        a,w,h=max(r["spine_bend"] for r in R_),max(r["spine_worst"] for r in R_),max(r["sh_drop"] for r in R_)
        print(f"{'PASS' if a<-2.5 and w<.5 and h<-.006 else 'LOOK':5}{k_:34} bend {a:6.1f} worst joint {w:5.1f} shoulder {-h*1000:6.1f} mm behind",[round(r['spine_bend'],1) for r in R_][::2],flush=True)
    except Exception as e: print("ERROR",k_,type(e).__name__,str(e)[:120],flush=True)
