import json,glob,os,itertools,math,numpy as np
A="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"
def E(r):
    a,b,c=[math.radians(x) for x in r]; X=np.array([[1,0,0],[0,math.cos(a),-math.sin(a)],[0,math.sin(a),math.cos(a)]]); Y=np.array([[math.cos(b),0,math.sin(b)],[0,1,0],[-math.sin(b),0,math.cos(b)]]); Z=np.array([[math.cos(c),-math.sin(c),0],[math.sin(c),math.cos(c),0],[0,0,1]]); return Z@Y@X
out=[]
for f in sorted(glob.glob(A+"*.json")):
    s=json.load(open(f,encoding="utf8")); k=os.path.basename(f)[:-5]
    P=[x for x in (s.get("machine") or {}).get("parts",[]) if x.get("shape")=="box" and x.get("mat")=="pad" and isinstance(x.get("at"),list)]
    if not P: continue
    roots=[]
    if s.get("flow"):
        nm=s["flow"]["names"]; kn=s["flow"]["knots"]
        at=0
        for n,w in nm:
            if n=='root': roots.append(kn[0][at:at+6]); break
            at+=w
    else:
        for v in s.get("poses",{}).values():
            r=v.get("root") if isinstance(v,dict) else None
            if r and "loc" in r: roots.append([*r["loc"],*(r.get("rot",[0,0,0]))])
        d=s.get("defaults",{}).get("root")
        if not roots and d and "loc" in d: roots.append([*d["loc"],*d.get("rot",[0,0,0])])
    for r in roots[:1]:
        if len(r)<4: out.append((k,"??",r)); continue
        if not(-120<r[3]<-15): continue
        R=E(r[3:6]) if len(r)>=6 else E([r[3],0,0]); d=R@np.array([0,0,1.]); fr=R@np.array([0,-1.,0]); best=None
        for p in P:
            M=E(p.get("rot",[0,0,0])); C=[np.array(p["at"])+M@(np.array(p["size"][:3])/2*np.array(c)) for c in itertools.product((-1,1),repeat=3)]; e=max((c-np.array(r[:3]))@d for c in C); lo=min((c-np.array(r[:3]))@d for c in C); back=np.mean([(c-np.array(r[:3]))@fr for c in C])
            if back<.05 and hi_ok if (hi_ok:=lo<.75) else False: best=max(best or -9,e)
        out.append((k,round(r[3]),None if best is None else round(best,3)))
for o in sorted(out,key=lambda o:(o[2] if isinstance(o[2],float) else 9)): print(*o)
