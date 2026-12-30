"""handmove.py <old specs folder> <key ..>: how far the hands, the weight and the other marks of a "flow" recipe moved between an old recipe and the one in the worktree, at 9 moments (cm: side, back, up). A repair of the trunk moves the hands too; compare the end places with the numbers of the expert card (31 Dec 2026: the pull-through lost 6.5 cm)."""
import sys,json
W="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"
def rd(p):
    f=json.load(open(p,encoding="utf8"))["flow"]; o=[]
    for q in f["knots"]:
        a=0; d={}
        for n,l in f["names"]: d[n]=q[a:a+l]; a+=l
        o.append(d)
    return o
for k in sys.argv[2:]:
    A,B=rd(f"{sys.argv[1]}/{k}.json"),rd(W+k+".json"); print("==",k)
    for n in [x for x in B[0] if x.startswith("hand.") or x in("pt.b","pt.k")]:
        r=[]
        for i in range(9):
            a,b=(X[round(i*(len(X)-1)/8)].get(n) for X in(A,B)); r.append(" ".join(f"{100*(y-x):+.0f}" for x,y in zip(a[:3],b[:3])) if a and b else "?")
        a,b=(X[-1][n][:3] for X in(A,B)); print(f"{n:7}"," | ".join(r),"  first",[round(v,3) for v in B[0][n][:3]],"last",[round(v,3) for v in B[-1][n][:3]])
