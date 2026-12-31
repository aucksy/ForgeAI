"""relcheck.py <out folder of a pose run>: every recipe that the tools built again in the cloud against the recipe in the repo (31 Dec 2026, row 7.25). A camera of cameras.json, "in_view" and FA_* view settings are named apart: they belong to the view, not to the movement."""
import sys,glob,os,json
D=sys.argv[1]; W="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"; C=json.load(open(os.path.dirname(os.path.abspath(__file__))+"/cameras.json"))
def flat(o,p=""):
    if isinstance(o,dict): return {a:b for k,v in o.items() for a,b in flat(v,p+"/"+str(k)).items()}
    if isinstance(o,list): return {a:b for i,v in enumerate(o) for a,b in flat(v,p+"/"+str(i)).items()}
    return {p:o}
same,view,diff,none=[],[],[],[]
for l in sorted(glob.glob(D+"/*/log.txt")+glob.glob(D+"/*/*/log.txt")):
    i=os.path.basename(os.path.dirname(l)); k=i.split("__",1)[-1]; f=os.path.dirname(l)+f"/{k}.json"
    if not os.path.exists(f): none.append((i,(open(l,encoding="utf8").read().strip().splitlines() or ["empty"])[-2:])); continue
    a,b=flat(json.load(open(W+k+".json",encoding="utf8"))),flat(json.load(open(f,encoding="utf8"))); d={x:(a.get(x),b.get(x)) for x in set(a)|set(b) if a.get(x)!=b.get(x)}
    num=lambda v:isinstance(v,(int,float)) and not isinstance(v,bool); v={x for x in d if x.startswith(("/camera","/env")) or x.endswith("/in_view")}; m={x:y for x,y in d.items() if x not in v}
    big=max([abs(p-q) for p,q in m.values() if num(p) and num(q)] or [0]); odd=[x for x,(p,q) in m.items() if not(num(p) and num(q))]
    (same if not d else view if not m else diff).append((i,len(m),round(big,5),len(odd),sorted(v)[:4],[(x,*m[x]) for x in sorted(m,key=lambda x:-abs(m[x][0]-m[x][1]) if num(m[x][0]) and num(m[x][1]) else -9e9)[:3]]))
print("same",len(same),"| only the view",len(view),"| movement differs",len(diff),"| no recipe came",len(none))
for n,L in(("VIEW",view),("DIFF",diff),("NONE",none)): [print(n,*x) for x in L]
