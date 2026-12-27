"""restyle.py [do] [keys]: camera, colour numbers, muscle maps and machine parts of a recipe with "flow" from free_clips.py into A/specs, the pose stays as it is. Without "do" it only says what is different. 28 Dec 2026."""
import sys,json,copy,glob,os
sys.path.insert(0,"."); A=sys.argv[1:]; DO="do" in A; ks=[a for a in A if a!="do"]
from free_clips import CH
from free_limits import env_of,effort_of
S="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"
def deep(a,v): return {**a,**{k:(deep(a[k],x) if isinstance(x,dict) and isinstance(a.get(k),dict) else x) for k,x in v.items()}}
def merged(k): c=copy.deepcopy(CH[k]); return deep(merged(c.pop("base")),c) if "base" in c else c
J=lambda o:json.loads(json.dumps(o))
for f in sorted(glob.glob(S+"*.json")):
    s=json.load(open(f,encoding="utf8")); k=s["key"]
    if "names" not in s.get("flow",{}) or k not in CH or ks and k not in ks: continue
    C=merged(k); n=copy.deepcopy(s); n["camera"].update(yaw=C["yaw"],pitch=C["pitch"],fill=C.get("fill",.9)); n["camera"].pop("offset",0)
    if "offset" in C: n["camera"]["offset"]=C["offset"]
    n["effort"]=effort_of(k,C); n["env"]={**{a:s["env"][a] for a in ("FA_TINT","FA_HULL_ON","FA_FIBRE","FA_BORDER","FA_MIN_STROKE","FA_EQ_STROKE")},**env_of(C)}; n["machine"]={"parts":C.get("machine",[])}; n=J(n)
    d=[x for x in n if n[x]!=s.get(x)]
    if d: print(k,d,[(x,s[x],n[x]) for x in d if x in("camera","effort")],[(a,n["env"].get(a)) for a in {**n["env"],**s["env"]} if n["env"].get(a)!=s["env"].get(a)],("parts",len(s["machine"]["parts"]),len(n["machine"]["parts"])) if "machine" in d else "")
    if DO and d: open(f,"w",encoding="utf8",newline="\n").write(json.dumps(n,separators=(",",":"))+"\n")
