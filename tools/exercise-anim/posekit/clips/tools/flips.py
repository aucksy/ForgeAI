"""flips.py [deg=15] [keys..]: a part of a machine that turns over between two neighbouring steps of the movement (rope ends, handles), read from the recipes only (29 Dec 2026)."""
import glob,json,os,sys,numpy as np
A="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"; g=[float(x[4:]) for x in sys.argv[1:] if x.startswith("deg=")]; lim=(g or [15])[0]; ks=[x for x in sys.argv[1:] if "=" not in x]; n=0
for f in sorted(glob.glob(A+"*.json")):
    k=os.path.basename(f)[:-5]
    if ks and k not in ks: continue
    s=json.load(open(f,encoding="utf8")); F=s.get("flow")
    if not F: continue
    n+=1; K=np.array(F["knots"],float); T={}; i=0; out=[]
    for q,l in F["names"]: T[q]=K[:,i:i+l]; i+=l
    for p in s.get("machine",{}).get("parts",[]):
        if not all(isinstance(p.get(q),dict) and "track" in p[q] for q in"ab"): continue
        try: a,b=(T["pt."+p[q]["track"]]+np.array(p[q].get("off",(0,0,0))) for q in"ab")
        except Exception as e: out.append("? "+str(e)[:60]); break
        d=b-a; L=np.linalg.norm(d,axis=1)
        if L.min()<1e-4: continue
        d/=L[:,None]; w=np.degrees(np.arccos(np.clip((d[1:]*d[:-1]).sum(1),-1,1)))
        if w.max()>lim: out.append(f"{p['name']} {w.max():.0f} deg at step {int(w.argmax())} of {len(w)}")
    if out: print(k,"|","; ".join(out))
print(n,"recipes with a flow")
