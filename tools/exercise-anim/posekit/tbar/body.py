"""The athlete in plain numbers (no Blender, a few seconds): the same CC0 MakeHuman mesh, targets, rig and weights as
forgeanim/character.py. Used to choose poses, the hand and the muscle shapes BEFORE a cloud round."""
import json,gzip,os,re,math,numpy as np
D="mpfb/data/"
SRC="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/pipeline/forgeanim/character.py"
C=os.path.join(os.path.dirname(os.path.abspath(__file__)),"_rest.npz")
def _targets():
    M={"weight":.55,"proportions":.5,"height":.66}
    mac=json.load(open(D+"targets/macrodetails/macro.json"))["macrotargets"]
    def comp(n,v):
        for p in mac[n]["parts"]:
            if p["lowest"]<v<p["highest"]:
                hi=(v-p["lowest"])/(p["highest"]-p["lowest"]); return [(p["low"],1-hi),(p["high"],hi)]
        return []
    V={"gender":1.0,"age":.42,"muscle":1.0,"weight":.55,"proportions":.5,"height":.66}
    c={k:comp(k,v) for k,v in V.items()}; o=[]
    for r,w in (("asian",.25),("caucasian",.5),("african",.25)):
        for a,wa in c["age"]:
            for g,wg in c["gender"]: o.append((f"macrodetails/{r}-{g}-{a}",w*wa*wg))
    for g,wg in c["gender"]:
        for a,wa in c["age"]:
            for m,wm in c["muscle"]:
                for w,ww in c["weight"]:
                    t=wg*wa*wm*ww; o.append((f"macrodetails/universal-{g}-{a}-{m}-{w}",t))
                    for k in("height","proportions"):
                        for h,wh in c[k]:
                            if h: o.append((f"macrodetails/{k}/{g}-{a}-{m}-{w}-{h}",t*wh))
    s=open(SRC,encoding="utf8").read(); s=s[s.index("TARGETS = {"):]; s=s[:s.index("\n}")+2]
    ns={"os":os,"float":float,"_D":True}; exec(s,ns); return [x for x in o if x[1]>.01]+[(k,v) for k,v in ns["TARGETS"].items() if v>0]
def _roll(v,roll):
    v=v/np.linalg.norm(v); x,y,z=v; t=1+y
    if t>6e-3 or (t>2.5e-4 and (x*x+z*z)>0):
        if t<=6e-3: t=.5*(x*x+z*z)+.125*(x*x+z*z)**2
        B=np.array([[1-x*x/t,x,-x*z/t],[-x,y,-z],[-x*z/t,z,1-z*z/t]])
    else: B=np.diag([-1.,-1.,1.])
    c,s=math.cos(roll),math.sin(roll); K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]])
    return (np.eye(3)+s*K+(1-c)*K@K)@B
def build():
    V=[];F=[];FG=[];g="";
    for l in open(D+"3dobjs/base.obj"):
        if l.startswith("v "): V.append([float(q) for q in l.split()[1:4]])
        elif l.startswith("g "): g=l.split()[1]
        elif l.startswith("f "): F.append([int(q.split("/")[0])-1 for q in l.split()[1:5]]); FG.append(g)
    V=np.array(V); miss=[]
    for n,w in _targets():
        p=D+"targets/"+n+".target.gz"
        if not os.path.exists(p): miss.append((n,round(w,3))); continue
        a=np.array([[float(q) for q in l.split()] for l in gzip.open(p,"rt") if l.strip() and l[0]!="#"])
        if len(a): V[a[:,0].astype(int)]+=a[:,1:4]*w
    print("missing",miss)
    P=np.stack([V[:,0],-V[:,2],V[:,1]],1)*.1
    G={}
    for f,g in zip(F,FG): G.setdefault(g,set()).update(f)
    bodyv=np.array(sorted(G["body"])); P[:,2]-=P[bodyv,2].min()
    cube={k:P[sorted(v)].mean(0) for k,v in G.items() if k.startswith("joint-")}
    def pt(e):
        s=e["strategy"]
        return cube[e["cube_name"]] if s=="CUBE" else P[e["vertex_index"]] if s=="VERTEX" else P[e["vertex_indices"]].mean(0)
    r=json.load(open(D+"rigs/standard/rig.default.json")); r=r.get("bones",r); names=[];par=[];H=[];T=[];R=[]
    todo=dict(r)
    while todo:
        for k in list(todo):
            if not todo[k]["parent"] or todo[k]["parent"] in names:
                e=todo.pop(k); names.append(k); par.append(names.index(e["parent"]) if e["parent"] else -1)
                h,t=pt(e["head"]),pt(e["tail"]); H.append(h);T.append(t); M=np.eye(4); M[:3,:3]=_roll(t-h,e["roll"]); M[:3,3]=h; R.append(M)
    W=np.zeros((len(P),len(names)),np.float32)
    for k,l in json.load(open(D+"rigs/standard/weights.default.json"))["weights"].items():
        if k in names:
            for i,w in l: W[int(i),names.index(k)]=w
    W/=np.maximum(W.sum(1,keepdims=True),1e-9)
    bf=np.array([f for f,g in zip(F,FG) if g=="body"])
    np.savez_compressed(C,P=P,F=bf,names=names,par=par,H=H,T=T,R=R,W=W)
class Body:
    def __init__(s):
        if not os.path.exists(C): build()
        z=np.load(C); s.P,s.F,s.par,s.H,s.T,s.R,s.W=[z[k] for k in("P","F","par","H","T","R","W")]; s.names=[str(n) for n in z["names"]]
        s.i={n:k for k,n in enumerate(s.names)}; s.Ri=np.linalg.inv(s.R)
        s.kids=[[j for j,p in enumerate(s.par) if p==k] for k in range(len(s.names))]; s.reset()
    def reset(s): s.M=s.R.copy()
    def desc(s,k):
        o=[k]
        for j in s.kids[k]: o+=s.desc(j)
        return o
    def xf(s,n,X):      # move a bone and everything below it by a world transform
        d=s.desc(s.i[n]); s.M[d]=X@s.M[d]
    def turn(s,n,R3,piv=None):
        X=np.eye(4); X[:3,:3]=R3; p=s.head(n) if piv is None else piv; X[:3,3]=p-R3@p; s.xf(n,X)
    def eul(s,n,deg):   # local XYZ euler on top of the current pose
        B=s.M[s.i[n]][:3,:3]; s.turn(n,B@euler(deg)@B.T)
    def head(s,n): return s.M[s.i[n]][:3,3].copy()
    def tail(s,n): k=s.i[n]; return (s.M[k]@np.r_[s.Ri[k][:3,:3]@(s.T[k]-s.H[k]),1])[:3]
    def skin(s,idx=None):
        P=s.P if idx is None else s.P[idx]; W=s.W if idx is None else s.W[idx]
        A=np.einsum("bij,bjk->bik",s.M,s.Ri); X=np.einsum("vb,bij->vij",W,A); return np.einsum("vij,vj->vi",X[:,:3,:3],P)+X[:,:3,3]
def euler(deg):
    a,b,c=[math.radians(q) for q in deg]; X=np.array([[1,0,0],[0,math.cos(a),-math.sin(a)],[0,math.sin(a),math.cos(a)]])
    Y=np.array([[math.cos(b),0,math.sin(b)],[0,1,0],[-math.sin(b),0,math.cos(b)]]); Z=np.array([[math.cos(c),-math.sin(c),0],[math.sin(c),math.cos(c),0],[0,0,1]]); return Z@Y@X
def axang(k,a):
    k=k/np.linalg.norm(k); K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); return np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K
def swing(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); c=np.cross(a,b); n=np.linalg.norm(c)
    return np.eye(3) if n<1e-9 else axang(c,math.atan2(n,a@b))
if __name__=="__main__":
    import time; t=time.time(); build(); b=Body(); print("s",round(time.time()-t,1))
    for n in("root","upperleg01.L","lowerleg01.L","foot.L","upperarm01.L","lowerarm01.L","wrist.L","neck01","spine04","spine05","clavicle.L","spine01"): print(n,b.head(n).round(3),b.tail(n).round(3))
    print("height",b.P[np.unique(b.F)][:,2].max())
